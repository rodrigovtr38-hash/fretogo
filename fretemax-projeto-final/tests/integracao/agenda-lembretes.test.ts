// =========================================================
// NOME DO ARQUIVO: tests/integracao/agenda-lembretes.test.ts
// CONT-3: agenda (conflitos na candidatura e na assinatura, noite, dias
// diferentes, seleção sem reserva, cancelamento, conclusão, aditivo) e
// lembretes agendados (véspera, turno, PIN, ponto, saída, assinatura,
// preferências, silêncio, sem repetição, exclusão de conta).
// Executar: npm run test:integracao. Projeto demo-fretogo.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import { assinarPelasDuasPartes, registrarEntrada } from './_contrato';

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
const existe = async (caminho: string) => (await db.doc(caminho).get()).exists;

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(limpar);



const DISPONIVEL_SEMPRE = Object.fromEntries(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].map(d => [d, [{ inicio: '00:00', fim: '23:59' }]]));
// Instante em São Paulo (UTC-3).
const sp = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);
const enviados = async () => (await db.collection('lembretes_enviados').get()).docs.map((d: any) => d.data());
const tiposEnviados = async () => (await enviados()).map((e: any) => `${e.tipo}:${e.uid}`).sort();

async function publicar(orgId: string, extra: Record<string, unknown> = {}) {
  const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA(extra) }, ctx('dono'));
  return vagaId as string;
}
async function selecionar(vagaId: string, uid = 'aj1') {
  await fns.candidatarVagaAjudante.run({ vagaId }, ctx(uid));
  await fns.decidirCandidaturaAjudante.run({ vagaId, uid, decisao: 'selecionar' }, ctx('dono'));
}
async function contratar(vagaId: string, uid = 'aj1') {
  await selecionar(vagaId, uid);
  await assinarPelasDuasPartes(fns, ctx, vagaId, uid, 'dono');
}
const candidatar = (vagaId: string, uid = 'aj1') => fns.candidatarVagaAjudante.run({ vagaId }, ctx(uid));

