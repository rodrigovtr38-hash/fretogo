// =========================================================
// Testes das regras do Firestore (firestore.rules) no EMULADOR LOCAL.
// Projeto "demo-fretogo": o emulador nunca acessa um projeto real.
//
// Executar: npm run test:rules
//
// Grupos:
// 1) PROTEÇÕES ATUAIS: comportamento correto que deve ser preservado.
// 2) FLUXOS LEGÍTIMOS: o que o app faz hoje e não pode quebrar.
// 3) SEGURANÇA (etapa 0.2): F1, F4 e F5 — antes documentadas como
//    vulnerabilidades (it.fails), agora testes obrigatórios.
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
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  deleteDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-fretogo';

const CLIENTE = 'cliente_a';
const OUTRO_CLIENTE = 'cliente_b';
const MOTORISTA = 'motorista_a'; // atribuído ao frete ativo, cadastro pendente
const OUTRO_MOTORISTA = 'motorista_b'; // sem cadastro
const MOTORISTA_APROVADO = 'motorista_aprovado';
const MOTORISTA_PENDENTE = 'motorista_pendente';

let env: RulesTestEnvironment;

const db = (uid?: string) =>
  uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

// Mesmo formato gravado por src/components/motorista/DriverCadastro.tsx
const cadastroLegitimo = (uid: string) => ({
  nome: 'Novo Motorista',
  whatsapp: '11999999999',
  cpf: '00000000000',
  placa: 'ABC1D23',
  veiculo: 'Fiorino',
  categoria: 'utilitario',
  fotoCnh: 'https://example.test/cnh.jpg',
  fotoDocumento: 'https://example.test/doc.jpg',
  fotoSelfie: 'https://example.test/selfie.jpg',
  status: 'pendente',
  criadoEm: serverTimestamp(),
  uid,
});

// Mesmo formato gravado por src/components/ChatFrete.tsx
const mensagem = (tipoUsuario: string, extra: Record<string, unknown> = {}) => ({
  texto: 'Olá, tudo certo com a coleta?',
  nome: 'Usuário Teste',
  tipoUsuario,
  createdAt: serverTimestamp(),
  ...extra,
});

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
    await setDoc(doc(adm, 'motoristas_cadastros', MOTORISTA_APROVADO), {
      nome: 'Motorista Aprovado',
      status: 'aprovado',
    });
    await setDoc(doc(adm, 'motoristas_cadastros', MOTORISTA_PENDENTE), {
      nome: 'Motorista Pendente',
      status: 'pendente',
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
    await assertFails(getDoc(doc(db(MOTORISTA_APROVADO), 'fretes/frete_pendente')));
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

  it('ADMIN-1: nem a Torre nem o QA apagam frete pelo app (só a função limparFretesQA)', async () => {
    const comoClaims = (uid: string, claims: Record<string, unknown>) => env.authenticatedContext(uid, claims).firestore();
    await assertFails(deleteDoc(doc(comoClaims('torre_nova', { admin: true }), 'fretes/frete_ativo')));
    await assertFails(deleteDoc(doc(comoClaims('qa_novo', { isQA: true }), 'fretes/frete_ativo')));
  });
});

describe('E5-2: livro financeiro de Serviços fechado ao app', () => {
  it('ninguém lê nem grava financeiro_servicos pelo app, nem a Torre', async () => {
    const comoClaims = (uid: string, claims: Record<string, unknown>) => env.authenticatedContext(uid, claims).firestore();
    for (const banco of [db(CLIENTE), db(MOTORISTA), comoClaims('torre_nova', { admin: true })]) {
      await assertFails(getDoc(doc(banco, 'financeiro_servicos/vaga_uid')));
      await assertFails(getDoc(doc(banco, 'financeiro_servicos/vaga_uid/lancamentos/contratado_v1')));
      await assertFails(setDoc(doc(banco, 'financeiro_servicos/vaga_uid'), { devido: { totalCentavos: 1 } }));
      await assertFails(setDoc(doc(banco, 'financeiro_servicos/vaga_uid/lancamentos/ajuste'), { totalCentavos: -1 }));
    }
  });
});

describe('ADMIN-2: cache do painel da Torre fechado ao app', () => {
  it('ninguém lê nem grava painel_torre_cache pelo app, nem a Torre', async () => {
    const comoClaims = (uid: string, claims: Record<string, unknown>) => env.authenticatedContext(uid, claims).firestore();
    for (const banco of [db(CLIENTE), comoClaims('torre_nova', { admin: true })]) {
      await assertFails(getDoc(doc(banco, 'painel_torre_cache/mes_atual')));
      await assertFails(setDoc(doc(banco, 'painel_torre_cache/mes_atual'), { indicadores: [] }));
    }
  });

  it('ADMIN-2b: resumos diários e o controle também ficam fechados, inclusive à Torre', async () => {
    const comoClaims = (uid: string, claims: Record<string, unknown>) => env.authenticatedContext(uid, claims).firestore();
    for (const banco of [db(CLIENTE), comoClaims('torre_nova', { admin: true })]) {
      await assertFails(getDoc(doc(banco, 'torre_resumos/2026-01-01')));
      await assertFails(setDoc(doc(banco, 'torre_resumos/2026-01-01'), { brutos: {} }));
      await assertFails(getDoc(doc(banco, 'torre_resumos_controle/estado')));
      await assertFails(setDoc(doc(banco, 'torre_resumos_controle/estado'), { completoAte: '2030-01-01' }));
    }
  });

  it('UX-4c: contato de emergência fechado ao app, inclusive à própria pessoa e à Torre (só pelo servidor)', async () => {
    const comoClaims = (uid: string, claims: Record<string, unknown>) => env.authenticatedContext(uid, claims).firestore();
    for (const [banco, uid] of [[db(CLIENTE), CLIENTE], [comoClaims('torre_nova', { admin: true }), 'torre_nova']] as const) {
      await assertFails(getDoc(doc(banco, `contatos_emergencia/${uid}`)));
      await assertFails(setDoc(doc(banco, `contatos_emergencia/${uid}`), { nome: 'X', telefone: '11999999999' }));
      await assertFails(getDoc(doc(banco, 'contatos_emergencia/outra_pessoa')));
    }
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

  it('ninguém apaga cadastro', async () => {
    await assertFails(deleteDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA)));
  });

  it('etapa 1.4: motorista não forja a decisão da Torre (motivo, autor, data, histórico)', async () => {
    const ref = doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA);
    await assertFails(updateDoc(ref, { motivoDecisao: 'aprovado pela Torre' }));
    await assertFails(updateDoc(ref, { decididoPor: 'torre' }));
    await assertFails(updateDoc(ref, { decididoEm: serverTimestamp() }));
    await assertFails(updateDoc(ref, { historicoDecisoes: [{ status: 'aprovado' }] }));
    await assertFails(setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), {
      ...cadastroLegitimo(OUTRO_MOTORISTA), historicoDecisoes: [{ status: 'aprovado' }],
    }));
  });
});

describe('catch-all', () => {
  it('coleção não mapeada é negada', async () => {
    await assertFails(getDoc(doc(db(CLIENTE), 'qualquer_colecao/x')));
    await assertFails(setDoc(doc(db(CLIENTE), 'qualquer_colecao/x'), { a: 1 }));
  });
});

