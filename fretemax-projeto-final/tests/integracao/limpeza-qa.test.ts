// =========================================================
// ADMIN-1: limpeza dos fretes de teste (functions/modulos/limpeza-qa.js)
// contra o emulador. O antigo "Zerar QA" apagava, pelo navegador, todo frete
// sem transactionId, inclusive fretes reais ainda não pagos.
// Executar: npm run test:integracao. Projeto demo-fretogo.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const PROJECT_ID = 'demo-fretogo';
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.APP_SECRET = process.env.APP_SECRET || 'segredo-ficticio-apenas-para-teste';
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: PROJECT_ID, storageBucket: `${PROJECT_ID}.appspot.com` });

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));
let fns: any;
let admin: any;
let db: any;

const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token: { email: `${uid}@exemplo.test`, ...token } } });
const TORRE = ctx('torre', { admin: true });

async function erroDe(promessa: Promise<unknown>) {
  try { await promessa; } catch (e: any) { return e; }
  throw new Error('esperava erro');
}

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulador não encontrado. Use: npm run test:integracao');
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  const fretes: Record<string, Record<string, unknown>> = {
    // Reais: nunca saem.
    real_nao_pago: { status: 'aguardando_pagamento', clienteId: 'c1' },
    real_pago: { status: 'disponivel', transactionId: '123456789', pagamentoStatus: 'aprovado' },
    real_isqa_falso: { status: 'aguardando_pagamento', isQA: false },
    // Teste: saem.
    qa_nao_pago: { status: 'aguardando_pagamento', isQA: true },
    qa_simulado: { status: 'disponivel', isQA: true, transactionId: 'QA_BYPASS_abc', pagamentoId: 'QA_BYPASS_abc' },
    qa_antigo: { status: 'entregue', isQAFreight: true },
    // Marcado como teste, mas com pagamento real: fica para análise.
    qa_com_pagamento_real: { status: 'disponivel', isQA: true, transactionId: '987654321' },
  };
  for (const [id, dados] of Object.entries(fretes)) await db.doc(`fretes/${id}`).set(dados);
  await db.doc('fretes/qa_nao_pago/chat/m1').set({ texto: 'oi' });
  await db.doc('fretes/qa_nao_pago/secrets/pins').set({ pinColeta: 'x' });
});

const existe = async (id: string) => (await db.doc(`fretes/${id}`).get()).exists;

describe('limparFretesQA', () => {
  it('sem confirmar só simula: conta o que sairia, mostra o que fica e não apaga nada', async () => {
    const r = await fns.limparFretesQA.run({}, TORRE);
    expect(r).toMatchObject({ simulacao: true, apagaveis: 3 });
    expect(r.preservados.map((p: any) => p.id)).toEqual(['qa_com_pagamento_real']);
    for (const id of ['qa_nao_pago', 'qa_simulado', 'qa_antigo', 'real_nao_pago']) expect(await existe(id)).toBe(true);
  });

  it('com ZERAR apaga só os de teste sem pagamento real, com chat e PINs; os reais ficam; registra auditoria', async () => {
    const r = await fns.limparFretesQA.run({ confirmar: 'ZERAR' }, TORRE);
    expect(r).toMatchObject({ simulacao: false, apagados: 3 });
    for (const id of ['qa_nao_pago', 'qa_simulado', 'qa_antigo']) expect(await existe(id)).toBe(false);
    for (const id of ['real_nao_pago', 'real_pago', 'real_isqa_falso', 'qa_com_pagamento_real']) expect(await existe(id)).toBe(true);
    expect((await db.doc('fretes/qa_nao_pago/chat/m1').get()).exists).toBe(false);
    expect((await db.doc('fretes/qa_nao_pago/secrets/pins').get()).exists).toBe(false);
    const aud = await db.collection('auditoria_torre').get();
    expect(aud.size).toBe(1);
    expect(aud.docs[0].data()).toMatchObject({ acao: 'limpar_fretes_qa', por: 'torre', preservados: ['qa_com_pagamento_real'] });
    expect([...aud.docs[0].data().apagados].sort()).toEqual(['qa_antigo', 'qa_nao_pago', 'qa_simulado']);
  });

  it('repetir não apaga mais nada', async () => {
    await fns.limparFretesQA.run({ confirmar: 'ZERAR' }, TORRE);
    const r = await fns.limparFretesQA.run({ confirmar: 'ZERAR' }, TORRE);
    expect(r.apagados).toBe(0);
    expect(await existe('real_nao_pago')).toBe(true);
  });

  it('QA, pessoa comum e sem login são recusados; palavra errada é recusada', async () => {
    expect((await erroDe(fns.limparFretesQA.run({ confirmar: 'ZERAR' }, ctx('qa', { isQA: true })))).code).toBe('permission-denied');
    expect((await erroDe(fns.limparFretesQA.run({}, ctx('pessoa')))).code).toBe('permission-denied');
    expect((await erroDe(fns.limparFretesQA.run({}, {} as any))).code).toBe('unauthenticated');
    expect((await erroDe(fns.limparFretesQA.run({ confirmar: 'sim' }, TORRE))).code).toBe('invalid-argument');
    expect(await existe('qa_nao_pago')).toBe(true);
  });
});
