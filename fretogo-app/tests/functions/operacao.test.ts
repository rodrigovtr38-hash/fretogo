// =========================================================
// Etapa 0.3: testes de regressão das Cloud Functions no emulador do Firestore.
// Executar com: npm run test:functions
//
// As funções são chamadas diretamente (.run), com o Admin SDK apontando para o
// emulador (projeto demo-fretogo). Nenhum serviço externo é acessado: a chamada
// à IA é substituída por um stub do axios, e APP_SECRET/GEMINI_API_KEY recebem
// valores fictícios só para este processo de teste.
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
let axios: any;
let db: any;
let Timestamp: any;

const CLIENTE = 'cliente-1';
const MOTORISTA = 'motorista-1';
const INTRUSO = 'intruso-1';

const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token } });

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

const motoristaAprovado = (extra: Record<string, unknown> = {}) => ({
  nome: 'Motorista Teste',
  status: 'aprovado',
  categoria: 'carro',
  online: true,
  disponivel: true,
  ...extra,
});

const freteDisponivel = (extra: Record<string, unknown> = {}) => ({
  clienteId: CLIENTE,
  status: 'disponivel',
  dispatchStatus: 'mural_aberto',
  pagamentoStatus: 'aprovado',
  categoria: 'carro',
  veiculo: 'carro',
  pesoKg: 100,
  paradas: [],
  ...extra,
});

async function criarCenario(frete: Record<string, unknown>, motorista: Record<string, unknown> | null, pins?: Record<string, unknown>) {
  const ref = db.collection('fretes').doc();
  await ref.set(frete);
  if (motorista) await db.collection('motoristas_cadastros').doc(MOTORISTA).set(motorista);
  if (pins) await ref.collection('secrets').doc('pins').set(pins);
  return ref;
}

const lerPins = async (ref: any) => (await ref.collection('secrets').doc('pins').get()).data() || {};

beforeAll(() => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Emulador do Firestore não encontrado. Use: npm run test:functions');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  axios = requireFn('axios');
  db = admin.firestore();
  Timestamp = admin.firestore.Timestamp;
});

beforeEach(async () => {
  await limparEmulador();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------
// Correção 1: PIN de coleta nulo
// ---------------------------------------------------------
describe('correção 1: PIN de coleta', () => {
  function cotacaoAssinada(origem: { lat: number; lng: number }, destino: { lat: number; lng: number }) {
    const cotacaoPayload = {
      origem,
      entregas: [destino],
      distanciaKm: 20,
      expiraEm: Date.now() + 10 * 60 * 1000,
    };
    const cotacaoToken = crypto.createHmac('sha256', APP_SECRET_TESTE).update(JSON.stringify(cotacaoPayload)).digest('hex');
    return { cotacaoPayload, cotacaoToken };
  }

  it('criarFreteB2B grava PIN de coleta e PINs de entrega de 4 dígitos', async () => {
    const origem = { lat: -23.55, lng: -46.63 };
    const destino = { lat: -23.6, lng: -46.7 };
    const res = await fns.criarFreteB2B.run({
      idempotencyKey: 'teste-etapa-03-criacao-0001',
      payload: {
        categoria: 'carro',
        tipoFrete: 'imediato',
        origem: { ...origem, cidade: 'São Paulo' },
        destino: { ...destino, cidade: 'São Paulo' },
        pesoKg: 50,
        valorTotal: 5000,
        ...cotacaoAssinada(origem, destino),
      },
    }, ctx(CLIENTE));

    const freteId = res?.freteId || res?.id;
    expect(freteId, JSON.stringify(res)).toBeTruthy();
    const pins = await lerPins(db.collection('fretes').doc(freteId));
    expect(pins.pinColeta).toMatch(/^\d{4}$/);
    expect(pins.pinEntregas).toHaveLength(1);
    expect(pins.pinEntregas[0]).toMatch(/^\d{4}$/);
  });

  it('aceite de frete antigo sem PIN de coleta gera o PIN', async () => {
    const ref = await criarCenario(freteDisponivel(), motoristaAprovado(), { pinColeta: null, pinEntregas: ['1234'] });
    await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA));
    const pins = await lerPins(ref);
    expect(pins.pinColeta).toMatch(/^\d{4}$/);
    expect(pins.pinEntregas).toEqual(['1234']);
  });

  it('viagem já aceita sem PIN de coleta recebe o PIN ao seguir para a coleta', async () => {
    const ref = await criarCenario(
      freteDisponivel({ status: 'aceito', dispatchStatus: 'encerrado', motoristaId: MOTORISTA }),
      motoristaAprovado({ activeTripId: 'x' }),
      { pinColeta: null, pinEntregas: ['1234'] },
    );
    await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'indo_coleta' }, ctx(MOTORISTA));
    expect((await lerPins(ref)).pinColeta).toMatch(/^\d{4}$/);
  });

  it('não troca um PIN de coleta que já existe', async () => {
    const ref = await criarCenario(freteDisponivel(), motoristaAprovado(), { pinColeta: '4321', pinEntregas: ['1234'] });
    await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA));
    expect((await lerPins(ref)).pinColeta).toBe('4321');
  });

  it('PIN esperado ausente não conta tentativa nem bloqueia a viagem', async () => {
    const ref = await criarCenario(
      freteDisponivel({ status: 'coletando', motoristaId: MOTORISTA, fotosPod: { coleta: 'https://exemplo/foto.jpg' } }),
      motoristaAprovado(),
      { pinColeta: null, pinEntregas: ['1234'] },
    );
    for (let i = 0; i < 4; i++) {
      await esperarErro(fns.validarPinDaEtapa.run({ freteId: ref.id, pin: '0000' }, ctx(MOTORISTA)), 'failed-precondition');
    }
    const frete = (await ref.get()).data();
    expect(frete.tentativasPin || 0).toBe(0);
    expect(frete.bloqueioPin).not.toBe(true);
    expect(frete.status).toBe('coletando');
  });

  it('PIN de coleta correto continua liberando o transporte', async () => {
    const ref = await criarCenario(
      freteDisponivel({ status: 'coletando', motoristaId: MOTORISTA, fotosPod: { coleta: 'https://exemplo/foto.jpg' } }),
      motoristaAprovado(),
      { pinColeta: '5678', pinEntregas: ['1234'] },
    );
    const res = await fns.validarPinDaEtapa.run({ freteId: ref.id, pin: '5678' }, ctx(MOTORISTA));
    expect(res.success).toBe(true);
    expect((await ref.get()).data().status).toBe('em_transporte');
    expect((await lerPins(ref)).pinColeta).toBeNull();
  });
});