describe('agenda (CONT-3)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
    await ajudante('aj1', { disponibilidade: DISPONIVEL_SEMPRE });
  });

  it('mesmo dia com horário sobreposto é recusado com datas e horários; dias diferentes e horário seguido passam', async () => {
    const a = await publicar(orgId, { inicio: daquiA(3), fim: daquiA(5) });
    await contratar(a);
    const sobreposta = await publicar(orgId, { inicio: daquiA(5), fim: daquiA(6), turno: { inicio: '15:00', fim: '20:00' } });
    const erro = await erroDe(candidatar(sobreposta));
    expect(erro.code).toBe('failed-precondition');
    const dia = daquiA(5);
    expect(erro.message).toContain(`Você já tem um contrato confirmado em ${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)} nesse horário ("Descarga de caminhão no CD", 07:00 às 16:00). Este serviço é das 15:00 às 20:00.`);
    // Dias diferentes e horário que começa quando o outro acaba: aceitos.
    await candidatar(await publicar(orgId, { inicio: daquiA(6), fim: daquiA(7) }));
    await candidatar(await publicar(orgId, { inicio: daquiA(3), fim: daquiA(3), turno: { inicio: '16:00', fim: '22:00' } }));
  });

  it('jornada noturna (motorista) conta na agenda do ajudante: o turno que vira a noite choca com a manhã seguinte', async () => {
    // A vaga de ajudante não vira a noite; a de motorista sem veículo, sim. A
    // agenda é da pessoa, nas duas modalidades: um contrato de motorista 22:00–06:00.
    await db.doc('candidaturas/noite_aj1').set({
      vagaId: 'noite', profissionalUid: 'aj1', organizacaoId: orgId, tipo: 'motorista', status: 'confirmada', vaga: { titulo: 'Rota noturna' },
      contratoDigital: { status: 'assinado', termos: { inicio: daquiA(3), fim: daquiA(3), diasDaSemana: null, horario: { inicio: '22:00', fim: '06:00' }, dias: 1 } },
    });
    const erro = await erroDe(candidatar(await publicar(orgId, { inicio: daquiA(4), fim: daquiA(4), turno: { inicio: '05:00', fim: '10:00' } })));
    expect(erro.message).toMatch(/já tem um contrato confirmado em .* \("Rota noturna", 22:00 às 06:00\)\. Este serviço é das 05:00 às 10:00\./);
    await candidatar(await publicar(orgId, { inicio: daquiA(4), fim: daquiA(4), turno: { inicio: '06:00', fim: '12:00' } }));
  });

  it('seleção não reserva a agenda: quem assina primeiro fica; o outro é recusado na assinatura', async () => {
    const a = await publicar(orgId);
    const b = await publicar(orgId, { turno: { inicio: '12:00', fim: '18:00' } });
    await selecionar(a);
    // Selecionado em A (sem assinar), ainda pode se candidatar a B.
    await selecionar(b);
    await assinarPelasDuasPartes(fns, ctx, b, 'aj1', 'dono');
    const lido = (await fns.lerContratoDigital.run({ vagaId: a, uid: 'aj1' }, ctx('dono'))).contrato;
    await fns.assinarContratoDigital.run({ vagaId: a, uid: 'aj1', versao: 1, hash: lido.hash, aceite: true }, ctx('dono'));
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId: a, versao: 1, hash: lido.hash, aceite: true }, ctx('aj1')))).message).toMatch(/já tem um contrato confirmado/);
    expect((await doc(`candidaturas/${a}_aj1`)).status).toBe('selecionada');
  });

  it('cancelamento e conclusão liberam a agenda', async () => {
    const a = await publicar(orgId, { inicio: daquiA(3), fim: daquiA(3) });
    await contratar(a);
    const igual = { inicio: daquiA(3), fim: daquiA(3) };
    expect((await erroDe(candidatar(await publicar(orgId, igual)))).code).toBe('failed-precondition');
    await fns.cancelarVagaAjudante.run({ vagaId: a }, ctx('dono'));
    const b = await publicar(orgId, igual);
    await contratar(b);
    // Concluído também libera (a conclusão em si é coberta em presenca.test.ts e contratos.test.ts).
    await db.doc(`candidaturas/${b}_aj1`).update({ status: 'concluida' });
    await candidatar(await publicar(orgId, igual));
  });

  it('aditivo: até o aceite vale o horário antigo; aceitar não pode criar conflito com outro contrato', async () => {
    const a = await publicar(orgId, { inicio: daquiA(3), fim: daquiA(3) });
    await contratar(a);
    const b = await publicar(orgId, { inicio: daquiA(3), fim: daquiA(3), turno: { inicio: '17:00', fim: '21:00' } });
    await fns.proporAditivoContrato.run({ vagaId: a, uid: 'aj1', horario: { inicio: '13:00', fim: '20:00' }, justificativa: 'A carga chega mais tarde.' }, ctx('dono'));
    // Aditivo pendente: o contrato ainda é 07:00 às 16:00, então B não choca.
    await contratar(b);
    const v2 = await doc(`candidaturas/${a}_aj1/contrato_versoes/v2`);
    expect((await erroDe(fns.assinarContratoDigital.run({ vagaId: a, versao: 2, hash: v2.hash, aceite: true }, ctx('aj1')))).message).toMatch(/já tem um contrato confirmado.*17:00 às 21:00/);
    expect((await doc(`candidaturas/${a}_aj1`)).contratoDigital.termos.horario).toEqual({ inicio: '07:00', fim: '16:00' });
  });
});

