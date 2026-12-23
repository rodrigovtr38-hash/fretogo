// =========================================================
// Fase E3 (T6): "Fretes para minha frota" (functions/modulos/fretes-frota.js)
// contra os emuladores de Firestore, Auth e Storage.
// Executar: npm run test:integracao (usa firebase.testes.json).
// Projeto demo-fretogo: nenhum serviço real é acessado. Os fretes são gravados
// direto no emulador já pagos (sem Mercado Pago).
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

const CNPJ_A = '11222333000181';
const CNPJ_B = '11444777000161';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('crlv-de-teste')]);
const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token: { email: `${uid}@exemplo.test`, ...token } } });
const TORRE = ctx('torre', { admin: true });
const daquiA = (dias: number) => new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);

async function erroDe(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (e: any) {
    return e;
  }
  throw new Error('esperava erro');
}

async function limpar() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  if (admin) await admin.storage().bucket().deleteFiles({ force: true });
}

async function registrar(uid: string) {
  await admin.auth().createUser({ uid, email: `${uid}@exemplo.test` });
  return fns.registrarUsuario.run({ nome: `Usuário ${uid}`, telefone: '11988887777', aceiteTermos: true }, ctx(uid));
}

async function criarOrg(uid: string, capacidades: Record<string, boolean>, documento = CNPJ_A, aprovada = true) {
  const { organizacaoId } = await fns.criarOrganizacao.run({
    organizacao: { razaoSocial: `Transportes ${uid} Ltda`, tipoDocumento: 'CNPJ', documento, telefone: '1133334444', capacidades },
  }, ctx(uid));
  if (aprovada) await db.doc(`organizacoes/${organizacaoId}`).set({ verificacao: { status: 'aprovada', motivo: null } }, { merge: true });
  return organizacaoId as string;
}

async function crlv(uid: string) {
  const r = await fns.enviarDocumentoVerificacao.run({ tipo: 'crlv', contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, ctx(uid));
  return { tipo: 'crlv', caminho: r.caminho };
}

const TRUCK = { categoria: 'truck', composicao: 'rigido', eixos: 3, carroceria: 'bau', pbtKg: 23000, capacidadeKg: 10000, placas: ['ABC1D23'], identificacao: 'Truck 01' };

async function veiculoAprovado(orgId: string, dono: string, veiculo = TRUCK) {
  const { veiculoId } = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo, documentos: [await crlv(dono)] }, ctx(dono));
  const v = (await db.doc(`organizacoes/${orgId}/veiculos/${veiculoId}`).get()).data();
  await fns.decidirVerificacao.run({ verificacaoId: v.verificacao.verificacaoId, decisao: 'aprovada' }, TORRE);
  return veiculoId as string;
}

/** Motorista com vínculo ativo na frota e cadastro de motorista aprovado (app atual). */
async function motoristaDaFrota(orgId: string, dono: string, uid: string, cnh = 'C', aprovado = true) {
  await registrar(uid);
  await fns.vincularMotoristaFrota.run({ organizacaoId: orgId, email: `${uid}@exemplo.test` }, ctx(dono));
  await fns.responderVinculoFrota.run({ organizacaoId: orgId, resposta: 'aceitar', cnh: { categoria: cnh, validade: daquiA(700) } }, ctx(uid));
  if (aprovado) await db.doc(`motoristas_cadastros/${uid}`).set({ nome: `Motorista ${uid}`, status: 'aprovado', categoria: 'carro', whatsapp: '11977776666', online: false });
}

async function criarFrete(id: string, extra: Record<string, unknown> = {}) {
  await db.doc(`fretes/${id}`).set({
    clienteId: 'cliente_x', clienteZap: '11900000000', clienteNome: 'Cliente X', empresaDocumento: '00000000000191',
    categoria: 'truck', veiculo: 'truck', pesoKg: 8000, tipoCarga: 'Carga seca', cidadeOrigem: 'Guarulhos', cidadeDestinoFormatada: 'Curitiba',
    distanciaRealKm: 410, valorMotorista: 3200, valorTotal: 3800, taxaFreto: 15, tipoFrete: 'imediato',
    status: 'disponivel', pagamentoStatus: 'aprovado', dispatchStatus: 'buscando', motoristaId: null,
    ...extra,
  });
  await db.doc(`fretes/${id}/secrets/pins`).set({ pinColeta: '4321', pinEntregas: ['1111'] });
}

const doc = async (caminho: string) => (await db.doc(caminho).get()).data();

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(limpar);

