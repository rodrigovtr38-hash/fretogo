// =========================================================
// Etapa 1.5: frete publicado em nome de uma organização e aparelhos de push.
// Executar com: npm run test:functions (emulador do Firestore, projeto demo-fretogo).
//
// O envio pelo FCM é substituído por um stub (admin.messaging().send): nenhum
// serviço externo é acessado. Preço, comissão, cotação e pagamento não mudam
// nesta etapa; aqui só se confere quem publica e com quais dados da empresa.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import crypto from 'crypto';
import path from 'path';

const PROJECT_ID = 'demo-fretogo';
const APP_SECRET_TESTE = 'segredo-ficticio-apenas-para-teste';

process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.APP_SECRET = APP_SECRET_TESTE;
process.env.GEMINI_API_KEY = 'chave-ficticia-apenas-para-teste';

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));

let fns: any;
let admin: any;
let db: any;

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const DONO = 'dono-a';
const OPERADOR = 'operador-a';
const FINANCEIRO = 'financeiro-a';
const SUSPENSO = 'suspenso-a';
const DONO_B = 'dono-b';
const AVULSO = 'cliente-antigo';

const ctx = (uid: string) => ({ auth: { uid, token: {} } });

async function esperarErro(promessa: Promise<unknown>, codigo: string) {
  let erro: any = null;
  try {
    await promessa;
  } catch (e) {
    erro = e;
  }
  expect(erro, `esperava erro ${codigo}`).not.toBeNull();
  expect(erro.code).toBe(codigo);
  return erro;
}

async function limparEmulador() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  const res = await fetch(`http://${host}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Falha ao limpar o emulador: ${res.status}`);
}

function cotacaoAssinada() {
  const origem = { lat: -23.55, lng: -46.63 };
  const destino = { lat: -23.6, lng: -46.7 };
  const cotacaoPayload = { origem, entregas: [destino], distanciaKm: 20, expiraEm: Date.now() + 10 * 60 * 1000 };
  const cotacaoToken = crypto.createHmac('sha256', APP_SECRET_TESTE).update(JSON.stringify(cotacaoPayload)).digest('hex');
  return { origem, destino, cotacaoPayload, cotacaoToken };
}

let sequencia = 0;
function novoFrete(extra: Record<string, unknown> = {}) {
  const { origem, destino, cotacaoPayload, cotacaoToken } = cotacaoAssinada();
  sequencia += 1;
  return {
    idempotencyKey: `teste-etapa-15-${Date.now()}-${sequencia}`,
    payload: {
      categoria: 'carro',
      tipoFrete: 'imediato',
      origem: { ...origem, cidade: 'São Paulo' },
      destino: { ...destino, cidade: 'São Paulo' },
      pesoKg: 50,
      valorTotal: 5000,
      empresaNome: 'Nome digitado no navegador',
      empresaDocumento: '11111111111111',
      clienteNome: 'Nome digitado no navegador',
      clienteDocumento: '11111111111111',
      clienteZap: '11900000000',
      cotacaoPayload,
      cotacaoToken,
      ...extra,
    },
  };
}

const organizacao = (extra: Record<string, unknown> = {}) => ({
  tipoDocumento: 'cnpj',
  documento: '11222333000181',
  razaoSocial: 'Empresa A Transportes Ltda',
  nomeFantasia: 'Empresa A',
  telefone: '(11) 3333-4444',
  modulos: { fretes: true, servicos: false },
  verificacao: { status: 'aprovada' },
  status: 'ativa',
  ...extra,
});

async function prepararEmpresas() {
  await db.collection('organizacoes').doc(ORG_A).set(organizacao());
  await db.collection('organizacoes').doc(ORG_B).set(organizacao({ documento: '99888777000161', razaoSocial: 'Empresa B', nomeFantasia: 'Empresa B' }));
  const membro = (orgId: string, uid: string, papel: string, status = 'ativo') =>
    db.collection('organizacoes').doc(orgId).collection('membros').doc(uid).set({ uid, papel, status });
  await Promise.all([
    membro(ORG_A, DONO, 'dono'),
    membro(ORG_A, OPERADOR, 'operador'),
    membro(ORG_A, FINANCEIRO, 'financeiro'),
    membro(ORG_A, SUSPENSO, 'operador', 'suspenso'),
    membro(ORG_B, DONO_B, 'dono'),
  ]);
}

