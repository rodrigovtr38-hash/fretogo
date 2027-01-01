// =========================================================
// Liga o Preview da branch de homologação ao Firebase de HOMOLOGAÇÃO, sem
// alterar nenhuma variável que já existe (Production fica intacta).
//
// Hoje as variáveis do projeto "fretogo" valem ao mesmo tempo para Preview e
// Production, com valores de produção, e são do tipo "sensível" (o valor não
// pode ser lido de volta). Mudar o ambiente delas pela API não tem garantia de
// preservar o valor de Production. Por isso este script NÃO mexe nelas: cria
// variáveis de Preview presas à branch BRANCH_HOMOLOGACAO, que a Vercel usa no
// lugar das gerais de mesmo nome naquela branch.
//   1. Configuração web da homologação (8 identificadores públicos).
//   2. Para todo outro segredo que o Preview herda de produção, um valor de
//      BLOQUEIO: a api/ falha fechada (credencial inválida, token recusado) em
//      vez de usar produção. FIREBASE_ADMIN_CREDENTIAL e
//      MERCADO_PAGO_ACCESS_TOKEN da homologação/teste o responsável troca
//      depois no painel (Preview, branch claude/homologacao).
// Conferência final: toda variável geral de Preview tem a sua versão da branch,
// e nenhuma variável existente mudou (id, ambientes e data de atualização).
//
// Simula por padrão. Para aplicar: --aplicar (e as variáveis HML_* definidas).
// Nunca imprime valores: só nomes e ambientes.
//
// Uso (o token vai no cabeçalho Authorization; nesta sessão o proxy injeta):
//   NODE_USE_ENV_PROXY=1 node scripts/vercel-homologacao.mjs
//   HML_VITE_FB_API_KEY=... HML_VITE_FB_APP_ID=... HML_VITE_FB_STORAGE_BUCKET=... \
//   HML_VITE_FIREBASE_VAPID_KEY=... NODE_USE_ENV_PROXY=1 node scripts/vercel-homologacao.mjs --aplicar
// =========================================================

const API = 'https://api.vercel.com';
const PROJETO_VERCEL = process.env.VERCEL_PROJETO || 'fretogo';
const PROJETO_FIREBASE = 'fretogo-homologacao';
const NUMERO_PROJETO = '1019790136177';
const PRODUCAO = 'fretemax-4b257';
const APLICAR = process.argv.includes('--aplicar');
// Só os bloqueios (sem a configuração web): a branch para de herdar segredos de produção.
const SO_BLOQUEIO = process.argv.includes('--so-bloqueio');
const SO_MAPS = process.argv.includes('--so-maps');
export const BRANCH_HOMOLOGACAO = 'claude/homologacao';
export const BLOQUEIO = 'BLOQUEADO-ATE-CADASTRO-DA-HOMOLOGACAO';
const TOKEN = process.env.VERCEL_TOKEN || 'injetado-pelo-proxy';

/** Configuração web do projeto de homologação (identificadores públicos, vão no build do navegador). */
export function configuracaoPreview(env) {
  const v = {
    VITE_FB_API_KEY: env.HML_VITE_FB_API_KEY,
    VITE_FB_AUTH_DOMAIN: `${PROJETO_FIREBASE}.firebaseapp.com`,
    VITE_FB_PROJECT_ID: PROJETO_FIREBASE,
    VITE_FIREBASE_PROJECT_ID: PROJETO_FIREBASE,
    // Informado pelo responsável em 31/12/2026; pode ser trocado por HML_VITE_FB_STORAGE_BUCKET.
    VITE_FB_STORAGE_BUCKET: env.HML_VITE_FB_STORAGE_BUCKET || `${PROJETO_FIREBASE}.firebasestorage.app`,
    VITE_FB_MESSAGING_SENDER_ID: NUMERO_PROJETO,
    VITE_FB_APP_ID: env.HML_VITE_FB_APP_ID,
    VITE_FIREBASE_VAPID_KEY: env.HML_VITE_FIREBASE_VAPID_KEY,
  };
  const problemas = [];
  if (!/^AIza[0-9A-Za-z_-]{35}$/.test(v.VITE_FB_API_KEY || '')) problemas.push('HML_VITE_FB_API_KEY ausente ou fora do formato (AIza...).');
  if (!new RegExp(`^1:${NUMERO_PROJETO}:web:[0-9a-f]+$`).test(v.VITE_FB_APP_ID || '')) problemas.push(`HML_VITE_FB_APP_ID ausente ou não é do projeto ${NUMERO_PROJETO}.`);
  if (!new RegExp(`^${PROJETO_FIREBASE}\\.(firebasestorage\\.app|appspot\\.com)$`).test(v.VITE_FB_STORAGE_BUCKET || '')) problemas.push('HML_VITE_FB_STORAGE_BUCKET ausente ou não é do projeto de homologação.');
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(v.VITE_FIREBASE_VAPID_KEY || '')) problemas.push('HML_VITE_FIREBASE_VAPID_KEY ausente ou fora do formato.');
  if (Object.values(v).some(x => typeof x === 'string' && x.includes(PRODUCAO))) problemas.push('Algum valor aponta para o projeto de produção.');
  return { valores: v, problemas };
}

/**
 * Chave do Maps do navegador, da homologação (opcional, modo --so-maps). Em
 * produção ela é VITE_GOOGLE_MAPS_KEY só de Production; o preview da branch
 * não recebe nada sem este passo. Deve ser restrita no Google ao domínio do preview.
 */
