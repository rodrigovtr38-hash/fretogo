// =========================================================
// Etapa 0.4: auditoria do fluxo de pagamentos (/api) nos emuladores
// de Firestore e Auth. Executar com: npm run test:integracao
//
// O Mercado Pago NUNCA é chamado: o fetch para api.mercadopago.com é
// substituído por respostas simuladas. Nenhum valor real é cobrado.
//
// Grupos:
// 1) Comportamento atual que deve ser preservado.
// 2) Achados da auditoria (it.fails): comportamento incorreto documentado.
//    A correção mexe em regra financeira e depende de aprovação específica.
//    Quando corrigido, o it.fails passa a falhar e vira teste obrigatório.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = 'demo-fretogo';
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.MERCADO_PAGO_ACCESS_TOKEN = 'token-ficticio-apenas-para-teste';
process.env.PUBLIC_APP_URL = 'https://www.fretogo.com.br';

const fetchReal = globalThis.fetch;
let db: ReturnType<typeof getFirestore>;
let auth: ReturnType<typeof getAuth>;
let pagamento: any;
let webhook: any;
let reembolso: any;
let QA_EMAIL: string;

const CLIENTE = 'cliente-pag-1';
const OUTRO = 'cliente-pag-2';

// ---------- utilidades ----------

function respostaFalsa() {
  const res: any = { statusCode: 200, headers: {}, body: undefined };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: unknown) => { res.body = b; return res; };
  res.send = (b: unknown) => { res.body = b; return res; };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; };
  return res;
}

async function chamar(handler: any, req: Record<string, unknown>) {
  const res = respostaFalsa();
  await handler({ method: 'POST', headers: {}, query: {}, body: {}, ...req }, res);
  return res;
}

