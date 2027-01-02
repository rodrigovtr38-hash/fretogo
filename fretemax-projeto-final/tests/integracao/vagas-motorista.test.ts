// =========================================================
// Fase E3 (T5): motorista sem veículo, vagas de motorista e candidaturas
// (functions/modulos/vagas.js) contra os emuladores de Firestore, Auth e
// Storage. Executar: npm run test:integracao (usa firebase.testes.json).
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
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('cnh-de-teste')]);

const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token: { email: `${uid}@exemplo.test`, ...token } } });
const TORRE = ctx('torre', { admin: true });

async function erroDe(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (e: any) {
    return e;
  }
  throw new Error('esperava erro');
}

const bucket = () => admin.storage().bucket();

async function limpar() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
  if (admin) await bucket().deleteFiles({ force: true });
}

async function registrar(uid: string) {
  await admin.auth().createUser({ uid, email: `${uid}@exemplo.test` });
  return fns.registrarUsuario.run({ nome: `Usuário ${uid}`, telefone: '11988887777', aceiteTermos: true }, ctx(uid));
}

async function criarOrg(uid: string, capacidades: Record<string, boolean>, documento = CNPJ_A) {
  const r = await fns.criarOrganizacao.run({
    organizacao: { razaoSocial: `Empresa ${uid} Ltda`, tipoDocumento: 'CNPJ', documento, telefone: '1133334444', capacidades },
  }, ctx(uid));
  return r.organizacaoId as string;
}