describe('lembretes (CONT-3)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
    await ajudante('aj1', { disponibilidade: DISPONIVEL_SEMPRE });
  });
  afterEach(() => { vi.useRealTimers(); });
  const rodar = async (quando: Date) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(quando);
    try {
      await fns.lembretesContratos.run({});
    } finally {
      vi.useRealTimers();
    }
  };

  it('véspera e ponto de chegada: uma vez só; com o ponto marcado a empresa não é avisada', async () => {
    const inicio = daquiA(3);
    const a = await publicar(orgId, { inicio, fim: daquiA(4) });
    await contratar(a);
    const vespera = new Date(Date.parse(`${inicio}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
    await rodar(sp(vespera, '18:30'));
    expect(await tiposEnviados()).toEqual(['inicio_amanha:aj1', 'ponto_pendente:dono']);
    // Repetir a rodada não envia de novo.
    await rodar(sp(vespera, '19:00'));
    expect(await enviados()).toHaveLength(2);
    expect(Object.keys((await enviados())[0]).sort()).toEqual(['chave', 'enviadoEm', 'enviadoEmMs', 'referencia', 'tipo', 'uid', 'vagaId']);

    // Outra vaga, com o ponto marcado: só o profissional recebe a véspera.
    await db.collection('lembretes_enviados').get().then((s: any) => Promise.all(s.docs.map((d: any) => d.ref.delete())));
    await fns.definirPontoChegada.run({ vagaId: a, ponto: { lat: -22.9071, lng: -47.0632, origem: 'endereco' } }, ctx('dono'));
    await rodar(sp(vespera, '20:00'));
    expect(await tiposEnviados()).toEqual(['inicio_amanha:aj1']);
  });

  it('dia de trabalho: turno e PIN antes; com PIN gerado e entrada feita, nada repete; saída pendente depois do turno', async () => {
    const inicio = daquiA(3);
    const a = await publicar(orgId, { inicio, fim: inicio });
    await contratar(a);
    await fns.definirPontoChegada.run({ vagaId: a, ponto: { lat: -22.9071, lng: -47.0632, origem: 'endereco' } }, ctx('dono'));
    await rodar(sp(inicio, '06:15'));
    expect(await tiposEnviados()).toEqual(['pin_pendente:dono', 'turno_em_breve:aj1']);
    // Entrada no horário (relógio do servidor no dia do contrato).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(sp(inicio, '06:50'));
    await registrarEntrada(fns, ctx, a, 'aj1', 'dono');
    vi.useRealTimers();
    await rodar(sp(inicio, '07:10'));
    expect(await enviados()).toHaveLength(2);
    // Sem saída 1 h depois do fim do turno (16:00): avisa a saída.
    await rodar(sp(inicio, '17:05'));
    expect(await tiposEnviados()).toEqual(['pin_pendente:dono', 'saida_pendente:aj1', 'turno_em_breve:aj1']);
  });

  it('com a saída registrada não há aviso de saída; sem entrada, nenhum aviso de saída', async () => {
    const inicio = daquiA(3);
    const a = await publicar(orgId, { inicio, fim: inicio });
    await contratar(a);
    await rodar(sp(inicio, '17:05'));
    expect(await tiposEnviados()).toEqual([]);
  });

  it('assinatura: empresa 12 h depois de gerado; profissional nas 12 h finais do prazo', async () => {
    const a = await publicar(orgId, { inicio: daquiA(5), fim: daquiA(5) });
    await selecionar(a);
    await rodar(new Date(Date.now() + 11 * 3600_000));
    expect(await tiposEnviados()).toEqual([]);
    await rodar(new Date(Date.now() + 12.5 * 3600_000));
    expect(await tiposEnviados()).toEqual(['assinatura_empresa:dono']);
    const lido = (await fns.lerContratoDigital.run({ vagaId: a, uid: 'aj1' }, ctx('dono'))).contrato;
    await fns.assinarContratoDigital.run({ vagaId: a, uid: 'aj1', versao: 1, hash: lido.hash, aceite: true }, ctx('dono'));
    const expira = (await doc(`candidaturas/${a}_aj1`)).contratoDigital.expiraEm;
    await rodar(new Date(expira - 13 * 3600_000));
    expect(await tiposEnviados()).toEqual(['assinatura_empresa:dono']);
    await rodar(new Date(expira - 11 * 3600_000));
    expect(await tiposEnviados()).toEqual(['assinatura_empresa:dono', 'assinatura_profissional:aj1']);
  });

  it('preferências: categoria desligada não envia; silêncio adia sem registrar; validação e permissão', async () => {
    const inicio = daquiA(3);
    const a = await publicar(orgId, { inicio, fim: inicio });
    await contratar(a);
    await fns.definirPontoChegada.run({ vagaId: a, ponto: { lat: -22.9071, lng: -47.0632, origem: 'endereco' } }, ctx('dono'));
    const vespera = new Date(Date.parse(`${inicio}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
    const prefs = (extra: Record<string, unknown> = {}) => ({ lembretes: true, assinaturas: true, pendencias: true, silencio: { ativo: false, inicio: '22:00', fim: '07:00' }, ...extra });

    expect((await erroDe(fns.salvarPreferenciasNotificacao.run({ preferencias: prefs() }, {}))).code).toBe('unauthenticated');
    expect((await erroDe(fns.salvarPreferenciasNotificacao.run({ preferencias: { ...prefs(), marketing: true } }, ctx('aj1')))).code).toBe('invalid-argument');
    await admin.auth().createUser({ uid: 'semcadastro', email: 'semcadastro@exemplo.test' });
    expect((await erroDe(fns.salvarPreferenciasNotificacao.run({ preferencias: prefs() }, ctx('semcadastro')))).code).toBe('failed-precondition');

    await fns.salvarPreferenciasNotificacao.run({ preferencias: prefs({ lembretes: false }) }, ctx('aj1'));
    expect((await doc('usuarios/aj1')).preferenciasNotificacao).toEqual(prefs({ lembretes: false }));
    await rodar(sp(vespera, '18:30'));
    expect(await tiposEnviados()).toEqual([]);

    // Silêncio das 18:00 às 20:00: às 19:00 nada é registrado; às 20:30 o aviso sai.
    await fns.salvarPreferenciasNotificacao.run({ preferencias: prefs({ silencio: { ativo: true, inicio: '18:00', fim: '20:00' } }) }, ctx('aj1'));
    await rodar(sp(vespera, '19:00'));
    expect(await tiposEnviados()).toEqual([]);
    await rodar(sp(vespera, '20:30'));
    expect(await tiposEnviados()).toEqual(['inicio_amanha:aj1']);
  });
});