describe('fretes para minha frota', () => {
  let orgId: string;
  let veiculoId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { prestaFrete: true });
    veiculoId = await veiculoAprovado(orgId, 'dono');
  });

  it('lista só fretes abertos, pagos e compatíveis com a frota, sem contato nem PIN do cliente', async () => {
    await criarFrete('ok');
    await criarFrete('pesado', { pesoKg: 11000 }); // passa da capacidade cadastrada (10.000 kg)
    await criarFrete('carreta', { categoria: 'carreta', veiculo: 'carreta' });
    await criarFrete('sem_pagamento', { pagamentoStatus: 'pendente' });
    await criarFrete('aceito', { status: 'aceito', motoristaId: 'outro' });
    await criarFrete('reembolso', { statusReembolso: 'processing' });
    await criarFrete('qa', { isQA: true });
    await criarFrete('vencido', { ofertaExpiraEm: Date.now() - 1000 });
    await criarFrete('proprio', { organizacaoId: orgId });

    const r = await fns.listarFretesParaFrota.run({ organizacaoId: orgId }, ctx('dono'));
    expect(r.veiculosAprovados).toBe(1);
    expect(r.fretes.map((f: any) => f.id)).toEqual(['ok']);
    expect(r.fretes[0]).toMatchObject({ categoria: 'truck', pesoKg: 8000, cidadeOrigem: 'Guarulhos', cidadeDestino: 'Curitiba', valorTransportador: 3200, veiculosCompativeis: [veiculoId] });
    const texto = JSON.stringify(r);
    for (const segredo of ['11900000000', 'Cliente X', '00000000000191', '4321', 'cliente_x']) expect(texto).not.toContain(segredo);
  });

  it('sem veículo aprovado não lista; precisa ser membro ativo de empresa com frota', async () => {
    await criarFrete('ok');
    await registrar('dono_b');
    const orgSemVeiculo = await criarOrg('dono_b', { prestaFrete: true }, CNPJ_B);
    expect(await fns.listarFretesParaFrota.run({ organizacaoId: orgSemVeiculo }, ctx('dono_b'))).toEqual({ fretes: [], veiculosAprovados: 0 });
    expect((await erroDe(fns.listarFretesParaFrota.run({ organizacaoId: orgId }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.listarFretesParaFrota.run({ organizacaoId: orgId }, {}))).code).toBe('unauthenticated');
    await registrar('so_contrata');
    const orgContratante = await criarOrg('so_contrata', { contrataFrete: true }, '11555666000122');
    expect((await erroDe(fns.listarFretesParaFrota.run({ organizacaoId: orgContratante }, ctx('so_contrata')))).code).toBe('failed-precondition');
  });

  it('atende com veículo e motorista da frota: mesmo aceite, preço intacto, viagem no app do motorista', async () => {
    await criarFrete('f1');
    await motoristaDaFrota(orgId, 'dono', 'mot');
    const r = await fns.atenderFreteComFrota.run({ organizacaoId: orgId, freteId: 'f1', veiculoId, motoristaUid: 'mot' }, ctx('dono'));
    expect(r).toMatchObject({ success: true, novoStatus: 'aceito', idempotente: false });

    const frete = await doc('fretes/f1');
    expect(frete).toMatchObject({
      status: 'aceito', dispatchStatus: 'encerrado', motoristaId: 'mot', motoristaPlaca: 'ABC1D23', placa: 'ABC1D23', motoristaVeiculo: 'Truck 01',
      // Preço e comissão não mudam.
      valorMotorista: 3200, valorTotal: 3800, taxaFreto: 15, pagamentoStatus: 'aprovado',
      frota: { organizacaoId: orgId, organizacaoNome: 'Transportes dono Ltda', veiculoId, placa: 'ABC1D23', motoristaUid: 'mot', designadoPor: 'dono', repasse: 'a_definir', cnhExigida: 'C' },
    });
    expect(await doc('motoristas_cadastros/mot')).toMatchObject({ status: 'aprovado', activeTripId: 'f1', freteAtualId: 'f1', disponivel: false, state: 'aceitou' });
    expect((await db.doc('motoristas_online/mot').get()).exists).toBe(false);
    expect((await doc('fretes/f1/secrets/pins')).pinColeta).toBe('4321');

    // Idempotente para a mesma empresa e motorista.
    expect((await fns.atenderFreteComFrota.run({ organizacaoId: orgId, freteId: 'f1', veiculoId, motoristaUid: 'mot' }, ctx('dono'))).idempotente).toBe(true);

    // O motorista designado continua a viagem pelo fluxo atual (mesma Function do app).
    const indo = await fns.alterarStatusOperacionalMotorista.run({ freteId: 'f1', novoStatus: 'indo_coleta' }, ctx('mot'));
    expect(indo).toMatchObject({ success: true });
    expect((await doc('fretes/f1')).status).toBe('indo_coleta');
  });

  it('concorrência: depois do aceite da frota o autônomo não aceita, e vice-versa', async () => {
    await criarFrete('f1');
    await criarFrete('f2');
    await motoristaDaFrota(orgId, 'dono', 'mot');
    await db.doc('motoristas_cadastros/autonomo').set({ nome: 'Autônomo', status: 'aprovado', categoria: 'truck', online: true, disponivel: true });

    await fns.atenderFreteComFrota.run({ organizacaoId: orgId, freteId: 'f1', veiculoId, motoristaUid: 'mot' }, ctx('dono'));
    expect((await erroDe(fns.alterarStatusOperacionalMotorista.run({ freteId: 'f1', novoStatus: 'aceito' }, ctx('autonomo')))).code).toBe('already-exists');

    await fns.alterarStatusOperacionalMotorista.run({ freteId: 'f2', novoStatus: 'aceito' }, ctx('autonomo'));
    await db.doc('motoristas_cadastros/mot').set({ activeTripId: null, currentTripId: null, freteAtualId: null }, { merge: true });
    expect((await erroDe(fns.atenderFreteComFrota.run({ organizacaoId: orgId, freteId: 'f2', veiculoId, motoristaUid: 'mot' }, ctx('dono')))).code).toBe('already-exists');
    expect((await doc('fretes/f2')).motoristaId).toBe('autonomo');
  });

  it('recusa veículo, motorista e empresa inaptos', async () => {
    await criarFrete('f1');
    await motoristaDaFrota(orgId, 'dono', 'cnh_b', 'B');
    await motoristaDaFrota(orgId, 'dono', 'sem_cadastro', 'C', false);
    await motoristaDaFrota(orgId, 'dono', 'ocupado', 'C');
    await db.doc('motoristas_cadastros/ocupado').set({ activeTripId: 'outro_frete' }, { merge: true });
    await registrar('fora');
    const carreta = await veiculoAprovado(orgId, 'dono', { categoria: 'carreta', composicao: 'cavalo_semirreboque', eixos: 5, carroceria: 'sider', pbtKg: 45000, capacidadeKg: 30000, placas: ['DEF2E34', 'GHI3F45'], identificacao: 'Carreta' } as any);
    const atender = (extra: Record<string, unknown>, quem = 'dono') => fns.atenderFreteComFrota.run({ organizacaoId: orgId, freteId: 'f1', veiculoId, motoristaUid: 'mot', ...extra }, ctx(quem));

    const casos: Array<[Record<string, unknown>, RegExp]> = [
      [{ motoristaUid: 'cnh_b' }, /exige CNH C/],
      [{ motoristaUid: 'sem_cadastro' }, /cadastro de motorista aprovado/],
      [{ motoristaUid: 'ocupado' }, /outra viagem/],
      [{ motoristaUid: 'fora' }, /não está ativo na frota/],
      [{ veiculoId: carreta, motoristaUid: 'ocupado' }, /categoria|veículo/i],
      [{ veiculoId: 'nao_existe', motoristaUid: 'cnh_b' }, /não encontrado/],
    ];
    for (const [extra, motivo] of casos) {
      const e = await erroDe(atender(extra));
      expect(e.code, JSON.stringify(extra)).toBe('failed-precondition');
      expect(e.message, JSON.stringify(extra)).toMatch(motivo);
    }
    expect((await doc('fretes/f1')).status).toBe('disponivel');

    // Papéis: financeiro não aceita; outra empresa não usa esta frota.
    await registrar('financeiro');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: 'financeiro@exemplo.test', papel: 'financeiro' }, ctx('dono'));
    expect((await erroDe(atender({ motoristaUid: 'cnh_b' }, 'financeiro'))).code).toBe('permission-denied');
    await registrar('dono_b');
    await criarOrg('dono_b', { prestaFrete: true }, CNPJ_B);
    expect((await erroDe(atender({}, 'dono_b'))).code).toBe('permission-denied');

    // Empresa ainda não aprovada pela Torre não atende.
    await db.doc(`organizacoes/${orgId}`).set({ verificacao: { status: 'pendente' } }, { merge: true });
    expect((await erroDe(atender({ motoristaUid: 'cnh_b' }))).message).toMatch(/aprovada pela Torre/);
  });

  it('frete da própria empresa, de teste (QA) ou sem pagamento não é atendido', async () => {
    await motoristaDaFrota(orgId, 'dono', 'mot');
    await criarFrete('proprio', { organizacaoId: orgId });
    await criarFrete('qa', { isQA: true });
    await criarFrete('pendente', { pagamentoStatus: 'pendente' });
    const atender = (freteId: string) => fns.atenderFreteComFrota.run({ organizacaoId: orgId, freteId, veiculoId, motoristaUid: 'mot' }, ctx('dono'));
    expect((await erroDe(atender('proprio'))).message).toMatch(/ela mesma publicou/);
    expect((await erroDe(atender('qa'))).code).toBe('permission-denied');
    expect((await erroDe(atender('pendente'))).message).toMatch(/Pagamento/);
    expect((await erroDe(atender('nao_existe'))).code).toBe('not-found');
  });
});