const lerFrete = async (id: string) => (await db.collection('fretes').doc(id).get()).data();

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Emulador do Firestore não encontrado. Use: npm run test:functions');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(async () => {
  await limparEmulador();
  await prepararEmpresas();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('criarFreteB2B com organizacaoId', () => {
  it('dono publica: o frete leva organizacaoId e os dados oficiais da empresa', async () => {
    const res = await fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO));
    const frete = await lerFrete(res.freteId);
    expect(frete.organizacaoId).toBe(ORG_A);
    expect(frete.publicadoPor).toBe(DONO);
    expect(frete.clienteId).toBe(DONO);
    expect(frete.empresaNome).toBe('Empresa A');
    expect(frete.empresaDocumento).toBe('11222333000181');
    expect(frete.clienteDocumento).toBe('11222333000181');
    expect(frete.clienteZap).toBe('1133334444');
    expect(frete.organizacaoFotografia.razaoSocial).toBe('Empresa A Transportes Ltda');
    // Preço e cobrança seguem o fluxo de antes.
    expect(frete.status).toBe('aguardando_pagamento');
    expect(frete.pagamentoStatus).toBe('pendente');
    expect(frete.valorTotal).toBe(5000);
  });

  it('operador autorizado publica', async () => {
    const res = await fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(OPERADOR));
    expect((await lerFrete(res.freteId)).organizacaoId).toBe(ORG_A);
  });

  it('financeiro não publica (a matriz não dá operacoes.publicar)', async () => {
    const erro = await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(FINANCEIRO)), 'permission-denied');
    expect(erro.details?.motivo).toBe('papel_sem_permissao');
  });

  it('membro suspenso não publica', async () => {
    const erro = await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(SUSPENSO)), 'permission-denied');
    expect(erro.details?.motivo).toBe('vinculo_inativo');
  });

  it('membro removido não publica', async () => {
    await db.collection('organizacoes').doc(ORG_A).collection('membros').doc(OPERADOR).update({ status: 'removido' });
    await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(OPERADOR)), 'permission-denied');
  });

  it('quem não é membro não publica em nome da empresa (empresa B tentando A)', async () => {
    const erro = await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO_B)), 'permission-denied');
    expect(erro.details?.motivo).toBe('sem_vinculo');
  });

  it('empresa inexistente tem a mesma resposta de "não é membro"', async () => {
    const erro = await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: 'nao-existe' }), ctx(DONO)), 'permission-denied');
    expect(erro.details?.motivo).toBe('sem_vinculo');
  });

  it('empresa sem o módulo Fretes não publica', async () => {
    await db.collection('organizacoes').doc(ORG_A).update({ modulos: { fretes: false, servicos: true } });
    const erro = await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO)), 'failed-precondition');
    expect(erro.details?.motivo).toBe('sem_modulo_fretes');
  });

  it('fase E2: empresa só com frota própria não publica; com contrataFrete publica', async () => {
    const soFrota = { contrataFrete: false, contrataMotorista: false, contrataAjudante: false, prestaFrete: true, prestaServico: false };
    await db.collection('organizacoes').doc(ORG_A).update({ capacidades: soFrota, modulos: { fretes: true, servicos: false } });
    const erro = await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO)), 'failed-precondition');
    expect(erro.details?.motivo).toBe('sem_modulo_fretes');
    await db.collection('organizacoes').doc(ORG_A).update({ 'capacidades.contrataFrete': true });
    const r = await fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO));
    expect((await lerFrete(r.freteId)).organizacaoId).toBe(ORG_A);
  });

  it('empresa suspensa pela Torre não publica', async () => {
    await db.collection('organizacoes').doc(ORG_A).update({ verificacao: { status: 'suspensa' } });
    await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO)), 'failed-precondition');
  });

  it('identificador de empresa malformado é recusado', async () => {
    await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: 'a/b' }), ctx(DONO)), 'invalid-argument');
    await esperarErro(fns.criarFreteB2B.run(novoFrete({ organizacaoId: { id: ORG_A } }), ctx(DONO)), 'invalid-argument');
  });

  it('campos de empresa forjados no navegador não sobrevivem', async () => {
    const res = await fns.criarFreteB2B.run(novoFrete({
      organizacaoId: ORG_A,
      publicadoPor: 'outra-pessoa',
      organizacaoFotografia: { razaoSocial: 'Forjada' },
      tipoConta: 'b2c',
    }), ctx(DONO));
    const frete = await lerFrete(res.freteId);
    expect(frete.empresaNome).toBe('Empresa A');
    expect(frete.publicadoPor).toBe(DONO);
    expect(frete.organizacaoFotografia.razaoSocial).toBe('Empresa A Transportes Ltda');
    expect(frete.tipoConta).toBe('b2b');
  });

  it('frete sem organizacaoId segue o fluxo antigo, com os dados digitados', async () => {
    const res = await fns.criarFreteB2B.run(novoFrete(), ctx(AVULSO));
    const frete = await lerFrete(res.freteId);
    expect(frete.organizacaoId).toBeUndefined();
    expect(frete.publicadoPor).toBeUndefined();
    expect(frete.empresaNome).toBe('Nome digitado no navegador');
    expect(frete.clienteId).toBe(AVULSO);
    expect(frete.status).toBe('aguardando_pagamento');
  });
});

