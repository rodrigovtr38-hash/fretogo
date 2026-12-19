// =========================================================
// Testes das regras do Firestore (firestore.rules) no EMULADOR LOCAL.
// Projeto "demo-fretogo": o emulador nunca acessa um projeto real.
//
// Executar: npm run test:rules
//
// Dois grupos:
// 1) PROTEÇÕES ATUAIS: comportamento correto que deve ser preservado.
// 2) VULNERABILIDADES CONHECIDAS (it.fails): documentam falhas confirmadas
//    na auditoria. Hoje a regra permite o acesso, por isso o teste "falha
//    como esperado". Quando a correção da etapa 0.2 entrar, o vitest vai
//    acusar que o teste passou a passar: nesse momento troque `it.fails`
//    por `it`. Nunca apague estes testes.
// =========================================================

import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import path from 'path';
import { doc, getDoc, setDoc, updateDoc, addDoc, collection, deleteDoc } from 'firebase/firestore';

const PROJECT_ID = 'demo-fretogo';

const CLIENTE = 'cliente_a';
const OUTRO_CLIENTE = 'cliente_b';
const MOTORISTA = 'motorista_a';
const OUTRO_MOTORISTA = 'motorista_b';

let env: RulesTestEnvironment;

const db = (uid?: string) =>
  uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const adm = ctx.firestore();
    // Frete em andamento, com motorista atribuído.
    await setDoc(doc(adm, 'fretes/frete_ativo'), {
      clienteId: CLIENTE,
      motoristaId: MOTORISTA,
      status: 'em_transporte',
      pagamentoStatus: 'aprovado',
      valorTotal: 500,
    });
    // Frete pago e disponível no feed, ainda sem motorista.
    await setDoc(doc(adm, 'fretes/frete_disponivel'), {
      clienteId: CLIENTE,
      status: 'disponivel',
      pagamentoStatus: 'aprovado',
      valorTotal: 300,
      telefoneCliente: '+55 00 00000-0000',
    });
    // Frete aguardando pagamento.
    await setDoc(doc(adm, 'fretes/frete_pendente'), {
      clienteId: CLIENTE,
      status: 'aguardando_pagamento',
      pagamentoStatus: 'pendente',
    });
    await setDoc(doc(adm, 'fretes/frete_ativo/secrets/pins'), { pinEntrega: '1234' });
    await setDoc(doc(adm, 'motoristas_cadastros', MOTORISTA), {
      nome: 'Motorista Teste',
      status: 'pendente',
      aprovado: false,
    });
    await setDoc(doc(adm, 'motoristas_online', MOTORISTA), { lat: -23.5, lng: -46.6 });
  });
});

// ---------------------------------------------------------
// 1) PROTEÇÕES ATUAIS
// ---------------------------------------------------------
describe('fretes: proteções atuais', () => {
  it('visitante sem login não lê frete', async () => {
    await assertFails(getDoc(doc(db(), 'fretes/frete_ativo')));
  });

  it('cliente lê o próprio frete', async () => {
    await assertSucceeds(getDoc(doc(db(CLIENTE), 'fretes/frete_ativo')));
  });

  it('motorista atribuído lê o frete', async () => {
    await assertSucceeds(getDoc(doc(db(MOTORISTA), 'fretes/frete_ativo')));
  });

  it('terceiro não lê frete em andamento de outro cliente', async () => {
    await assertFails(getDoc(doc(db(OUTRO_CLIENTE), 'fretes/frete_ativo')));
  });

  it('terceiro não lê frete aguardando pagamento', async () => {
    await assertFails(getDoc(doc(db(OUTRO_MOTORISTA), 'fretes/frete_pendente')));
  });

  it('ninguém cria frete direto pelo app (só via Cloud Function)', async () => {
    await assertFails(setDoc(doc(db(CLIENTE), 'fretes/novo'), { clienteId: CLIENTE, status: 'disponivel' }));
  });

  it('cliente não altera status nem valor do próprio frete', async () => {
    await assertFails(updateDoc(doc(db(CLIENTE), 'fretes/frete_ativo'), { status: 'entregue' }));
    await assertFails(updateDoc(doc(db(CLIENTE), 'fretes/frete_ativo'), { valorTotal: 1 }));
  });

  it('motorista atribuído atualiza só telemetria', async () => {
    await assertSucceeds(
      updateDoc(doc(db(MOTORISTA), 'fretes/frete_ativo'), { motoristaLat: -23.1, motoristaLng: -46.2 }),
    );
  });

  it('motorista atribuído não altera status', async () => {
    await assertFails(updateDoc(doc(db(MOTORISTA), 'fretes/frete_ativo'), { status: 'entregue' }));
  });

  it('outro motorista não grava telemetria em frete alheio', async () => {
    await assertFails(updateDoc(doc(db(OUTRO_MOTORISTA), 'fretes/frete_ativo'), { motoristaLat: 0 }));
  });

  it('cliente e motorista não apagam frete', async () => {
    await assertFails(deleteDoc(doc(db(CLIENTE), 'fretes/frete_ativo')));
    await assertFails(deleteDoc(doc(db(MOTORISTA), 'fretes/frete_ativo')));
  });
});

