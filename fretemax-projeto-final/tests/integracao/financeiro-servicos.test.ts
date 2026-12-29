// =========================================================
// E5-1: extrato da contratação por período (functions/modulos/financeiro-servicos.js)
// contra os emuladores. Valores previstos, taxa proposta e permissões.
// Nada é cobrado: só leitura.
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


const fin = (vagaId: string, quem: string, uid?: string) => fns.lerExtratoContrato.run({ vagaId, ...(uid ? { uid } : {}) }, ctx(quem));

describe('extrato da contratação (E5-1)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
    await ajudante('aj1');
  });

  it('a vaga grava a versão da política na publicação', async () => {
    const vagaId = await selecionado(orgId);
    expect((await doc(`vagas/${vagaId}`)).politicaServicos).toBe('servicos-v1');
  });

  it('profissional vê só o valor dele; empresa vê a taxa proposta e o total; nada é cobrado', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');

    const prof = await fin(vagaId, 'aj1');
    expect(prof).toMatchObject({ papel: 'profissional', origemDiaria: 'contrato', status: 'confirmada' });
    expect(prof.extrato).toMatchObject({
      disponivel: true, diariaCentavos: 15000, diasPrevistos: 7, diasCompletos: 0,
      previstoProfissionalCentavos: 105000, realizadoProfissionalCentavos: 0, situacaoPagamento: 'sem_cobranca',
    });
    expect(prof.extrato).not.toHaveProperty('taxaBp');
    expect(prof.extrato).not.toHaveProperty('previstoTotalCentavos');

    const emp = await fin(vagaId, 'dono', 'aj1');
    expect(emp.papel).toBe('empresa');
    expect(emp.extrato).toMatchObject({
      politicaVersao: 'servicos-v1', politicaStatus: 'proposta', politicaOrigem: 'vaga', taxaBp: 1500,
      previstoProfissionalCentavos: 105000, previstoTaxaCentavos: 15750, previstoTotalCentavos: 120750,
      situacaoPagamento: 'sem_cobranca',
    });
    expect((await fin(vagaId, 'torre', 'aj1').catch(() => null))).toBeNull(); // sem claim, não é Torre
    expect((await fns.lerExtratoContrato.run({ vagaId, uid: 'aj1' }, TORRE)).papel).toBe('empresa');

    // Só leitura: candidatura e vaga não ganham nenhum campo financeiro.
    expect(Object.keys(await doc(`candidaturas/${vagaId}_aj1`))).not.toContain('financeiro');
  });

  it('quem não é da empresa, membro removido ou sem login não lê', async () => {
    const vagaId = await selecionado(orgId);
    await db.doc(`organizacoes/${orgId}/membros/saiu`).set({ papel: 'gestor', status: 'removido' });
    expect((await erroDe(fin(vagaId, 'estranho', 'aj1'))).code).toBe('permission-denied');
    expect((await erroDe(fin(vagaId, 'saiu', 'aj1'))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerExtratoContrato.run({ vagaId }, {}))).code).toBe('unauthenticated');
    expect((await erroDe(fin(vagaId, 'outro'))).code).toBe('not-found');
  });

  it('aditivo aceito muda a diária do extrato; enquanto pendente, vale a versão assinada', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    await fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', valorDiaria: 180, justificativa: 'Reajuste da diária da equipe.' }, ctx('dono'));
    expect((await fin(vagaId, 'aj1')).extrato.diariaCentavos).toBe(15000);
    const v2 = await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v2`);
    await fns.assinarContratoDigital.run({ vagaId, versao: 2, hash: v2.hash, aceite: true }, ctx('aj1'));
    const depois = await fin(vagaId, 'dono', 'aj1');
    expect(depois.extrato).toMatchObject({ diariaCentavos: 18000, previstoProfissionalCentavos: 126000, previstoTaxaCentavos: 18900, previstoTotalCentavos: 144900 });
  });

  it('vaga antiga, sem política gravada, aparece como simulação', async () => {
    const vagaId = await selecionado(orgId);
    await db.doc(`vagas/${vagaId}`).update({ politicaServicos: admin.firestore.FieldValue.delete() });
    expect((await fin(vagaId, 'dono', 'aj1')).extrato).toMatchObject({ politicaOrigem: 'simulacao', politicaVersao: 'servicos-v1' });
  });

  it('dias com entrada e saída entram no valor pelos dias registrados', async () => {
    const vagaId = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    await db.doc(`candidaturas/${vagaId}_aj1`).update({ presenca: { dias: 3, completos: 2, ultimoDia: daquiA(4) } });
    expect((await fin(vagaId, 'dono', 'aj1')).extrato).toMatchObject({ diasCompletos: 2, realizadoProfissionalCentavos: 30000, realizadoTaxaCentavos: 4500, realizadoTotalCentavos: 34500 });
  });
});
