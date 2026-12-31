// =========================================================
// Travas do fluxo "Deploy homologação" (.github/workflows/deploy-homologacao.yml).
// O fluxo roda SEMPRE a cópia deste arquivo da branch principal (checkout
// separado), para uma branch escolhida no botão não conseguir afrouxar as
// travas. Nunca imprime segredo: só mensagens fixas.
// Testes: fretemax-projeto-final/tests/unit/workflow-homologacao.test.ts.
// Uso: node homologacao.mjs <projeto|acesso|federada|credencial|appsecret|indices|exclusoes|publicadas> [args]
// =========================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Projetos que este fluxo nunca pode tocar. */
export const PROJETOS_PROIBIDOS = Object.freeze(['fretemax-4b257']);
// Id de projeto do Google Cloud: 6 a 30 caracteres, minúsculas, dígitos e hífen, começa com letra.
const FORMATO_PROJETO = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
export const ALVOS = Object.freeze(['functions,firestore', 'functions', 'firestore']);

export class ErroTrava extends Error {}
const falhar = (m) => { throw new ErroTrava(m); };

export function validarProjeto(projeto) {
  if (typeof projeto !== 'string' || !projeto) falhar('Defina a variável FIREBASE_PROJETO_HOMOLOGACAO.');
  if (!FORMATO_PROJETO.test(projeto)) falhar('Id de projeto em formato inválido.');
  if (PROJETOS_PROIBIDOS.some(p => projeto === p || projeto.includes(p))) falhar('Este fluxo nunca publica em produção.');
  return projeto;
}

export function validarConfirmacao(confirmacao, alvo) {
  if (confirmacao !== 'HOMOLOGACAO') falhar('Confirmação ausente: digite HOMOLOGACAO.');
  if (!ALVOS.includes(alvo)) falhar('Alvo inválido.');
  return alvo;
}

// Provedor do Workload Identity Federation (formato do Google Cloud).
const FORMATO_PROVEDOR = /^projects\/(\d{6,20})\/locations\/global\/workloadIdentityPools\/([a-z][a-z0-9-]{2,30}[a-z0-9])\/providers\/([a-z][a-z0-9-]{2,30}[a-z0-9])$/;

/** A conta de publicação é do projeto e nunca a do Admin SDK. */
export function conferirContaDeploy(email, projeto) {
  validarProjeto(projeto);
  if (typeof email !== 'string' || !email) falhar('Conta de publicação ausente.');
  const m = email.match(/^([a-z][a-z0-9-]{4,28}[a-z0-9])@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/);
  if (!m) falhar('Conta de publicação em formato inválido.');
  if (m[2] !== projeto) falhar('A conta de publicação não é deste projeto.');
  if (m[1].startsWith('firebase-adminsdk')) falhar('Use uma conta só de publicação, não a firebase-adminsdk.');
  return email;
}

/**
 * Escolhe o acesso: federação (sem chave guardada) quando as duas variáveis
 * existem; chave JSON quando nenhuma existe; metade configurada é erro.
 */
export function escolherAcesso(provedor, conta, projeto) {
  validarProjeto(projeto);
  const temProvedor = typeof provedor === 'string' && provedor.length > 0;
  const temConta = typeof conta === 'string' && conta.length > 0;
  if (!temProvedor && !temConta) return 'chave';
  if (!temProvedor || !temConta) falhar('Federação incompleta: defina FIREBASE_WIF_PROVIDER e FIREBASE_CONTA_DEPLOY_HOMOLOGACAO juntas.');
  if (!FORMATO_PROVEDOR.test(provedor)) falhar('FIREBASE_WIF_PROVIDER em formato inválido.');
  conferirContaDeploy(conta, projeto);
  return 'federacao';
}

/** Confere o arquivo gerado pela autenticação federada, sem devolver valores. */
export function conferirFederada(textoJson, provedor, conta, projeto) {
  if (escolherAcesso(provedor, conta, projeto) !== 'federacao') falhar('Federação não configurada.');
  let c;
  try { c = JSON.parse(textoJson); } catch { falhar('O arquivo da federação não é um JSON válido.'); }
  if (!c || c.type !== 'external_account') falhar('O arquivo não é de credencial federada.');
  if (c.audience !== `//iam.googleapis.com/${provedor}`) falhar('A credencial federada é de outro provedor.');
  const url = `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${conta}:generateAccessToken`;
  if (c.service_account_impersonation_url !== url) falhar('A credencial federada não usa a conta de publicação deste projeto.');
  if (c.private_key) falhar('A credencial federada não pode ter chave privada.');
  return c;
}