// ---------------------------------------------------------
// Correção 2: exceção sem PIN
// ---------------------------------------------------------
describe('correção 2: exceção sem PIN fica pendente para a Torre', () => {
  const freteNaColeta = () => freteDisponivel({
    status: 'coletando',
    motoristaId: MOTORISTA,
    fotosPod: { coleta: 'https://exemplo/foto.jpg' },
  });

  it('sem bloqueio de PIN, a exceção não avança a viagem', async () => {
    const ref = await criarCenario(freteNaColeta(), motoristaAprovado(), { pinColeta: '5678', pinEntregas: ['1234'] });
    const res = await fns.solicitarExcecaoSemPin.run({ freteId: ref.id, motivo: '  Cliente ausente  ' }, ctx(MOTORISTA));
    expect(res).toMatchObject({ success: true, pending: true });

    const frete = (await ref.get()).data();
    expect(frete.status).toBe('coletando');
    expect(frete.excecaoPinPendente).toBe(true);
    expect(frete.excecaoEtapa).toBe('coleta');
    expect(frete.excecaoMotivo).toBe('Cliente ausente');
    expect((await lerPins(ref)).pinColeta).toBe('5678');
  });

  it('o motivo é limitado a 500 caracteres', async () => {
    const ref = await criarCenario(freteNaColeta(), motoristaAprovado(), { pinColeta: '5678' });
    await fns.solicitarExcecaoSemPin.run({ freteId: ref.id, motivo: 'x'.repeat(5000) }, ctx(MOTORISTA));
    expect((await ref.get()).data().excecaoMotivo).toHaveLength(500);
  });

  it('a Torre aprova e só então a viagem avança uma etapa', async () => {
    const ref = await criarCenario(freteNaColeta(), motoristaAprovado(), { pinColeta: '5678', pinEntregas: ['1234'] });
    await fns.solicitarExcecaoSemPin.run({ freteId: ref.id }, ctx(MOTORISTA));
    await fns.aprovarExcecaoPinTorreAdmin.run({ freteId: ref.id, etapa: 'coleta' }, ctx('torre-1', { admin: true }));

    const frete = (await ref.get()).data();
    expect(frete.status).toBe('em_transporte');
    expect(frete.excecaoPinPendente).toBe(false);
  });

  it('não aceita exceção sem a foto da evidência', async () => {
    const ref = await criarCenario(freteDisponivel({ status: 'coletando', motoristaId: MOTORISTA }), motoristaAprovado());
    await esperarErro(fns.solicitarExcecaoSemPin.run({ freteId: ref.id }, ctx(MOTORISTA)), 'failed-precondition');
  });

  it('outro usuário não pode pedir a exceção', async () => {
    const ref = await criarCenario(freteNaColeta(), motoristaAprovado());
    await esperarErro(fns.solicitarExcecaoSemPin.run({ freteId: ref.id }, ctx(INTRUSO)), 'permission-denied');
  });
});