async function enviar(uid: string, tipo: string) {
  const r = await fns.enviarDocumentoVerificacao.run({ tipo, contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, ctx(uid));
  return { tipo, caminho: r.caminho };
}

// Datas contadas a partir de hoje no Brasil (mesmo fuso do servidor).
const hojeSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daquiA = (dias: number) => new Date(Date.parse(`${hojeSP}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

const PERFIL = (extra: Record<string, unknown> = {}) => ({
  cnh: { categoria: 'E', validade: daquiA(900), ear: true },
  experienciaAnos: 6,
  categoriasExperiencia: ['truck', 'carreta'],
  regiao: { cidade: 'Guarulhos', uf: 'SP' },
  raioKm: 300,
  dias: ['seg', 'ter', 'qua', 'qui', 'sex'],
  ...extra,
});

const VAGA = (extra: Record<string, unknown> = {}) => ({
  titulo: 'Motorista de carreta para rota SP-PR',
  descricao: 'Carga seca, saída do CD.',
  veiculo: { categoria: 'carreta', composicao: 'cavalo_semirreboque', pbtKg: 45000 },
  cidade: 'Guarulhos',
  uf: 'SP',
  inicio: daquiA(5),
  fim: daquiA(9),
  horario: { inicio: '06:00', fim: '18:00' },
  quantidade: 1,
  experienciaMinimaAnos: 2,
  endereco: 'Rua do CD, 100, Guarulhos',
  contato: 'Portaria 11 3333-4444',
  ...extra,
});

/** Motorista com cadastro aprovado pela Torre. */
async function motoristaAprovado(uid: string, perfil = PERFIL()) {
  await registrar(uid);
  const r = await fns.salvarPerfilMotoristaSemVeiculo.run({ perfil, documentos: [await enviar(uid, 'cnh')] }, ctx(uid));
  await fns.decidirVerificacao.run({ verificacaoId: r.verificacaoId, decisao: 'aprovada' }, TORRE);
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

describe('cadastro do motorista sem veículo', () => {
  it('grava o perfil, marca a atividade e abre a conferência da CNH para a Torre', async () => {
    await registrar('mot');
    const foto = await enviar('mot', 'cnh');
    const r = await fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL({ cnh: { categoria: 'a/e', validade: daquiA(900), ear: true } }), documentos: [foto] }, ctx('mot'));
    expect(r.status).toBe('pendente');

    const perfil = await doc('motoristas_sem_veiculo/mot');
    expect(perfil).toMatchObject({ uid: 'mot', nome: 'Usuário mot', cnh: { categoria: 'AE', ear: true, conferida: false }, verificacao: { status: 'pendente' } });
    expect((await doc('usuarios/mot')).atividades.motoristaSemVeiculo).toEqual({ habilitada: true, status: 'pendente' });
    const pedido = await doc(`verificacoes/${r.verificacaoId}`);
    expect(pedido).toMatchObject({ alvo: { tipo: 'motoristaSemVeiculo', id: 'mot' }, status: 'pendente', documentos: [foto] });
    expect(JSON.stringify(pedido)).not.toMatch(/https?:\/\//);
    // O cadastro antigo de motorista (transportador) não é criado nem tocado.
    expect((await db.doc('motoristas_cadastros/mot').get()).exists).toBe(false);
  });

  it('recusa sem foto da CNH, CNH vencida, só categoria A, campo do servidor e quem não tem conta', async () => {
    await registrar('mot');
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL() }, ctx('mot')))).code).toBe('invalid-argument');
    const foto = await enviar('mot', 'cnh');
    for (const perfil of [
      PERFIL({ cnh: { categoria: 'D', validade: daquiA(-1), ear: true } }),
      PERFIL({ cnh: { categoria: 'A', validade: daquiA(900), ear: true } }),
      { ...PERFIL(), status: 'aprovada' },
      { ...PERFIL(), cnh: { categoria: 'E', validade: daquiA(900), ear: true, conferida: true } },
      PERFIL({ categoriasExperiencia: [] }),
      PERFIL({ dias: ['feriado'] }),
    ]) {
      expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil, documentos: [foto] }, ctx('mot')))).code, JSON.stringify(perfil)).toBe('invalid-argument');
    }
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL(), documentos: [{ tipo: 'cnh', caminho: 'verificacoes/mot/nao_existe.jpg' }] }, ctx('mot')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL(), documentos: [{ tipo: 'cnh', caminho: 'verificacoes/outra/x.jpg' }] }, ctx('mot')))).code).toBe('invalid-argument');
    // Sem conta registrada: precisa completar o cadastro antes.
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL() }, ctx('sem_conta')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL() }, {}))).code).toBe('unauthenticated');
  });

  it('a Torre confere a CNH; mudar a CNH volta para análise, mudar a região não', async () => {
    await motoristaAprovado('mot');
    expect(await doc('motoristas_sem_veiculo/mot')).toMatchObject({ cnh: { conferida: true }, verificacao: { status: 'aprovada' } });
    expect((await doc('usuarios/mot')).atividades.motoristaSemVeiculo.status).toBe('aprovado');

    await fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL({ regiao: { cidade: 'Campinas', uf: 'SP' }, raioKm: 50 }) }, ctx('mot'));
    expect(await doc('motoristas_sem_veiculo/mot')).toMatchObject({ regiao: { cidade: 'Campinas' }, cnh: { conferida: true }, verificacao: { status: 'aprovada' } });

    const novaCnh = PERFIL({ cnh: { categoria: 'E', validade: daquiA(1500), ear: true } });
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: novaCnh }, ctx('mot')))).code).toBe('invalid-argument');
    const r = await fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: novaCnh, documentos: [await enviar('mot', 'cnh')] }, ctx('mot'));
    expect(r.status).toBe('pendente');
    expect(await doc('motoristas_sem_veiculo/mot')).toMatchObject({ cnh: { conferida: false }, verificacao: { status: 'pendente' } });
    expect((await doc('usuarios/mot')).atividades.motoristaSemVeiculo.status).toBe('pendente');

    // Recusa exige motivo; só a Torre decide.
    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId: r.verificacaoId, decisao: 'recusada' }, TORRE))).code).toBe('invalid-argument');
    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId: r.verificacaoId, decisao: 'aprovada' }, ctx('mot')))).code).toBe('permission-denied');
    await fns.decidirVerificacao.run({ verificacaoId: r.verificacaoId, decisao: 'recusada', motivo: 'Foto da CNH ilegível' }, TORRE);
    expect(await doc('motoristas_sem_veiculo/mot')).toMatchObject({ cnh: { conferida: false }, verificacao: { status: 'recusada', motivo: 'Foto da CNH ilegível' } });
    // Recusado reenvia com foto nova.
    expect((await erroDe(fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: novaCnh }, ctx('mot')))).code).toBe('invalid-argument');
    expect((await fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: novaCnh, documentos: [await enviar('mot', 'cnh')] }, ctx('mot'))).status).toBe('pendente');
  });
});

describe('vagas de motorista', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataMotorista: true, prestaFrete: true });
  });

  it('publica com a CNH calculada pelo servidor e o endereço só no documento privado', async () => {
    const r = await fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    expect(r).toMatchObject({ cnhExigida: 'E', exigeToxicologico: true });
    const vaga = await doc(`vagas/${r.vagaId}`);
    expect(vaga).toMatchObject({
      tipo: 'motorista', atividadeExigida: 'motoristaSemVeiculo', organizacaoId: orgId, organizacaoNome: 'Empresa dono Ltda',
      status: 'aberta', cnhExigida: 'E', quantidade: 1, selecionados: 0, candidatos: 0, exigeEar: true, dias: 5,
    });
    expect(JSON.stringify(vaga)).not.toContain('Rua do CD');
    expect(await doc(`vagas/${r.vagaId}/privado/local`)).toMatchObject({ endereco: 'Rua do CD, 100, Guarulhos', contato: 'Portaria 11 3333-4444' });
  });

  it('E5-1: diária opcional (sem ela, remuneração nula), política gravada e diária fora da faixa recusada', async () => {
    const sem = await fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
    expect(await doc(`vagas/${sem.vagaId}`)).toMatchObject({ remuneracao: null, politicaServicos: 'servicos-v1' });
    const com = await fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA({ valorDiaria: 320.5 }) }, ctx('dono'));
    expect((await doc(`vagas/${com.vagaId}`)).remuneracao).toEqual({ forma: 'diaria', valorDiaria: 320.5, cobranca: 'nenhuma' });
    for (const valorDiaria of [0, -5, 20000, 'abc']) {
      expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA({ valorDiaria }) }, ctx('dono')))).code).toBe('invalid-argument');
    }
  });

  it('o navegador não define CNH, status nem campos do servidor; datas e quantidade validadas', async () => {
    for (const vaga of [
      { ...VAGA(), cnhExigida: 'B' },
      { ...VAGA(), status: 'preenchida' },
      VAGA({ inicio: daquiA(-1) }),
      VAGA({ fim: daquiA(2) }),
      VAGA({ fim: daquiA(400) }),
      VAGA({ quantidade: 0 }),
      VAGA({ veiculo: { categoria: 'carreta', composicao: 'rigido', pbtKg: 45000 } }),
      VAGA({ endereco: '' }),
    ]) {
      expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga }, ctx('dono')))).code, JSON.stringify(vaga)).toBe('invalid-argument');
    }
  });

  it('veículo da frota só se aprovado e em uso; os dados técnicos vêm da frota', async () => {
    const crlv = await enviar('dono', 'crlv');
    const { veiculoId } = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: { categoria: 'truck', composicao: 'rigido', eixos: 3, carroceria: 'bau', pbtKg: 23000, capacidadeKg: 14000, placas: ['ABC1D23'] }, documentos: [crlv] }, ctx('dono'));
    expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA({ veiculo: { veiculoId } }) }, ctx('dono')))).code).toBe('failed-precondition');
    const v = await doc(`organizacoes/${orgId}/veiculos/${veiculoId}`);
    await fns.decidirVerificacao.run({ verificacaoId: v.verificacao.verificacaoId, decisao: 'aprovada' }, TORRE);
    const r = await fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA({ veiculo: { veiculoId } }) }, ctx('dono'));
    expect(r.cnhExigida).toBe('C');
    expect((await doc(`vagas/${r.vagaId}`)).veiculo).toMatchObject({ veiculoId, categoria: 'truck', carroceria: 'bau', pbtKg: 23000 });
    expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA({ veiculo: { veiculoId: 'nao_existe' } }) }, ctx('dono')))).code).toBe('failed-precondition');
  });

  it('permissões: operador publica; financeiro, outra empresa, empresa sem a opção e anônimo não', async () => {
    for (const uid of ['operador', 'financeiro', 'dono_b', 'so_fretes']) await registrar(uid);
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: 'operador@exemplo.test', papel: 'operador' }, ctx('dono'));
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: 'financeiro@exemplo.test', papel: 'financeiro' }, ctx('dono'));
    const orgSoFretes = await criarOrg('so_fretes', { contrataFrete: true }, CNPJ_B);

    expect((await fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('operador'))).vagaId).toBeTruthy();
    expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('financeiro')))).code).toBe('permission-denied');
    expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgSoFretes, vaga: VAGA() }, ctx('so_fretes')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA() }, {}))).code).toBe('unauthenticated');
  });
});

describe('candidaturas e seleção', () => {
  let orgId: string;
  let vagaId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataMotorista: true });
    vagaId = (await fns.publicarVagaMotorista.run({ organizacaoId: orgId, vaga: VAGA({ quantidade: 2 }) }, ctx('dono'))).vagaId;
  });

  it('ciclo completo: candidatura, seleção, confirmação, vaga preenchida, desistência reabre', async () => {
    await motoristaAprovado('m1');
    await motoristaAprovado('m2');
    await motoristaAprovado('m3');
    for (const uid of ['m1', 'm2', 'm3']) await fns.candidatarVagaMotorista.run({ vagaId }, ctx(uid));

    const c1 = await doc(`candidaturas/${vagaId}_m1`);
    expect(c1).toMatchObject({ vagaId, organizacaoId: orgId, profissionalUid: 'm1', tipo: 'motorista', status: 'enviada', perfil: { nome: 'Usuário m1', cnhCategoria: 'E', experienciaAnos: 6 }, vaga: { titulo: VAGA().titulo } });
    expect(JSON.stringify(c1)).not.toMatch(/cpf|caminho|verificacoes\//i);
    expect((await doc(`vagas/${vagaId}`)).candidatos).toBe(3);
    expect((await erroDe(fns.candidatarVagaMotorista.run({ vagaId }, ctx('m1')))).code).toBe('already-exists');

    await fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm1', decisao: 'selecionar' }, ctx('dono'));
    await fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm2', decisao: 'selecionar' }, ctx('dono'));
    expect(await doc(`vagas/${vagaId}`)).toMatchObject({ selecionados: 2, status: 'preenchida' });
    expect((await erroDe(fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm3', decisao: 'selecionar' }, ctx('dono')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.candidatarVagaMotorista.run({ vagaId }, ctx('m3')))).code).toBe('already-exists');

    // CONT-1: "confirmar" sozinho não vale mais; confirmar é assinar o contrato digital.
    expect((await erroDe(fns.responderCandidaturaMotorista.run({ vagaId, resposta: 'confirmar' }, ctx('m1')))).message).toMatch(/assine o contrato/);
    await assinarPelasDuasPartes(fns, ctx, vagaId, 'm1', 'dono');
    expect((await doc(`candidaturas/${vagaId}_m1`)).status).toBe('confirmada');
    expect((await erroDe(fns.responderCandidaturaMotorista.run({ vagaId, resposta: 'confirmar' }, ctx('m3')))).code).toBe('failed-precondition');

    await fns.responderCandidaturaMotorista.run({ vagaId, resposta: 'desistir' }, ctx('m2'));
    expect(await doc(`vagas/${vagaId}`)).toMatchObject({ selecionados: 1, status: 'aberta' });
    await fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm3', decisao: 'selecionar' }, ctx('dono'));
    expect((await doc(`vagas/${vagaId}`)).status).toBe('preenchida');
    expect((await erroDe(fns.responderCandidaturaMotorista.run({ vagaId, resposta: 'desistir' }, ctx('m2')))).code).toBe('failed-precondition');
  });

  it('só candidata quem está apto: em análise, sem CNH conferida, CNH menor, sem EAR, pouca experiência, CNH vencendo, sem cadastro', async () => {
    await registrar('pendente');
    await fns.salvarPerfilMotoristaSemVeiculo.run({ perfil: PERFIL(), documentos: [await enviar('pendente', 'cnh')] }, ctx('pendente'));
    await motoristaAprovado('cnh_c', PERFIL({ cnh: { categoria: 'C', validade: daquiA(900), ear: true } }));
    await motoristaAprovado('sem_ear', PERFIL({ cnh: { categoria: 'E', validade: daquiA(900), ear: false } }));
    await motoristaAprovado('novato', PERFIL({ experienciaAnos: 1 }));
    await motoristaAprovado('vence', PERFIL({ cnh: { categoria: 'E', validade: daquiA(7), ear: true } }));
    await registrar('sem_perfil');
    const motivos: Record<string, RegExp> = {
      pendente: /em análise/, cnh_c: /exige CNH E/, sem_ear: /EAR/, novato: /experiência/, vence: /vence antes/, sem_perfil: /Faça o cadastro/,
    };
    for (const [uid, motivo] of Object.entries(motivos)) {
      const e = await erroDe(fns.candidatarVagaMotorista.run({ vagaId }, ctx(uid)));
      expect(e.code, uid).toBe('failed-precondition');
      expect(e.message, uid).toMatch(motivo);
    }
    expect((await doc(`vagas/${vagaId}`)).candidatos).toBe(0);
  });

  it('decidir e cancelar: só a empresa da vaga; recusa encerra; cancelar encerra as candidaturas', async () => {
    await motoristaAprovado('m1');
    await motoristaAprovado('m2');
    await registrar('dono_b');
    await criarOrg('dono_b', { contrataMotorista: true }, CNPJ_B);
    await fns.candidatarVagaMotorista.run({ vagaId }, ctx('m1'));
    await fns.candidatarVagaMotorista.run({ vagaId }, ctx('m2'));

    expect((await erroDe(fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm1', decisao: 'selecionar' }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm1', decisao: 'selecionar' }, ctx('m2')))).code).toBe('permission-denied');
    await fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm1', decisao: 'recusar' }, ctx('dono'));
    expect((await doc(`candidaturas/${vagaId}_m1`)).status).toBe('recusada');
    expect((await erroDe(fns.decidirCandidaturaMotorista.run({ vagaId, uid: 'm1', decisao: 'selecionar' }, ctx('dono')))).code).toBe('failed-precondition');

    expect((await erroDe(fns.cancelarVagaMotorista.run({ vagaId }, ctx('dono_b')))).code).toBe('permission-denied');
    await fns.cancelarVagaMotorista.run({ vagaId }, ctx('dono'));
    expect((await doc(`vagas/${vagaId}`)).status).toBe('cancelada');
    expect((await doc(`candidaturas/${vagaId}_m2`)).status).toBe('cancelada');
    expect((await doc(`candidaturas/${vagaId}_m1`)).status).toBe('recusada');
    expect((await erroDe(fns.candidatarVagaMotorista.run({ vagaId }, ctx('m2')))).code).toBe('already-exists');
  });

  it('modalidades separadas: membro da empresa não se candidata; a frota da T4 não muda', async () => {
    await motoristaAprovado('m1');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: 'm1@exemplo.test', papel: 'operador' }, ctx('dono'));
    expect((await erroDe(fns.candidatarVagaMotorista.run({ vagaId }, ctx('m1')))).message).toMatch(/equipe da empresa/);
    expect((await db.collection(`organizacoes/${orgId}/motoristas`).get()).empty).toBe(true);
    expect((await doc('usuarios/m1')).frotasIds).toBeUndefined();
  });
});
