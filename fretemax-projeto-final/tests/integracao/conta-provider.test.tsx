// @vitest-environment jsdom
// =========================================================
// Etapa 1.2: ContaProvider real contra os emuladores de Firestore e Auth,
// com as regras reais (firestore.rules). Executar: npm run test:integracao
//
// Só o módulo src/firebase.ts é trocado por uma versão que aponta para os
// emuladores (projeto demo-fretogo). Os dados de teste são gravados pelo
// Admin SDK, como o servidor faria.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { initializeApp as adminInit, getApps as adminApps } from 'firebase-admin/app';
import { getAuth as adminAuth } from 'firebase-admin/auth';
import { getFirestore as adminFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = 'demo-fretogo';
process.env.GCLOUD_PROJECT = PROJECT_ID;

vi.mock('../../src/firebase', async () => {
  const { initializeApp } = await import('firebase/app');
  const { getAuth, connectAuthEmulator, GoogleAuthProvider } = await import('firebase/auth');
  const { getFirestore, connectFirestoreEmulator } = await import('firebase/firestore');
  const app = initializeApp({ projectId: 'demo-fretogo', apiKey: 'chave-ficticia-emulador' }, 'teste-conta-provider');
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  const db = getFirestore(app);
  const [host, porta] = String(process.env.FIRESTORE_EMULATOR_HOST).split(':');
  connectFirestoreEmulator(db, host, Number(porta));
  return { app, auth, db, provider: new GoogleAuthProvider(), storage: null, default: app };
});

import { signInWithCustomToken, signOut } from 'firebase/auth';
import { auth } from '../../src/firebase';
import ContaProvider from '../../src/context/ContaProvider';
import { useConta } from '../../src/context/contaContexto';
import type { ResumoConta } from '../../src/lib/conta';

let ultima: ResumoConta | null = null;
function Espiao() {
  ultima = useConta().conta;
  return null;
}

const admin = () => {
  const app = adminApps()[0] || adminInit({ projectId: PROJECT_ID });
  return { auth: adminAuth(app), db: adminFirestore(app) };
};

async function entrarComo(uid: string) {
  const { auth: a } = admin();
  await a.createUser({ uid, email: `${uid}@exemplo.test` }).catch(() => undefined);
  const token = await a.createCustomToken(uid);
  await act(async () => {
    await signInWithCustomToken(auth, token);
  });
}

const esperarEstado = (estado: ResumoConta['estado']) =>
  waitFor(() => expect(ultima?.estado).toBe(estado), { timeout: 10000 });

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
});

beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  ultima = null;
});

afterEach(async () => {
  cleanup();
  await act(async () => {
    await signOut(auth);
  });
});

const montar = () => render(<ContaProvider><Espiao /></ContaProvider>);

describe('ContaProvider (emuladores + regras reais)', () => {
  it('sem login: conta anônima', async () => {
    montar();
    await esperarEstado('anonimo');
  });

  it('usuário novo sem cadastro: sem_registro', async () => {
    await entrarComo('novo_1');
    montar();
    await esperarEstado('sem_registro');
    expect(ultima?.motorista).toBeNull();
  });

  it('motorista antigo (só motoristas_cadastros): sem_registro com o cadastro atual reconhecido', async () => {
    await admin().db.doc('motoristas_cadastros/mot_antigo').set({ nome: 'João Lima', whatsapp: '11977776666', status: 'aprovado', categoria: 'truck' });
    await entrarComo('mot_antigo');
    montar();
    await esperarEstado('sem_registro');
    expect(ultima?.motorista).toEqual({ status: 'aprovado', nome: 'João Lima', telefone: '11977776666' });
  });

  it('várias atividades: motorista, prestador e empresa lidos com as regras reais', async () => {
    const { db } = admin();
    await db.doc('motoristas_cadastros/multi').set({ nome: 'Ana', status: 'aprovado' });
    await db.doc('usuarios/multi').set({
      uid: 'multi', nome: 'Ana Souza', telefone: '11988887777',
      atividades: { prestador: { habilitada: true, status: 'pendente' } },
      organizacoesIds: ['org_a', 'org_alheia'],
    });
    await db.doc('organizacoes/org_a').set({ razaoSocial: 'Empresa A', modulos: { fretes: true, servicos: true }, papeis: { contratante: true }, verificacao: { status: 'aprovada' } });
    await db.doc('organizacoes/org_a/membros/multi').set({ uid: 'multi', papel: 'gestor', status: 'ativo' });
    // Empresa listada no usuário, mas sem vínculo: as regras negam e ela não aparece.
    await db.doc('organizacoes/org_alheia').set({ razaoSocial: 'Outra empresa', modulos: { fretes: true } });

    await entrarComo('multi');
    montar();
    await esperarEstado('pronto');
    await waitFor(() => expect(ultima?.organizacoes).toHaveLength(1), { timeout: 10000 });
    expect(ultima?.usuario).toEqual({ nome: 'Ana Souza', telefone: '11988887777', prestador: { habilitada: true, status: 'pendente' } });
    expect(ultima?.motorista?.status).toBe('aprovado');
    expect(ultima?.organizacoes[0]).toMatchObject({ id: 'org_a', nome: 'Empresa A', papel: 'gestor', statusMembro: 'ativo' });
    expect(ultima?.isAdmin).toBe(false);
  });

  it('cadastro criado pelo servidor aparece sem recarregar a tela', async () => {
    await entrarComo('registra_1');
    montar();
    await esperarEstado('sem_registro');
    await admin().db.doc('usuarios/registra_1').set({ uid: 'registra_1', nome: 'Bia', telefone: '11966665555', atividades: {}, organizacoesIds: [] });
    await esperarEstado('pronto');
    expect(ultima?.usuario?.nome).toBe('Bia');
  });

  it('claim admin identifica a Torre', async () => {
    const { auth: a } = admin();
    await a.createUser({ uid: 'torre_1', email: 'torre_1@exemplo.test' });
    await a.setCustomUserClaims('torre_1', { admin: true });
    await admin().db.doc('usuarios/torre_1').set({ uid: 'torre_1', nome: 'Torre', telefone: '11955554444' });
    await entrarComo('torre_1');
    montar();
    await esperarEstado('pronto');
    await waitFor(() => expect(ultima?.isAdmin).toBe(true), { timeout: 10000 });
  });
});