// ---------------------------------------------------------
// Correção 3: askFTI
// ---------------------------------------------------------
describe('correção 3: askFTI no chat operacional', () => {
  const contextoChat = (freteId: string, role = 'admin') => ({
    userId: freteId,
    user: { uid: 'x', role, name: 'Teste' },
    appState: { currentRoute: 'ChatOperacional' },
  });

  const stubIA = () => vi.spyOn(axios, 'post').mockResolvedValue({
    data: { candidates: [{ content: { parts: [{ text: '{"status":"success","type":"text","content":"Resposta da IA","actionRequired":false}' }] } }] },
  });

  const mensagensDoChat = async (ref: any) => (await ref.collection('chat').get()).docs.map((d: any) => d.data());

  it('quem não participa do frete é recusado, não chama a IA e nada é gravado', async () => {
    const ref = await criarCenario(freteDisponivel({ motoristaId: MOTORISTA }), null);
    const ia = stubIA();
    await esperarErro(fns.askFTI.run({ prompt: 'oi', context: contextoChat(ref.id) }, ctx(INTRUSO)), 'permission-denied');
    expect(ia).not.toHaveBeenCalled();
    expect(await mensagensDoChat(ref)).toHaveLength(0);
  });

  it('frete inexistente é recusado', async () => {
    stubIA();
    await esperarErro(fns.askFTI.run({ prompt: 'oi', context: contextoChat('nao-existe') }, ctx(CLIENTE)), 'not-found');
  });

  it('o cliente do frete recebe a resposta gravada no chat', async () => {
    const ref = await criarCenario(freteDisponivel(), null);
    const ia = stubIA();
    const res = await fns.askFTI.run({ prompt: 'Qual o status?', context: contextoChat(ref.id) }, ctx(CLIENTE));
    expect(res.text).toContain('Resposta da IA');
    expect(ia).toHaveBeenCalledTimes(1);
    // O papel declarado pelo app ('admin') é trocado pelo papel real no frete.
    const instrucao = ia.mock.calls[0][1].system_instruction.parts[0].text;
    expect(instrucao).toContain('cliente (Teste)');
    expect(instrucao).not.toContain('admin (Teste)');

    const msgs = await mensagensDoChat(ref);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ texto: 'Resposta da IA', tipoUsuario: 'admin' });
  });

  it('o motorista vinculado e a Torre também podem usar', async () => {
    const ref = await criarCenario(freteDisponivel({ motoristaId: MOTORISTA }), null);
    stubIA();
    await fns.askFTI.run({ prompt: 'oi', context: contextoChat(ref.id) }, ctx(MOTORISTA));
    await fns.askFTI.run({ prompt: 'oi', context: contextoChat(ref.id) }, ctx('torre-1', { admin: true }));
    expect(await mensagensDoChat(ref)).toHaveLength(2);
  });

  it('valida o prompt: vazio, não texto ou longo demais', async () => {
    const ref = await criarCenario(freteDisponivel(), null);
    stubIA();
    await esperarErro(fns.askFTI.run({ prompt: '   ', context: contextoChat(ref.id) }, ctx(CLIENTE)), 'invalid-argument');
    await esperarErro(fns.askFTI.run({ prompt: { x: 1 }, context: contextoChat(ref.id) }, ctx(CLIENTE)), 'invalid-argument');
    await esperarErro(fns.askFTI.run({ prompt: 'a'.repeat(2001), context: contextoChat(ref.id) }, ctx(CLIENTE)), 'invalid-argument');
  });

  it('fora do chat operacional responde sem gravar nada', async () => {
    const ref = await criarCenario(freteDisponivel(), null);
    stubIA();
    const res = await fns.askFTI.run({ prompt: 'oi', context: { userId: ref.id, appState: { currentRoute: 'home' } } }, ctx(INTRUSO));
    expect(res.text).toContain('Resposta da IA');
    expect(await mensagensDoChat(ref)).toHaveLength(0);
  });
});