/** Confere a conta de serviço sem devolver nenhum valor secreto. */
export function conferirCredencial(textoJson, projeto) {
  validarProjeto(projeto);
  if (typeof textoJson !== 'string' || !textoJson.trim()) falhar('Defina o segredo FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO.');
  let c;
  try { c = JSON.parse(textoJson); } catch { falhar('A credencial não é um JSON válido.'); }
  if (!c || c.type !== 'service_account') falhar('A credencial não é de uma conta de serviço.');
  if (typeof c.private_key !== 'string' || !c.private_key.includes('PRIVATE KEY')) falhar('A credencial não tem chave privada.');
  if (PROJETOS_PROIBIDOS.includes(c.project_id)) falhar('A credencial é do projeto de produção.');
  if (c.project_id !== projeto) falhar('A credencial é de outro projeto (project_id diferente da variável).');
  if (typeof c.client_email !== 'string' || !c.client_email.endsWith(`@${projeto}.iam.gserviceaccount.com`)) falhar('O e-mail da conta de serviço não é deste projeto.');
  if (c.client_email.startsWith('firebase-adminsdk')) falhar('Use uma conta só de publicação, não a firebase-adminsdk.');
  return c;
}

export function conferirAppSecret(valor) {
  if (typeof valor !== 'string' || !valor) falhar('Defina o segredo APP_SECRET_HOMOLOGACAO.');
  if (/[\r\n]/.test(valor)) falhar('APP_SECRET_HOMOLOGACAO não pode ter quebra de linha.');
  if (valor.length < 32) falhar('APP_SECRET_HOMOLOGACAO precisa ter pelo menos 32 caracteres.');
  return valor;
}

/**
 * Chave do Maps das Functions de homologação (opcional). Sem ela, a cotação de
 * frete falha fechada, como já faz o código. Formato de chave de API do Google.
 */
export function conferirChaveMaps(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string' || !/^AIza[0-9A-Za-z_-]{35}$/.test(valor)) falhar('GOOGLE_MAPS_API_KEY_HOMOLOGACAO em formato inválido.');
  return valor;
}

/** Firestore no alvo exige regras e índices válidos na branch escolhida. */
export function conferirIndices(alvo, raizApp) {
  if (!alvo.includes('firestore')) return { necessario: false };
  const regras = path.join(raizApp, 'firestore.rules');
  const indices = path.join(raizApp, 'firestore.indexes.json');
  if (!fs.existsSync(regras)) falhar('A branch escolhida não tem firestore.rules.');
  if (!fs.existsSync(indices)) falhar('A branch escolhida não tem firestore.indexes.json: escolha a branch da última etapa.');
  let j;
  try { j = JSON.parse(fs.readFileSync(indices, 'utf8')); } catch { falhar('firestore.indexes.json não é um JSON válido.'); }
  if (!Array.isArray(j.indexes)) falhar('firestore.indexes.json sem a lista "indexes".');
  return { necessario: true, quantidade: j.indexes.length };
}

/** Versão mínima do Node aceita pelo Cloud Functions hoje (o 20 foi desativado em 30/10/2026). */
export const NODE_MINIMO = 22;

