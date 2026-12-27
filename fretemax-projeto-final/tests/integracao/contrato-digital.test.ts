// =========================================================
// CONT-1: contrato digital (functions/modulos/contrato-digital.js) contra os
// emuladores de Firestore, Auth e Storage. Seleção → versão 1 em PDF com
// hash → empresa assina → profissional lê e assina → confirmada. Casos
// negativos: assinatura fora de ordem, sem aceite, hash errado, documento
// alterado, recusa, expiração, aditivo, conflito de agenda e limite de 10.
// Executar: npm run test:integracao. Projeto demo-fretogo.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import { assinarPelasDuasPartes, termosDiaInteiro } from './_contrato';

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
import { assinarPelasDuasPartes } from './_contrato';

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

describe('contrato digital (CONT-1)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
    await ajudante('aj1');
  });

  it('ciclo: gera na seleção, empresa assina, profissional assina; só então confirma', async () => {
    const vagaId = await selecionado(orgId);
    const cand = await doc(`candidaturas/${vagaId}_aj1`);
    expect(cand.status).toBe('selecionada');
    expect(cand.contratoDigital).toMatchObject({ versao: 1, status: 'aguardando_empresa', numero: expect.stringMatching(/^FG-\d{4}-[0-9A-F]{8}$/) });
    expect(cand.contratoDigital.termos).toMatchObject({ inicio: daquiA(3), fim: daquiA(9), dias: 7, horario: { inicio: '07:00', fim: '16:00' } });

    // O PDF guardado é o do hash registrado.
    const v1 = await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v1`);
    const [pdf] = await admin.storage().bucket().file(v1.caminhoPdf).download();
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(sha(pdf)).toBe(v1.hash);
    expect(v1.dados).toMatchObject({ remuneracao: { valorDiaria: 150, totalPrevisto: 1050 }, local: { endereco: 'Rua do Centro de Distribuição, 100' }, profissional: { cpf: '52998224725' } });

    // Leitura: profissional e empresa sim; outra empresa e outra pessoa não.
    const lido = await fns.lerContratoDigital.run({ vagaId }, ctx('aj1'));
    expect(lido.pdf).toMatchObject({ versao: 1, integro: true });
    expect(Buffer.from(lido.pdf.conteudoBase64, 'base64').equals(pdf)).toBe(true);
    await ajudante('intruso');
    expect((await erroDe(fns.lerContratoDigital.run({ vagaId, uid: 'aj1' }, ctx('intruso')))).code).toBe('permission-denied');
    await registrar('dono_b');
    await criarOrg('dono_b', { contrataAjudante: true }, CNPJ_B);
    expect((await erroDe(fns.lerContratoDigital.run({ vagaId, uid: 'aj1' }, ctx('dono_b')))).code).toBe('permission-denied');

    const { versao, hash } = lido.contrato;
    // Seleção não é contrato: "confirmar" sozinho e a assinatura antes da empresa são recusados.
    expect((await erroDe(fns.responderCandidaturaAjudante.run({ vagaId, resposta: 'confirmar' }, ctx('aj1')))).message).toMatch(/assine o contrato/);
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, versao, hash, aceite: true }, ctx('aj1')))).message).toMatch(/empresa ainda não assinou/);
    // Outra empresa não assina.
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, uid: 'aj1', versao, hash, aceite: true }, ctx('dono_b')))).code).toBe('permission-denied');

    await fns.assinarContratoDigital.run({ vagaId, uid: 'aj1', versao, hash, aceite: true }, ctx('dono', { firebase: { sign_in_provider: 'google.com' }, auth_time: 1700000000 }));
    const aposEmpresa = await doc(`candidaturas/${vagaId}_aj1`);
    expect(aposEmpresa.contratoDigital.status).toBe('aguardando_profissional');
    expect(aposEmpresa.contratoDigital.expiraEm).toBeGreaterThan(Date.now());
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, uid: 'aj1', versao, hash, aceite: true }, ctx('dono')))).message).toMatch(/não está aguardando a assinatura da empresa/);

    // Sem aceite expresso e com código errado: recusado.
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, versao, hash }, ctx('aj1')))).code).toBe('invalid-argument');
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, versao, hash: '0'.repeat(64), aceite: true }, ctx('aj1')))).message).toMatch(/não é a versão em assinatura/);

    const r = await fns.assinarContratoDigital.run({ vagaId, versao, hash, aceite: true }, ctx('aj1', { firebase: { sign_in_provider: 'password' }, auth_time: 1700000100 }));
    expect(r).toMatchObject({ success: true, evento: 'confirmado' });
    expect(await doc(`candidaturas/${vagaId}_aj1`)).toMatchObject({ status: 'confirmada', contratoDigital: { status: 'assinado', versao: 1, hash } });
    const assinada = await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v1`);
    expect(assinada.situacao).toBe('assinada');
    expect(assinada.assinaturas.empresa).toMatchObject({ uid: 'dono', papel: 'empresa', versao: 1, hash, termo: expect.stringMatching(/assino digitalmente/), autenticacao: { provedor: 'google.com', autenticadoEm: 1700000000 } });
    expect(assinada.assinaturas.profissional).toMatchObject({ uid: 'aj1', papel: 'profissional', hash, autenticacao: { provedor: 'password' } });
    // Assinar de novo: recusado. O endereço já é visível ao profissional.
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, versao, hash, aceite: true }, ctx('aj1')))).code).toBe('failed-precondition');

    // As partes veem as assinaturas sem IP/navegador; a Torre vê a evidência completa.
    const doProfissional = await fns.lerContratoDigital.run({ vagaId }, ctx('aj1'));
    expect(doProfissional.versoes[0].assinaturas.empresa.origem).toBeUndefined();
    const daTorre = await fns.lerContratoDigital.run({ vagaId, uid: 'aj1' }, TORRE);
    expect(daTorre.versoes[0].assinaturas.empresa.autenticacao).toMatchObject({ provedor: 'google.com' });
    const audit = await db.collection('auditoria_cadastro').where('vagaId', '==', vagaId).get();
    expect(audit.docs.map((d: any) => d.data().tipo)).toEqual(expect.arrayContaining(['contrato_gerado', 'contrato_assinado_empresa', 'contrato_assinado_profissional']));
  });

  it('documento alterado no armazenamento: não assina, avisa a auditoria e a leitura mostra que não confere', async () => {
    const vagaId = await selecionado(orgId);
    const { contrato } = await fns.lerContratoDigital.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    await fns.assinarContratoDigital.run({ vagaId, uid: 'aj1', versao: 1, hash: contrato.hash, aceite: true }, ctx('dono'));
    const v1 = await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v1`);
    await admin.storage().bucket().file(v1.caminhoPdf).save(Buffer.from('%PDF-1.4 adulterado'), { resumable: false, contentType: 'application/pdf' });
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, versao: 1, hash: contrato.hash, aceite: true }, ctx('aj1')))).message).toMatch(/não confere com o original/);
    expect((await doc(`candidaturas/${vagaId}_aj1`)).status).toBe('selecionada');
    expect((await fns.lerContratoDigital.run({ vagaId }, ctx('aj1'))).pdf.integro).toBe(false);
    expect((await db.collection('auditoria_cadastro').where('tipo', '==', 'contrato_documento_alterado').get()).size).toBe(1);
  });

  it('recusa e expiração liberam a vaga; gerar de novo devolve o mesmo contrato', async () => {
    const vagaId = await selecionado(orgId, { quantidade: 1 });
    expect((await doc(`vagas/${vagaId}`)).status).toBe('preenchida');
    const g = await fns.gerarContratoDigital.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    expect(g).toMatchObject({ versao: 1, numero: (await doc(`candidaturas/${vagaId}_aj1`)).contratoDigital.numero });
    const { contrato } = await fns.lerContratoDigital.run({ vagaId }, ctx('aj1'));
    await fns.assinarContratoDigital.run({ vagaId, uid: 'aj1', versao: 1, hash: contrato.hash, aceite: true }, ctx('dono'));
    await fns.assinarContratoDigital.run({ vagaId, versao: 1, hash: contrato.hash, decisao: 'recusar' }, ctx('aj1'));
    expect(await doc(`candidaturas/${vagaId}_aj1`)).toMatchObject({ status: 'desistiu', statusAnterior: 'selecionada', contratoDigital: { status: 'recusado' } });
    expect(await doc(`vagas/${vagaId}`)).toMatchObject({ status: 'aberta', selecionados: 0 });

    // Expiração: o prazo passou antes da assinatura do profissional.
    await ajudante('aj2');
    await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj2'));
    await fns.decidirCandidaturaAjudante.run({ vagaId, uid: 'aj2', decisao: 'selecionar' }, ctx('dono'));
    const c2 = (await fns.lerContratoDigital.run({ vagaId }, ctx('aj2'))).contrato;
    await fns.assinarContratoDigital.run({ vagaId, uid: 'aj2', versao: 1, hash: c2.hash, aceite: true }, ctx('dono'));
    await db.doc(`candidaturas/${vagaId}_aj2`).update({ 'contratoDigital.expiraEm': Date.now() - 1000 });
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId, versao: 1, hash: c2.hash, aceite: true }, ctx('aj2')))).code).toBe('deadline-exceeded');
    expect(await doc(`candidaturas/${vagaId}_aj2`)).toMatchObject({ status: 'cancelada', contratoDigital: { status: 'expirado' } });
    expect(await doc(`vagas/${vagaId}`)).toMatchObject({ status: 'aberta', selecionados: 0 });
  });

  it('aditivo: nova versão, a anterior vale até o aceite; recusa mantém a anterior', async () => {
    const vagaId = await selecionado(orgId);
    const { hash: h1 } = await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
    expect((await erroDe(fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', valorDiaria: 180 }, ctx('dono')))).message).toMatch(/motivo do aditivo/);
    expect((await erroDe(fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', valorDiaria: 150, justificativa: 'Sem mudança nenhuma.' }, ctx('dono')))).message).toMatch(/Nada mudou/);
    expect((await erroDe(fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', taxa: 1, justificativa: 'Campo estranho aqui.' }, ctx('dono')))).code).toBe('invalid-argument');

    const p = await fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', valorDiaria: 180, fim: daquiA(10), justificativa: 'Mais um dia de descarga e reajuste.' }, ctx('dono'));
    expect(p).toMatchObject({ versao: 2 });
    expect(p.diferencas.map((d: any) => d.campo)).toEqual(['valorDiaria', 'fim']);
    // Enquanto o profissional não aceita, vale a versão 1.
    const pendente = await doc(`candidaturas/${vagaId}_aj1`);
    expect(pendente.contratoDigital).toMatchObject({ versao: 1, hash: h1, termos: { fim: daquiA(9), dias: 7 }, aditivoPendente: { versao: 2 } });
    expect((await erroDe(fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', fim: daquiA(11), justificativa: 'Outro aditivo seguido.' }, ctx('dono')))).message).toMatch(/aguardando o profissional/);
    const v2 = await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v2`);
    expect(v2.assinaturas.empresa).toMatchObject({ uid: 'dono', versao: 2 });
    expect(v2.dados.remuneracao).toEqual({ valorDiaria: 180, totalPrevisto: 1440 });

    await fns.assinarContratoDigital.run({ vagaId, versao: 2, hash: v2.hash, aceite: true }, ctx('aj1'));
    const depois = await doc(`candidaturas/${vagaId}_aj1`);
    expect(depois.contratoDigital).toMatchObject({ versao: 2, hash: v2.hash, termos: { fim: daquiA(10), dias: 8 }, aditivoPendente: null });
    expect((await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v1`)).situacao).toBe('substituida');
    expect((await fns.lerContratoDigital.run({ vagaId }, ctx('aj1'))).versoes.map((v: any) => v.versao)).toEqual([1, 2]);

    // Novo aditivo recusado: continua a versão 2.
    await fns.proporAditivoContrato.run({ vagaId, uid: 'aj1', horario: { inicio: '08:00', fim: '17:00' }, justificativa: 'Mudança de turno da equipe.' }, ctx('dono'));
    const v3 = await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v3`);
    await fns.assinarContratoDigital.run({ vagaId, versao: 3, hash: v3.hash, decisao: 'recusar' }, ctx('aj1'));
    expect((await doc(`candidaturas/${vagaId}_aj1`)).contratoDigital).toMatchObject({ versao: 2, aditivoPendente: null });
    expect((await doc(`candidaturas/${vagaId}_aj1/contrato_versoes/v3`)).situacao).toBe('recusada');
  });

  it('agenda: não se candidata a horário que choca com contrato confirmado; limite de 10 contratos ativos', async () => {
    // Disponível o dia todo: o que barra aqui é a agenda, não o perfil.
    await fns.salvarPerfilPrestador.run({ perfil: PERFIL({ disponibilidade: Object.fromEntries(Object.keys(TODOS_OS_DIAS).map(d => [d, [{ inicio: '00:00', fim: '23:59' }]])) }) }, ctx('aj1'));
    const a = await selecionado(orgId);
    await assinarPelasDuasPartes(fns, ctx, a, 'aj1', 'dono');
    // Mesmo período e horário que se sobrepõe: recusado. Outro período: aceito.
    const { vagaId: b } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA({ turno: { inicio: '15:00', fim: '20:00' } }) }, ctx('dono'));
    expect((await erroDe(fns.candidatarVagaAjudante.run({ vagaId: b }, ctx('aj1')))).message).toMatch(/já tem um contrato confirmado/);
    const { vagaId: c } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA({ inicio: daquiA(20), fim: daquiA(21) }) }, ctx('dono'));
    await fns.candidatarVagaAjudante.run({ vagaId: c }, ctx('aj1'));
    const { vagaId: noite } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA({ turno: { inicio: '18:00', fim: '23:00' } }) }, ctx('dono'));
    await fns.candidatarVagaAjudante.run({ vagaId: noite }, ctx('aj1'));

    // Mais 9 contratos confirmados (em datas distantes) completam 10: o próximo não é assinado.
    for (let i = 0; i < 9; i++) {
      await db.doc(`candidaturas/antigo${i}_aj1`).set({
        vagaId: `antigo${i}`, profissionalUid: 'aj1', organizacaoId: orgId, tipo: 'ajudante', status: 'confirmada',
        contratoDigital: { status: 'assinado', termos: { inicio: daquiA(100 + i * 3), fim: daquiA(100 + i * 3), diasDaSemana: null, horario: { inicio: '07:00', fim: '16:00' }, dias: 1 } },
      });
    }
    await fns.decidirCandidaturaAjudante.run({ vagaId: c, uid: 'aj1', decisao: 'selecionar' }, ctx('dono'));
    const cc = (await fns.lerContratoDigital.run({ vagaId: c }, ctx('aj1'))).contrato;
    await fns.assinarContratoDigital.run({ vagaId: c, uid: 'aj1', versao: 1, hash: cc.hash, aceite: true }, ctx('dono'));
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId: c, versao: 1, hash: cc.hash, aceite: true }, ctx('aj1')))).message).toMatch(/10 contratos ativos/);
    expect((await doc(`candidaturas/${c}_aj1`)).status).toBe('selecionada');
  });
});
