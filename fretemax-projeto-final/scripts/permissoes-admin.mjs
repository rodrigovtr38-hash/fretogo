#!/usr/bin/env node
// =========================================================
// NOME DO ARQUIVO: scripts/permissoes-admin.mjs
// Etapa 0.4: consulta e atribuição de permissões (custom claims) da Torre e de QA.
//
// Uso manual, pelo responsável, com a credencial de serviço na própria máquina.
// Não roda no CI e não é publicado na Vercel nem nas Functions.
//
//   Consultar (padrão, só leitura):
//     node scripts/permissoes-admin.mjs consultar --projeto <id> --email <email>
//     node scripts/permissoes-admin.mjs consultar --projeto <id> --uid <uid>
//
//   Simular uma alteração (não grava nada):
//     node scripts/permissoes-admin.mjs conceder --papel admin --projeto <id> --uid <uid>
//
//   Aplicar de verdade (exige --confirmar):
//     node scripts/permissoes-admin.mjs conceder --papel admin --projeto <id> --uid <uid> --confirmar --operador "<seu nome>"
//     node scripts/permissoes-admin.mjs revogar  --papel isQA  --projeto <id> --uid <uid> --confirmar --operador "<seu nome>"
//
// Papéis aceitos: admin (Torre) e isQA (homologação).
// Os demais claims do usuário são preservados.
// Saída sem dado pessoal: UID e e-mail aparecem mascarados, e só os claims
// admin e isQA são mostrados (os outros, apenas contados).
// Cada alteração aplicada grava um registro em auditoria_permissoes (o app não lê
// essa coleção: as regras negam acesso de clientes por padrão).
// Credencial: variável GOOGLE_APPLICATION_CREDENTIALS apontando para o JSON da
// conta de serviço. Com FIREBASE_AUTH_EMULATOR_HOST definido, usa o emulador.
// O usuário precisa sair e entrar de novo (ou o app renovar o token) para o
// claim novo valer.
// =========================================================

import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { pathToFileURL } from 'url';

export const PAPEIS_PERMITIDOS = Object.freeze(['admin', 'isQA']);
// Projeto oficial; ids "demo-*" são só emulador/testes. Qualquer outro é recusado.
export const PROJETO_OFICIAL = 'fretemax-4b257';
export const ACOES = Object.freeze(['consultar', 'conceder', 'revogar']);

export function lerArgumentos(argv) {
  const [acao, ...resto] = argv;
  const opcoes = { acao, confirmar: false };
  for (let i = 0; i < resto.length; i++) {
    const chave = resto[i];
    if (chave === '--confirmar') { opcoes.confirmar = true; continue; }
    if (!chave.startsWith('--')) throw new Error(`Argumento inesperado: ${chave}`);
    const valor = resto[i + 1];
    if (valor === undefined || valor.startsWith('--')) throw new Error(`Falta o valor de ${chave}`);
    opcoes[chave.slice(2)] = valor;
    i++;
  }
  return opcoes;
}

export function validarOpcoes(opcoes) {
  if (!ACOES.includes(opcoes.acao)) {
    throw new Error(`Ação inválida. Use: ${ACOES.join(', ')}.`);
  }
  if (!opcoes.projeto) throw new Error('Informe --projeto <id do projeto Firebase>.');
  if (opcoes.projeto !== PROJETO_OFICIAL && !String(opcoes.projeto).startsWith('demo-')) {
    throw new Error(`Projeto desconhecido: ${opcoes.projeto}. Use ${PROJETO_OFICIAL} (ou demo-* no emulador).`);
  }
  if (!opcoes.uid && !opcoes.email) throw new Error('Informe --uid ou --email do usuário.');
  if (opcoes.uid && opcoes.email) throw new Error('Informe apenas --uid ou --email, não os dois.');
  if (opcoes.acao !== 'consultar') {
    if (!PAPEIS_PERMITIDOS.includes(opcoes.papel)) {
      throw new Error(`Informe --papel com um destes valores: ${PAPEIS_PERMITIDOS.join(', ')}.`);
    }
    if (opcoes.confirmar && !String(opcoes.operador || '').trim()) {
      throw new Error('Para aplicar, informe --operador "<seu nome>" (fica na trilha de auditoria).');
    }
  }
  return opcoes;
}