describe('atualizarFreteB2B e a empresa do frete', () => {
  const edicao = (freteId: string, extra: Record<string, unknown> = {}) => {
    const { payload } = novoFrete(extra);
    return { freteId, freightData: payload };
  };

  it('a edição reaplica os dados oficiais e mantém a empresa', async () => {
    const { freteId } = await fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO));
    await db.collection('organizacoes').doc(ORG_A).update({ nomeFantasia: 'Empresa A Nova' });
    await fns.atualizarFreteB2B.run(edicao(freteId, { empresaNome: 'Forjado na edição' }), ctx(DONO));
    const frete = await lerFrete(freteId);
    expect(frete.organizacaoId).toBe(ORG_A);
    expect(frete.empresaNome).toBe('Empresa A Nova');
  });

  it('a edição não troca a empresa do frete', async () => {
    await db.collection('organizacoes').doc(ORG_B).collection('membros').doc(DONO).set({ uid: DONO, papel: 'dono', status: 'ativo' });
    const { freteId } = await fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(DONO));
    await esperarErro(fns.atualizarFreteB2B.run(edicao(freteId, { organizacaoId: ORG_B }), ctx(DONO)), 'failed-precondition');
    expect((await lerFrete(freteId)).organizacaoId).toBe(ORG_A);
  });

  it('frete antigo não ganha empresa pela edição', async () => {
    const { freteId } = await fns.criarFreteB2B.run(novoFrete(), ctx(DONO));
    await esperarErro(fns.atualizarFreteB2B.run(edicao(freteId, { organizacaoId: ORG_A }), ctx(DONO)), 'failed-precondition');
    expect((await lerFrete(freteId)).organizacaoId).toBeUndefined();
  });

  it('quem perdeu o acesso à empresa não edita o frete dela', async () => {
    const { freteId } = await fns.criarFreteB2B.run(novoFrete({ organizacaoId: ORG_A }), ctx(OPERADOR));
    await db.collection('organizacoes').doc(ORG_A).collection('membros').doc(OPERADOR).update({ status: 'suspenso' });
    await esperarErro(fns.atualizarFreteB2B.run(edicao(freteId), ctx(OPERADOR)), 'permission-denied');
  });

  it('etapa 0.5 (A2): a edição apaga o link de pagamento antigo', async () => {
    const { freteId } = await fns.criarFreteB2B.run(novoFrete(), ctx(AVULSO));
    await db.collection('fretes').doc(freteId).update({
      checkoutUrl: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=antiga',
      checkoutPreferenceId: 'antiga',
      checkoutExpiraEm: Date.now() + 10 * 60 * 1000,
      checkoutValor: 5000,
    });
    await fns.atualizarFreteB2B.run(edicao(freteId), ctx(AVULSO));
    const frete = await lerFrete(freteId);
    expect(frete.checkoutUrl).toBeUndefined();
    expect(frete.checkoutPreferenceId).toBeUndefined();
    expect(frete.checkoutExpiraEm).toBeUndefined();
    expect(frete.checkoutValor).toBeUndefined();
  });

  it('frete antigo continua editável como antes', async () => {
    const { freteId } = await fns.criarFreteB2B.run(novoFrete(), ctx(AVULSO));
    await fns.atualizarFreteB2B.run(edicao(freteId, { empresaNome: 'Novo nome digitado' }), ctx(AVULSO));
    expect((await lerFrete(freteId)).empresaNome).toBe('Novo nome digitado');
  });
});

