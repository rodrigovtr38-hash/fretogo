// =========================================================
// Fase E4 (E4-1): "Meu contrato" (functions/modulos/contratos.js) contra os
// emuladores de Firestore, Auth e Storage. Do serviço confirmado à avaliação:
// entrada e saída com hora, local e foto; foto privada; conclusão pela
// empresa; avaliação dos dois lados; desistência bloqueada depois de começar.
// Executar: npm run test:integracao (usa firebase.testes.json).
// Projeto demo-fretogo: nenhum serviço real é acessado.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import { assinarPelasDuasPartes, termosDiaInteiro, registrarEntrada, registrarDiaCompleto } from './_contrato';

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

describe('meu contrato (E4-1)', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { contrataAjudante: true });
  });

  it('ciclo: entrada com local e foto, saída, foto privada, conclusão e avaliação dos dois lados', async () => {
    const vagaId = await servicoConfirmado(orgId);
    const hoje = hojeSP();

    const entrada = await registrarEntrada(fns, ctx, vagaId, 'aj1', 'dono');
    expect(entrada).toMatchObject({ success: true, dia: hoje, presenca: { dias: 1, completos: 0, ultimoDia: hoje } });
    expect(entrada.distanciaMetros).toBeLessThan(100);
    expect(entrada.hora).toMatch(/^\d{2}:\d{2}$/);
    // Segunda entrada no mesmo dia: recusada.
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO, pin: '123456' }, ctx('aj1')))).message).toMatch(/já foi registrada/);
    // Depois de começar, desistir é com a empresa.
    expect((await erroDe(fns.responderCandidaturaAjudante.run({ vagaId, resposta: 'desistir' }, ctx('aj1')))).message).toMatch(/já começou/);
    // Concluir antes de um dia completo: recusado.
    expect((await erroDe(fns.concluirContratacao.run({ vagaId, uid: 'aj1' }, ctx('dono')))).message).toMatch(/entrada e saída/);

    const saida = await fns.registrarPresenca.run({ vagaId, tipo: 'saida', posicao: PERTO }, ctx('aj1'));
    expect(saida.presenca).toEqual({ dias: 1, completos: 1, ultimoDia: hoje });
    const dia = await doc(`candidaturas/${vagaId}_aj1/presencas/${hoje}`);
    expect(dia).toMatchObject({ data: hoje, organizacaoId: orgId, profissionalUid: 'aj1', entrada: { posicao: { lat: -22.9075, lng: -47.0632, precisao: 15 } }, saida: { posicao: PERTO, foto: null, foraDoRaio: false } });
    expect(dia.entrada).toMatchObject({ pinConferido: true, foraDoRaio: false });
    expect(dia.entrada.foto).toBe(`contratos/${vagaId}/aj1/${hoje}_entrada.jpg`);

    // Foto: o próprio e a empresa leem; outra pessoa e outra empresa não.
    const foto = await fns.lerFotoPresenca.run({ vagaId, uid: 'aj1', data: hoje, tipo: 'entrada' }, ctx('dono'));
    expect(foto).toMatchObject({ success: true, contentType: 'image/jpeg', conteudoBase64: FOTO.conteudoBase64 });
    await fns.lerFotoPresenca.run({ vagaId, uid: 'aj1', data: hoje, tipo: 'entrada' }, ctx('aj1'));
    await ajudante('intruso');
    expect((await erroDe(fns.lerFotoPresenca.run({ vagaId, uid: 'aj1', data: hoje, tipo: 'entrada' }, ctx('intruso')))).code).toBe('permission-denied');
    await registrar('dono_b');
    await criarOrg('dono_b', { contrataAjudante: true }, CNPJ_B);
    expect((await erroDe(fns.lerFotoPresenca.run({ vagaId, uid: 'aj1', data: hoje, tipo: 'entrada' }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerFotoPresenca.run({ vagaId, uid: 'aj1', data: hoje, tipo: 'saida' }, ctx('dono')))).code).toBe('not-found');

    // Avaliar antes de concluir: recusado. Outra empresa não conclui.
    expect((await erroDe(fns.avaliarContratacao.run({ vagaId, nota: 5 }, ctx('aj1')))).message).toMatch(/depois que a empresa conclui/);
    expect((await erroDe(fns.concluirContratacao.run({ vagaId, uid: 'aj1' }, ctx('dono_b')))).code).toBe('permission-denied');

    // CONT-1: o contrato tem 2 dias e só 1 foi comprovado: concluir pede a exceção justificada.
    expect((await erroDe(fns.concluirContratacao.run({ vagaId, uid: 'aj1' }, ctx('dono')))).message).toMatch(/Faltam 1 de 2/);
    expect((await erroDe(fns.concluirContratacao.run({ vagaId, uid: 'aj1', excecao: { justificativa: 'curto' } }, ctx('dono')))).message).toMatch(/justificativa/);
    await fns.concluirContratacao.run({ vagaId, uid: 'aj1', excecao: { justificativa: 'Serviço terminou antes do previsto.' } }, ctx('dono'));
    expect(await doc(`candidaturas/${vagaId}_aj1`)).toMatchObject({
      status: 'concluida', concluidaPor: 'dono',
      excecaoConclusao: { justificativa: 'Serviço terminou antes do previsto.', diasPrevistos: 2, diasComprovados: 1, autorizadaPor: 'dono' },
    });
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO }, ctx('aj1')))).message).toMatch(/confirmou o serviço/);

    await fns.avaliarContratacao.run({ vagaId, nota: 5, comentario: '  Empresa organizada.  ' }, ctx('aj1'));
    await fns.avaliarContratacao.run({ vagaId, uid: 'aj1', nota: 4 }, ctx('dono'));
    expect((await erroDe(fns.avaliarContratacao.run({ vagaId, nota: 1 }, ctx('aj1')))).code).toBe('already-exists');
    expect((await erroDe(fns.avaliarContratacao.run({ vagaId, uid: 'aj1', nota: 9 }, ctx('dono')))).code).toBe('invalid-argument');
    const final = await doc(`candidaturas/${vagaId}_aj1`);
    expect(final.avaliacaoDoProfissional).toMatchObject({ nota: 5, comentario: 'Empresa organizada.', por: 'aj1' });
    expect(final.avaliacaoDaEmpresa).toMatchObject({ nota: 4, comentario: null, por: 'dono' });
    expect(await doc(`reputacao/prestadores_aj1`)).toMatchObject({ soma: 4, quantidade: 1 });
    expect(await doc(`reputacao/organizacoes_${orgId}`)).toMatchObject({ soma: 5, quantidade: 1 });

    // FEED-2: resumo da reputação. Empresa: qualquer pessoa logada vê média e quantidade.
    expect(await fns.resumoReputacao.run({ organizacoes: [orgId, 'org_sem_nota'] }, ctx('intruso')))
      .toEqual({ organizacoes: { [orgId]: { media: 5, quantidade: 1 }, org_sem_nota: null } });
    // Profissional: só a empresa da vaga, só de quem se candidatou; nunca comentário nem autor.
    expect(await fns.resumoReputacao.run({ vagaId, profissionais: ['aj1'] }, ctx('dono')))
      .toEqual({ profissionais: { aj1: { media: 4, quantidade: 1 } } });
    expect((await erroDe(fns.resumoReputacao.run({ vagaId, profissionais: ['aj1'] }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.resumoReputacao.run({ vagaId, profissionais: ['aj1'] }, ctx('aj1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.resumoReputacao.run({ vagaId, profissionais: ['intruso'] }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.resumoReputacao.run({ organizacoes: [orgId] }, { auth: null }))).code).toBe('unauthenticated');
    expect((await erroDe(fns.resumoReputacao.run({ organizacoes: [] }, ctx('aj1')))).code).toBe('invalid-argument');
    expect((await erroDe(fns.resumoReputacao.run({ organizacoes: Array.from({ length: 31 }, (_, i) => `o${i}`) }, ctx('aj1')))).code).toBe('invalid-argument');
  });

  it('presença recusada: sem confirmar, fora dos dias, saída sem entrada; foto falsa não grava arquivo', async () => {
    const vagaId = await servicoConfirmado(orgId);
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'saida', posicao: PERTO }, ctx('aj1')))).message).toMatch(/entrada antes da saída/);
    // Foto com conteúdo que não é imagem.
    const falsa = { contentType: 'image/jpeg', conteudoBase64: Buffer.from('não é foto').toString('base64') };
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', foto: falsa }, ctx('aj1')))).code).toBe('invalid-argument');
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: { lat: 999, lng: 0 } }, ctx('aj1')))).code).toBe('invalid-argument');
    // Só o PDF do contrato (CONT-1) existe; nenhuma foto foi gravada.
    const [arquivos] = await admin.storage().bucket().getFiles({ prefix: `contratos/${vagaId}/` });
    expect(arquivos.filter((f: any) => !f.name.endsWith('.pdf'))).toHaveLength(0);

    // Quem só se candidatou não registra.
    // Disponível o dia todo, porque a vaga foi ajustada para 00:00–23:59.
    await ajudante('aj2', { disponibilidade: Object.fromEntries(Object.keys(TODOS_OS_DIAS).map(d => [d, [{ inicio: '00:00', fim: '23:59' }]])) });
    await fns.candidatarVagaAjudante.run({ vagaId }, ctx('aj2'));
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO }, ctx('aj2')))).message).toMatch(/confirmou o serviço/);

    // Hoje fora do período: recusado.
    // CONT-1: quem manda é o contrato. Mudar só a vaga não muda os dias contratados.
    await db.doc(`vagas/${vagaId}`).update({ inicio: amanhaSP(), fim: amanhaSP() });
    await db.doc(`candidaturas/${vagaId}_aj1`).update({ 'contratoDigital.termos': termosDiaInteiro(amanhaSP(), amanhaSP(), 1) });
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: PERTO, foto: FOTO }, ctx('aj1')))).message).toMatch(/não é um dia de trabalho/);
    expect((await erroDe(fns.gerarPinPresenca.run({ vagaId, uid: 'aj1' }, ctx('dono')))).message).toMatch(/não é um dia de trabalho/);
    expect(await doc(`candidaturas/${vagaId}_aj1`)).not.toHaveProperty('presenca');
  });

  it('sem login, nada; o financeiro da empresa não conclui', async () => {
    const vagaId = await servicoConfirmado(orgId);
    expect((await erroDe(fns.registrarPresenca.run({ vagaId, tipo: 'entrada' }, { auth: null }))).code).toBe('unauthenticated');
    await registrarDiaCompleto(fns, ctx, vagaId, 'aj1', 'dono');
    await registrar('fin');
    await db.doc(`organizacoes/${orgId}/membros/fin`).set({ uid: 'fin', papel: 'financeiro', status: 'ativo' });
    expect((await erroDe(fns.concluirContratacao.run({ vagaId, uid: 'aj1' }, ctx('fin')))).code).toBe('permission-denied');
  });
});
