// =========================================================
// CONT-2: presença comprovada (functions/modulos/contratos.js e
// functions/lib/presenca.js) contra os emuladores de Firestore, Auth e
// Storage. Entrada com foto obrigatória, posição precisa dentro do raio e PIN
// do dia (individual, temporário, de uso único, com limite de tentativas);
// saída com posição; "Estou a caminho"; contrato de vários dias.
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


const LONGE = { lat: -22.9251, lng: -47.0632, precisao: 10 }; // ~2 km ao sul
const IMPRECISA = { ...PERTO, precisao: 400 };
const fotosGravadas = async (vagaId: string) => {
  const [arquivos] = await admin.storage().bucket().getFiles({ prefix: `contratos/${vagaId}/` });
  return arquivos.map((f: any) => f.name).filter((n: string) => !n.endsWith('.pdf'));
};
const auditoria = async (tipo: string) => (await db.collection('auditoria_cadastro').where('tipo', '==', tipo).get()).docs.map((d: any) => d.data());

describe('presença comprovada (CONT-2)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('entrada: sem localização, sinal fraco, fora do raio e sem foto são recusados sem gravar arquivo', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const { pin } = await fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    const tentar = (extra: Record<string, unknown>) => erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', foto: FOTO, pin, ...extra }, ctx('aj1')));

    // Permissão negada ou GPS sem resposta: o app manda sem posição.
    expect((await tentar({})).message).toMatch(/permita a localização/);
    // Sinal indisponível ou fraco (precisão pior que o limite) e precisão desconhecida.
    expect((await tentar({ posicao: IMPRECISA })).message).toMatch(/sinal do GPS está fraco \(precisão de 400 m\)/);
    expect((await tentar({ posicao: { lat: PERTO.lat, lng: PERTO.lng } })).message).toMatch(/precisão desconhecida/);
    // Fora do raio, com sinal bom.
    const fora = await tentar({ posicao: LONGE });
    expect(fora.code).toBe('failed-precondition');
    expect(fora.message).toMatch(/Você está a 2 km do local do serviço\. A entrada só é registrada a até 300 m/);
    // Foto obrigatória e foto inválida.
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, pin }, ctx('aj1')))).message).toMatch(/foto de chegada/);
    const falsa = { contentType: 'image/jpeg', conteudoBase64: Buffer.from('não é foto').toString('base64') };
    expect((await tentar({ posicao: PERTO, foto: falsa })).message).toMatch(/não é uma foto válida/);
    expect((await tentar({ posicao: PERTO, foto: { contentType: 'image/gif', conteudoBase64: 'R0lGOD' } })).message).toMatch(/JPG ou PNG/);

    expect(await fotosGravadas(vagaId)).toEqual([]);
    expect(await doc(`candidaturas/${vagaId}_aj1`)).not.toHaveProperty('presenca');
    // Nenhuma dessas recusas gastou o PIN: ele ainda vale.
    expect((await fns.registrarPresenca.run({ vagaId, tipo: 'entrada', foto: FOTO, pin, posicao: PERTO }, ctx('aj1'))).success).toBe(true);
  });

  it('PIN: sem PIN, formato errado, incorreto com limite, expirado, uso único e individual por contratado', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const entrar = (pin: unknown, uid = 'aj1') => fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO, pin }, ctx(uid));

    expect((await erroDe(entrar('123456'))).message).toMatch(/ainda não gerou o PIN/);
    const r = await fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    expect(r).toMatchObject({ success: true, dia: hojeSP(), validadeMinutos: 120 });
    expect(r.pin).toMatch(/^\d{6}$/);
    // O banco guarda só o hash com sal, nunca o PIN.
    const guardado = await doc(`candidaturas/${vagaId}_aj1/presenca_pins/${hojeSP()}`);
    expect(JSON.stringify(guardado)).not.toContain(r.pin);
    expect(guardado).toMatchObject({ tentativas: 0, usadoEmMs: null, geradoPor: 'dono' });

    expect((await erroDe(entrar('12'))).message).toMatch(/6 números/);
    const errado = r.pin === '000000' ? '111111' : '000000';
    expect((await erroDe(entrar(errado))).message).toMatch(/PIN incorreto\. Restam 4/);
    expect(await fotosGravadas(vagaId)).toEqual([]); // a foto do PIN errado é descartada
    for (let i = 0; i < 4; i += 1) await erroDe(entrar(errado));
    expect((await doc(`candidaturas/${vagaId}_aj1/presenca_pins/${hojeSP()}`)).tentativas).toBe(5);
    // Bloqueado: nem o PIN certo vale mais.
    expect((await erroDe(entrar(r.pin))).message).toMatch(/Muitas tentativas/);
    expect(await auditoria('presenca_pin_incorreto')).toHaveLength(5);

    // Um PIN novo substitui o anterior; vencido não vale.
    const novo = await fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    await db.doc(`candidaturas/${vagaId}_aj1/presenca_pins/${hojeSP()}`).update({ expiraEmMs: Date.now() - 1000 });
    expect((await erroDe(entrar(novo.pin))).message).toMatch(/O PIN venceu/);

    // Individual: o PIN de outro contratado não serve.
    const terceiro = await fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    expect((await entrar(terceiro.pin)).success).toBe(true);
    const dia = await doc(`candidaturas/${vagaId}_aj1/presencas/${hojeSP()}`);
    expect(dia.entrada).toMatchObject({ pinConferido: true, foraDoRaio: false, foto: `contratos/${vagaId}/aj1/${hojeSP()}_entrada.jpg` });
    // Uso único: o registro fica marcado como usado e a empresa não gera outro depois da entrada.
    expect((await doc(`candidaturas/${vagaId}_aj1/presenca_pins/${hojeSP()}`)).usadoEmMs).toEqual(expect.any(Number));
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono')))).message).toMatch(/já foi registrada/);
    expect((await erroDe(entrar(terceiro.pin))).message).toMatch(/já foi registrada/);
    // Nenhuma auditoria guarda o PIN.
    expect(JSON.stringify(await auditoria('presenca_pin_gerado'))).not.toContain(terceiro.pin);
  });

  it('ponto de chegada: sem ele a entrada é recusada; só a empresa marca; GPS fraco e outra cidade são recusados', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const local = `vagas/${vagaId}/privado/local`;
    await db.doc(local).update({ ponto: admin.firestore.FieldValue.delete() });
    const { pin } = await fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO, pin }, ctx('aj1')))).message).toMatch(/ainda não marcou o ponto de chegada/);

    const marcar = (ponto: unknown, uid = 'dono') => fns.definirPontoChegada.run({ vagaId, ponto }, ctx(uid));
    expect((await erroDe(marcar({ lat: -22.9071, lng: -47.0632, origem: 'endereco' }, 'aj1'))).code).toBe('permission-denied');
    expect((await erroDe(marcar({ lat: -22.9071, lng: -47.0632, origem: 'aparelho', precisao: 400 }))).message).toMatch(/GPS está fraco \(precisão de 400 m\)/);
    expect((await erroDe(marcar({ lat: -22.9071, lng: -47.0632, origem: 'aparelho' }))).message).toMatch(/GPS está fraco/);
    expect((await erroDe(marcar({ lat: -25.4284, lng: -49.2733, origem: 'endereco' }))).message).toMatch(/mais de 100 km da cidade/); // Curitiba
    expect((await erroDe(marcar({ lat: 40.7, lng: -74, origem: 'endereco' }))).message).toMatch(/no Brasil/);
    expect((await erroDe(marcar({ lat: -22.9071, lng: -47.0632, origem: 'chute' }))).code).toBe('invalid-argument');
    expect((await erroDe(marcar({ lat: -22.9071, lng: -47.0632, origem: 'endereco', extra: 1 }))).code).toBe('invalid-argument');

    // Marcado no local pelo aparelho da empresa: a entrada passa a valer.
    const r = await marcar({ lat: -22.90712, lng: -47.06321, precisao: 8, origem: 'aparelho' });
    expect(r.ponto).toMatchObject({ lat: -22.90712, lng: -47.06321, precisao: 8, origem: 'aparelho', definidoPor: 'dono' });
    expect((await doc(local)).endereco).toBe('Rua do Centro de Distribuição, 100'); // o endereço continua
    expect((await fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO, pin }, ctx('aj1'))).success).toBe(true);
    expect((await auditoria('ponto_chegada_alterado')).length + (await auditoria('ponto_chegada_definido')).length).toBe(2);
  });

  it('quem gera o PIN: só a empresa da vaga com papel de publicar, e só para contrato assinado', async () => {
    const vagaId = await servicoConfirmado(orgId);
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('aj1')))).code).toBe('permission-denied');
    await registrar('dono_b');
    await criarOrg('dono_b', { contrataAjudante: true }, CNPJ_B);
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono_b')))).code).toBe('permission-denied');
    await registrar('fin');
    await db.doc(`organizacoes/${orgId}/membros/fin`).set({ uid: 'fin', papel: 'financeiro', status: 'ativo' });
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('fin')))).code).toBe('permission-denied');
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, { auth: null }))).code).toBe('unauthenticated');
    // Candidatura sem contrato assinado.
    await ajudante('aj2', { disponibilidade: Object.fromEntries(Object.keys(TODOS_OS_DIAS).map(d => [d, [{ inicio: '00:00', fim: '23:59' }]])) });
    await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj2'));
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj2' }, ctx('dono')))).message).toMatch(/contrato assinado/);
  });

  it('saída: sem entrada, sem localização, duplicada; fora do raio é registrada com alerta', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const sair = (extra: Record<string, unknown> = {}) => fns.registrarPresenca.run({ vagaId, tipo: 'saida', ...extra }, ctx('aj1'));
    expect((await erroDe(sair({ posicao: PERTO }))).message).toMatch(/entrada antes da saída/);
    await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    expect((await erroDe(sair())).message).toMatch(/Para registrar a saída, permita a localização/);
    expect((await erroDe(sair({ posicao: IMPRECISA }))).message).toMatch(/sinal do GPS está fraco/);
    const r = await sair({ posicao: LONGE, foto: FOTO });
    expect(r).toMatchObject({ success: true, foraDoRaio: true, presenca: { dias: 1, completos: 1 } });
    expect(r.distanciaMetros).toBeGreaterThan(1900);
    const dia = await doc(`candidaturas/${vagaId}_aj1/presencas/${hojeSP()}`);
    expect(dia.saida).toMatchObject({ foraDoRaio: true, foto: `contratos/${vagaId}/aj1/${hojeSP()}_saida.jpg` });
    expect((await erroDe(sair({ posicao: PERTO }))).message).toMatch(/saída de hoje já foi registrada/);
  });

  it('"Estou a caminho": começa uma vez, atualiza com intervalo, para e apaga a posição na chegada', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const caminho = (acao: string, posicao?: unknown, uid = 'aj1') => fns.deslocamentoPresenca.run({ vagaId, acao, posicao }, ctx(uid));
    const registro = async () => (await doc(`candidaturas/${vagaId}_aj1/presencas/${hojeSP()}`)).deslocamento;

    expect((await erroDe(caminho('atualizar', LONGE))).message).toMatch(/não está ativo/);
    expect((await erroDe(caminho('voar'))).code).toBe('invalid-argument');
    const r = await caminho('iniciar', LONGE);
    expect(r.deslocamento).toMatchObject({ ativo: true, posicao: { lat: LONGE.lat, lng: LONGE.lng, precisao: 10 } });
    expect(r.deslocamento.distanciaMetros).toBeGreaterThan(1900);
    expect(r.deslocamento.expiraEmMs - r.deslocamento.iniciadoEmMs).toBe(4 * 3600 * 1000);
    // Repetir "iniciar" não recomeça o prazo nem gera outro aviso (auditado uma vez por toque, aviso só no primeiro).
    const inicio = r.deslocamento.iniciadoEmMs;
    expect((await caminho('iniciar', LONGE)).deslocamento.iniciadoEmMs).toBe(inicio);
    // Atualização antes de 1 minuto é ignorada.
    expect((await caminho('atualizar', PERTO)).ignorado).toBe(true);
    await db.doc(`candidaturas/${vagaId}_aj1/presencas/${hojeSP()}`).update({ 'deslocamento.atualizadoEmMs': Date.now() - 61000 });
    expect((await caminho('atualizar', PERTO)).ignorado).toBe(false);
    expect((await registro()).distanciaMetros).toBeLessThan(100);
    // Outra pessoa não mexe no deslocamento de aj1 (cada um só no próprio contrato).
    await ajudante('aj2');
    expect((await erroDe(caminho('iniciar', PERTO, 'aj2'))).message).toMatch(/contrato assinado/);

    // Parar apaga a posição.
    await caminho('parar');
    expect(await registro()).toMatchObject({ ativo: false, posicao: null, distanciaMetros: null, encerradoPor: 'profissional' });
    // Expirado: atualizar pede para começar de novo.
    await caminho('iniciar', LONGE);
    await db.doc(`candidaturas/${vagaId}_aj1/presencas/${hojeSP()}`).update({ 'deslocamento.expiraEmMs': Date.now() - 1, 'deslocamento.atualizadoEmMs': Date.now() - 61000 });
    expect((await erroDe(caminho('atualizar', PERTO))).message).toMatch(/terminou/);
    await caminho('iniciar', LONGE);
    // A chegada (entrada) encerra o acompanhamento e apaga a posição.
    await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    expect(await registro()).toMatchObject({ ativo: false, posicao: null, encerradoPor: 'chegada' });
    expect((await erroDe(caminho('iniciar', PERTO))).message).toMatch(/já foi registrada/);
    expect((await auditoria('deslocamento_iniciar')).length).toBeGreaterThanOrEqual(3);
  });

  it('limpeza automática (CONT-2b): o trajeto vencido perde a posição sem a pessoa voltar ao app; repetir é seguro', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const hoje = hojeSP();
    const idIndice = `deslocamentos_ativos/${vagaId}_aj1_${hoje}`;
    const caminhoDia = `candidaturas/${vagaId}_aj1/presencas/${hoje}`;
    const limpar = () => fns.limparDeslocamentosVencidos.run({});

    // Começar cria o índice, sem coordenada nenhuma.
    await fns.deslocamentoPresenca.run({ vagaId, acao: 'iniciar', posicao: LONGE }, ctx('aj1'));
    const indice = await doc(idIndice);
    expect(Object.keys(indice).sort()).toEqual(['atualizadoEm', 'candidaturaId', 'dia', 'expiraEmMs', 'uid', 'vagaId']);
    // Dentro do prazo, a limpeza não toca em nada.
    await limpar();
    expect((await doc(caminhoDia)).deslocamento).toMatchObject({ ativo: true, posicao: { lat: LONGE.lat } });

    // Venceu (4 h): a próxima rodada apaga posição e distância e guarda só horários e quem encerrou.
    const vencido = Date.now() - 1000;
    await db.doc(caminhoDia).update({ 'deslocamento.expiraEmMs': vencido });
    await db.doc(idIndice).update({ expiraEmMs: vencido });
    await limpar();
    const d = (await doc(caminhoDia)).deslocamento;
    expect(d).toMatchObject({ ativo: false, posicao: null, distanciaMetros: null, encerradoPor: 'prazo', expiraEmMs: vencido, iniciadoEmMs: indice.expiraEmMs - 4 * 3600 * 1000 });
    expect(d.encerradoEmMs).toBeGreaterThan(0);
    expect(await existe(idIndice)).toBe(false);
    expect(await auditoria('deslocamento_expirado')).toHaveLength(1);
    expect(JSON.stringify(await auditoria('deslocamento_expirado'))).not.toMatch(/lat|lng/);
    // Repetir não muda nada nem audita de novo.
    await limpar();
    expect((await doc(caminhoDia)).deslocamento).toEqual(d);
    expect(await auditoria('deslocamento_expirado')).toHaveLength(1);

    // Recomeçar depois de vencer ganha prazo novo; a limpeza não apaga esse.
    await fns.deslocamentoPresenca.run({ vagaId, acao: 'iniciar', posicao: LONGE }, ctx('aj1'));
    await limpar();
    expect((await doc(caminhoDia)).deslocamento).toMatchObject({ ativo: true, posicao: { lat: LONGE.lat } });
    // Parar e chegar apagam o índice.
    await fns.deslocamentoPresenca.run({ vagaId, acao: 'parar' }, ctx('aj1'));
    expect(await existe(idIndice)).toBe(false);
    await fns.deslocamentoPresenca.run({ vagaId, acao: 'iniciar', posicao: LONGE }, ctx('aj1'));
    await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    expect(await existe(idIndice)).toBe(false);
    // Evidência do contrato (entrada) não é tocada pela limpeza.
    const entrada = (await doc(caminhoDia)).entrada;
    await db.doc(idIndice).set({ candidaturaId: `${vagaId}_aj1`, dia: hoje, uid: 'aj1', vagaId, expiraEmMs: vencido });
    await limpar();
    expect((await doc(caminhoDia)).entrada).toEqual(entrada);
    expect(entrada.posicao).toMatchObject({ lat: PERTO.lat });
    expect(await existe(idIndice)).toBe(false);
  });

  it('limpeza automática (CONT-2b): registro com defeito não impede os outros; índice sem presença é apagado', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const hoje = hojeSP();
    await fns.deslocamentoPresenca.run({ vagaId, acao: 'iniciar', posicao: LONGE }, ctx('aj1'));
    const vencido = Date.now() - 1000;
    await db.doc(`candidaturas/${vagaId}_aj1/presencas/${hoje}`).update({ 'deslocamento.expiraEmMs': vencido });
    await db.doc(`deslocamentos_ativos/${vagaId}_aj1_${hoje}`).update({ expiraEmMs: vencido });
    // Defeituoso (sem candidaturaId) e órfão (presença inexistente).
    await db.doc('deslocamentos_ativos/defeito').set({ dia: hoje, uid: 'x', expiraEmMs: vencido - 5 });
    await db.doc('deslocamentos_ativos/orfao').set({ candidaturaId: 'nao_existe_x', dia: hoje, uid: 'x', expiraEmMs: vencido - 4 });
    const erroConsole = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await fns.limparDeslocamentosVencidos.run({});
    } finally {
      erroConsole.mockRestore();
    }
    expect((await doc(`candidaturas/${vagaId}_aj1/presencas/${hoje}`)).deslocamento).toMatchObject({ posicao: null, encerradoPor: 'prazo' });
    expect(await existe('deslocamentos_ativos/orfao')).toBe(false);
    // O defeituoso fica para a próxima rodada (e aparece no log), sem travar os outros.
    expect(await existe('deslocamentos_ativos/defeito')).toBe(true);
  });

  it('contrato de vários dias: cada dia com o próprio PIN; concluir sem exceção só com todos os dias', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const hoje = hojeSP();
    // Dia 1.
    await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    await fns.registrarPresenca.run({ vagaId, tipo: 'saida', posicao: PERTO }, ctx('aj1'));
    expect((await erroDe(fns.concluirContratacao.run({ vagaId, uid: 'aj1' }, ctx('dono')))).message).toMatch(/Faltam 1 de 2/);
    const pinDia1 = (await doc(`candidaturas/${vagaId}_aj1/presenca_pins/${hojeSP()}`));

    // Dia 2: o relógio do servidor vai para amanhã ao meio-dia (São Paulo).
    const amanha = amanhaSP();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${amanha}T15:00:00Z`));
    // O PIN de ontem não vale hoje: é preciso gerar o do dia.
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO, pin: '123456' }, ctx('aj1')))).message).toMatch(/ainda não gerou o PIN/);
    await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    await fns.registrarPresenca.run({ vagaId, tipo: 'saida', posicao: PERTO }, ctx('aj1'));
    expect(await doc(`candidaturas/${vagaId}_aj1`)).toMatchObject({ presenca: { dias: 2, completos: 2, ultimoDia: amanha } });
    expect(pinDia1.dia).not.toBe(amanha);

    await fns.concluirContratacao.run({ vagaId, uid: 'aj1' }, ctx('dono'));
    expect(await doc(`candidaturas/${vagaId}_aj1`)).toMatchObject({ status: 'concluida', excecaoConclusao: null });
    const dias = (await db.collection(`candidaturas/${vagaId}_aj1/presencas`).get()).docs.map((d: any) => d.id).sort();
    expect(dias).toEqual([hoje, amanha]);
  });
});