export function configuracaoMaps(env) {
  const chave = env.HML_VITE_GOOGLE_MAPS_KEY;
  const problemas = /^AIza[0-9A-Za-z_-]{35}$/.test(chave || '') ? [] : ['HML_VITE_GOOGLE_MAPS_KEY ausente ou fora do formato (AIza...).'];
  // VITE_MAPS_NOVO liga o caminho atual do navegador (Places New, sem DirectionsService),
  // porque o projeto de homologação não tem as APIs legadas. Produção não recebe.
  return { valores: { VITE_GOOGLE_MAPS_KEY: chave, VITE_MAPS_NOVO: 'true' }, problemas };
}

/** Variáveis gerais de Preview (sem branch): a branch de homologação as herda se não tiver a sua. */
export function geraisDePreview(envs) {
  return envs.filter(e => (e.target || []).includes('preview') && !e.gitBranch);
}

/**
 * O que criar na branch de homologação: a configuração web e, para cada outra
 * variável geral de Preview, o valor de bloqueio. Pula o que a branch já tem.
 */
export function planoDaBranch(envs, valores, branch = BRANCH_HOMOLOGACAO) {
  const daBranch = new Set(envs.filter(e => e.gitBranch === branch).map(e => e.key));
  const criar = [];
  for (const [key, value] of Object.entries(valores)) if (!daBranch.has(key)) criar.push({ key, value, origem: 'config' });
  for (const e of geraisDePreview(envs)) {
    if (e.key in valores || daBranch.has(e.key) || criar.some(c => c.key === e.key)) continue;
    criar.push({ key: e.key, value: BLOQUEIO, origem: 'bloqueio' });
  }
  const jaTem = [...daBranch];
  return { criar, jaTem };
}

/** Conferência: nada que existia mudou, e toda variável geral de Preview está coberta na branch. */
export function conferir(antes, depois, branch = BRANCH_HOMOLOGACAO, chaves = null) {
  const erros = [];
  for (const a of antes) {
    const d = depois.find(x => x.id === a.id);
    if (!d) { erros.push(`${a.key} sumiu`); continue; }
    if ((d.target || []).slice().sort().join() !== (a.target || []).slice().sort().join() || (d.updatedAt && a.updatedAt && d.updatedAt !== a.updatedAt)) erros.push(`${a.key} foi alterada`);
  }
  const daBranch = new Set(depois.filter(e => e.gitBranch === branch).map(e => e.key));
  for (const e of geraisDePreview(depois)) if ((!chaves || chaves.includes(e.key)) && !daBranch.has(e.key)) erros.push(`${e.key} sem versão na branch`);
  return erros;
}

async function chamar(metodo, caminho, corpo) {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  let json = {};
  try { json = texto ? JSON.parse(texto) : {}; } catch { /* resposta sem JSON */ }
  if (!r.ok) throw new Error(`${metodo} ${caminho.replace(/\?.*/, '')}: HTTP ${r.status} ${json?.error?.code || ''}`);
  return json;
}

async function principal() {
  const projeto = await chamar('GET', `/v9/projects/${encodeURIComponent(PROJETO_VERCEL)}`);
  console.log(`Projeto Vercel: ${projeto.name} (raiz ${projeto.rootDirectory}, produção na branch ${projeto.link?.productionBranch})`);
  const { envs } = await chamar('GET', `/v10/projects/${projeto.id}/env`);
  const { valores, problemas } = SO_MAPS ? configuracaoMaps(process.env) : configuracaoPreview(process.env);
  const plano = planoDaBranch(envs, valores);
  const criar = SO_BLOQUEIO ? plano.criar.filter(c => c.origem === 'bloqueio') : SO_MAPS ? plano.criar.filter(c => c.origem === 'config') : plano.criar;
  const { jaTem } = plano;
  if (SO_BLOQUEIO) console.log('\nModo só bloqueio: a configuração web entra depois, com os valores do console.');

  console.log(`\nVariáveis existentes: ${envs.length}. Nenhuma será alterada.`);
  console.log(`\nCriar só em Preview, branch ${BRANCH_HOMOLOGACAO}: ${criar.length}`);
  for (const c of criar) console.log(`   - ${c.key} (${c.origem === 'config' ? 'configuração da homologação' : 'bloqueio: não herda o valor de produção'})`);
  if (jaTem.length) console.log(`\nA branch já tem (não muda): ${jaTem.join(', ')}`);
  console.log(`\nDepois, no painel (Preview, branch ${BRANCH_HOMOLOGACAO}), o responsável troca o bloqueio de FIREBASE_ADMIN_CREDENTIAL (homologação) e MERCADO_PAGO_ACCESS_TOKEN (TESTE).`);

  if (problemas.length) {
    console.log('\nFaltam valores da configuração web:');
    for (const p of problemas) console.log(`   - ${p}`);
  }
  if (!APLICAR) { console.log('\nSimulação: nada foi alterado. Use --aplicar para executar.'); return; }
  if (problemas.length && !SO_BLOQUEIO) { console.log('\nRecusado: corrija os valores acima antes de aplicar.'); process.exitCode = 1; return; }

  for (const c of criar) {
    await chamar('POST', `/v10/projects/${projeto.id}/env`, { key: c.key, value: c.value, type: 'encrypted', target: ['preview'], gitBranch: BRANCH_HOMOLOGACAO });
    console.log(`   ok: ${c.key}`);
  }
  const depois = (await chamar('GET', `/v10/projects/${projeto.id}/env`)).envs;
  const erros = conferir(envs, depois, BRANCH_HOMOLOGACAO, SO_BLOQUEIO || SO_MAPS ? criar.map(c => c.key) : null);
  if (erros.length) { console.log(`ERRO na conferência: ${erros.join('; ')}`); process.exitCode = 1; return; }
  console.log('\nConferido: nenhuma variável existente mudou e a branch não herda segredo de produção. Abra um preview novo da branch.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  principal().catch(e => { console.error(`Falhou: ${e.message}`); process.exitCode = 1; });
}
