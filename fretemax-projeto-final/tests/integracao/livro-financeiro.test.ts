// =========================================================
// E5-2: livro financeiro dos dois mercados (functions/modulos/livro-financeiro.js)
// contra os emuladores. Lançamentos por acréscimo, sem duplicar, permissões e
// separação Serviços × Fretes. Nada é cobrado nem pago.
// Executar: npm run test:integracao. Projeto demo-fretogo.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import { assinarPelasDuasPartes } from './_contrato';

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
const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token: { email: `${uid}@exemplo.test`, ...token } } });
const daquiA = (dias: number) => new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
// Dia da semana que não é o de amanhã (a vaga de um dia só, amanhã, fica sem dia de trabalho em qualquer data).
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const outroDiaQueAmanha = () => DIAS[(new Date(`${daquiA(1)}T12:00:00Z`).getUTCDay() + 1) % 7];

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
}

async function registrar(uid: string) {
  await admin.auth().createUser({ uid, email: `${uid}@exemplo.test` });
  return fns.registrarUsuario.run({ nome: `Pessoa ${uid}`, telefone: '11988887777', aceiteTermos: true }, ctx(uid));
}

async function criarOrg(uid: string, capacidades: Record<string, boolean>, documento = CNPJ_A) {
  const { organizacaoId } = await fns.criarOrganizacao.run({
    organizacao: { razaoSocial: `Logística ${uid} Ltda`, tipoDocumento: 'CNPJ', documento, telefone: '1133334444', capacidades },
  }, ctx(uid));
  return organizacaoId as string;
}

// Campinas: o serviço fica no centro; o prestador mora perto.
const TODOS_OS_DIAS = Object.fromEntries(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].map(d => [d, [{ inicio: '06:00', fim: '18:00' }]]));
const PERFIL = (extra: Record<string, unknown> = {}) => ({
  funcoes: ['carga_descarga', 'conferente'],
  regiao: { cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06 },
  raioKm: 25,
  disponibilidade: TODOS_OS_DIAS,
  preferencias: { transporte: 'publico', alimentacao: 'fornecida_pela_empresa' },
  cpf: '52998224725',
  ...extra,
});

/** Prestador com cadastro aprovado pela Torre (a decisão da Torre é coberta em cadastro.test.ts). */
async function ajudante(uid: string, extra: Record<string, unknown> = {}, status = 'aprovada') {
  await registrar(uid);
  await fns.salvarPerfilPrestador.run({ perfil: PERFIL(extra) }, ctx(uid));
  await db.doc(`prestadores/${uid}`).set({ verificacao: { status, motivo: null } }, { merge: true });
}

const VAGA = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Descarga de caminhão no CD',
  descricao: 'Descarga de caixas e conferência da nota.',
  funcoes: ['carga_descarga'],
  quantidade: 2,
  cidade: 'Campinas',
  uf: 'SP',
  local: { lat: -22.9071, lng: -47.0632 },
  inicio: daquiA(3),
  fim: daquiA(9),
  diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'],
  turno: { inicio: '07:00', fim: '16:00' },
  alimentacao: 'fornecida',
  transporte: 'vale_transporte',
  epis: ['bota', 'luva'],
  episFornecidos: true,
  requisitos: 'Experiência com carga pesada.',
  valorDiaria: 150,
  endereco: 'Rua do Centro de Distribuição, 100',
  contato: 'Portaria (19) 3333-0000',
  ...extra,
});

const doc = async (caminho: string) => (await db.doc(caminho).get()).data();

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});


import { createHash } from 'crypto';

beforeEach(limpar);

const TORRE = ctx('torre', { admin: true });
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** Vaga publicada, aj1 candidato e selecionado (o contrato v1 é gerado na seleção). */
async function selecionado(orgId: string, extra: Record<string, unknown> = {}, uid = 'aj1') {
  const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA(extra) }, ctx('dono'));
  await fns.candidatarVagaAjudante.run({ vagaId }, ctx(uid));
  await fns.decidirCandidaturaAjudante.run({ vagaId, uid, decisao: 'selecionar' }, ctx('dono'));
  return vagaId as string;
}