// ---------------------------------------------------------
// Correção 4: watchdog do mural
// ---------------------------------------------------------
describe('correção 4: watchdogOfertasExpiradas', () => {
  it('encerra fretes do mural com oferta vencida e preserva os demais', async () => {
    const vencido = await criarCenario(freteDisponivel({ ofertaExpiraEm: Timestamp.fromMillis(Date.now() - 60_000) }), null);
    const valido = await criarCenario(freteDisponivel({ ofertaExpiraEm: Timestamp.fromMillis(Date.now() + 10 * 60_000) }), null);
    const aceito = await criarCenario(freteDisponivel({
      status: 'aceito', dispatchStatus: 'encerrado', motoristaId: MOTORISTA,
      ofertaExpiraEm: Timestamp.fromMillis(Date.now() - 60_000),
    }), null);

    await fns.watchdogOfertasExpiradas.run({});

    expect((await vencido.get()).data()).toMatchObject({ status: 'sem_motorista', dispatchStatus: 'encerrado' });
    expect((await valido.get()).data()).toMatchObject({ status: 'disponivel', dispatchStatus: 'mural_aberto' });
    expect((await aceito.get()).data().status).toBe('aceito');
  });

  it('sem fretes vencidos, termina sem erro', async () => {
    await expect(fns.watchdogOfertasExpiradas.run({})).resolves.toBeNull();
  });
});

// ---------------------------------------------------------
// Correção 5: aceite com categoria e peso
// ---------------------------------------------------------
describe('correção 5: aceite valida categoria e peso', () => {
  it('motorista de outra categoria não aceita', async () => {
    const ref = await criarCenario(freteDisponivel({ categoria: 'toco', veiculo: 'toco', pesoKg: 1000 }), motoristaAprovado({ categoria: 'carreta' }));
    const erro = await esperarErro(
      fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA)),
      'failed-precondition',
    );
    expect(erro.details).toMatchObject({ motivo: 'categoria_incompativel' });
    expect((await ref.get()).data()).toMatchObject({ status: 'disponivel' });
    expect((await ref.get()).data().motoristaId).toBeUndefined();
  });

  it('carga acima da capacidade não é aceita', async () => {
    const ref = await criarCenario(freteDisponivel({ categoria: 'moto', veiculo: 'moto', pesoKg: 80 }), motoristaAprovado({ categoria: 'moto' }));
    const erro = await esperarErro(
      fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA)),
      'failed-precondition',
    );
    expect(erro.details).toMatchObject({ motivo: 'peso_excedido' });
  });

  it('motorista sem categoria no cadastro não aceita', async () => {
    const ref = await criarCenario(freteDisponivel(), motoristaAprovado({ categoria: '' }));
    await esperarErro(
      fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA)),
      'failed-precondition',
    );
  });

  it('categoria compatível e peso válido: aceite continua funcionando', async () => {
    const ref = await criarCenario(freteDisponivel({ categoria: 'carreta_ls', veiculo: 'carreta_ls', pesoKg: 25000 }), motoristaAprovado({ categoria: 'carreta' }));
    const res = await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA));
    expect(res).toMatchObject({ success: true, novoStatus: 'aceito' });
    expect((await ref.get()).data()).toMatchObject({ status: 'aceito', motoristaId: MOTORISTA });
  });

  it('aceite repetido pelo mesmo motorista continua idempotente', async () => {
    const ref = await criarCenario(freteDisponivel(), motoristaAprovado());
    await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA));
    const res = await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA));
    expect(res).toMatchObject({ success: true, idempotent: true });
  });
});