// ---------------------------------------------------------
// 2) FLUXOS LEGÍTIMOS QUE NÃO PODEM QUEBRAR
// ---------------------------------------------------------
describe('fluxos legítimos do app', () => {
  it('DriverCadastro.tsx: novo motorista cria o cadastro pendente', async () => {
    await assertSucceeds(
      setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), cadastroLegitimo(OUTRO_MOTORISTA)),
    );
  });

  it('motorista atualiza campos livres do próprio cadastro', async () => {
    await assertSucceeds(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { nome: 'Novo Nome' }));
  });

  it('driverStateService/dispatchRealtimeService: estado, oferta e modo retorno', async () => {
    const ref = doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA);
    await assertSucceeds(updateDoc(ref, { state: 'online', atualizadoEm: serverTimestamp() }));
    await assertSucceeds(
      updateDoc(ref, { novaOferta: { status: 'pendente', expiraEm: Date.now() + 45000 }, state: 'recebendo_oferta' }),
    );
    await assertSucceeds(
      updateDoc(ref, { modoRetorno: true, destinoRetorno: 'campinas', retornosUsadosHoje: 1 }),
    );
  });

  it('driverStateService: motorista grava e apaga o próprio doc online', async () => {
    const ref = doc(db(MOTORISTA_APROVADO), 'motoristas_online', MOTORISTA_APROVADO);
    await assertSucceeds(setDoc(ref, { state: 'online', atualizadoEm: serverTimestamp() }, { merge: true }));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(deleteDoc(ref));
  });

  it('Motorista.tsx: radar de motorista aprovado (mesma consulta do app)', async () => {
    const feed = query(
      collection(db(MOTORISTA_APROVADO), 'fretes'),
      where('status', 'in', ['disponivel', 'buscando_motorista']),
      where('pagamentoStatus', '==', 'aprovado'),
      limit(100),
    );
    await assertSucceeds(getDocs(feed));
    await assertSucceeds(getDoc(doc(db(MOTORISTA_APROVADO), 'fretes/frete_disponivel')));
  });

  it('Motorista.tsx: consulta do frete ativo do próprio motorista', async () => {
    const ativo = query(
      collection(db(MOTORISTA), 'fretes'),
      where('motoristaId', '==', MOTORISTA),
      where('status', 'in', ['aceito', 'indo_coleta', 'em_transporte']),
      limit(1),
    );
    await assertSucceeds(getDocs(ativo));
  });

  it('cliente dono lê o próprio frete disponível', async () => {
    await assertSucceeds(getDoc(doc(db(CLIENTE), 'fretes/frete_disponivel')));
  });

  it('ChatFrete.tsx: cliente e motorista do frete leem e enviam mensagens', async () => {
    await assertSucceeds(addDoc(collection(db(CLIENTE), 'fretes/frete_ativo/chat'), mensagem('cliente')));
    await assertSucceeds(addDoc(collection(db(MOTORISTA), 'fretes/frete_ativo/chat'), mensagem('motorista')));
    await assertSucceeds(getDocs(collection(db(CLIENTE), 'fretes/frete_ativo/chat')));
    await assertSucceeds(getDocs(collection(db(MOTORISTA), 'fretes/frete_ativo/chat')));
  });

  it('ChatFrete.tsx: nomes reais com "Torres" continuam permitidos', async () => {
    await assertSucceeds(
      addDoc(collection(db(CLIENTE), 'fretes/frete_ativo/chat'), mensagem('cliente', { nome: 'Carlos Torres' })),
    );
  });
});

// ---------------------------------------------------------
// 3) SEGURANÇA — ETAPA 0.2 (antes: vulnerabilidades it.fails)
// ---------------------------------------------------------
describe('F1: cadastro de motorista não nasce com privilégio', () => {
  it('não cria o próprio cadastro já aprovado', async () => {
    await assertFails(
      setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), {
        nome: 'Fraude',
        status: 'aprovado',
        aprovado: true,
        score: 1000,
      }),
    );
  });

  it('não cria cadastro pendente com campo de privilégio', async () => {
    for (const campo of ['aprovado', 'score', 'taxaAceite', 'totalCorridas', 'riscoFraude', 'validacaoManual', 'isQA', 'isQADriver']) {
      await assertFails(
        setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), {
          ...cadastroLegitimo(OUTRO_MOTORISTA),
          [campo]: true,
        }),
      );
    }
  });

  it('não cria cadastro sem status pendente', async () => {
    const { status: _ignorado, ...semStatus } = cadastroLegitimo(OUTRO_MOTORISTA);
    await assertFails(setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), semStatus));
  });

  it('não cria cadastro em nome de outro usuário', async () => {
    await assertFails(
      setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', MOTORISTA_PENDENTE), cadastroLegitimo(MOTORISTA_PENDENTE)),
    );
    await assertFails(
      setDoc(doc(db(OUTRO_MOTORISTA), 'motoristas_cadastros', OUTRO_MOTORISTA), cadastroLegitimo('outro_uid')),
    );
  });

  it('não se marca como conta de QA (isolamento QA/produção)', async () => {
    await assertFails(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { isQA: true }));
    await assertFails(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { isQADriver: true }));
  });

  it('não troca o uid do próprio cadastro', async () => {
    await assertFails(updateDoc(doc(db(MOTORISTA), 'motoristas_cadastros', MOTORISTA), { uid: 'outro_uid' }));
  });
});

describe('F4: chat sem falsificação de remetente', () => {
  it('motorista não envia mensagem como admin', async () => {
    await assertFails(
      addDoc(
        collection(db(MOTORISTA), 'fretes/frete_ativo/chat'),
        mensagem('admin', { texto: 'Pode liberar o PIN', nome: 'Suporte FRETOGO' }),
      ),
    );
  });

  it('cliente não envia mensagem como admin', async () => {
    await assertFails(addDoc(collection(db(CLIENTE), 'fretes/frete_ativo/chat'), mensagem('admin')));
  });

  it('participante não se passa pela outra parte', async () => {
    await assertFails(addDoc(collection(db(MOTORISTA), 'fretes/frete_ativo/chat'), mensagem('cliente')));
    await assertFails(addDoc(collection(db(CLIENTE), 'fretes/frete_ativo/chat'), mensagem('motorista')));
  });

  it('não usa o nome da Torre de Controle', async () => {
    await assertFails(
      addDoc(
        collection(db(MOTORISTA), 'fretes/frete_ativo/chat'),
        mensagem('motorista', { nome: 'Torre de Controle (Segurança)' }),
      ),
    );
    await assertFails(
      addDoc(collection(db(CLIENTE), 'fretes/frete_ativo/chat'), mensagem('cliente', { nome: '  TORRE DE CONTROLE' })),
    );
  });

  it('não envia campos extras, texto vazio ou data forjada', async () => {
    const chat = collection(db(CLIENTE), 'fretes/frete_ativo/chat');
    await assertFails(addDoc(chat, mensagem('cliente', { oficial: true })));
    await assertFails(addDoc(chat, mensagem('cliente', { texto: '' })));
    await assertFails(addDoc(chat, mensagem('cliente', { texto: 'x'.repeat(2001) })));
    await assertFails(addDoc(chat, mensagem('cliente', { createdAt: new Date('2020-01-01') })));
  });

  it('não participante não lê nem envia mensagem', async () => {
    await assertFails(getDoc(doc(db(OUTRO_CLIENTE), 'fretes/frete_ativo/chat/qualquer')));
    await assertFails(addDoc(collection(db(OUTRO_CLIENTE), 'fretes/frete_ativo/chat'), mensagem('cliente')));
  });

  it('mensagens existentes não podem ser editadas nem apagadas', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'fretes/frete_ativo/chat/m1'), mensagem('cliente'));
    });
    await assertFails(updateDoc(doc(db(CLIENTE), 'fretes/frete_ativo/chat/m1'), { texto: 'editado' }));
    await assertFails(deleteDoc(doc(db(CLIENTE), 'fretes/frete_ativo/chat/m1')));
  });
});