describe('aparelhos de notificação', () => {
  const TOKEN_1 = 'token-ficticio-aparelho-1';
  const TOKEN_2 = 'token-ficticio-aparelho-2';
  const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');

  it('registrarDispositivo exige login e token válido', async () => {
    await esperarErro(fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'cliente' }, {}), 'unauthenticated');
    await esperarErro(fns.registrarDispositivo.run({ token: '', perfil: 'cliente' }, ctx(DONO)), 'invalid-argument');
    await esperarErro(fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'admin' }, ctx(DONO)), 'invalid-argument');
  });

  it('registra uma vez só por aparelho e não devolve o token', async () => {
    const res = await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'cliente', plataforma: 'android' }, ctx(DONO));
    expect(JSON.stringify(res)).not.toContain(TOKEN_1);
    await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'motorista' }, ctx(DONO));
    const snap = await db.collection('dispositivos').where('uid', '==', DONO).get();
    expect(snap.size).toBe(1);
    expect(snap.docs[0].id).toBe(hash(TOKEN_1));
    expect(snap.docs[0].data().perfis).toEqual(['cliente', 'motorista']);
  });

  it('quando outra conta entra no aparelho, o token passa para ela', async () => {
    await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'motorista' }, ctx(DONO));
    await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'cliente' }, ctx(DONO_B));
    const doc = (await db.collection('dispositivos').doc(hash(TOKEN_1)).get()).data();
    expect(doc.uid).toBe(DONO_B);
    expect(doc.perfis).toEqual(['cliente']);
  });

  it('removerDispositivo só remove o aparelho da própria conta', async () => {
    await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'cliente' }, ctx(DONO));
    const alheio = await fns.removerDispositivo.run({ token: TOKEN_1 }, ctx(DONO_B));
    expect(alheio.removido).toBe(false);
    expect((await db.collection('dispositivos').doc(hash(TOKEN_1)).get()).exists).toBe(true);
    const proprio = await fns.removerDispositivo.run({ token: TOKEN_1 }, ctx(DONO));
    expect(proprio.removido).toBe(true);
    expect((await db.collection('dispositivos').doc(hash(TOKEN_1)).get()).exists).toBe(false);
  });

  describe('envio do push ao cliente (entrega confirmada)', () => {
    const entregaConfirmada = (clienteId: string) => fns.notificarEntregaConcluida.run(
      {
        before: { data: () => ({ status: 'em_transporte', clienteId }) },
        after: { data: () => ({ status: 'entregue', clienteId }) },
      },
      { params: { freteId: 'frete-teste' } },
    );

    it('vai para os aparelhos novos e para o token antigo, sem repetir', async () => {
      const enviados: string[] = [];
      vi.spyOn(admin.messaging(), 'send').mockImplementation(async (m: any) => { enviados.push(m.token); return 'ok'; });
      await db.collection('clientes').doc(DONO).set({ fcmToken: TOKEN_2 });
      await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'cliente' }, ctx(DONO));
      await fns.registrarDispositivo.run({ token: TOKEN_2, perfil: 'cliente' }, ctx(DONO));
      await entregaConfirmada(DONO);
      expect(enviados.sort()).toEqual([TOKEN_1, TOKEN_2].sort());
    });

    it('cliente só com o token antigo continua recebendo', async () => {
      const enviados: string[] = [];
      vi.spyOn(admin.messaging(), 'send').mockImplementation(async (m: any) => { enviados.push(m.token); return 'ok'; });
      await db.collection('clientes').doc(AVULSO).set({ fcmToken: TOKEN_2 });
      await entregaConfirmada(AVULSO);
      expect(enviados).toEqual([TOKEN_2]);
    });

    it('token antigo de um aparelho que passou para outra conta não recebe mais', async () => {
      const enviados: string[] = [];
      vi.spyOn(admin.messaging(), 'send').mockImplementation(async (m: any) => { enviados.push(m.token); return 'ok'; });
      await db.collection('clientes').doc(DONO).set({ fcmToken: TOKEN_2 });
      await fns.registrarDispositivo.run({ token: TOKEN_2, perfil: 'cliente' }, ctx(DONO_B));
      await entregaConfirmada(DONO);
      expect(enviados).toEqual([]);
    });

    it('aparelho só de motorista não recebe push de cliente', async () => {
      const enviados: string[] = [];
      vi.spyOn(admin.messaging(), 'send').mockImplementation(async (m: any) => { enviados.push(m.token); return 'ok'; });
      await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'motorista' }, ctx(DONO));
      await entregaConfirmada(DONO);
      expect(enviados).toEqual([]);
    });

    it('token que o FCM recusou sai do registro novo; o antigo não é apagado', async () => {
      vi.spyOn(admin.messaging(), 'send').mockImplementation(async () => {
        const erro: any = new Error('não registrado');
        erro.code = 'messaging/registration-token-not-registered';
        throw erro;
      });
      await db.collection('clientes').doc(DONO).set({ fcmToken: TOKEN_2 });
      await fns.registrarDispositivo.run({ token: TOKEN_1, perfil: 'cliente' }, ctx(DONO));
      await entregaConfirmada(DONO);
      expect((await db.collection('dispositivos').doc(hash(TOKEN_1)).get()).exists).toBe(false);
      expect((await db.collection('clientes').doc(DONO).get()).data().fcmToken).toBe(TOKEN_2);
    });
  });
});
