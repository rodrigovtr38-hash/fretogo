// =========================================================
// Etapa 0.4: scripts/permissoes-admin.mjs contra o emulador de Auth.
// Executar com: npm run test:integracao
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { executar } from '../../scripts/permissoes-admin.mjs';

const PROJECT_ID = 'demo-fretogo';
process.env.GCLOUD_PROJECT = PROJECT_ID;

let auth: ReturnType<typeof getAuth>;
let db: ReturnType<typeof getFirestore>;

const opcoes = (extra: Record<string, unknown>) => ({ projeto: PROJECT_ID, uid: 'torre-teste', confirmar: false, ...extra });

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Emulador de Auth não encontrado. Use: npm run test:integracao');
  const app = getApps()[0] || initializeApp({ projectId: PROJECT_ID });
  auth = getAuth(app);
  db = getFirestore(app);
});

beforeEach(async () => {
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await auth.createUser({ uid: 'torre-teste', email: 'torre@exemplo.test' });
  await auth.setCustomUserClaims('torre-teste', { isQA: true });
});

describe('permissoes-admin', () => {
  it('consultar só lê', async () => {
    const r = await executar({ auth, db }, opcoes({ acao: 'consultar' }));
    expect(r).toMatchObject({ uid: 'torre-teste', claimsAtuais: { isQA: true }, aplicado: false });
  });

  it('sem --confirmar é só simulação: nada muda e nada é auditado', async () => {
    const r = await executar({ auth, db }, opcoes({ acao: 'conceder', papel: 'admin' }));
    expect(r).toMatchObject({ mudou: true, aplicado: false, claimsPropostos: { isQA: true, admin: true } });
    expect((await auth.getUser('torre-teste')).customClaims).toEqual({ isQA: true });
    expect((await db.collection('auditoria_permissoes').get()).size).toBe(0);
  });

  it('com --confirmar concede admin, preserva isQA e grava auditoria', async () => {
    const r = await executar({ auth, db }, opcoes({ acao: 'conceder', papel: 'admin', confirmar: true, operador: 'Teste' }));
    expect(r.aplicado).toBe(true);
    expect((await auth.getUser('torre-teste')).customClaims).toEqual({ isQA: true, admin: true });
    const registros = (await db.collection('auditoria_permissoes').get()).docs.map(d => d.data());
    expect(registros).toHaveLength(1);
    expect(registros[0]).toMatchObject({ uid: 'torre-teste', acao: 'conceder', papel: 'admin', operador: 'Teste', antes: { isQA: true } });
  });

  it('revogar remove só o papel indicado; repetir não grava de novo', async () => {
    await executar({ auth, db }, opcoes({ acao: 'revogar', papel: 'isQA', confirmar: true, operador: 'Teste' }));
    expect((await auth.getUser('torre-teste')).customClaims || {}).toEqual({});
    const r = await executar({ auth, db }, opcoes({ acao: 'revogar', papel: 'isQA', confirmar: true, operador: 'Teste' }));
    expect(r).toMatchObject({ mudou: false, aplicado: false });
    expect((await db.collection('auditoria_permissoes').get()).size).toBe(1);
  });

  it('busca por e-mail funciona e usuário inexistente gera erro', async () => {
    const r = await executar({ auth, db }, { projeto: PROJECT_ID, email: 'torre@exemplo.test', acao: 'consultar' });
    expect(r.uid).toBe('torre-teste');
    await expect(executar({ auth, db }, opcoes({ acao: 'consultar', uid: 'nao-existe' }))).rejects.toThrow();
  });
});