describe('F5: dados de frete e localização restritos', () => {
  it('usuário sem cadastro de motorista não lê frete disponível', async () => {
    await assertFails(getDoc(doc(db(OUTRO_MOTORISTA), 'fretes/frete_disponivel')));
  });

  it('outro cliente não lê frete disponível', async () => {
    await assertFails(getDoc(doc(db(OUTRO_CLIENTE), 'fretes/frete_disponivel')));
  });

  it('motorista com cadastro pendente não lê o feed', async () => {
    await assertFails(getDoc(doc(db(MOTORISTA_PENDENTE), 'fretes/frete_disponivel')));
    await assertFails(
      getDocs(
        query(
          collection(db(MOTORISTA_PENDENTE), 'fretes'),
          where('status', 'in', ['disponivel', 'buscando_motorista']),
          where('pagamentoStatus', '==', 'aprovado'),
          limit(100),
        ),
      ),
    );
  });

  it('localização de motorista online não é lida por outros usuários', async () => {
    await assertFails(getDoc(doc(db(OUTRO_CLIENTE), 'motoristas_online', MOTORISTA)));
    await assertFails(getDoc(doc(db(MOTORISTA_APROVADO), 'motoristas_online', MOTORISTA)));
    await assertFails(getDocs(collection(db(CLIENTE), 'motoristas_online')));
  });

  it('o próprio motorista lê sua localização online', async () => {
    await assertSucceeds(getDoc(doc(db(MOTORISTA), 'motoristas_online', MOTORISTA)));
  });
});

// ---------------------------------------------------------
// 4) ETAPA 0.4: identificação única de administradores e QA
// ---------------------------------------------------------
describe('etapa 0.4: Torre e QA por claims', () => {
  const comClaims = (uid: string, claims: Record<string, unknown>) =>
    env.authenticatedContext(uid, claims).firestore();

  it('claim admin dá acesso de Torre (ler secrets, cadastros e enviar como Torre)', async () => {
    const torre = comClaims('torre_nova', { admin: true });
    await assertSucceeds(getDoc(doc(torre, 'fretes/frete_ativo/secrets/pins')));
    await assertSucceeds(getDoc(doc(torre, 'motoristas_cadastros', MOTORISTA)));
    await assertSucceeds(addDoc(collection(torre, 'fretes/frete_ativo/chat'), mensagem('admin', { nome: 'Operador da Torre' })));
  });

  it('o UID legado da Torre continua com acesso (transição, sem claim)', async () => {
    const { ADMIN_UIDS_LEGADOS } = await import('../../src/lib/autorizacao');
    const torreLegada = db(ADMIN_UIDS_LEGADOS[0]);
    await assertSucceeds(getDoc(doc(torreLegada, 'fretes/frete_ativo/secrets/pins')));
    await assertSucceeds(getDoc(doc(torreLegada, 'motoristas_cadastros', MOTORISTA)));
  });

  it('usuário comum, ou com admin diferente de true, não é Torre', async () => {
    for (const claims of [{}, { admin: false }, { admin: 'true' }, { role: 'admin' }]) {
      const usuario = comClaims('usuario_comum', claims);
      await assertFails(getDoc(doc(usuario, 'fretes/frete_ativo/secrets/pins')));
      await assertFails(addDoc(collection(usuario, 'fretes/frete_ativo/chat'), mensagem('admin')));
    }
  });

  it('claim isQA dá o acesso de homologação', async () => {
    await assertSucceeds(getDocs(collection(comClaims('qa_novo', { isQA: true }), 'analytics_demand')));
    await assertFails(getDocs(collection(comClaims('qa_falso', { isQA: 'sim' }), 'analytics_demand')));
  });

  it('e-mail legado de QA só vale verificado', async () => {
    const { QA_EMAILS_LEGADOS } = await import('../../src/lib/autorizacao');
    const email = QA_EMAILS_LEGADOS[0];
    await assertSucceeds(getDocs(collection(comClaims('qa_legado', { email, email_verified: true }), 'analytics_demand')));
    await assertFails(getDocs(collection(comClaims('qa_nao_verificado', { email, email_verified: false }), 'analytics_demand')));
  });

  it('auditoria de permissões não é acessível pelo app, nem pela Torre', async () => {
    await assertFails(getDocs(collection(comClaims('torre_nova', { admin: true }), 'auditoria_permissoes')));
    await assertFails(addDoc(collection(db(CLIENTE), 'auditoria_permissoes'), { x: 1 }));
  });
});