describe('fretes/secrets: PINs', () => {
  it('motorista não lê os PINs', async () => {
    await assertFails(getDoc(doc(db(MOTORISTA), 'fretes/frete_ativo/secrets/pins')));
  });

  it('cliente dono lê os PINs', async () => {
    await assertSucceeds(getDoc(doc(db(CLIENTE), 'fretes/frete_ativo/secrets/pins')));
  });

  it('ninguém grava PINs pelo app', async () => {
    await assertFails(setDoc(doc(db(CLIENTE), 'fretes/frete_ativo/secrets/pins'), { pinEntrega: '0000' }));
  });
});

describe('fretes/chat: participantes', () => {
  it('participante envia mensagem', async () => {
    await assertSucceeds(
      addDoc(collection(db(CLIENTE), 'fretes/frete_ativo/chat'), { texto: 'olá', nome: 'Cliente', tipoUsuario: 'cliente' }),
    );
  });

  it('não participante não lê nem envia mensagem', async () => {
    await assertFails(getDoc(doc(db(OUTRO_CLIENTE), 'fretes/frete_ativo/chat/qualquer')));
    await assertFails(addDoc(collection(db(OUTRO_CLIENTE), 'fretes/frete_ativo/chat'), { texto: 'x' }));
  });
});

describe('motoristas_cadastros: proteções atuais', () => {
  it('motorista lê o próprio cadastro', async () => {
    await assertSucceeds(getDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA)));
  });

  it('outro usuário não lê cadastro alheio', async () => {
    await assertFails(getDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', MOTORISTA)));
  });

  it('motorista não se autoaprova por atualização', async () => {
    await assertFails(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { status: 'aprovado' }));
    await assertFails(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { aprovado: true }));
  });

  it('motorista atualiza campos livres do próprio cadastro', async () => {
    await assertSucceeds(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { nome: 'Novo Nome' }));
  });

  it('ninguém apaga cadastro', async () => {
    await assertFails(deleteDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA)));
  });
});

describe('catch-all', () => {
  it('coleção não mapeada é negada', async () => {
    await assertFails(getDoc(doc(db(CLIENTE), 'qualquer_colecao/x')));
    await assertFails(setDoc(doc(db(CLIENTE), 'qualquer_colecao/x'), { a: 1 }));
  });
});

// ---------------------------------------------------------
// 2) VULNERABILIDADES CONHECIDAS — corrigir na etapa 0.2
// ---------------------------------------------------------
describe('VULNERABILIDADES CONHECIDAS (corrigir na etapa 0.2)', () => {
  it.fails('F1: motorista NÃO deveria criar o próprio cadastro já aprovado', async () => {
    await assertFails(
      setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), {
        nome: 'Fraude',
        status: 'aprovado',
        aprovado: true,
        score: 1000,
      }),
    );
  });

  it.fails('F4: participante NÃO deveria enviar mensagem se passando pela outra parte', async () => {
    await assertFails(
      addDoc(collection(db(MOTORISTA), 'fretes/frete_ativo/chat'), {
        texto: 'Pode liberar o PIN',
        nome: 'Suporte FRETOGO',
        tipoUsuario: 'admin',
      }),
    );
  });

  it.fails('F5: usuário não participante NÃO deveria ler dados pessoais de frete disponível', async () => {
    await assertFails(getDoc(doc(db(OUTRO_MOTORISTA), 'fretes/frete_disponivel')));
  });

  it.fails('F5: localização de motoristas online NÃO deveria ser lida por qualquer usuário logado', async () => {
    await assertFails(getDoc(doc(db(OUTRO_CLIENTE), 'motoristas_online', MOTORISTA)));
  });
});