/** O gatilho não roda sozinho nos testes de integração: chama-se como o Firestore chamaria. */
const espelhar = (vagaId: string, uid = 'aj1') => fns.espelharFinanceiroServicos.run(null, { params: { candidaturaId: `${vagaId}_${uid}` } });
const ler = (dados: Record<string, unknown>, quem: any) => fns.lerFinanceiro.run(dados, typeof quem === 'string' ? ctx(quem) : quem);
const lancamentos = async (id: string) => (await db.collection(`financeiro_servicos/${id}/lancamentos`).get()).docs.map((d: any) => d.id).sort();

describe('livro de Serviços (E5-2)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
    await ajudante('aj1');
  });

  it('só começa com o contrato assinado pelas duas partes', async () => {
    const vagaId = await selecionado(orgId);
    await espelhar(vagaId);
    expect(await doc(`financeiro_servicos/${vagaId}_aj1`)).toBeUndefined();
    const r = await ler({ mercado: 'servicos', vagaId }, 'aj1');
    expect(r).toMatchObject({ disponivel: false });
  });

  it('assinado: grava o lançamento do contrato com a política da vaga; repetir não duplica', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    await espelhar(vagaId);
    await espelhar(vagaId);
    await espelhar(vagaId);
    const id = `${vagaId}_aj1`;
    expect(await lancamentos(id)).toEqual(['contratado_v1']);
    const reg = await doc(`financeiro_servicos/${id}`);
    expect(reg).toMatchObject({
      mercado: 'servicos', organizacaoId: orgId, profissionalUid: 'aj1', politicaVersao: 'servicos-v1', politicaOrigem: 'vaga',
      taxaBp: 1500, diariaCentavos: 15000, diasPrevistos: 7, cobranca: 'sem_cobranca', repasse: 'fora_da_plataforma',
      devido: { profissionalCentavos: 105000, taxaCentavos: 15750, totalCentavos: 120750 },
    });
    // O livro não escreve nada na candidatura nem na vaga.
    expect(Object.keys(await doc(`candidaturas/${id}`))).not.toContain('financeiro');
  });

  it('aditivo assinado: novo lançamento só com a diferença; o anterior não muda', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    await espelhar(vagaId);
    const id = `${vagaId}_aj1`;
    const antes = await doc(`financeiro_servicos/${id}/lancamentos/contratado_v1`);
    await fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', valorDiaria: 180, justificativa: 'Reajuste da diária da equipe.' }, ctx('dono'));
    await espelhar(vagaId); // aditivo só proposto: nada muda
    expect(await lancamentos(id)).toEqual(['contratado_v1']);
    const v2 = await doc(`candidaturas/${id}/contrato_versoes/v2`);
    await fns.assinarContratoDigital.run({ vagaId, versao: 2, hash: v2.hash, aceite: true }, ctx('aj1'));
    await espelhar(vagaId);
    expect(await lancamentos(id)).toEqual(['aditivo_v2', 'contratado_v1']);
    expect(await doc(`financeiro_servicos/${id}/lancamentos/contratado_v1`)).toEqual(antes);
    expect(await doc(`financeiro_servicos/${id}/lancamentos/aditivo_v2`)).toMatchObject({ profissionalCentavos: 126000 - 105000, versaoContrato: 2 });
    expect((await doc(`financeiro_servicos/${id}`)).devido.profissionalCentavos).toBe(126000);
  });

  it('conclusão com dias faltando e documento fiscal: pendências para a Torre, nada é pago', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    const id = `${vagaId}_aj1`;
    await db.doc(`candidaturas/${id}`).update({ status: 'concluida', presenca: { dias: 7, completos: 6 } });
    await espelhar(vagaId);
    let reg = await doc(`financeiro_servicos/${id}`);
    expect(reg).toMatchObject({ status: 'concluida', diasCompletos: 6, fiscal: 'pendente', repasse: 'fora_da_plataforma' });
    expect(reg.pendencias).toEqual(['dias_divergentes', 'documento_fiscal']);
    expect(await doc(`financeiro_servicos/${id}/lancamentos/conclusao`)).toMatchObject({ totalCentavos: 0, sugerido: { profissionalCentavos: 90000 } });

    await db.doc(`candidaturas/${id}`).update({ documentoFiscal: { status: 'recusado' } });
    await espelhar(vagaId);
    expect((await doc(`financeiro_servicos/${id}`)).fiscal).toBe('recusado');
    await db.doc(`candidaturas/${id}`).update({ documentoFiscal: { status: 'conferido' } });
    await espelhar(vagaId);
    reg = await doc(`financeiro_servicos/${id}`);
    expect(reg.fiscal).toBe('conferido');
    expect(reg.pendencias).toEqual(['dias_divergentes']);
    expect(await lancamentos(id)).toEqual(['conclusao', 'contratado_v1']);
  });

  it('cancelado depois de confirmado: lançamento de cancelamento, devido preservado até a Torre decidir', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    const id = `${vagaId}_aj1`;
    await db.doc(`candidaturas/${id}`).update({ status: 'cancelada', statusAnterior: 'confirmada', presenca: { dias: 1, completos: 1 } });
    await espelhar(vagaId);
    const reg = await doc(`financeiro_servicos/${id}`);
    expect(reg.pendencias).toContain('cancelado_apos_confirmar');
    expect(reg.devido.profissionalCentavos).toBe(105000);
    expect(await doc(`financeiro_servicos/${id}/lancamentos/cancelamento`)).toMatchObject({ sugerido: { profissionalCentavos: 15000 } });
  });

  it('profissional vê só o valor dele; empresa e Torre veem a taxa; estranho e removido não leem', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    await espelhar(vagaId);
    const prof = await ler({ mercado: 'servicos', vagaId }, 'aj1');
    expect(prof).toMatchObject({ papel: 'profissional', disponivel: true, gravado: true });
    expect(prof.resumo.devidoCentavos).toBe(105000);
    expect(JSON.stringify(prof)).not.toMatch(/taxa|totalCentavos|politica/i);

    const emp = await ler({ mercado: 'servicos', vagaId, uid: 'aj1' }, 'dono');
    expect(emp.papel).toBe('empresa');
    expect(emp.resumo.devido).toEqual({ profissionalCentavos: 105000, taxaCentavos: 15750, totalCentavos: 120750 });
    expect(emp.lancamentos[0]).toMatchObject({ id: 'contratado_v1', taxaCentavos: 15750 });
    expect((await ler({ mercado: 'servicos', vagaId, uid: 'aj1' }, TORRE)).papel).toBe('torre');

    await db.doc(`organizacoes/${orgId}/membros/saiu`).set({ papel: 'gestor', status: 'removido' });
    await db.doc(`organizacoes/${orgId}/membros/fin`).set({ papel: 'financeiro', status: 'ativo' });
    expect((await ler({ mercado: 'servicos', vagaId, uid: 'aj1' }, 'fin')).papel).toBe('empresa');
    expect((await erroDe(ler({ mercado: 'servicos', vagaId, uid: 'aj1' }, 'saiu'))).code).toBe('permission-denied');
    expect((await erroDe(ler({ mercado: 'servicos', vagaId, uid: 'aj1' }, 'estranho'))).code).toBe('permission-denied');
    expect((await erroDe(ler({ mercado: 'servicos', vagaId }, {}))).code).toBe('unauthenticated');
    expect((await erroDe(ler({ mercado: 'outro', vagaId }, 'aj1'))).code).toBe('invalid-argument');
  });

  it('sem registro gravado ainda, a leitura mostra o cálculo (gravado: false)', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    const r = await ler({ mercado: 'servicos', vagaId }, 'aj1');
    expect(r).toMatchObject({ disponivel: true, gravado: false });
    expect(r.resumo.devidoCentavos).toBe(105000);
  });

  it('lista paginada da empresa, só os registros dela', async () => {
    await ajudante('aj2');
    await ajudante('aj3');
    for (const uid of ['aj1', 'aj2', 'aj3']) {
      const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA({ quantidade: 1 }) }, ctx('dono'));
      await fns.candidatarVagaAjudante.run({ vagaId }, ctx(uid));
      await fns.decidirCandidaturaAjudante.run({ vagaId, uid, decisao: 'selecionar' }, ctx('dono'));
      await assinarPelasDuasPartes(fns, ctx, vagaId, uid, 'dono');
      await espelhar(vagaId, uid);
    }
    await db.doc('financeiro_servicos/outra_empresa').set({ mercado: 'servicos', organizacaoId: 'outra', devido: { totalCentavos: 1 } });
    const p1 = await fns.listarFinanceiro.run({ mercado: 'servicos', organizacaoId: orgId, limite: 2 }, ctx('dono'));
    expect(p1.itens).toHaveLength(2);
    expect(p1.proximoCursor).toBeTruthy();
    const p2 = await fns.listarFinanceiro.run({ mercado: 'servicos', organizacaoId: orgId, limite: 2, cursor: p1.proximoCursor }, ctx('dono'));
    expect(p2.itens).toHaveLength(1);
    expect(p2.proximoCursor).toBeNull();
    const todos = [...p1.itens, ...p2.itens];
    expect(new Set(todos.map((i: any) => i.profissionalUid))).toEqual(new Set(['aj1', 'aj2', 'aj3']));
    expect(todos.every((i: any) => i.organizacaoId === orgId && !('chave' in i))).toBe(true);
    expect((await erroDe(fns.listarFinanceiro.run({ mercado: 'servicos', organizacaoId: orgId }, ctx('estranho')))).code).toBe('permission-denied');
    expect((await erroDe(fns.listarFinanceiro.run({ mercado: 'servicos' }, ctx('dono')))).code).toBe('invalid-argument');
    const torre = await fns.listarFinanceiro.run({ mercado: 'servicos', limite: 50 }, TORRE);
    expect(torre.itens).toHaveLength(4);
  });
});