async function limpar() {
  const fs = process.env.FIRESTORE_EMULATOR_HOST;
  const au = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  await fetchReal(`http://${fs}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetchReal(`http://${au}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
}

/** Cria o usuário no emulador de Auth e devolve um ID token verdadeiro do emulador. */
async function tokenDe(uid: string, opcoes: { claims?: Record<string, unknown>; email?: string; emailVerified?: boolean } = {}) {
  await auth.createUser({ uid, email: opcoes.email, emailVerified: opcoes.emailVerified ?? false });
  if (opcoes.claims) await auth.setCustomUserClaims(uid, opcoes.claims);
  const custom = await auth.createCustomToken(uid);
  const r = await fetchReal(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=chave-ficticia`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: custom, returnSecureToken: true }) },
  );
  const dados: any = await r.json();
  if (!dados.idToken) throw new Error(`Falha ao gerar token no emulador: ${JSON.stringify(dados)}`);
  return `Bearer ${dados.idToken}`;
}

type RespostaMP = { status?: number; body: unknown; aoChamar?: () => Promise<void> };

/** Substitui só as chamadas ao Mercado Pago; o resto (emuladores) passa direto. */
function simularMercadoPago(rotas: Record<string, RespostaMP>) {
  const chamadas: { url: string; init?: any }[] = [];
  vi.stubGlobal('fetch', async (url: any, init?: any) => {
    const texto = String(url);
    if (!texto.startsWith('https://api.mercadopago.com/')) return fetchReal(url, init);
    chamadas.push({ url: texto, init });
    const caminho = texto.replace('https://api.mercadopago.com', '');
    const rota = Object.entries(rotas).find(([prefixo]) => caminho.startsWith(prefixo));
    if (!rota) return new Response(JSON.stringify({ message: 'not_found' }), { status: 404 });
    await rota[1].aoChamar?.();
    return new Response(JSON.stringify(rota[1].body), { status: rota[1].status ?? 200 });
  });
  return chamadas;
}

const pagamentoMP = (id: string, freteId: string, extra: Record<string, unknown> = {}) => ({
  id: Number(id),
  status: 'approved',
  transaction_amount: 300,
  currency_id: 'BRL',
  external_reference: freteId,
  metadata: { frete_id: freteId, cliente_id: CLIENTE },
  ...extra,
});

const notificacao = (id: string) => ({ query: { type: 'payment', 'data.id': id } });

async function criarFrete(id: string, dados: Record<string, unknown>) {
  await db.collection('fretes').doc(id).set({
    clienteId: CLIENTE,
    status: 'aguardando_pagamento',
    pagamentoStatus: 'pendente',
    tipoFrete: 'imediato',
    valorTotal: 300,
    ...dados,
  });
  return db.collection('fretes').doc(id);
}

const lerFrete = async (id: string) => (await db.collection('fretes').doc(id).get()).data() as any;

// ---------- ciclo ----------

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  const app = getApps()[0] || initializeApp({ projectId: PROJECT_ID });
  db = getFirestore(app);
  auth = getAuth(app);
  pagamento = (await import('../../api/pagamento.js')).default;
  webhook = (await import('../../api/webhook.js')).default;
  reembolso = (await import('../../api/reembolso.js')).default;
  QA_EMAIL = (await import('../../api/_lib/autorizacao.js')).QA_EMAILS_LEGADOS[0];
});

beforeEach(async () => {
  await limpar();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// =========================================================
// 1) COMPORTAMENTO ATUAL A PRESERVAR
// =========================================================

describe('/api/pagamento (Checkout Pro)', () => {
  it('exige login e só o dono do frete gera o checkout', async () => {
    await criarFrete('f-dono', {});
    expect((await chamar(pagamento, { body: { idPedido: 'f-dono' } })).statusCode).toBe(401);
    const res = await chamar(pagamento, { headers: { authorization: await tokenDe(OUTRO) }, body: { idPedido: 'f-dono' } });
    expect(res.statusCode).toBe(403);
  });

  it('cria a preferência com o valor do banco (não do navegador) e chave de idempotência', async () => {
    await criarFrete('f-pref', { valorTotal: 321.456 });
    const chamadas = simularMercadoPago({
      '/checkout/preferences': { body: { id: 'pref-1', init_point: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1' } },
    });
    const res = await chamar(pagamento, {
      headers: { authorization: await tokenDe(CLIENTE) },
      body: { idPedido: 'f-pref', valorTotal: 1, titulo: 'Frete teste' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.url).toContain('mercadopago.com.br');
    const enviado = JSON.parse(chamadas[0].init.body);
    expect(enviado.items[0].unit_price).toBe(321.46);
    expect(enviado.external_reference).toBe('f-pref');
    expect(enviado.notification_url).toBe('https://www.fretogo.com.br/api/webhook');
    // Etapa 1.2: o retorno do pagamento continua em /cliente?order=<frete> (rota preservada).
    for (const tipo of ['success', 'failure', 'pending']) {
      expect(new URL(enviado.back_urls[tipo]).pathname + new URL(enviado.back_urls[tipo]).search).toBe('/cliente?order=f-pref');
    }
    expect(chamadas[0].init.headers['X-Idempotency-Key']).toMatch(/^[a-f0-9]{64}$/);
    expect(await lerFrete('f-pref')).toMatchObject({ pagamentoStatus: 'processando', checkoutPreferenceId: 'pref-1', checkoutLock: false });
  });

  it('reaproveita o checkout ainda válido sem chamar o Mercado Pago de novo', async () => {
    await criarFrete('f-reuso', {
      checkoutUrl: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-x',
      checkoutExpiraEm: Date.now() + 10 * 60 * 1000,
    });
    const chamadas = simularMercadoPago({});
    const res = await chamar(pagamento, { headers: { authorization: await tokenDe(CLIENTE) }, body: { idPedido: 'f-reuso' } });
    expect(res.body).toMatchObject({ success: true, reused: true });
    expect(chamadas).toHaveLength(0);
  });

  it('conta de QA por claim isQA aprova em modo simulado, sem Mercado Pago, isolada como QA', async () => {
    await criarFrete('f-qa', {});
    const chamadas = simularMercadoPago({});
    const res = await chamar(pagamento, {
      headers: { authorization: await tokenDe(CLIENTE, { claims: { isQA: true } }) },
      body: { idPedido: 'f-qa' },
    });
    expect(res.statusCode).toBe(200);
    expect(chamadas).toHaveLength(0);
    const frete = await lerFrete('f-qa');
    expect(frete).toMatchObject({ status: 'disponivel', pagamentoStatus: 'aprovado', isQA: true });
    expect(frete.pagamentoId).toMatch(/^QA_BYPASS_/);
    expect(new URL(res.body.url).pathname + new URL(res.body.url).search).toBe('/cliente?order=f-qa');
  });

  it('e-mail legado de QA verificado continua valendo (transição); não verificado, não', async () => {
    await criarFrete('f-qa-legado', {});
    await criarFrete('f-qa-nao-verificado', { clienteId: OUTRO });
    simularMercadoPago({ '/checkout/preferences': { body: { id: 'p', init_point: 'https://www.mercadopago.com.br/x' } } });

    await chamar(pagamento, {
      headers: { authorization: await tokenDe(CLIENTE, { email: QA_EMAIL, emailVerified: true }) },
      body: { idPedido: 'f-qa-legado' },
    });
    expect((await lerFrete('f-qa-legado')).pagamentoId).toMatch(/^QA_BYPASS_/);

    await chamar(pagamento, {
      headers: { authorization: await tokenDe(OUTRO, { email: `outro.${QA_EMAIL}`, emailVerified: true }) },
      body: { idPedido: 'f-qa-nao-verificado' },
    });
    expect((await lerFrete('f-qa-nao-verificado')).pagamentoStatus).toBe('processando');
  });
});

describe('/api/webhook (notificação do Mercado Pago)', () => {
  it('pagamento aprovado com valor certo libera o frete para o feed', async () => {
    await criarFrete('f-ok', {});
    simularMercadoPago({ '/v1/payments/1001': { body: pagamentoMP('1001', 'f-ok') } });
    const res = await chamar(webhook, notificacao('1001'));
    expect(res.statusCode).toBe(200);
    expect(await lerFrete('f-ok')).toMatchObject({
      status: 'disponivel', pagamentoStatus: 'aprovado', dispatchStatus: 'aberto_no_feed', pagamentoId: '1001',
    });
  });

  it('notificação repetida é idempotente (uma só mensagem de confirmação)', async () => {
    await criarFrete('f-dup', {});
    simularMercadoPago({ '/v1/payments/1002': { body: pagamentoMP('1002', 'f-dup') } });
    await chamar(webhook, notificacao('1002'));
    await chamar(webhook, notificacao('1002'));
    const chat = await db.collection('fretes').doc('f-dup').collection('chat').get();
    expect(chat.size).toBe(1);
  });

  it('valor divergente não libera o frete e marca reembolso pendente', async () => {
    await criarFrete('f-div', {});
    simularMercadoPago({ '/v1/payments/1003': { body: pagamentoMP('1003', 'f-div', { transaction_amount: 1 }) } });
    await chamar(webhook, notificacao('1003'));
    expect(await lerFrete('f-div')).toMatchObject({
      status: 'cancelado', dispatchStatus: 'encerrado_divergencia_financeira', statusReembolso: 'pending',
    });
  });

  it('notificação forjada é neutralizada pela consulta ao Mercado Pago (sem assinatura)', async () => {
    await criarFrete('f-forjado', {});
    simularMercadoPago({});
    const res = await chamar(webhook, { ...notificacao('9999'), body: { status: 'approved', external_reference: 'f-forjado' } });
    expect(res.statusCode).toBe(502);
    expect((await lerFrete('f-forjado')).pagamentoStatus).toBe('pendente');
  });

  it('pagamento de outro cliente (metadata) não é aplicado', async () => {
    await criarFrete('f-cli', {});
    simularMercadoPago({ '/v1/payments/1004': { body: pagamentoMP('1004', 'f-cli', { metadata: { frete_id: 'f-cli', cliente_id: OUTRO } }) } });
    const res = await chamar(webhook, notificacao('1004'));
    expect(res.statusCode).toBe(500);
    expect((await lerFrete('f-cli')).pagamentoStatus).toBe('pendente');
  });
});

describe('/api/reembolso', () => {
  const fretePagoQA = (extra: Record<string, unknown> = {}) => ({
    status: 'disponivel', pagamentoStatus: 'aprovado', pagamentoId: 'QA_BYPASS_teste', ...extra,
  });

  it('outro usuário não reembolsa; operação com motorista fica bloqueada', async () => {
    await criarFrete('f-r1', fretePagoQA());
    await criarFrete('f-r2', fretePagoQA({ status: 'aceito', motoristaId: 'm1' }));
    expect((await chamar(reembolso, { headers: { authorization: await tokenDe(OUTRO) }, body: { idPedido: 'f-r1' } })).statusCode).toBe(403);
    const res = await chamar(reembolso, { headers: { authorization: await tokenDe(CLIENTE) }, body: { idPedido: 'f-r2' } });
    expect(res.body.error).toBe('REEMBOLSO_BLOQUEADO_OPERACAO_ATIVA');
  });

  it('reembolso de pagamento de QA exige conta de QA ou Torre', async () => {
    await criarFrete('f-r3', fretePagoQA());
    const comum = await chamar(reembolso, { headers: { authorization: await tokenDe(CLIENTE) }, body: { idPedido: 'f-r3' } });
    expect(comum.body.error).toBe('HOMOLOGACAO_NAO_AUTORIZADA');

    const torre = await chamar(reembolso, { headers: { authorization: await tokenDe('torre-1', { claims: { admin: true } }) }, body: { idPedido: 'f-r3' } });
    expect(torre.body).toMatchObject({ success: true, sandbox: true });
    expect(await lerFrete('f-r3')).toMatchObject({ reembolsado: true, status: 'cancelado', statusReembolso: 'approved_test' });
  });

  it('reembolso real chama o Mercado Pago com chave de idempotência e é idempotente', async () => {
    await criarFrete('f-r4', fretePagoQA({ pagamentoId: '2001' }));
    const chamadas = simularMercadoPago({ '/v1/payments/2001/refunds': { body: { id: 1, status: 'approved' } } });
    const token = await tokenDe(CLIENTE);
    expect((await chamar(reembolso, { headers: { authorization: token }, body: { idPedido: 'f-r4' } })).body).toMatchObject({ success: true });
    expect((await chamar(reembolso, { headers: { authorization: token }, body: { idPedido: 'f-r4' } })).body).toMatchObject({ alreadyRefunded: true });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].init.headers['X-Idempotency-Key']).toMatch(/^[a-f0-9]{64}$/);
  });
});

// =========================================================
// 2) ACHADOS DA AUDITORIA (it.fails = comportamento incorreto hoje)
// =========================================================

describe('achados da auditoria financeira (aguardam aprovação para correção)', () => {
  it.fails('A1: cartão recusado na 1ª tentativa e aprovado na 2ª deveria liberar o frete', async () => {
    // Hoje: a recusa marca o frete como "expirado"; a aprovação seguinte cai em
    // "aprovação tardia", cancela o frete e deixa reembolso pendente.
    await criarFrete('f-a1', {});
    simularMercadoPago({
      '/v1/payments/3001': { body: pagamentoMP('3001', 'f-a1', { status: 'rejected' }) },
      '/v1/payments/3002': { body: pagamentoMP('3002', 'f-a1') },
    });
    await chamar(webhook, notificacao('3001'));
    await chamar(webhook, notificacao('3002'));
    expect(await lerFrete('f-a1')).toMatchObject({ status: 'disponivel', pagamentoStatus: 'aprovado' });
  });

  it.fails('A2: checkout reaproveitado deveria ser descartado quando o valor do frete mudou', async () => {
    // Hoje: atualizarFreteB2B muda o valor mas não limpa checkoutUrl; o pagamento
    // devolve o link antigo (valor antigo) e o webhook cancela por divergência.
    await criarFrete('f-a2', {
      valorTotal: 450, // valor novo após edição
      checkoutUrl: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=antiga-300',
      checkoutExpiraEm: Date.now() + 10 * 60 * 1000,
    });
    simularMercadoPago({ '/checkout/preferences': { body: { id: 'nova', init_point: 'https://www.mercadopago.com.br/nova' } } });
    const res = await chamar(pagamento, { headers: { authorization: await tokenDe(CLIENTE) }, body: { idPedido: 'f-a2' } });
    expect(res.body.reused).not.toBe(true);
  });

  it.fails('A3: reembolso não deveria cancelar uma viagem aceita enquanto o estorno era processado', async () => {
    // Hoje: a checagem de motorista acontece só antes da chamada ao Mercado Pago;
    // a finalização cancela o frete e apaga o motorista mesmo que ele tenha aceitado
    // no intervalo, sem liberar o cadastro dele.
    await criarFrete('f-a3', { status: 'disponivel', pagamentoStatus: 'aprovado', pagamentoId: '4001' });
    simularMercadoPago({
      '/v1/payments/4001/refunds': {
        body: { id: 1, status: 'approved' },
        aoChamar: async () => {
          await db.collection('fretes').doc('f-a3').update({ status: 'aceito', motoristaId: 'motorista-x' });
        },
      },
    });
    await chamar(reembolso, { headers: { authorization: await tokenDe(CLIENTE) }, body: { idPedido: 'f-a3' } });
    expect(await lerFrete('f-a3')).toMatchObject({ status: 'aceito', motoristaId: 'motorista-x' });
  });
});