// =========================================================
// Etapa 1.1: cadastro único. Só o servidor grava; leitura por vínculo.
// =========================================================
describe('etapa 1.1: cadastro único', () => {
  const DONO_A = 'dono_org_a';
  const GESTOR_A = 'gestor_org_a';
  const OPERADOR_A = 'operador_org_a';
  const SUSPENSO_A = 'suspenso_org_a';
  const DONO_B = 'dono_org_b';
  const PRESTADOR = 'prestador_a';
  const comClaims = (uid: string, claims: Record<string, unknown>) =>
    env.authenticatedContext(uid, claims).firestore();

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const adm = ctx.firestore();
      await setDoc(doc(adm, 'organizacoes/org_a'), { razaoSocial: 'Empresa A', verificacao: { status: 'pendente' } });
      await setDoc(doc(adm, 'organizacoes/org_b'), { razaoSocial: 'Empresa B', verificacao: { status: 'pendente' } });
      const membros: Array<[string, string, string, string]> = [
        ['org_a', DONO_A, 'dono', 'ativo'],
        ['org_a', GESTOR_A, 'gestor', 'ativo'],
        ['org_a', OPERADOR_A, 'operador', 'ativo'],
        ['org_a', SUSPENSO_A, 'dono', 'suspenso'],
        ['org_b', DONO_B, 'dono', 'ativo'],
      ];
      for (const [org, uid, papel, status] of membros) {
        await setDoc(doc(adm, `organizacoes/${org}/membros/${uid}`), { uid, papel, status });
      }
      await setDoc(doc(adm, 'organizacoes_documentos/CNPJ_00000000000000'), { organizacaoId: 'org_a' });
      await setDoc(doc(adm, `usuarios/${DONO_A}`), { uid: DONO_A, organizacoesIds: ['org_a'] });
      await setDoc(doc(adm, `prestadores/${PRESTADOR}`), { uid: PRESTADOR, verificacao: { status: 'pendente' } });
      await setDoc(doc(adm, 'verificacoes/v_org_a'), {
        alvo: { tipo: 'organizacao', id: 'org_a' }, solicitadoPor: OPERADOR_A, status: 'pendente',
      });
      await setDoc(doc(adm, 'verificacoes/v_prestador'), {
        alvo: { tipo: 'prestador', id: PRESTADOR }, solicitadoPor: PRESTADOR, status: 'pendente',
      });
      await setDoc(doc(adm, 'auditoria_cadastro/r1'), { tipo: 'teste' });
    });
  });

  it('usuarios: só o próprio usuário e a Torre leem; ninguém grava pelo app', async () => {
    await assertSucceeds(getDoc(doc(db(DONO_A), `usuarios/${DONO_A}`)));
    await assertSucceeds(getDoc(doc(comClaims('torre', { admin: true }), `usuarios/${DONO_A}`)));
    await assertFails(getDoc(doc(db(DONO_B), `usuarios/${DONO_A}`)));
    await assertFails(getDoc(doc(db(), `usuarios/${DONO_A}`)));
    await assertFails(setDoc(doc(db(DONO_A), `usuarios/${DONO_A}`), { atividades: { prestador: { status: 'aprovado' } } }));
    await assertFails(updateDoc(doc(db(DONO_A), `usuarios/${DONO_A}`), { organizacoesIds: ['org_b'] }));
  });

  it('organizacoes: membro ativo lê a sua; outra organização fica isolada', async () => {
    await assertSucceeds(getDoc(doc(db(DONO_A), 'organizacoes/org_a')));
    await assertSucceeds(getDoc(doc(db(OPERADOR_A), 'organizacoes/org_a')));
    await assertFails(getDoc(doc(db(DONO_A), 'organizacoes/org_b')));
    await assertFails(getDoc(doc(db(DONO_B), 'organizacoes/org_a')));
    await assertFails(getDoc(doc(db(SUSPENSO_A), 'organizacoes/org_a')));
    await assertFails(getDoc(doc(db('sem_vinculo'), 'organizacoes/org_a')));
  });

  it('organizacoes: nem o dono aprova a própria empresa ou grava pelo app', async () => {
    await assertFails(updateDoc(doc(db(DONO_A), 'organizacoes/org_a'), { 'verificacao.status': 'aprovada' }));
    await assertFails(updateDoc(doc(db(DONO_A), 'organizacoes/org_a'), { razaoSocial: 'Outra' }));
    await assertFails(setDoc(doc(db(DONO_A), 'organizacoes/org_nova'), { razaoSocial: 'Nova' }));
    await assertFails(deleteDoc(doc(db(DONO_A), 'organizacoes/org_a')));
  });

  it('membros: dono e gestor listam; operador só vê o próprio vínculo', async () => {
    await assertSucceeds(getDocs(collection(db(DONO_A), 'organizacoes/org_a/membros')));
    await assertSucceeds(getDocs(collection(db(GESTOR_A), 'organizacoes/org_a/membros')));
    await assertFails(getDocs(collection(db(OPERADOR_A), 'organizacoes/org_a/membros')));
    await assertSucceeds(getDoc(doc(db(OPERADOR_A), `organizacoes/org_a/membros/${OPERADOR_A}`)));
    await assertFails(getDoc(doc(db(OPERADOR_A), `organizacoes/org_a/membros/${DONO_A}`)));
    await assertFails(getDocs(collection(db(DONO_B), 'organizacoes/org_a/membros')));
    await assertFails(getDocs(collection(db(SUSPENSO_A), 'organizacoes/org_a/membros')));
  });

  it('membros: ninguém se promove nem se adiciona pelo app', async () => {
    await assertFails(updateDoc(doc(db(OPERADOR_A), `organizacoes/org_a/membros/${OPERADOR_A}`), { papel: 'dono' }));
    await assertFails(updateDoc(doc(db(SUSPENSO_A), `organizacoes/org_a/membros/${SUSPENSO_A}`), { status: 'ativo' }));
    await assertFails(setDoc(doc(db(DONO_B), `organizacoes/org_a/membros/${DONO_B}`), { papel: 'dono', status: 'ativo' }));
    await assertFails(deleteDoc(doc(db(DONO_A), `organizacoes/org_a/membros/${GESTOR_A}`)));
  });

  it('prestadores: só o próprio e a Torre leem; status não é gravável', async () => {
    await assertSucceeds(getDoc(doc(db(PRESTADOR), `prestadores/${PRESTADOR}`)));
    await assertSucceeds(getDoc(doc(comClaims('torre', { admin: true }), `prestadores/${PRESTADOR}`)));
    await assertFails(getDoc(doc(db(DONO_A), `prestadores/${PRESTADOR}`)));
    await assertFails(updateDoc(doc(db(PRESTADOR), `prestadores/${PRESTADOR}`), { 'verificacao.status': 'aprovada' }));
    await assertFails(setDoc(doc(db('outro'), 'prestadores/outro'), { verificacao: { status: 'aprovada' } }));
  });

  it('verificacoes: solicitante, líderes da organização e Torre leem; ninguém decide pelo app', async () => {
    await assertSucceeds(getDoc(doc(db(OPERADOR_A), 'verificacoes/v_org_a')));
    await assertSucceeds(getDoc(doc(db(DONO_A), 'verificacoes/v_org_a')));
    await assertSucceeds(getDoc(doc(db(GESTOR_A), 'verificacoes/v_org_a')));
    await assertSucceeds(getDoc(doc(comClaims('torre', { admin: true }), 'verificacoes/v_org_a')));
    await assertFails(getDoc(doc(db(DONO_B), 'verificacoes/v_org_a')));
    await assertSucceeds(getDoc(doc(db(PRESTADOR), 'verificacoes/v_prestador')));
    await assertFails(getDoc(doc(db(DONO_A), 'verificacoes/v_prestador')));
    await assertFails(updateDoc(doc(db(DONO_A), 'verificacoes/v_org_a'), { status: 'aprovada' }));
    await assertFails(updateDoc(doc(comClaims('torre', { admin: true }), 'verificacoes/v_org_a'), { status: 'aprovada' }));
    await assertFails(addDoc(collection(db(PRESTADOR), 'verificacoes'), { alvo: { tipo: 'prestador', id: PRESTADOR }, status: 'aprovada' }));
  });

  it('índice de documentos e auditoria ficam fora do app, inclusive para a Torre', async () => {
    const torre = comClaims('torre', { admin: true });
    await assertFails(getDoc(doc(db(DONO_A), 'organizacoes_documentos/CNPJ_00000000000000')));
    await assertFails(getDoc(doc(torre, 'organizacoes_documentos/CNPJ_00000000000000')));
    await assertFails(getDocs(collection(torre, 'auditoria_cadastro')));
    await assertFails(addDoc(collection(db(DONO_A), 'auditoria_cadastro'), { tipo: 'forjado' }));
  });

  it('QA não acessa dados pessoais ou empresariais do cadastro', async () => {
    const qa = comClaims('qa_cadastro', { isQA: true });
    await assertFails(getDoc(doc(qa, `usuarios/${DONO_A}`)));
    await assertFails(getDoc(doc(qa, 'organizacoes/org_a')));
    await assertFails(getDoc(doc(qa, `prestadores/${PRESTADOR}`)));
    await assertFails(getDoc(doc(qa, 'verificacoes/v_org_a')));
  });

  it('cadastro legado de motorista continua igual com as coleções novas', async () => {
    await assertSucceeds(setDoc(doc(db('motorista_novo_11'), 'motoristas_cadastros/motorista_novo_11'), cadastroLegitimo('motorista_novo_11')));
    await assertSucceeds(getDoc(doc(db(MOTORISTA_APROVADO), `motoristas_cadastros/${MOTORISTA_APROVADO}`)));
    await assertSucceeds(getDoc(doc(db(MOTORISTA_APROVADO), 'fretes/frete_disponivel')));
  });
});