// ---------------------------------------------------------
// Etapa 0.4: Torre identificada por claim admin ou UID legado
// ---------------------------------------------------------
describe('etapa 0.4: funções da Torre', () => {
  const freteComExcecao = () => freteDisponivel({
    status: 'coletando',
    motoristaId: MOTORISTA,
    fotosPod: { coleta: 'https://exemplo/foto.jpg' },
  });

  it('o UID legado da Torre aprova exceção mesmo sem o claim (transição)', async () => {
    const autorizacao = requireFn('./lib/autorizacao.js');
    const ref = await criarCenario(freteComExcecao(), motoristaAprovado(), { pinColeta: '5678', pinEntregas: ['1234'] });
    await fns.solicitarExcecaoSemPin.run({ freteId: ref.id }, ctx(MOTORISTA));
    await fns.aprovarExcecaoPinTorreAdmin.run({ freteId: ref.id }, ctx(autorizacao.ADMIN_UIDS_LEGADOS[0]));
    expect((await ref.get()).data().status).toBe('em_transporte');
  });

  it('usuário sem claim admin não aprova nem força etapa', async () => {
    const ref = await criarCenario(freteComExcecao(), motoristaAprovado(), { pinColeta: '5678', pinEntregas: ['1234'] });
    await fns.solicitarExcecaoSemPin.run({ freteId: ref.id }, ctx(MOTORISTA));
    for (const token of [{}, { admin: false }, { admin: 'true' }]) {
      await esperarErro(fns.aprovarExcecaoPinTorreAdmin.run({ freteId: ref.id }, ctx(CLIENTE, token)), 'permission-denied');
      await esperarErro(fns.bypassPinEtapaAdmin.run({ freteId: ref.id }, ctx(MOTORISTA, token)), 'permission-denied');
    }
    expect((await ref.get()).data().status).toBe('coletando');
  });
});

// ---------------------------------------------------------
// Etapa 0.5: proteção das operações ligadas ao pagamento
// ---------------------------------------------------------
describe('etapa 0.5 (A3): aceite durante o reembolso', () => {
  it('frete com estorno em processamento não pode ser aceito', async () => {
    const ref = await criarCenario(freteDisponivel({ statusReembolso: 'processing' }), motoristaAprovado());
    const erro = await esperarErro(
      fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA)),
      'failed-precondition',
    );
    expect(erro.details).toMatchObject({ motivo: 'reembolso_em_andamento' });
    const frete = (await ref.get()).data();
    expect(frete.status).toBe('disponivel');
    expect(frete.motoristaId).toBeUndefined();
  });

  it('frete já reembolsado não pode ser aceito', async () => {
    const ref = await criarCenario(freteDisponivel({ reembolsado: true }), motoristaAprovado());
    await esperarErro(
      fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA)),
      'failed-precondition',
    );
  });

  it('estorno que falhou e foi liberado não impede o aceite', async () => {
    const ref = await criarCenario(freteDisponivel({ statusReembolso: 'failed' }), motoristaAprovado());
    const res = await fns.alterarStatusOperacionalMotorista.run({ freteId: ref.id, novoStatus: 'aceito' }, ctx(MOTORISTA));
    expect(res).toMatchObject({ success: true, novoStatus: 'aceito' });
  });
});

describe('etapa 0.5 (A2): mudança de valor invalida o link de pagamento', () => {
  const linkAntigo = {
    checkoutUrl: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=antiga',
    checkoutPreferenceId: 'antiga',
    checkoutExpiraEm: Date.now() + 10 * 60 * 1000,
    checkoutValor: 5000,
  };

  it('reprecificarFreteB2B apaga o link antigo e muda o valor', async () => {
    const ref = await criarCenario({
      clienteId: CLIENTE,
      status: 'aguardando_pagamento',
      pagamentoStatus: 'pendente',
      categoria: 'carro',
      veiculo: 'carro',
      distanciaRealKm: 20,
      valorTotal: 5000,
      paradas: [],
      ...linkAntigo,
    }, null);
    await fns.reprecificarFreteB2B.run({ freteId: ref.id, novoValorTotal: 6000 }, ctx(CLIENTE));
    const frete = (await ref.get()).data();
    expect(frete.valorTotal).toBe(6000);
    expect(frete.checkoutUrl).toBeUndefined();
    expect(frete.checkoutPreferenceId).toBeUndefined();
    expect(frete.checkoutExpiraEm).toBeUndefined();
    expect(frete.checkoutValor).toBeUndefined();
  });

  it('frete com pagamento aprovado continua sem reprecificação (sem mudança)', async () => {
    const ref = await criarCenario(freteDisponivel({ valorTotal: 5000, ...linkAntigo }), null);
    await esperarErro(fns.reprecificarFreteB2B.run({ freteId: ref.id, novoValorTotal: 6000 }, ctx(CLIENTE)), 'failed-precondition');
    expect((await ref.get()).data().checkoutUrl).toBe(linkAntigo.checkoutUrl);
  });
});