/** Functions no alvo exigem `engines.node` >= NODE_MINIMO no functions/package.json da branch. */
export function conferirRuntime(alvo, raizApp) {
  if (!alvo.includes('functions')) return { necessario: false };
  const arq = path.join(raizApp, 'functions', 'package.json');
  if (!fs.existsSync(arq)) falhar('A branch escolhida não tem functions/package.json.');
  let pacote;
  try { pacote = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { falhar('functions/package.json não é um JSON válido.'); }
  const versao = Number.parseInt(String(pacote?.engines?.node ?? ''), 10);
  if (!Number.isInteger(versao)) falhar('functions/package.json sem engines.node.');
  if (versao < NODE_MINIMO) falhar(`As Functions desta branch pedem Node ${versao}; o Cloud Functions exige ${NODE_MINIMO} ou mais. Atualize a branch com a main.`);
  return { necessario: true, versao };
}

/** Nomes das Functions publicadas, a partir da saída de `firebase functions:list --json`. */
export function nomesPublicados(saida) {
  const lista = Array.isArray(saida?.result) ? saida.result : [];
  return lista
    .map(f => f?.id || (typeof f?.name === 'string' ? f.name.split('/').pop() : null))
    .filter(n => typeof n === 'string' && n);
}

/** Functions publicadas que o deploy apagaria (não existem no código da branch). */
export function exclusoesPrevistas(publicadas, doCodigo) {
  const codigo = new Set(doCodigo);
  return [...new Set(publicadas)].filter(n => !codigo.has(n)).sort();
}

export function conferirExclusoes(publicadas, doCodigo, permitir) {
  const apagaria = exclusoesPrevistas(publicadas, doCodigo);
  if (apagaria.length && permitir !== 'sim') {
    falhar(`O deploy apagaria ${apagaria.length} função(ões) publicada(s) que não existe(m) no código: ${apagaria.join(', ')}. Confira a branch; para apagar de propósito, rode com permitir_exclusao = sim.`);
  }
  return apagaria;
}

/** Functions do código que não apareceram publicadas depois do deploy. */
export function faltandoPublicar(publicadas, doCodigo) {
  const pub = new Set(publicadas);
  return [...new Set(doCodigo)].filter(n => !pub.has(n)).sort();
}

// ---------------------------------------------------------
// Linha de comando (só mensagens fixas; nunca o conteúdo dos segredos)
// ---------------------------------------------------------
function principal(argv, env) {
  const [comando, ...args] = argv;
  switch (comando) {
    case 'projeto':
      validarConfirmacao(env.CONFIRMACAO, env.ALVO);
      validarProjeto(env.PROJETO);
      return 'Projeto e confirmação conferidos.';
    case 'acesso': {
      const metodo = escolherAcesso(env.PROVEDOR, env.CONTA_DEPLOY, env.PROJETO);
      if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `metodo=${metodo}\n`);
      return metodo === 'federacao'
        ? 'Acesso por federação (sem chave guardada).'
        : 'Acesso por chave JSON (FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO).';
    }
    case 'federada': {
      const arquivo = args[0];
      if (!arquivo || !fs.existsSync(arquivo)) falhar('Arquivo da credencial federada não encontrado.');
      conferirFederada(fs.readFileSync(arquivo, 'utf8'), env.PROVEDOR, env.CONTA_DEPLOY, env.PROJETO);
      return 'Credencial federada conferida (provedor e conta deste projeto).';
    }
    case 'credencial': {
      const destino = args[0];
      if (!destino) falhar('Informe o arquivo de destino.');
      const c = conferirCredencial(env.CONTA_JSON, env.PROJETO);
      // Esconde nos logs também os pedaços que não são o segredo inteiro.
      for (const v of [c.private_key_id, c.client_id]) if (typeof v === 'string' && v) process.stdout.write(`::add-mask::${v}\n`);
      fs.writeFileSync(destino, JSON.stringify(c), { mode: 0o600 });
      return 'Credencial conferida e gravada em arquivo temporário.';
    }
    case 'appsecret': {
      const destino = args[0];
      if (!destino) falhar('Informe o arquivo de destino.');
      const v = conferirAppSecret(env.APP_SECRET_H);
      const maps = conferirChaveMaps(env.MAPS_H);
      fs.writeFileSync(destino, `APP_SECRET=${v}\n${maps ? `GOOGLE_MAPS_API_KEY=${maps}\n` : ''}`, { mode: 0o600 });
      return maps
        ? 'APP_SECRET e chave do Maps conferidos e gravados no .env deste projeto.'
        : 'APP_SECRET conferido e gravado no .env deste projeto (sem chave do Maps: a cotação de frete fica indisponível na homologação).';
    }
    case 'indices': {
      const r = conferirIndices(env.ALVO, args[0] || '.');
      const n = conferirRuntime(env.ALVO, args[0] || '.');
      return [
        r.necessario ? `Regras e ${r.quantidade} índice(s) encontrados na branch.` : 'Firestore fora do alvo.',
        n.necessario ? `Functions em Node ${n.versao}.` : 'Functions fora do alvo.',
      ].join(' ');
    }
    case 'exclusoes': {
      const [arqPublicadas, arqCodigo] = args;
      const publicadas = fs.existsSync(arqPublicadas) ? nomesPublicados(JSON.parse(fs.readFileSync(arqPublicadas, 'utf8') || '{}')) : [];
      const doCodigo = JSON.parse(fs.readFileSync(arqCodigo, 'utf8'));
      const apagaria = conferirExclusoes(publicadas, doCodigo, env.PERMITIR_EXCLUSAO);
      return apagaria.length
        ? `Exclusão autorizada de: ${apagaria.join(', ')}.`
        : `Nenhuma função será apagada (${publicadas.length} publicadas, ${doCodigo.length} no código).`;
    }
    case 'publicadas': {
      const [arqPublicadas, arqCodigo] = args;
      const publicadas = nomesPublicados(JSON.parse(fs.readFileSync(arqPublicadas, 'utf8') || '{}'));
      const doCodigo = JSON.parse(fs.readFileSync(arqCodigo, 'utf8'));
      const faltam = faltandoPublicar(publicadas, doCodigo);
      if (faltam.length) falhar(`${faltam.length} função(ões) do código não aparece(m) publicada(s): ${faltam.join(', ')}.`);
      return `Todas as ${doCodigo.length} funções do código estão publicadas.`;
    }
    default:
      falhar('Comando desconhecido.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(principal(process.argv.slice(2), process.env));
  } catch (e) {
    console.log(`::error::${e instanceof ErroTrava ? e.message : 'Falha inesperada na trava.'}`);
    process.exit(1);
  }
}