describe('etapa 1.5: fretes da empresa e aparelhos', () => {
  const DONO_A = 'dono_org_a';
  const FINANCEIRO_A = 'financeiro_org_a';
  const SUSPENSO_A = 'suspenso_org_a';
  const DONO_B = 'dono_org_b';

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const adm = ctx.firestore();
      await setDoc(doc(adm, 'organizacoes/org_a'), { razaoSocial: 'Empresa A', modulos: { fretes: true } });
      await setDoc(doc(adm, 'organizacoes/org_b'), { razaoSocial: 'Empresa B', modulos: { fretes: true } });
      const membros: Array<[string, string, string, string]> = [
        ['org_a', DONO_A, 'dono', 'ativo'],
        ['org_a', FINANCEIRO_A, 'financeiro', 'ativo'],
        ['org_a', SUSPENSO_A, 'operador', 'suspenso'],
        ['org_b', DONO_B, 'dono', 'ativo'],
      ];
      for (const [org, uid, papel, status] of membros) {
        await setDoc(doc(adm, `organizacoes/${org}/membros/${uid}`), { uid, papel, status });
      }
      await setDoc(doc(adm, 'fretes/frete_org_a'), {
        clienteId: DONO_A, organizacaoId: 'org_a', status: 'aguardando_pagamento', pagamentoStatus: 'pendente',
      });
      await setDoc(doc(adm, 'fretes/frete_org_a/secrets/pins'), { pinColeta: '1234' });
      await setDoc(doc(adm, 'dispositivos/aparelho_1'), { uid: DONO_A, token: 'token-ficticio', perfis: ['cliente'] });
    });
  });

  it('membros ativos da empresa leem os fretes dela, inclusive o financeiro', async () => {
    await assertSucceeds(getDoc(doc(db(DONO_A), 'fretes/frete_org_a')));
    await assertSucceeds(getDoc(doc(db(FINANCEIRO_A), 'fretes/frete_org_a')));
    await assertSucceeds(getDocs(query(collection(db(FINANCEIRO_A), 'fretes'), where('organizacaoId', '==', 'org_a'), limit(50))));
  });

  it('empresa B, membro suspenso e quem não tem vínculo não leem os fretes da empresa A', async () => {
    await assertFails(getDoc(doc(db(DONO_B), 'fretes/frete_org_a')));
    await assertFails(getDoc(doc(db(SUSPENSO_A), 'fretes/frete_org_a')));
    await assertFails(getDoc(doc(db('sem_vinculo'), 'fretes/frete_org_a')));
    await assertFails(getDocs(query(collection(db(DONO_B), 'fretes'), where('organizacaoId', '==', 'org_a'), limit(50))));
  });

  it('o vínculo com a empresa não abre os PINs nem permite alterar o frete', async () => {
    await assertFails(getDoc(doc(db(FINANCEIRO_A), 'fretes/frete_org_a/secrets/pins')));
    await assertSucceeds(getDoc(doc(db(DONO_A), 'fretes/frete_org_a/secrets/pins')));
    await assertFails(updateDoc(doc(db(DONO_A), 'fretes/frete_org_a'), { organizacaoId: 'org_b' }));
    await assertFails(updateDoc(doc(db(FINANCEIRO_A), 'fretes/frete_org_a'), { empresaNome: 'Forjado' }));
  });

  it('dispositivos ficam fora do app, inclusive para o dono do aparelho e a Torre', async () => {
    const torre = env.authenticatedContext('torre', { admin: true }).firestore();
    await assertFails(getDoc(doc(db(DONO_A), 'dispositivos/aparelho_1')));
    await assertFails(getDoc(doc(torre, 'dispositivos/aparelho_1')));
    await assertFails(setDoc(doc(db(DONO_A), 'dispositivos/novo'), { uid: DONO_A, token: 'x', perfis: ['cliente'] }));
    await assertFails(getDocs(query(collection(db(DONO_B), 'dispositivos'), where('uid', '==', DONO_A))));
  });

  it('etapa 0.5: auditoria_pagamentos (eventos do webhook) fica fechada ao app, inclusive para a Torre', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'auditoria_pagamentos/evento_1'), { tipo: 'webhook_frete_inexistente', freteId: 'x' });
    });
    const torre = env.authenticatedContext('torre', { admin: true }).firestore();
    await assertFails(getDoc(doc(db(DONO_A), 'auditoria_pagamentos/evento_1')));
    await assertFails(getDoc(doc(torre, 'auditoria_pagamentos/evento_1')));
    await assertFails(setDoc(doc(db(DONO_A), 'auditoria_pagamentos/novo'), { tipo: 'forjado' }));
  });
});

