// =========================================================
// Separa o Preview da Vercel para o Firebase de HOMOLOGAÇÃO.
//
// Hoje as variáveis do projeto "fretogo" valem ao mesmo tempo para Preview e
// Production, com os valores de produção. Este script:
//   1. tira o "preview" de toda variável que vale para os dois (o valor de
//      produção continua igual e continua em Production);
//   2. cria, só em Preview, a configuração web do projeto de homologação.
// Segredos de servidor (FIREBASE_ADMIN_CREDENTIAL da homologação, token de
// TESTE do Mercado Pago) não passam por aqui: o responsável cadastra no painel,
// marcando só Preview.
//
// Simula por padrão. Para aplicar: --aplicar (e as variáveis HML_* definidas).
// Nunca imprime valores: só nomes e ambientes.
//
// Uso (o token vai no cabeçalho Authorization; nesta sessão o proxy injeta):
//   VERCEL_TOKEN=... node scripts/vercel-homologacao.mjs
//   HML_VITE_FB_API_KEY=... HML_VITE_FB_APP_ID=... HML_VITE_FB_STORAGE_BUCKET=... \
//   HML_VITE_FIREBASE_VAPID_KEY=... node scripts/vercel-homologacao.mjs --aplicar
// =========================================================

const API = 'https://api.vercel.com';
const PROJETO_VERCEL = process.env.VERCEL_PROJETO || 'fretogo';
const PROJETO_FIREBASE = 'fretogo-homologacao';
const NUMERO_PROJETO = '1019790136177';
const PRODUCAO = 'fretemax-4b257';
const APLICAR = process.argv.includes('--aplicar');
const TOKEN = process.env.VERCEL_TOKEN || 'injetado-pelo-proxy';

/** Configuração web do projeto de homologação (identificadores públicos, vão no build do navegador). */
export function configuracaoPreview(env) {
  const v = {
    VITE_FB_API_KEY: env.HML_VITE_FB_API_KEY,
    VITE_FB_AUTH_DOMAIN: `${PROJETO_FIREBASE}.firebaseapp.com`,
    VITE_FB_PROJECT_ID: PROJETO_FIREBASE,
    VITE_FIREBASE_PROJECT_ID: PROJETO_FIREBASE,
    VITE_FB_STORAGE_BUCKET: env.HML_VITE_FB_STORAGE_BUCKET,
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

/** Variáveis que hoje valem para Preview e Production ao mesmo tempo. */
export function compartilhadas(envs) {
  return envs.filter(e => (e.target || []).includes('preview') && (e.target || []).includes('production') && !e.gitBranch);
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
  const juntas = compartilhadas(envs);
  const { valores, problemas } = configuracaoPreview(process.env);
  const soPreview = envs.filter(e => (e.target || []).length === 1 && e.target[0] === 'preview' && !e.gitBranch).map(e => e.key);

  console.log(`\n1. Tirar "preview" (continuam em Production, com o mesmo valor): ${juntas.length}`);
  for (const e of juntas) console.log(`   - ${e.key}`);
  console.log(`\n2. Criar só em Preview (homologação): ${Object.keys(valores).length}`);
  for (const k of Object.keys(valores)) console.log(`   - ${k}${soPreview.includes(k) ? ' (já existe só em Preview: será substituída)' : ''}`);
  console.log('\n3. No painel, pelo responsável, só em Preview: FIREBASE_ADMIN_CREDENTIAL (homologação), MERCADO_PAGO_ACCESS_TOKEN (TESTE).');

  if (problemas.length) {
    console.log('\nFaltam valores para criar o Preview:');
    for (const p of problemas) console.log(`   - ${p}`);
  }
  if (!APLICAR) { console.log('\nSimulação: nada foi alterado. Use --aplicar para executar.'); return; }
  if (problemas.length) { console.log('\nRecusado: corrija os valores acima antes de aplicar.'); process.exitCode = 1; return; }

  for (const e of juntas) {
    await chamar('PATCH', `/v9/projects/${projeto.id}/env/${e.id}`, { target: (e.target || []).filter(t => t !== 'preview') });
    console.log(`   ok: ${e.key} agora só em ${(e.target || []).filter(t => t !== 'preview').join(', ')}`);
  }
  for (const [key, value] of Object.entries(valores)) {
    await chamar('POST', `/v10/projects/${projeto.id}/env?upsert=true`, { key, value, type: 'encrypted', target: ['preview'] });
    console.log(`   ok: ${key} criada só em Preview`);
  }

  // Conferência: nenhuma variável de produção perdeu o ambiente Production.
  const depois = (await chamar('GET', `/v10/projects/${projeto.id}/env`)).envs;
  const perdeu = juntas.filter(e => !depois.some(d => d.id === e.id && (d.target || []).includes('production')));
  if (perdeu.length) { console.log(`ERRO: perderam Production: ${perdeu.map(e => e.key).join(', ')}`); process.exitCode = 1; return; }
  console.log('\nConferido: as variáveis de Production continuam lá, com o mesmo valor. Abra um preview novo para usar a homologação.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  principal().catch(e => { console.error(`Falhou: ${e.message}`); process.exitCode = 1; });
}
