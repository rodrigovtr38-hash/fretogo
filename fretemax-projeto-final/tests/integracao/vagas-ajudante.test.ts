// =========================================================
// Fase E3 (T9): vagas de ajudante (functions/modulos/vagas-ajudante.js) contra
// os emuladores de Firestore, Auth e Storage. Ciclo completo: publicar, ver no
// feed, candidatar, selecionar, confirmar, desistir e cancelar.
// Executar: npm run test:integracao (usa firebase.testes.json).
// Projeto demo-fretogo: nenhum serviço real é acessado.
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
// Datas contadas a partir de hoje no Brasil (mesmo fuso do servidor).
const hojeSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daquiA = (dias: number) => new Date(Date.parse(`${hojeSP}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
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

beforeEach(limpar);

describe('vagas de ajudante', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
  });

  it('ciclo completo: publicar, candidatar, selecionar, confirmar; endereço só no privado; sem cobrança', async () => {
    const pub = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    expect(pub).toMatchObject({ success: true, dias: 7, remuneracao: { forma: 'diaria', valorDiaria: 150, porProfissional: 1050, totalEstimado: 2100, cobranca: 'nenhuma' } });

    const vaga = await doc(`vagas/${pub.vagaId}`);
    expect(vaga).toMatchObject({ tipo: 'ajudante', atividadeExigida: 'prestador', status: 'aberta', organizacaoNome: 'Logística dono Ltda', localAproximado: { lat: -22.91, lng: -47.06 } });
    const publico = JSON.stringify(vaga);
    expect(publico).not.toContain('Rua do Centro');
    expect(publico).not.toContain('3333-0000');
    expect(publico).not.toContain('-22.9071');
    expect(await doc(`vagas/${pub.vagaId}/privado/local`)).toMatchObject({ endereco: 'Rua do Centro de Distribuição, 100', local: { lat: -22.9071, lng: -47.0632 } });

    await ajudante('aj1');
    await ajudante('aj2');
    await ajudante('aj3');
    for (const uid of ['aj1', 'aj2', 'aj3']) await fns.candidatarVagaAjudante.run({ vagaId: pub.vagaId }, ctx(uid));
    expect((await doc(`vagas/${pub.vagaId}`)).candidatos).toBe(3);

    const cand = await doc(`candidaturas/${pub.vagaId}_aj1`);
    expect(cand).toMatchObject({ status: 'enviada', tipo: 'ajudante', perfil: { nome: 'Pessoa aj1', funcoes: ['carga_descarga'], cidade: 'Campinas', distanciaKm: 1, porEmpresa: false } });
    expect(JSON.stringify(cand)).not.toContain('52998224725'); // CPF nunca vai para a empresa

    await fns.decidirCandidaturaAjudante.run({ vagaId: pub.vagaId, uid: 'aj1', decisao: 'selecionar' }, ctx('dono'));
    await fns.decidirCandidaturaAjudante.run({ vagaId: pub.vagaId, uid: 'aj2', decisao: 'selecionar' }, ctx('dono'));
    expect((await doc(`vagas/${pub.vagaId}`))).toMatchObject({ status: 'preenchida', selecionados: 2 });
    expect((await erroDe(fns.decidirCandidaturaAjudante.run({ vagaId: pub.vagaId, uid: 'aj3', decisao: 'selecionar' }, ctx('dono')))).code).toBe('failed-precondition');

    await assinarPelasDuasPartes(fns, ctx, pub.vagaId, 'aj1', 'dono');
    expect((await doc(`candidaturas/${pub.vagaId}_aj1`)).status).toBe('confirmada');
    // Desistência de um selecionado reabre a vaga.
    await fns.responderCandidaturaAjudante.run({ vagaId: pub.vagaId, resposta: 'desistir' }, ctx('aj2'));
    expect((await doc(`vagas/${pub.vagaId}`))).toMatchObject({ status: 'aberta', selecionados: 1 });
    // E4-2: o estado anterior fica gravado (desistiu de "selecionada": não vira contrato cancelado).
    expect((await doc(`candidaturas/${pub.vagaId}_aj2`))).toMatchObject({ status: 'desistiu', statusAnterior: 'selecionada' });
    await fns.decidirCandidaturaAjudante.run({ vagaId: pub.vagaId, uid: 'aj3', decisao: 'recusar' }, ctx('dono'));
    expect((await doc(`candidaturas/${pub.vagaId}_aj3`)).status).toBe('recusada');

    // Cancelar encerra as candidaturas ativas.
    await fns.cancelarVagaAjudante.run({ vagaId: pub.vagaId }, ctx('dono'));
    expect((await doc(`vagas/${pub.vagaId}`)).status).toBe('cancelada');
    // E4-2: era um contrato confirmado; o histórico mostra como "cancelado pela empresa".
    expect((await doc(`candidaturas/${pub.vagaId}_aj1`))).toMatchObject({ status: 'cancelada', statusAnterior: 'confirmada' });
    expect((await doc(`candidaturas/${pub.vagaId}_aj3`)).status).toBe('recusada');
  });

  it('só candidata quem é ajudante aprovado, faz a atividade, mora no raio e está livre no turno', async () => {
    const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    await registrar('sem_cadastro');
    await ajudante('pendente', {}, 'pendente');
    await ajudante('outra_funcao', { funcoes: ['empilhadeira'] });
    await ajudante('longe', { regiao: { cidade: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63 } });
    await ajudante('sem_sabado', { disponibilidade: { ...TODOS_OS_DIAS, sab: [] } });
    await ajudante('turno_curto', { disponibilidade: Object.fromEntries(Object.keys(TODOS_OS_DIAS).map(d => [d, [{ inicio: '08:00', fim: '16:00' }]])) });

    const casos: Array<[string, RegExp]> = [
      ['sem_cadastro', /cadastro de prestador/],
      ['pendente', /em análise/],
      ['outra_funcao', /Esta vaga pede: Carga e descarga/],
      ['longe', /km da sua região; você atende até 25 km/],
      ['sem_sabado', /em: Sáb/],
      ['turno_curto', /07:00–16:00/],
    ];
    for (const [uid, motivo] of casos) {
      const e = await erroDe(fns.candidatarVagaAjudante.run({ vagaId }, ctx(uid)));
      expect(e.code, uid).toBe('failed-precondition');
      expect(e.message, uid).toMatch(motivo);
    }
    expect((await doc(`vagas/${vagaId}`)).candidatos).toBe(0);

    // Uma candidatura por pessoa; quem é da equipe não se candidata.
    await ajudante('aj1');
    await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj1'));
    expect((await erroDe(fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj1')))).code).toBe('already-exists');
    await db.doc('prestadores/dono').set({ ...PERFIL(), uid: 'dono', verificacao: { status: 'aprovada' } });
    expect((await erroDe(fns.candidatarVagaAjudante.run({ vagaId }, ctx('dono')))).message).toMatch(/equipe da empresa/);
  });

  it('modalidades separadas: vaga de motorista não aceita ajudante e vice-versa', async () => {
    const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    // As Functions de motorista não reconhecem a vaga de ajudante.
    await ajudante('aj1');
    expect((await erroDe(fns.candidatarVagaMotorista.run({ vagaId }, ctx('aj1')))).code).toBe('not-found');
    expect((await erroDe(fns.cancelarVagaMotorista.run({ vagaId }, ctx('dono')))).code).toBe('not-found');
    // E as de ajudante não reconhecem vaga de motorista.
    await db.doc('vagas/vaga_motorista').set({ tipo: 'motorista', atividadeExigida: 'motoristaSemVeiculo', organizacaoId: orgId, status: 'aberta' });
    expect((await erroDe(fns.candidatarVagaAjudante.run({ vagaId: 'vaga_motorista' }, ctx('aj1')))).code).toBe('not-found');
  });

  it('FEED-1: segmento e esforço gravados; vaga sem eles (app antigo) continua aceita, com null', async () => {
    const nova = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA({ segmento: 'industria', esforco: 'intenso' }) }, ctx('dono'));
    expect(await doc(`vagas/${nova.vagaId}`)).toMatchObject({ segmento: 'industria', esforco: 'intenso' });
    const antiga = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    expect(await doc(`vagas/${antiga.vagaId}`)).toMatchObject({ segmento: null, esforco: null });
  });

  it('permissões e validação na publicação', async () => {
    // Financeiro não publica; empresa sem "Contratar ajudantes" não publica; outra empresa não decide.
    await registrar('fin');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: 'fin@exemplo.test', papel: 'financeiro' }, ctx('dono'));
    expect((await erroDe(fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('fin')))).code).toBe('permission-denied');
    await registrar('dono_b');
    const orgB = await criarOrg('dono_b', { contrataFrete: true }, CNPJ_B);
    expect((await erroDe(fns.publicarVagaAjudante.run({ organizacaoId: orgB, vaga: VAGA() }, ctx('dono_b')))).message).toMatch(/Contratar ajudantes/);
    const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    await ajudante('aj1');
    await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj1'));
    expect((await erroDe(fns.decidirCandidaturaAjudante.run({ vagaId, uid: 'aj1', decisao: 'selecionar' }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.cancelarVagaAjudante.run({ vagaId }, ctx('fin')))).code).toBe('permission-denied');

    const invalidas: Array<[Record<string, unknown>, RegExp]> = [
      [{ funcoes: [] }, /ao menos uma atividade/],
      [{ quantidade: 0 }, /Quantidade/],
      [{ local: { lat: 40, lng: 10 } }, /localização/],
      [{ inicio: daquiA(-1) }, /já passou/],
      [{ turno: { inicio: '22:00', fim: '06:00' } }, /mesmo dia/],
      [{ valorDiaria: 10 }, /Diária/],
      [{ alimentacao: 'talvez' }, /alimentação/],
      [{ epis: ['armadura'] }, /epis/],
      [{ diasDaSemana: [outroDiaQueAmanha()], inicio: daquiA(1), fim: daquiA(1) }, /Nenhum dia de trabalho|ao menos/],
      [{ taxaFretogo: 10 }, /não permitido/],
      [{ segmento: 'mineracao' }, /Segmento/],
      [{ esforco: 'extremo' }, /Esforço/],
    ];
    for (const [extra, motivo] of invalidas) {
      const e = await erroDe(fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA(extra) }, ctx('dono')));
      expect(e.code, JSON.stringify(extra)).toBe('invalid-argument');
      expect(e.message, JSON.stringify(extra)).toMatch(motivo);
    }
  });
});