describe('livro de Fretes (E5-2): leitura dos campos atuais, sem gravar', () => {
  const FRETE = {
    clienteId: 'cli', motoristaId: 'mot', status: 'entregue', valorTotal: 1000, valorPedagio: 50, taxaFreto: 20,
    valorComissao: 190, valorMotorista: 810, pagamentoStatus: 'aprovado', pagamentoId: 'mp-teste', liquidadoEm: new Date(),
  };
  beforeEach(async () => {
    await registrar('dono');
  });

  it('cliente, motorista e Torre veem cada um a sua parte; o frete não muda', async () => {
    const orgId = await criarOrg('dono', { contrataFrete: true });
    await db.doc('fretes/f1').set({ ...FRETE, organizacaoId: orgId });
    const antes = await doc('fretes/f1');

    const cli = await ler({ mercado: 'fretes', freteId: 'f1' }, 'cli');
    expect(cli.papel).toBe('empresa');
    expect(cli.resumo).toMatchObject({ brutoCentavos: 100000, cobranca: 'recebida', repasse: 'a_repassar' });
    expect(JSON.stringify(cli)).not.toMatch(/taxa|motoristaCentavos/);
    expect((await ler({ mercado: 'fretes', freteId: 'f1' }, 'dono')).papel).toBe('empresa');

    const mot = await ler({ mercado: 'fretes', freteId: 'f1' }, 'mot');
    expect(mot.papel).toBe('motorista');
    expect(mot.resumo.motoristaCentavos).toBe(81000);

    const torre = await ler({ mercado: 'fretes', freteId: 'f1' }, TORRE);
    expect(torre.resumo).toMatchObject({ taxaCentavos: 19000, taxaPercentual: 20, motoristaCentavos: 81000 });

    expect((await erroDe(ler({ mercado: 'fretes', freteId: 'f1' }, 'estranho'))).code).toBe('permission-denied');
    expect((await erroDe(ler({ mercado: 'fretes', freteId: 'nao_existe' }, 'cli'))).code).toBe('not-found');
    expect(await doc('fretes/f1')).toEqual(antes);
    expect((await db.collection('financeiro_fretes').get()).size).toBe(0);
  });

  it('lista de Fretes da empresa, paginada, sem a comissão; Serviços não aparece', async () => {
    const orgId = await criarOrg('dono', { contrataFrete: true });
    for (const id of ['fa', 'fb', 'fc']) await db.doc(`fretes/${id}`).set({ ...FRETE, organizacaoId: orgId });
    await db.doc('fretes/fx').set({ ...FRETE, organizacaoId: 'outra' });
    await db.doc('financeiro_servicos/s1').set({ mercado: 'servicos', organizacaoId: orgId });
    const p1 = await fns.listarFinanceiro.run({ mercado: 'fretes', organizacaoId: orgId, limite: 2 }, ctx('dono'));
    const p2 = await fns.listarFinanceiro.run({ mercado: 'fretes', organizacaoId: orgId, limite: 2, cursor: p1.proximoCursor }, ctx('dono'));
    const itens = [...p1.itens, ...p2.itens];
    expect(itens.map((i: any) => i.freteId).sort()).toEqual(['fa', 'fb', 'fc']);
    expect(itens.every((i: any) => i.mercado === 'fretes' && !('taxaCentavos' in i))).toBe(true);
  });
});
