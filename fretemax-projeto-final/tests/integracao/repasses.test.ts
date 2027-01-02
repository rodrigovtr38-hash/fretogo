// =========================================================
// E5-3a: repasse manual por diária (functions/modulos/repasses.js) contra os
// emuladores. Ciclo de 5 dias a R$ 200, contestação de 24 h, chave Pix,
// registro e conferência do Pix manual, duplicidade e permissões.
// Nada é transferido: o Pix é feito pela Torre fora do app.
// Executar: npm run test:integracao. Projeto demo-fretogo.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import { assinarPelasDuasPartes, termosDiaInteiro, registrarEntrada } from './_contrato';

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
// A simulação do pagamento da empresa só liga com esta variável (a homologação a recebe pelo deploy).
process.env.FRETOGO_AMBIENTE = 'homologacao';

const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const diaSP = (n: number) => new Date(Date.parse(`${hojeSP()}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const TORRE = ctx('torre', { admin: true });
const CHAVE = { tipoChave: 'cpf', chave: '529.982.247-25', nomeTitular: 'Pessoa aj1', documentoTitular: '52998224725' };
const COMPROVANTE = { contentType: 'application/pdf', conteudoBase64: Buffer.from('%PDF-1.4 comprovante de teste').toString('base64') };

/** Contrato de 5 dias (hoje e os 4 dias anteriores) a R$ 200, assinado pelas duas partes. */
async function contratoDeCincoDias(orgId: string) {
  const { vagaId } = await fns.publicarVagaAjudante.run({ organizacaoId: orgId, vaga: VAGA({ valorDiaria: 200 }) }, ctx('dono'));
  await fns.definirPontoChegada.run({ vagaId, ponto: { lat: -22.9071, lng: -47.0632, origem: 'endereco' } }, ctx('dono'));
  await ajudante('aj1');
  await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj1'));
  await fns.decidirCandidaturaAjudante.run({ vagaId, uid: 'aj1', decisao: 'selecionar' }, ctx('dono'));
  await assinarPelasDuasPartes(fns, ctx, vagaId, 'aj1', 'dono');
  await db.doc(`vagas/${vagaId}`).update({ inicio: diaSP(-4), fim: hojeSP(), turno: { inicio: '00:00', fim: '23:59' } });
  await db.doc(`candidaturas/${vagaId}_aj1`).update({ 'contratoDigital.termos': termosDiaInteiro(diaSP(-4), hojeSP(), 5) });
  return vagaId as string;
}

/** Dia passado com entrada e saída (o registro real só aceita hoje). A saída vale
 *  como registrada agora, então o prazo de 24 h da empresa está aberto. */
async function diaPassado(vagaId: string, dia: string) {
  const em = admin.firestore.Timestamp.now();
  await db.doc(`candidaturas/${vagaId}_aj1/presencas/${dia}`).set({ data: dia, vagaId, profissionalUid: 'aj1', entrada: { em, hora: '08:00' }, saida: { em, hora: '17:00' } });
}

/** O gatilho não roda sozinho nos testes: chama-se como o Firestore chamaria. */
async function gatilhoDoDia(vagaId: string, dia: string) {
  const ref = db.doc(`candidaturas/${vagaId}_aj1/presencas/${dia}`);
  const snap = await ref.get();
  return fns.espelharRepassesServicos.run({ before: { exists: false, data: () => undefined }, after: { exists: snap.exists, data: () => snap.data(), ref } }, { params: { candidaturaId: `${vagaId}_aj1`, dia } });
}

const idDia = (vagaId: string, dia: string) => `${vagaId}_aj1_${dia}`;
const repasse = (vagaId: string, dia: string) => doc(`repasses/${idDia(vagaId, dia)}`);
const listarTorre = async (extra: Record<string, unknown> = {}) => fns.listarRepasses.run({ todos: true, ...extra }, TORRE);
const estadoNaTorre = async (id: string) => (await listarTorre()).itens.find((i: any) => i.id === id)?.estado;
const registrarPix = (id: string, extra: Record<string, unknown> = {}) => fns.registrarRepasseManual.run({
  repasseId: id, valorCentavos: 20000, dataHora: new Date().toISOString(), idTransacao: `E${Date.now()}${Math.floor(Math.random() * 1e6)}`, provedor: 'Banco da FRETOGO', comprovante: COMPROVANTE, ...extra,
}, TORRE);

describe('repasse manual por diária (E5-3a)', () => {
  let orgId: string;
  let vagaId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
    vagaId = await contratoDeCincoDias(orgId);
  });

  it('sem o modelo pré-pago, o dia trabalhado não vira repasse (fase "sem cobrança" não muda)', async () => {
    await diaPassado(vagaId, diaSP(-4));
    await gatilhoDoDia(vagaId, diaSP(-4));
    expect((await db.collection('repasses').get()).size).toBe(0);
  });

  it('só a Torre simula o pagamento da empresa, e só no emulador ou na homologação', async () => {
    expect((await erroDe(fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, ctx('dono')))).code).toBe('permission-denied');
    const mod = requireFn('./modulos/repasses.js');
    expect(mod.ambienteDeTeste({})).toBe(false);
    expect(mod.ambienteDeTeste({ FRETOGO_AMBIENTE: 'producao' })).toBe(false);
    expect(mod.ambienteDeTeste({ FRETOGO_AMBIENTE: 'homologacao' })).toBe(true);
    // Sem a variável (como em produção), até a Torre é recusada.
    delete process.env.FRETOGO_AMBIENTE;
    expect((await erroDe(fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, TORRE))).message).toMatch(/só existe na homologação/);
    process.env.FRETOGO_AMBIENTE = 'homologacao';
    const r = await fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, TORRE);
    // 5 × R$ 200 = R$ 1.000 + taxa proposta de 15% (política servicos-v1, promoção desligada) = R$ 1.150.
    expect(r.totalCentavos).toBe(115000);
    const cand = await doc(`candidaturas/${vagaId}_aj1`);
    expect(cand.pagamentoEmpresa).toMatchObject({ status: 'confirmado', origem: 'simulacao_homologacao', profissionalCentavos: 100000, taxaCentavos: 15000 });
    // O livro passa a mostrar a cobrança recebida.
    await fns.espelharFinanceiroServicos.run(null, { params: { candidaturaId: `${vagaId}_aj1` } });
    expect((await doc(`financeiro_servicos/${vagaId}_aj1`)).cobranca).toBe('recebida');
  });

  it('contrato de 5 dias: 5 pagamentos independentes, dia contestado segura só ele', async () => {
    await fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, TORRE);
    const dias = [diaSP(-4), diaSP(-3), diaSP(-2), diaSP(-1)];
    for (const d of dias) { await diaPassado(vagaId, d); await gatilhoDoDia(vagaId, d); }
    // O quinto dia (hoje) passa pela presença de verdade: foto, posição e PIN.
    await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    await fns.registrarPresenca.run({ vagaId, tipo: 'saida', posicao: { lat: -22.9075, lng: -47.0632, precisao: 15 } }, ctx('aj1'));
    await gatilhoDoDia(vagaId, hojeSP());
    // Repetir o gatilho não duplica.
    await gatilhoDoDia(vagaId, hojeSP());
    const todos = (await db.collection('repasses').get()).docs.map((d: any) => d.data());
    expect(todos).toHaveLength(5);
    expect(todos.every((o: any) => o.valorCentavos === 20000 && o.taxaCentavos === 3000 && o.estado === 'aberta')).toBe(true);

    const [d1, d2, d3] = dias.map(d => idDia(vagaId, d));
    // Dentro das 24 h e sem aprovação: aguardando a empresa.
    expect(await estadoNaTorre(d1)).toBe('aguardando_confirmacao');
    // A empresa aprova o dia 1: sem chave Pix, fica aguardando os dados.
    await fns.decidirDiaRepasse.run({ repasseId: d1, acao: 'aprovar' }, ctx('dono'));
    expect(await estadoNaTorre(d1)).toBe('aguardando_dados_pagamento');
    // O profissional cadastra a chave: o dia 1 vai para a fila.
    await fns.salvarDadosPagamento.run(CHAVE, ctx('aj1'));
    expect(await estadoNaTorre(d1)).toBe('pronto_para_repasse');
    expect((await repasse(vagaId, dias[0])).beneficiario).toMatchObject({ versao: 1, tipoChave: 'cpf', chaveMascarada: expect.stringContaining('*') });

    // A empresa contesta o dia 2: só ele fica segurado.
    expect((await erroDe(fns.decidirDiaRepasse.run({ repasseId: d2, acao: 'contestar', motivo: '' }, ctx('dono')))).message).toMatch(/motivo/);
    await fns.decidirDiaRepasse.run({ repasseId: d2, acao: 'contestar', motivo: 'Saiu duas horas antes do combinado.' }, ctx('dono'));
    expect(await estadoNaTorre(d2)).toBe('contestado');
    await fns.decidirDiaRepasse.run({ repasseId: d3, acao: 'aprovar' }, ctx('dono'));
    expect(await estadoNaTorre(d3)).toBe('pronto_para_repasse');
    expect(await estadoNaTorre(d1)).toBe('pronto_para_repasse');

    // Fila da Torre: resumo com valores em centavos.
    const fila = await listarTorre();
    expect(fila.resumo).toMatchObject({ pendentes: 2, valorPendenteCentavos: 40000, contestados: 1 });
    // A lista nunca traz a chave inteira.
    expect(JSON.stringify(fila.itens)).not.toContain('52998224725');

    // Pix manual do dia 1: validações.
    expect((await erroDe(registrarPix(d1, { comprovante: undefined }))).message).toMatch(/comprovante/i);
    expect((await erroDe(registrarPix(d1, { valorCentavos: 19000 }))).message).toMatch(/igual ao devido/);
    expect((await erroDe(registrarPix(d2))).message).toMatch(/ainda não está pronto/);
    const idPix = 'E12345678202701021200ABCDEF123456';
    await registrarPix(d1, { idTransacao: idPix });
    expect(await estadoNaTorre(d1)).toBe('em_processamento');
    // Não dá para registrar de novo nem usar a mesma transação em outro dia.
    expect((await erroDe(registrarPix(d1))).message).toMatch(/aguardando conferência/);
    expect((await erroDe(registrarPix(d3, { idTransacao: idPix }))).code).toBe('already-exists');
    // O profissional ainda não vê "pago".
    const antes = (await fns.listarRepasses.run({}, ctx('aj1'))).itens.find((i: any) => i.id === d1);
    expect(antes.estado).toBe('em_processamento');
    expect(antes.texto).not.toMatch(/feito/);
    // Conferência marca pago.
    await fns.conferirRepasseManual.run({ repasseId: d1, decisao: 'confirmar' }, TORRE);
    const pago = (await fns.listarRepasses.run({}, ctx('aj1'))).itens.find((i: any) => i.id === d1);
    expect(pago).toMatchObject({ estado: 'pago', valorCentavos: 20000 });
    expect(pago.taxaCentavos).toBeUndefined();
    expect((await erroDe(registrarPix(d1))).message).toMatch(/já foi pago/);
    // O profissional vê o comprovante depois da conferência.
    const comp = await fns.lerComprovanteRepasse.run({ repasseId: d1 }, ctx('aj1'));
    expect(Buffer.from(comp.conteudoBase64, 'base64').toString()).toContain('%PDF');

    // Dia 3: o Pix falha e é refeito com outra identificação.
    await registrarPix(d3);
    await fns.conferirRepasseManual.run({ repasseId: d3, decisao: 'falha', motivo: 'Chave recusada pelo banco.' }, TORRE);
    expect(await estadoNaTorre(d3)).toBe('falha');
    await registrarPix(d3);
    await fns.conferirRepasseManual.run({ repasseId: d3, decisao: 'confirmar' }, TORRE);
    const o3 = await repasse(vagaId, dias[2]);
    expect(o3.estado).toBe('pago');
    expect(o3.tentativas).toHaveLength(2);

    // A Torre libera o dia contestado; ele volta para a fila.
    await fns.decidirDiaRepasse.run({ repasseId: d2, acao: 'liberar', motivo: 'Empresa confirmou o horário por telefone.' }, TORRE);
    expect(await estadoNaTorre(d2)).toBe('pronto_para_repasse');

    // Dia 4 sem decisão: depois de 24 h entra na fila sozinho e a Torre é avisada uma vez.
    const d4 = idDia(vagaId, dias[3]);
    await db.doc(`repasses/${d4}`).update({ liberaEmMs: Date.now() - 1000 });
    expect((await erroDe(fns.decidirDiaRepasse.run({ repasseId: d4, acao: 'contestar', motivo: 'Tarde demais para contestar.' }, ctx('dono')))).message).toMatch(/prazo de 24 horas/);
    await fns.liberarRepassesVencidos.run({}, {});
    await fns.liberarRepassesVencidos.run({}, {});
    expect(await estadoNaTorre(d4)).toBe('pronto_para_repasse');
    const avisos = (await db.collection('avisos_torre').get()).docs.map((d: any) => d.data()).filter((a: any) => a.dados.repasseId === d4);
    expect(avisos).toHaveLength(1);

    // Dia 5 (hoje): a Torre cancela; não pode mais ser pago.
    const d5 = idDia(vagaId, hojeSP());
    await fns.decidirDiaRepasse.run({ repasseId: d5, acao: 'cancelar', motivo: 'Serviço não realizado no local.' }, TORRE);
    expect((await repasse(vagaId, hojeSP()))).toMatchObject({ estado: 'cancelado', reembolso: 'pendente' });
    expect((await erroDe(registrarPix(d5))).message).toMatch(/ainda não está pronto/);

    // Nada foi apagado: cada dia tem histórico.
    expect((await db.collection('repasses').get()).size).toBe(5);
    expect(o3.historico.map((h: any) => h.evento)).toEqual(expect.arrayContaining(['criada', 'aprovado_empresa', 'pix_registrado', 'pix_falhou', 'pago_conferido']));
  });

  it('permissões: empresa, profissional e outras contas', async () => {
    await fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, TORRE);
    await diaPassado(vagaId, diaSP(-4));
    await gatilhoDoDia(vagaId, diaSP(-4));
    await fns.salvarDadosPagamento.run(CHAVE, ctx('aj1'));
    const id = idDia(vagaId, diaSP(-4));
    await registrar('outro');
    await criarOrg('outro', { contrataAjudante: true }, CNPJ_B);
    expect((await erroDe(fns.listarRepasses.run({ organizacaoId: orgId }, ctx('outro')))).code).toBe('permission-denied');
    expect((await erroDe(fns.listarRepasses.run({ todos: true }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirDiaRepasse.run({ repasseId: id, acao: 'aprovar' }, ctx('outro')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirDiaRepasse.run({ repasseId: id, acao: 'aprovar' }, ctx('aj1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirDiaRepasse.run({ repasseId: id, acao: 'liberar', motivo: 'Tentando liberar' }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.registrarRepasseManual.run({ repasseId: id, valorCentavos: 20000 }, ctx('aj1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, ctx('aj1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.conferirRepasseManual.run({ repasseId: id, decisao: 'confirmar' }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerDadosPagamento.run({ repasseId: id, motivo: 'Quero ver a chave' }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerComprovanteRepasse.run({ repasseId: id }, ctx('dono')))).code).toBe('permission-denied');
    // A empresa vê valor e taxa, mas nunca a chave nem o titular.
    const daEmpresa = await fns.listarRepasses.run({ organizacaoId: orgId }, ctx('dono'));
    expect(daEmpresa.itens[0]).toMatchObject({ valorCentavos: 20000, taxaCentavos: 3000 });
    expect(JSON.stringify(daEmpresa.itens)).not.toMatch(/beneficiario|chave|52998224725/);
    // A Torre lê a chave com motivo e fica auditado.
    const lido = await fns.lerDadosPagamento.run({ repasseId: id, motivo: 'Fazer o Pix manual' }, TORRE);
    expect(lido.dados.chave).toBe('52998224725');
    const aud = (await db.collection('auditoria_torre').where('tipo', '==', 'repasse_chave_lida').get()).docs;
    expect(aud).toHaveLength(1);
    expect(JSON.stringify(aud[0].data())).not.toContain('52998224725');
  });

  it('chave Pix: validação, dados privados e troca que não muda o repasse em silêncio', async () => {
    expect((await erroDe(fns.salvarDadosPagamento.run({ ...CHAVE, documentoTitular: '11144477735' }, ctx('aj1')))).message).toMatch(/mesmo titular/);
    expect((await erroDe(fns.salvarDadosPagamento.run({ ...CHAVE, tipoChave: 'email', chave: 'sem-arroba' }, ctx('aj1')))).message).toMatch(/E-mail/);
    expect((await erroDe(fns.salvarDadosPagamento.run({ ...CHAVE, tipoChave: 'bitcoin' }, ctx('aj1')))).message).toMatch(/tipo da chave/);
    await fns.salvarDadosPagamento.run(CHAVE, ctx('aj1'));
    const usuario = await doc('usuarios/aj1');
    expect(usuario.dadosPagamento).toMatchObject({ versao: 1, tipoChave: 'cpf' });
    expect(JSON.stringify(usuario)).not.toContain('52998224725');
    expect((await fns.lerDadosPagamento.run({}, ctx('aj1'))).dados.chave).toBe('52998224725');

    await fns.simularPagamentoEmpresa.run({ vagaId, uid: 'aj1' }, TORRE);
    await diaPassado(vagaId, diaSP(-4));
    await gatilhoDoDia(vagaId, diaSP(-4));
    const id = idDia(vagaId, diaSP(-4));
    await fns.salvarDadosPagamento.run({ tipoChave: 'email', chave: 'AJ1@Exemplo.test', nomeTitular: 'Pessoa aj1', documentoTitular: '52998224725' }, ctx('aj1'));
    // O repasse continua com a chave da versão 1 até a Torre trocar (auditado).
    expect((await repasse(vagaId, diaSP(-4))).beneficiario.versao).toBe(1);
    await fns.decidirDiaRepasse.run({ repasseId: id, acao: 'atualizar_beneficiario', motivo: 'Profissional pediu a troca da chave.' }, TORRE);
    expect((await repasse(vagaId, diaSP(-4))).beneficiario).toMatchObject({ versao: 2, tipoChave: 'email' });
    expect((await fns.lerDadosPagamento.run({ repasseId: id, motivo: 'Fazer o Pix manual' }, TORRE)).dados.chave).toBe('aj1@exemplo.test');
  });
});
