// =========================================================
// Fase E4 (E4-2): exclusão de conta (LGPD), functions/modulos/conta.js, contra
// os emuladores de Firestore, Auth e Storage. Pedido pela pessoa, impedimentos,
// cancelamento, recusa e execução pela Torre: o que é apagado, o que perde o
// nome e o que fica guardado. Executar: npm run test:integracao.
// Projeto demo-fretogo: nenhum serviço real é acessado.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import { assinarPelasDuasPartes, termosDiaInteiro, registrarDiaCompleto } from './_contrato';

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
  if (admin) await admin.storage().bucket().deleteFiles({ force: true }).catch(() => undefined);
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


// Dia de hoje no fuso do servidor (São Paulo), para a vaga valer hoje.
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const amanhaSP = () => new Date(Date.parse(`${hojeSP()}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
// JPEG mínimo (só o cabeçalho confere; o conteúdo não importa ao servidor).
const FOTO = { contentType: 'image/jpeg', conteudoBase64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]).toString('base64') };
const PERTO = { lat: -22.9075, lng: -47.0632, precisao: 15 };

/** Serviço confirmado por aj1, com a vaga valendo hoje o dia todo. */
async function servicoConfirmado(orgId: string) {
  const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA() }, ctx('dono'));
  // CONT-2: o raio da entrada usa o ponto de chegada marcado pela empresa.
  await fns.definirPontoChegada.run({ vagaId, ponto: { lat: -22.9071, lng: -47.0632, origem: 'endereco' } }, ctx('dono'));
  await ajudante('aj1');
  await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj1'));
  await fns.decidirCandidaturaAjudante.run({ vagaId, uid: 'aj1', decisao: 'selecionar' }, ctx('dono'));
  await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
  // A publicação não aceita data passada; para registrar hoje, a vaga e os termos
  // do contrato são ajustados direto no banco.
  await db.doc(`vagas/${vagaId}`).update({ inicio: hojeSP(), fim: amanhaSP(), turno: { inicio: '00:00', fim: '23:59' } });
  await db.doc(`candidaturas/${vagaId}_aj1`).update({ 'contratoDigital.termos': termosDiaInteiro(hojeSP(), amanhaSP(), 2) });
  return vagaId as string;
}


const TORRE = ctx('torre', { admin: true });
const existe = async (caminho: string) => (await db.doc(caminho).get()).exists;
const arquivo = async (caminho: string) => (await admin.storage().bucket().file(caminho).exists())[0];

describe('exclusão de conta (E4-2)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
  });

  it('pedido: exige a frase, um por vez, a pessoa cancela; só a Torre lista e decide', async () => {
    await registrar('p1');
    expect((await erroDe(fns.solicitarExclusaoConta.run({ confirmacao: 'sim' }, ctx('p1')))).code).toBe('invalid-argument');
    expect((await erroDe(fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, {}))).code).toBe('unauthenticated');
    const r = await fns.solicitarExclusaoConta.run({ confirmacao: ' excluir ', motivo: 'Não uso mais.' }, ctx('p1'));
    expect(r).toEqual({ success: true, impedimentos: [] });
    expect(await doc('solicitacoes_exclusao/p1')).toMatchObject({ uid: 'p1', status: 'pendente', motivo: 'Não uso mais.' });
    expect((await erroDe(fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('p1')))).code).toBe('already-exists');

    // Só a Torre.
    expect((await erroDe(fns.listarSolicitacoesExclusao.run({}, ctx('p1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'p1', decisao: 'executar' }, ctx('dono')))).code).toBe('permission-denied');
    const { pedidos } = await fns.listarSolicitacoesExclusao.run({}, TORRE);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({ uid: 'p1', nome: 'Pessoa p1', email: 'p1@exemplo.test', motivo: 'Não uso mais.', impedimentos: [], motoristaLegado: false });

    await fns.cancelarExclusaoConta.run({}, ctx('p1'));
    expect((await doc('solicitacoes_exclusao/p1')).status).toBe('cancelada');
    expect((await erroDe(fns.cancelarExclusaoConta.run({}, ctx('p1')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'p1', decisao: 'executar' }, TORRE))).message).toMatch(/já foi decidido ou cancelado/);
    expect((await fns.listarSolicitacoesExclusao.run({}, TORRE)).pedidos).toHaveLength(0);

    // Novo pedido e recusa com motivo obrigatório.
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('p1'));
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'p1', decisao: 'recusar' }, TORRE))).code).toBe('invalid-argument');
    await fns.decidirExclusaoConta.run({ uid: 'p1', decisao: 'recusar', motivo: 'Há cobrança em aberto.' }, TORRE);
    expect(await doc('solicitacoes_exclusao/p1')).toMatchObject({ status: 'recusada', motivoDecisao: 'Há cobrança em aberto.', decididoPor: 'torre' });
    expect((await admin.auth().getUser('p1')).uid).toBe('p1');
    const historico = (await doc('solicitacoes_exclusao/p1')).historico.map((h: any) => h.status);
    expect(historico).toEqual(['pendente', 'cancelada', 'pendente', 'recusada']);
  });

  it('impedimentos: frete em andamento, contrato confirmado e empresa sem outro dono travam a exclusão', async () => {
    // Única dona da empresa.
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('dono'));
    expect((await doc('solicitacoes_exclusao/dono')).impedimentos.map((i: any) => i.codigo)).toEqual(['unico_dono']);
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'dono', decisao: 'executar' }, TORRE))).message).toMatch(/única pessoa dona/);
    expect((await admin.auth().getUser('dono')).uid).toBe('dono');

    // Contrato de serviço confirmado.
    const vagaId = await servicoConfirmado(orgId);
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('aj1'));
    expect((await doc('solicitacoes_exclusao/aj1')).impedimentos.map((i: any) => i.codigo)).toEqual(['contrato_em_andamento']);
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'aj1', decisao: 'executar' }, TORRE))).code).toBe('failed-precondition');
    expect(await existe(`prestadores/aj1`)).toBe(true);

    // Frete em andamento como cliente; frete entregue não impede.
    await registrar('cli');
    await db.doc('fretes/f1').set({ clienteId: 'cli', status: 'em_transporte' });
    await db.doc('fretes/f2').set({ clienteId: 'cli', status: 'entregue' });
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('cli'));
    expect((await fns.listarSolicitacoesExclusao.run({}, TORRE)).pedidos.find((p: any) => p.uid === 'cli').impedimentos.map((i: any) => i.codigo)).toEqual(['frete_em_andamento']);
    await db.doc('fretes/f1').update({ status: 'finalizado' });
    const r = await fns.decidirExclusaoConta.run({ uid: 'cli', decisao: 'executar' }, TORRE);
    expect(r.status).toBe('concluida');
    // Fretes ficam (obrigação fiscal).
    expect(await doc('fretes/f1')).toMatchObject({ clienteId: 'cli', status: 'finalizado' });
    expect(vagaId).toBeTruthy();
  });

  it('execução: apaga perfil, documentos, fotos, aparelhos e login; tira o nome do contrato; guarda fretes e motorista antigo', async () => {
    const vagaId = await servicoConfirmado(orgId);
    // Um dia completo com foto e posição; a empresa conclui (o contrato deixa de impedir).
    await registrarDiaCompleto(fns, ctx, vagaId, 'aj1', 'dono');
    await fns.concluirContratacao.run({ vagaId, uid: 'aj1', excecao: { justificativa: 'Só um dia foi necessário.' } }, ctx('dono'));
    const hoje = hojeSP();
    const caminhoFoto = `contratos/${vagaId}/aj1/${hoje}_entrada.jpg`;
    expect(await arquivo(caminhoFoto)).toBe(true);

    // Documento pessoal (perfil de prestador) e documento enviado para a empresa.
    const bucket = admin.storage().bucket();
    await bucket.file('verificacoes/aj1/rg.jpg').save(Buffer.from(FOTO.conteudoBase64, 'base64'), { resumable: false, contentType: 'image/jpeg' });
    await bucket.file('verificacoes/aj1/cnpj.jpg').save(Buffer.from(FOTO.conteudoBase64, 'base64'), { resumable: false, contentType: 'image/jpeg' });
    await db.doc('verificacoes/v_pessoal').set({ solicitadoPor: 'aj1', alvo: { tipo: 'prestador', id: 'aj1' }, documentos: [{ tipo: 'documento_identidade', caminho: 'verificacoes/aj1/rg.jpg' }] });
    await db.doc('verificacoes/v_empresa').set({ solicitadoPor: 'aj1', alvo: { tipo: 'organizacao', id: orgId }, documentos: [{ tipo: 'cartao_cnpj', caminho: 'verificacoes/aj1/cnpj.jpg' }] });
    // Aparelho de aviso, cadastro antigo de motorista e um frete antigo encerrado.
    await fns.registrarDispositivo.run({ token: 'token-ficticio-aj1', perfil: 'cliente' }, ctx('aj1'));
    await db.doc('motoristas_cadastros/aj1').set({ nome: 'Pessoa aj1', status: 'aprovado' });
    await db.doc('fretes/antigo').set({ motoristaId: 'aj1', status: 'finalizado' });

    // CONT-2b: índice de trajeto que ficou para trás (sem coordenada).
    // CONT-3: registro de lembrete já enviado.
    await db.doc('lembretes_enviados/aj1_turno_em_breve_x').set({ uid: 'aj1', tipo: 'turno_em_breve', enviadoEmMs: Date.now() });
    await db.doc(`deslocamentos_ativos/${vagaId}_aj1_${hoje}`).set({ candidaturaId: `${vagaId}_aj1`, dia: hoje, uid: 'aj1', vagaId, expiraEmMs: Date.now() + 60000 });
    // CONT-4: documento fiscal enviado (registro fiscal, fica guardado).
    await bucket.file(`contratos/${vagaId}/aj1/fiscal-v1-${'b'.repeat(12)}.pdf`).save(Buffer.from('%PDF-1.4\n'), { resumable: false, contentType: 'application/pdf' });
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('aj1'));
    expect((await fns.listarSolicitacoesExclusao.run({}, TORRE)).pedidos[0]).toMatchObject({ uid: 'aj1', motoristaLegado: true, impedimentos: [] });
    // A Torre não decide o próprio pedido.
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'torre', decisao: 'executar' }, TORRE))).code).toBe('failed-precondition');

    const r = await fns.decidirExclusaoConta.run({ uid: 'aj1', decisao: 'executar' }, TORRE);
    expect(r).toMatchObject({ success: true, status: 'concluida' });
    expect(r.resumo).toMatchObject({ candidaturas: 1, presencas: 1, aparelhos: 1, arquivosDaEmpresaMantidos: 1, contratosMantidos: 1, documentosFiscaisMantidos: 1, retido: ['motoristas_cadastros'] });
    // CONT-1: o PDF do contrato assinado é registro contratual e fica guardado.
    const [pdfs] = await admin.storage().bucket().getFiles({ prefix: `contratos/${vagaId}/aj1/contrato-v1-` });
    expect(pdfs).toHaveLength(1);
    const [fiscais] = await admin.storage().bucket().getFiles({ prefix: `contratos/${vagaId}/aj1/fiscal-v1-` });
    expect(fiscais).toHaveLength(1);

    // Apagado.
    expect(await existe('prestadores/aj1')).toBe(false);
    expect(await arquivo(caminhoFoto)).toBe(false);
    expect(await arquivo('verificacoes/aj1/rg.jpg')).toBe(false);
    expect((await db.collection('dispositivos').where('uid', '==', 'aj1').get()).size).toBe(0);
    expect((await db.collection('deslocamentos_ativos').where('uid', '==', 'aj1').get()).size).toBe(0);
    expect((await db.collection('lembretes_enviados').where('uid', '==', 'aj1').get()).size).toBe(0);
    expect((await doc('usuarios/aj1')).preferenciasNotificacao).toBeNull();
    expect((await erroDe(admin.auth().getUser('aj1'))).code).toBe('auth/user-not-found');
    expect((await doc('verificacoes/v_pessoal')).documentos).toEqual([]);
    // Anonimizado: o documento da conta fica sem nome, e-mail e telefone.
    expect(await doc('usuarios/aj1')).toMatchObject({ nome: 'Conta excluída', email: null, telefone: null, excluido: true, atividades: {} });
    const cand = await doc(`candidaturas/${vagaId}_aj1`);
    expect(cand).toMatchObject({ status: 'concluida', profissionalExcluido: true, perfil: { nome: 'Conta excluída' } });
    expect(cand.perfil.funcoes).toBeUndefined();
    const dia = await doc(`candidaturas/${vagaId}_aj1/presencas/${hoje}`);
    expect(dia.entrada).toMatchObject({ foto: null, posicao: null, hora: expect.stringMatching(/^\d{2}:\d{2}$/) });
    // Guardado: documento da empresa, cadastro antigo de motorista e fretes.
    expect(await arquivo('verificacoes/aj1/cnpj.jpg')).toBe(true);
    expect((await doc('verificacoes/v_empresa')).documentos).toHaveLength(1);
    expect(await existe('motoristas_cadastros/aj1')).toBe(true);
    expect(await doc('fretes/antigo')).toMatchObject({ motoristaId: 'aj1' });
    // Pedido fechado, sem o texto livre da pessoa, e auditoria registrada.
    expect(await doc('solicitacoes_exclusao/aj1')).toMatchObject({ status: 'concluida', motivo: null, decididoPor: 'torre' });
    const audit = await db.collection('auditoria_cadastro').where('tipo', '==', 'exclusao_executada').get();
    expect(audit.size).toBe(1);
    // A empresa continua vendo o contrato, sem saber quem fez.
    expect((await erroDe(fns.decidirExclusaoConta.run({ uid: 'aj1', decisao: 'executar' }, TORRE))).code).toBe('failed-precondition');
  });

  it('membro de empresa com outro dono: a exclusão tira a pessoa da equipe', async () => {
    await registrar('socio');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: 'socio@exemplo.test', papel: 'dono' }, ctx('dono'));
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('dono'));
    const r = await fns.decidirExclusaoConta.run({ uid: 'dono', decisao: 'executar' }, TORRE);
    expect(r.resumo.vinculos).toBe(1);
    expect((await doc(`organizacoes/${orgId}/membros/dono`)).status).toBe('removido');
    expect((await doc(`organizacoes/${orgId}/membros/socio`)).status).toBe('ativo');
    expect(await existe(`organizacoes/${orgId}`)).toBe(true);
  });
});