// =========================================================
// FASE E3 (T3): frota, vagas e candidaturas (só leitura pelo app)
// =========================================================
describe('fase E3 (T3): frota, vagas e candidaturas', () => {
  const DONO_A = 'e3_dono_a';
  const OPERADOR_A = 'e3_operador_a';
  const SUSPENSO_A = 'e3_suspenso_a';
  const DONO_B = 'e3_dono_b';
  const AJUDANTE = 'e3_ajudante';
  const AJUDANTE_2 = 'e3_ajudante_2';
  const MOTORISTA_SV = 'e3_motorista_sem_veiculo';
  const SEM_ATIVIDADE = 'e3_sem_atividade';
  const MOTORISTA_FROTA = 'e3_motorista_frota';
  const torre = () => env.authenticatedContext('torre', { admin: true }).firestore();

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const adm = ctx.firestore();
      for (const org of ['org_e3_a', 'org_e3_b']) await setDoc(doc(adm, `organizacoes/${org}`), { razaoSocial: org });
      const membros: Array<[string, string, string]> = [
        ['org_e3_a', DONO_A, 'ativo'], ['org_e3_a', OPERADOR_A, 'ativo'], ['org_e3_a', SUSPENSO_A, 'suspenso'], ['org_e3_b', DONO_B, 'ativo'],
      ];
      for (const [org, uid, status] of membros) {
        await setDoc(doc(adm, `organizacoes/${org}/membros/${uid}`), { uid, papel: uid === OPERADOR_A ? 'operador' : 'dono', status });
      }
      await setDoc(doc(adm, `usuarios/${AJUDANTE}`), { uid: AJUDANTE, atividades: { prestador: { status: 'pendente' } } });
      await setDoc(doc(adm, `usuarios/${AJUDANTE_2}`), { uid: AJUDANTE_2, atividades: { prestador: { status: 'aprovado' } } });
      await setDoc(doc(adm, `usuarios/${MOTORISTA_SV}`), { uid: MOTORISTA_SV, atividades: { motoristaSemVeiculo: { status: 'aprovado' } } });
      await setDoc(doc(adm, `usuarios/${SEM_ATIVIDADE}`), { uid: SEM_ATIVIDADE });

      await setDoc(doc(adm, 'organizacoes/org_e3_a/veiculos/v1'), { placa: 'ABC1D23', status: 'aprovado' });
      await setDoc(doc(adm, `organizacoes/org_e3_a/motoristas/${MOTORISTA_FROTA}`), { uid: MOTORISTA_FROTA, status: 'ativo' });

      const vaga = (organizacaoId: string, tipo: string, atividadeExigida: string, status: string) =>
        ({ organizacaoId, tipo, atividadeExigida, status, cidade: 'Guarulhos', uf: 'SP' });
      await setDoc(doc(adm, 'vagas/vaga_ajudante'), vaga('org_e3_a', 'ajudante', 'prestador', 'aberta'));
      await setDoc(doc(adm, 'vagas/vaga_motorista'), vaga('org_e3_a', 'motorista', 'motoristaSemVeiculo', 'aberta'));
      await setDoc(doc(adm, 'vagas/vaga_rascunho'), vaga('org_e3_a', 'ajudante', 'prestador', 'rascunho'));
      await setDoc(doc(adm, 'vagas/vaga_b'), vaga('org_e3_b', 'ajudante', 'prestador', 'aberta'));
      await setDoc(doc(adm, 'vagas/vaga_ajudante/privado/local'), { endereco: 'Rua Exemplo, 100', contato: '11900000000' });

      await setDoc(doc(adm, `candidaturas/vaga_ajudante_${AJUDANTE}`), { vagaId: 'vaga_ajudante', organizacaoId: 'org_e3_a', profissionalUid: AJUDANTE, status: 'selecionada' });
      await setDoc(doc(adm, `candidaturas/vaga_ajudante_${AJUDANTE_2}`), { vagaId: 'vaga_ajudante', organizacaoId: 'org_e3_a', profissionalUid: AJUDANTE_2, status: 'enviada' });
    });
  });

  it('frota: membro ativo da empresa lê; outra empresa, suspenso e anônimo não; ninguém grava', async () => {
    await assertSucceeds(getDocs(collection(db(OPERADOR_A), 'organizacoes/org_e3_a/veiculos')));
    await assertSucceeds(getDoc(doc(torre(), 'organizacoes/org_e3_a/veiculos/v1')));
    await assertFails(getDocs(collection(db(DONO_B), 'organizacoes/org_e3_a/veiculos')));
    await assertFails(getDoc(doc(db(SUSPENSO_A), 'organizacoes/org_e3_a/veiculos/v1')));
    await assertFails(getDoc(doc(db(), 'organizacoes/org_e3_a/veiculos/v1')));
    await assertFails(setDoc(doc(db(DONO_A), 'organizacoes/org_e3_a/veiculos/v2'), { placa: 'XYZ9A87', status: 'aprovado' }));
    await assertFails(updateDoc(doc(db(DONO_A), 'organizacoes/org_e3_a/veiculos/v1'), { status: 'aprovado' }));
  });

  it('motoristas da frota: a empresa e o próprio motorista leem; outra empresa não', async () => {
    await assertSucceeds(getDoc(doc(db(DONO_A), `organizacoes/org_e3_a/motoristas/${MOTORISTA_FROTA}`)));
    await assertSucceeds(getDoc(doc(db(MOTORISTA_FROTA), `organizacoes/org_e3_a/motoristas/${MOTORISTA_FROTA}`)));
    await assertFails(getDoc(doc(db(DONO_B), `organizacoes/org_e3_a/motoristas/${MOTORISTA_FROTA}`)));
    await assertFails(getDocs(collection(db(MOTORISTA_FROTA), 'organizacoes/org_e3_a/motoristas')));
    await assertFails(setDoc(doc(db(MOTORISTA_FROTA), `organizacoes/org_e3_a/motoristas/${MOTORISTA_FROTA}`), { status: 'ativo' }));
  });

  it('fase E3 (T5): perfil do motorista sem veículo só para ele e a Torre; ninguém grava', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `motoristas_sem_veiculo/${MOTORISTA_SV}`), { uid: MOTORISTA_SV, cnh: { categoria: 'E', conferida: true }, verificacao: { status: 'aprovada' } });
    });
    await assertSucceeds(getDoc(doc(db(MOTORISTA_SV), `motoristas_sem_veiculo/${MOTORISTA_SV}`)));
    await assertSucceeds(getDoc(doc(torre(), `motoristas_sem_veiculo/${MOTORISTA_SV}`)));
    await assertFails(getDoc(doc(db(DONO_A), `motoristas_sem_veiculo/${MOTORISTA_SV}`)));
    await assertFails(getDoc(doc(db(AJUDANTE), `motoristas_sem_veiculo/${MOTORISTA_SV}`)));
    await assertFails(getDocs(collection(db(DONO_A), 'motoristas_sem_veiculo')));
    await assertFails(updateDoc(doc(db(MOTORISTA_SV), `motoristas_sem_veiculo/${MOTORISTA_SV}`), { 'cnh.conferida': true }));
    await assertFails(setDoc(doc(db(AJUDANTE), `motoristas_sem_veiculo/${AJUDANTE}`), { uid: AJUDANTE, verificacao: { status: 'aprovada' } }));
  });

  it('fase E3 (T5): consultas das telas: vagas e candidaturas da empresa, feed e candidaturas do motorista', async () => {
    // /empresa/:orgId/vagas
    await assertSucceeds(getDocs(query(collection(db(OPERADOR_A), 'vagas'), where('organizacaoId', '==', 'org_e3_a'), where('tipo', '==', 'motorista'))));
    await assertFails(getDocs(query(collection(db(DONO_B), 'vagas'), where('organizacaoId', '==', 'org_e3_a'), where('tipo', '==', 'motorista'))));
    await assertSucceeds(getDocs(query(collection(db(DONO_A), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'), where('vagaId', '==', 'vaga_ajudante'))));
    await assertFails(getDocs(query(collection(db(DONO_B), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'), where('vagaId', '==', 'vaga_ajudante'))));
    // /vagas/motorista
    const feed = (uid: string) => query(collection(db(uid), 'vagas'), where('status', '==', 'aberta'), where('atividadeExigida', '==', 'motoristaSemVeiculo'));
    await assertSucceeds(getDocs(feed(MOTORISTA_SV)));
    await assertFails(getDocs(feed(AJUDANTE)));
    await assertFails(getDocs(feed(SEM_ATIVIDADE)));
    await assertSucceeds(getDocs(query(collection(db(AJUDANTE), 'candidaturas'), where('profissionalUid', '==', AJUDANTE))));
    await assertFails(getDocs(query(collection(db(AJUDANTE), 'candidaturas'), where('profissionalUid', '==', AJUDANTE_2))));
  });

  it('fase E3 (T9): consultas das telas de ajudante: serviços da empresa, feed, perfil do prestador; nada gravado pelo app', async () => {
    // /empresa/:orgId/ajudantes
    await assertSucceeds(getDocs(query(collection(db(OPERADOR_A), 'vagas'), where('organizacaoId', '==', 'org_e3_a'), where('tipo', '==', 'ajudante'))));
    await assertFails(getDocs(query(collection(db(DONO_B), 'vagas'), where('organizacaoId', '==', 'org_e3_a'), where('tipo', '==', 'ajudante'))));
    // /vagas/ajudante: só quem tem a atividade prestador
    const feed = (uid: string) => query(collection(db(uid), 'vagas'), where('status', '==', 'aberta'), where('atividadeExigida', '==', 'prestador'));
    await assertSucceeds(getDocs(feed(AJUDANTE)));
    await assertFails(getDocs(feed(MOTORISTA_SV)));
    await assertFails(getDocs(feed(SEM_ATIVIDADE)));
    // A vaga e a candidatura só nascem pelas Functions.
    await assertFails(setDoc(doc(db(DONO_A), 'vagas/vaga_forjada'), { tipo: 'ajudante', atividadeExigida: 'prestador', organizacaoId: 'org_e3_a', status: 'aberta' }));
    await assertFails(setDoc(doc(db(AJUDANTE_2), `candidaturas/vaga_ajudante_${AJUDANTE_2}`), { vagaId: 'vaga_ajudante', organizacaoId: 'org_e3_a', profissionalUid: AJUDANTE_2, status: 'selecionada' }));
    await assertFails(updateDoc(doc(db(AJUDANTE), 'vagas/vaga_ajudante'), { selecionados: 0 }));
    // O perfil do prestador (cadastro do ajudante) continua só da pessoa e da Torre.
    await assertFails(getDoc(doc(db(DONO_A), `prestadores/${AJUDANTE}`)));
  });

  it('fase E4 (E4-1): presença do contrato: a pessoa, a empresa e a Torre leem; ninguém grava; reputação fechada', async () => {
    const presenca = `candidaturas/vaga_ajudante_${AJUDANTE}/presencas/2027-01-04`;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const adm = ctx.firestore();
      await setDoc(doc(adm, presenca), { data: '2027-01-04', vagaId: 'vaga_ajudante', organizacaoId: 'org_e3_a', profissionalUid: AJUDANTE, entrada: { hora: '07:02' } });
      await setDoc(doc(adm, `reputacao/prestadores_${AJUDANTE}`), { soma: 5, quantidade: 1 });
    });
    const t = torre();
    // /vagas/ajudante/contrato/:vagaId e o painel da empresa
    await assertSucceeds(getDoc(doc(db(AJUDANTE), presenca)));
    await assertSucceeds(getDocs(collection(db(AJUDANTE), `candidaturas/vaga_ajudante_${AJUDANTE}/presencas`)));
    await assertSucceeds(getDocs(collection(db(OPERADOR_A), `candidaturas/vaga_ajudante_${AJUDANTE}/presencas`)));
    await assertSucceeds(getDoc(doc(t, presenca)));
    // Outra pessoa, outra empresa e membro suspenso não leem.
    await assertFails(getDoc(doc(db(AJUDANTE_2), presenca)));
    await assertFails(getDocs(collection(db(DONO_B), `candidaturas/vaga_ajudante_${AJUDANTE}/presencas`)));
    await assertFails(getDoc(doc(db(SUSPENSO_A), presenca)));
    // Só registrarPresenca grava (inclusive a própria pessoa não forja horário).
    await assertFails(setDoc(doc(db(AJUDANTE), `candidaturas/vaga_ajudante_${AJUDANTE}/presencas/2027-01-05`), { profissionalUid: AJUDANTE, organizacaoId: 'org_e3_a', entrada: { hora: '07:00' } }));
    await assertFails(updateDoc(doc(db(AJUDANTE), presenca), { saida: { hora: '16:00' } }));
    await assertFails(updateDoc(doc(db(DONO_A), `candidaturas/vaga_ajudante_${AJUDANTE}`), { status: 'concluida' }));
    // CONT-2: o PIN de entrada (hash) é só do servidor: ninguém lê nem grava pelo app, nem a Torre.
    const pin = `candidaturas/vaga_ajudante_${AJUDANTE}/presenca_pins/2027-01-04`;
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), pin), { hash: 'x', sal: 'y', dia: '2027-01-04', tentativas: 0 });
    });
    for (const quem of [db(AJUDANTE), db(DONO_A), db(OPERADOR_A), t]) {
      await assertFails(getDoc(doc(quem, pin)));
      await assertFails(getDocs(collection(quem, `candidaturas/vaga_ajudante_${AJUDANTE}/presenca_pins`)));
    }
    await assertFails(setDoc(doc(db(AJUDANTE), pin), { tentativas: 0 }));
    await assertFails(updateDoc(doc(db(DONO_A), pin), { usadoEmMs: null }));
    // CONT-2: "Estou a caminho" fica no registro do dia; o app não grava nele.
    await assertFails(updateDoc(doc(db(AJUDANTE), presenca), { deslocamento: { ativo: true } }));
    // CONT-2b: o índice dos trajetos em andamento é só do servidor.
    const trajeto = `deslocamentos_ativos/vaga_ajudante_${AJUDANTE}_2027-01-04`;
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), trajeto), { candidaturaId: `vaga_ajudante_${AJUDANTE}`, dia: '2027-01-04', uid: AJUDANTE, expiraEmMs: 1 });
    });
    for (const quem of [db(AJUDANTE), db(DONO_A), t]) {
      await assertFails(getDoc(doc(quem, trajeto)));
      await assertFails(setDoc(doc(quem, trajeto), { expiraEmMs: 9e15 }));
    }
    // CONT-3: registro dos lembretes enviados é só do servidor; preferências
    // de aviso ficam em usuarios/{uid} (a pessoa lê, só o servidor grava).
    const lembrete = `lembretes_enviados/${AJUDANTE}_turno_em_breve_x`;
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), lembrete), { uid: AJUDANTE, tipo: 'turno_em_breve', enviadoEmMs: 1 });
    });
    for (const quem of [db(AJUDANTE), db(DONO_A), t]) {
      await assertFails(getDoc(doc(quem, lembrete)));
      await assertFails(deleteDoc(doc(quem, lembrete)));
    }
    await assertFails(updateDoc(doc(db(AJUDANTE), `usuarios/${AJUDANTE}`), { preferenciasNotificacao: { lembretes: false } }));
    // Reputação: nem a pessoa avaliada, nem a empresa, nem a Torre pelo app.
    await assertFails(getDoc(doc(db(AJUDANTE), `reputacao/prestadores_${AJUDANTE}`)));
    await assertFails(getDoc(doc(t, `reputacao/prestadores_${AJUDANTE}`)));
    await assertFails(setDoc(doc(db(DONO_A), 'reputacao/organizacoes_org_e3_a'), { soma: 50, quantidade: 10 }));
  });

  it('fase E4 (E4-2): histórico de contratos por profissional e por empresa; pedido de exclusão só da pessoa e da Torre', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const adm = ctx.firestore();
      await setDoc(doc(adm, `solicitacoes_exclusao/${AJUDANTE}`), { uid: AJUDANTE, status: 'pendente' });
    });
    const t = torre();
    // /vagas/ajudante/contratos e /empresa/:orgId/contratos: as consultas que o app faz.
    await assertSucceeds(getDocs(query(collection(db(AJUDANTE), 'candidaturas'), where('profissionalUid', '==', AJUDANTE))));
    await assertSucceeds(getDocs(query(collection(db(OPERADOR_A), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(getDocs(query(collection(db(DONO_B), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(getDocs(query(collection(db(SUSPENSO_A), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(getDocs(query(collection(db(AJUDANTE_2), 'candidaturas'), where('profissionalUid', '==', AJUDANTE))));
    // Pedido de exclusão: só a própria pessoa e a Torre leem; ninguém grava pelo app.
    await assertSucceeds(getDoc(doc(db(AJUDANTE), `solicitacoes_exclusao/${AJUDANTE}`)));
    await assertSucceeds(getDoc(doc(t, `solicitacoes_exclusao/${AJUDANTE}`)));
    await assertFails(getDoc(doc(db(AJUDANTE_2), `solicitacoes_exclusao/${AJUDANTE}`)));
    await assertFails(getDoc(doc(db(DONO_A), `solicitacoes_exclusao/${AJUDANTE}`)));
    await assertFails(getDocs(collection(db(AJUDANTE), 'solicitacoes_exclusao')));
    await assertFails(setDoc(doc(db(AJUDANTE), `solicitacoes_exclusao/${AJUDANTE}`), { uid: AJUDANTE, status: 'concluida' }));
    await assertFails(setDoc(doc(db(AJUDANTE_2), `solicitacoes_exclusao/${AJUDANTE_2}`), { uid: AJUDANTE_2, status: 'pendente' }));
    await assertFails(updateDoc(doc(t, `solicitacoes_exclusao/${AJUDANTE}`), { status: 'concluida' }));
  });

  it('fase E3 (T6): a empresa da frota acompanha o frete que atende; PINs continuam fechados', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore();
      await setDoc(doc(f, 'fretes/frete_frota'), { clienteId: 'cliente_x', motoristaId: 'mot_frota', status: 'aceito', pagamentoStatus: 'aprovado', frota: { organizacaoId: 'org_e3_a', veiculoId: 'v1' } });
      await setDoc(doc(f, 'fretes/frete_frota/secrets/pins'), { pinColeta: '1234' });
      await setDoc(doc(f, 'fretes/frete_sem_frota'), { clienteId: 'cliente_x', motoristaId: 'mot_x', status: 'aceito', pagamentoStatus: 'aprovado' });
    });
    await assertSucceeds(getDoc(doc(db(DONO_A), 'fretes/frete_frota')));
    await assertSucceeds(getDoc(doc(db(OPERADOR_A), 'fretes/frete_frota')));
    await assertFails(getDoc(doc(db(SUSPENSO_A), 'fretes/frete_frota')));
    await assertFails(getDoc(doc(db(DONO_B), 'fretes/frete_frota')));
    await assertFails(getDoc(doc(db(DONO_A), 'fretes/frete_sem_frota')));
    await assertFails(getDoc(doc(db(DONO_A), 'fretes/frete_frota/secrets/pins')));
    await assertFails(updateDoc(doc(db(DONO_A), 'fretes/frete_frota'), { motoristaId: 'outro' }));
  });

  it('fase E3 (T4): índice de placas fechado para todos, inclusive a Torre; motorista da frota não lê os veículos', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'frota_placas/ABC1D23'), { organizacaoId: 'org_e3_a', veiculoId: 'v1' });
    });
    await assertFails(getDoc(doc(db(DONO_A), 'frota_placas/ABC1D23')));
    await assertFails(getDoc(doc(torre(), 'frota_placas/ABC1D23')));
    await assertFails(setDoc(doc(db(DONO_B), 'frota_placas/XYZ9A87'), { organizacaoId: 'org_e3_b', veiculoId: 'v9' }));
    await assertFails(deleteDoc(doc(db(DONO_A), 'frota_placas/ABC1D23')));
    await assertFails(getDoc(doc(db(MOTORISTA_FROTA), 'organizacoes/org_e3_a/veiculos/v1')));
    // A lista de frotas da pessoa fica em usuarios/{uid}.frotasIds, que só o servidor grava.
    await assertFails(updateDoc(doc(db(MOTORISTA_FROTA), `usuarios/${MOTORISTA_FROTA}`), { frotasIds: ['org_e3_b'] }));
  });

  it('feeds separados: ajudante vê vaga de ajudante, não de motorista; e vice-versa', async () => {
    await assertSucceeds(getDoc(doc(db(AJUDANTE), 'vagas/vaga_ajudante')));
    await assertFails(getDoc(doc(db(AJUDANTE), 'vagas/vaga_motorista')));
    await assertSucceeds(getDoc(doc(db(MOTORISTA_SV), 'vagas/vaga_motorista')));
    await assertFails(getDoc(doc(db(MOTORISTA_SV), 'vagas/vaga_ajudante')));
    await assertFails(getDoc(doc(db(SEM_ATIVIDADE), 'vagas/vaga_ajudante')));
    await assertFails(getDoc(doc(db(), 'vagas/vaga_ajudante')));
  });

  it('feed por consulta: só abertas da própria atividade', async () => {
    const feed = (uid: string, atividade: string) => query(collection(db(uid), 'vagas'), where('status', '==', 'aberta'), where('atividadeExigida', '==', atividade));
    await assertSucceeds(getDocs(feed(AJUDANTE, 'prestador')));
    await assertSucceeds(getDocs(feed(MOTORISTA_SV, 'motoristaSemVeiculo')));
    await assertFails(getDocs(feed(AJUDANTE, 'motoristaSemVeiculo')));
    await assertFails(getDocs(query(collection(db(AJUDANTE), 'vagas'), where('atividadeExigida', '==', 'prestador'))));
  });

  it('rascunho só a empresa vê; empresa vê só as suas vagas', async () => {
    await assertFails(getDoc(doc(db(AJUDANTE), 'vagas/vaga_rascunho')));
    await assertSucceeds(getDoc(doc(db(OPERADOR_A), 'vagas/vaga_rascunho')));
    await assertSucceeds(getDocs(query(collection(db(DONO_A), 'vagas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(getDocs(query(collection(db(DONO_B), 'vagas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(getDoc(doc(db(DONO_B), 'vagas/vaga_rascunho')));
  });

  it('endereço exato: empresa e selecionado veem; candidato não selecionado e outros não', async () => {
    await assertSucceeds(getDoc(doc(db(DONO_A), 'vagas/vaga_ajudante/privado/local')));
    await assertSucceeds(getDoc(doc(db(AJUDANTE), 'vagas/vaga_ajudante/privado/local')));
    await assertFails(getDoc(doc(db(AJUDANTE_2), 'vagas/vaga_ajudante/privado/local')));
    await assertFails(getDoc(doc(db(DONO_B), 'vagas/vaga_ajudante/privado/local')));
    await assertFails(getDoc(doc(db(SUSPENSO_A), 'vagas/vaga_ajudante/privado/local')));
  });

  it('candidaturas: candidato vê só a sua; empresa da vaga vê todas; ninguém grava pelo app', async () => {
    await assertSucceeds(getDoc(doc(db(AJUDANTE), `candidaturas/vaga_ajudante_${AJUDANTE}`)));
    await assertFails(getDoc(doc(db(AJUDANTE), `candidaturas/vaga_ajudante_${AJUDANTE_2}`)));
    await assertSucceeds(getDocs(query(collection(db(AJUDANTE), 'candidaturas'), where('profissionalUid', '==', AJUDANTE))));
    await assertFails(getDocs(query(collection(db(AJUDANTE), 'candidaturas'), where('vagaId', '==', 'vaga_ajudante'))));
    await assertSucceeds(getDocs(query(collection(db(OPERADOR_A), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(getDocs(query(collection(db(DONO_B), 'candidaturas'), where('organizacaoId', '==', 'org_e3_a'))));
    await assertFails(setDoc(doc(db(AJUDANTE_2), `candidaturas/vaga_b_${AJUDANTE_2}`), { vagaId: 'vaga_b', organizacaoId: 'org_e3_b', profissionalUid: AJUDANTE_2, status: 'enviada' }));
    await assertFails(updateDoc(doc(db(AJUDANTE_2), `candidaturas/vaga_ajudante_${AJUDANTE_2}`), { status: 'selecionada' }));
    await assertFails(setDoc(doc(db(DONO_A), 'vagas/vaga_nova'), { organizacaoId: 'org_e3_a', status: 'aberta', atividadeExigida: 'prestador' }));
  });
});