/** Calcula os claims resultantes sem tocar em nada. */
export function planejarClaims(claimsAtuais, acao, papel) {
  const antes = { ...(claimsAtuais || {}) };
  const depois = { ...antes };
  if (acao === 'conceder') depois[papel] = true;
  if (acao === 'revogar') delete depois[papel];
  const mudou = JSON.stringify(antes[papel]) !== JSON.stringify(depois[papel]);
  return { antes, depois, mudou };
}

/** Saída sem dado pessoal: o operador já sabe quem consultou. */
export function mascararUid(uid) {
  const texto = String(uid || '');
  return texto.length <= 4 ? '****' : `${texto.slice(0, 4)}…(${texto.length} caracteres)`;
}

export function mascararEmail(email) {
  if (!email) return '(sem e-mail)';
  const [nome, dominio] = String(email).split('@');
  if (!dominio) return '***';
  return `${nome.slice(0, 1)}***@${dominio}`;
}

/** Só as permissões da plataforma; outros claims aparecem apenas como contagem. */
export function resumirClaims(claims) {
  const c = claims || {};
  const outros = Object.keys(c).filter(k => !PAPEIS_PERMITIDOS.includes(k)).length;
  return `admin (Torre): ${c.admin === true ? 'SIM' : 'não'} | isQA: ${c.isQA === true ? 'SIM' : 'não'} | outros claims: ${outros}`;
}

async function buscarUsuario(auth, { uid, email }) {
  return uid ? auth.getUser(uid) : auth.getUserByEmail(email);
}

/** Executa a ação. Sem `confirmar`, nunca grava. Retorna um resumo. */
export async function executar({ auth, db }, opcoes) {
  const usuario = await buscarUsuario(auth, opcoes);
  const claimsAtuais = usuario.customClaims || {};
  const resumo = {
    uid: usuario.uid,
    email: usuario.email || null,
    claimsAtuais,
    aplicado: false,
  };
  if (opcoes.acao === 'consultar') return resumo;

  const plano = planejarClaims(claimsAtuais, opcoes.acao, opcoes.papel);
  resumo.claimsPropostos = plano.depois;
  resumo.mudou = plano.mudou;
  if (!plano.mudou || !opcoes.confirmar) return resumo;

  await auth.setCustomUserClaims(usuario.uid, plano.depois);
  await db.collection('auditoria_permissoes').add({
    uid: usuario.uid,
    acao: opcoes.acao,
    papel: opcoes.papel,
    antes: plano.antes,
    depois: plano.depois,
    operador: String(opcoes.operador).trim().slice(0, 120),
    origem: 'scripts/permissoes-admin.mjs',
    criadoEm: FieldValue.serverTimestamp(),
  });
  resumo.aplicado = true;
  return resumo;
}

function iniciarFirebase(projeto) {
  const app = getApps()[0] || (process.env.FIREBASE_AUTH_EMULATOR_HOST
    ? initializeApp({ projectId: projeto })
    : initializeApp({ credential: applicationDefault(), projectId: projeto }));
  return { auth: getAuth(app), db: getFirestore(app) };
}

async function principal() {
  const opcoes = validarOpcoes(lerArgumentos(process.argv.slice(2)));
  const servicos = iniciarFirebase(opcoes.projeto);
  const resumo = await executar(servicos, opcoes);

  console.log(`Projeto: ${opcoes.projeto}${process.env.FIREBASE_AUTH_EMULATOR_HOST ? ' (emulador)' : ''}`);
  console.log(`Usuário: ${mascararUid(resumo.uid)} ${mascararEmail(resumo.email)}`);
  console.log(`Permissões atuais: ${resumirClaims(resumo.claimsAtuais)}`);
  if (opcoes.acao === 'consultar') {
    console.log('CONSULTA: só leitura, nada foi gravado.');
    return;
  }

  console.log(`Permissões após ${opcoes.acao} ${opcoes.papel}: ${resumirClaims(resumo.claimsPropostos)}`);
  if (!resumo.mudou) {
    console.log('Nada a alterar.');
  } else if (resumo.aplicado) {
    console.log('Alteração aplicada e registrada em auditoria_permissoes.');
    console.log('O usuário precisa sair e entrar de novo para o novo claim valer.');
  } else {
    console.log('SIMULAÇÃO: nada foi gravado. Repita com --confirmar --operador "<seu nome>" para aplicar.');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principal().catch(erro => {
    console.error(`Erro: ${erro.message}`);
    process.exitCode = 1;
  });
}
