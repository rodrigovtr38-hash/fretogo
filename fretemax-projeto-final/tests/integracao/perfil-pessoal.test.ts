// =========================================================
// UX-4c: foto de perfil, contato de emergência e locomoção do ajudante
// (functions/modulos/perfil-pessoal.js, cadastro) contra os emuladores de
// Firestore, Auth e Storage. Quem vê o quê, consentimento, auditoria da Torre
// e exclusão de conta. Executar: npm run test:integracao.
// Projeto demo-fretogo: nenhum serviço real é acessado.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';


const PROJECT_ID = 'demo-fretogo';
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.APP_SECRET = process.env.APP_SECRET || 'segredo-ficticio-apenas-para-teste';
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: PROJECT_ID, storageBucket: `${PROJECT_ID}.appspot.com` });

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));

let fns: any;
let admin: any;
let db: any;

const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token: { email: `${uid}@exemplo.test`, ...token } } });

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

const TORRE = ctx('torre-1', { admin: true });
const FOTO = { contentType: 'image/jpeg', conteudoBase64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]).toString('base64') };
const CONTATO = { nome: 'Maria Souza', telefone: '(11) 97777-6666', relacao: 'familiar', consentimento: true };
const arquivosDe = async (prefixo: string) => (await admin.storage().bucket().getFiles({ prefix: prefixo }))[0].map((f: any) => f.name);

/** Empresa org1 com um membro ativo e uma candidatura do profissional na vaga v1. */
async function empresaComCandidato(profissional: string) {
  await db.doc('organizacoes/org1/membros/gestor1').set({ status: 'ativo', papel: 'gestor' });
  await db.doc('organizacoes/org1/membros/antigo').set({ status: 'removido', papel: 'operador' });
  await db.doc(`candidaturas/v1_${profissional}`).set({ vagaId: 'v1', organizacaoId: 'org1', profissionalUid: profissional, status: 'enviada' });
}

beforeAll(() => {
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(limpar);

describe('foto de perfil', () => {
  it('pede login e cadastro; recusa arquivo que não é foto', async () => {
    expect((await erroDe(fns.salvarFotoPerfil.run({ foto: FOTO }, {}))).code).toBe('unauthenticated');
    expect((await erroDe(fns.salvarFotoPerfil.run({ foto: FOTO }, ctx('semcadastro')))).code).toBe('failed-precondition');
    await registrar('p1');
    const falsa = { contentType: 'image/jpeg', conteudoBase64: Buffer.from('não sou foto').toString('base64') };
    expect((await erroDe(fns.salvarFotoPerfil.run({ foto: falsa }, ctx('p1')))).code).toBe('invalid-argument');
    expect((await erroDe(fns.salvarFotoPerfil.run({}, ctx('p1')))).code).toBe('invalid-argument');
  });

  it('guarda sem link público, troca sem deixar a antiga e remove', async () => {
    await registrar('p1');
    const r = await fns.salvarFotoPerfil.run({ foto: FOTO }, ctx('p1'));
    expect(r.foto.versao).toMatch(/^[0-9a-f]{12}$/);
    expect(await arquivosDe('perfis/p1/')).toEqual([`perfis/p1/foto-${r.foto.versao}.jpg`]);
    const u = (await db.doc('usuarios/p1').get()).data();
    expect(u.foto).toMatchObject({ versao: r.foto.versao, contentType: 'image/jpeg' });
    expect(JSON.stringify(u.foto)).not.toMatch(/perfis\/|https?:/); // nem caminho nem link
    const minha = await fns.lerFotoPerfil.run({}, ctx('p1'));
    expect(minha.foto.conteudoBase64).toBe(FOTO.conteudoBase64);

    const outra = { contentType: 'image/png', conteudoBase64: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64') };
    const r2 = await fns.salvarFotoPerfil.run({ foto: outra }, ctx('p1'));
    expect(await arquivosDe('perfis/p1/')).toEqual([`perfis/p1/foto-${r2.foto.versao}.png`]);

    await fns.salvarFotoPerfil.run({ remover: true }, ctx('p1'));
    expect(await arquivosDe('perfis/p1/')).toEqual([]);
    expect((await db.doc('usuarios/p1').get()).data().foto).toBeNull();
    expect((await fns.lerFotoPerfil.run({}, ctx('p1'))).foto).toBeNull();
  });

  it('quem vê: a pessoa, a Torre e só a empresa da vaga a que ela se candidatou', async () => {
    await registrar('p1');
    await registrar('p2');
    await fns.salvarFotoPerfil.run({ foto: FOTO }, ctx('p1'));
    await empresaComCandidato('p1');
    // Outra pessoa qualquer, sem vaga ou com vaga errada: não.
    expect((await erroDe(fns.lerFotoPerfil.run({ uid: 'p1' }, ctx('p2')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerFotoPerfil.run({ uid: 'p1', vagaId: 'v1' }, ctx('p2')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerFotoPerfil.run({ uid: 'p1', vagaId: 'outra' }, ctx('gestor1')))).code).toBe('permission-denied');
    // Ex-membro da empresa: não.
    expect((await erroDe(fns.lerFotoPerfil.run({ uid: 'p1', vagaId: 'v1' }, ctx('antigo')))).code).toBe('permission-denied');
    // Membro ativo da empresa da vaga: sim.
    expect((await fns.lerFotoPerfil.run({ uid: 'p1', vagaId: 'v1' }, ctx('gestor1'))).foto.conteudoBase64).toBe(FOTO.conteudoBase64);
    // Torre: sim.
    expect((await fns.lerFotoPerfil.run({ uid: 'p1' }, TORRE)).foto).not.toBeNull();
    // Sem foto: resposta vazia, sem erro.
    expect((await fns.lerFotoPerfil.run({ uid: 'p2' }, TORRE)).foto).toBeNull();
  });
});

describe('contato de emergência', () => {
  it('exige consentimento e dados válidos; guarda o texto e a versão aceitos', async () => {
    await registrar('p1');
    expect((await erroDe(fns.salvarContatoEmergencia.run({ contato: { ...CONTATO, consentimento: false } }, ctx('p1')))).message).toMatch(/sabe e concorda/);
    expect((await erroDe(fns.salvarContatoEmergencia.run({ contato: { ...CONTATO, telefone: '123' } }, ctx('p1')))).message).toMatch(/DDD/);
    expect((await erroDe(fns.salvarContatoEmergencia.run({ contato: { ...CONTATO, relacao: 'chefe' } }, ctx('p1')))).code).toBe('invalid-argument');
    expect((await erroDe(fns.salvarContatoEmergencia.run({ contato: { ...CONTATO, cpf: '1' } }, ctx('p1')))).message).toMatch(/não permitido/);
    await fns.salvarContatoEmergencia.run({ contato: CONTATO }, ctx('p1'));
    const doc = (await db.doc('contatos_emergencia/p1').get()).data();
    expect(doc).toMatchObject({ nome: 'Maria Souza', telefone: '11977776666', relacao: 'familiar', consentimento: { versao: 'emergencia-2026-12' } });
    expect(doc.consentimento.texto).toMatch(/só em caso de emergência/);
    expect((await db.doc('usuarios/p1').get()).data().temContatoEmergencia).toBe(true);
    expect((await fns.lerContatoEmergencia.run({}, ctx('p1'))).contato).toEqual({ nome: 'Maria Souza', telefone: '11977776666', relacao: 'familiar' });
  });

  it('a empresa nunca lê; a Torre só com motivo, e fica auditado', async () => {
    await registrar('p1');
    await fns.salvarContatoEmergencia.run({ contato: CONTATO }, ctx('p1'));
    await empresaComCandidato('p1');
    expect((await erroDe(fns.lerContatoEmergencia.run({ uid: 'p1' }, ctx('gestor1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerContatoEmergencia.run({ uid: 'p1' }, TORRE))).message).toMatch(/motivo/);
    const r = await fns.lerContatoEmergencia.run({ uid: 'p1', motivo: 'Acidente informado pela empresa durante o turno.' }, TORRE);
    expect(r.contato.nome).toBe('Maria Souza');
    const aud = await db.collection('auditoria_torre').where('acao', '==', 'ler_contato_emergencia').get();
    expect(aud.size).toBe(1);
    expect(aud.docs[0].data()).toMatchObject({ por: 'torre-1', sobre: 'p1', encontrado: true });
    expect(JSON.stringify(aud.docs[0].data())).not.toMatch(/97777|Maria/); // a auditoria não copia o contato
  });

  it('remover apaga o contato', async () => {
    await registrar('p1');
    await fns.salvarContatoEmergencia.run({ contato: CONTATO }, ctx('p1'));
    await fns.salvarContatoEmergencia.run({ remover: true }, ctx('p1'));
    expect((await db.doc('contatos_emergencia/p1').get()).exists).toBe(false);
    expect((await db.doc('usuarios/p1').get()).data().temContatoEmergencia).toBe(false);
  });
});

describe('exclusão de conta apaga a foto e o contato', () => {
  it('a Torre executa a exclusão e os dois somem', async () => {
    await registrar('p1');
    await fns.salvarFotoPerfil.run({ foto: FOTO }, ctx('p1'));
    await fns.salvarContatoEmergencia.run({ contato: CONTATO }, ctx('p1'));
    await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR' }, ctx('p1'));
    await fns.decidirExclusaoConta.run({ uid: 'p1', decisao: 'executar' }, TORRE);
    expect(await arquivosDe('perfis/p1/')).toEqual([]);
    expect((await db.doc('contatos_emergencia/p1').get()).exists).toBe(false);
    const u = (await db.doc('usuarios/p1').get()).data();
    expect(u.foto).toBeNull();
    expect(u.temContatoEmergencia).toBe(false);
  });
});

describe('locomoção do ajudante (várias opções)', () => {
  it('o servidor deriva o transporte antigo e mantém perfis antigos válidos', async () => {
    await registrar('p1');
    await fns.salvarPerfilPrestador.run({ perfil: { ...PERFIL(), preferencias: { transporte: 'publico', locomocao: ['bicicleta', 'moto_propria'], alimentacao: 'propria' } } }, ctx('p1'));
    let p = (await db.doc('prestadores/p1').get()).data().preferencias;
    expect(p).toMatchObject({ transporte: 'proprio', locomocao: ['bicicleta', 'moto_propria'] });
    await fns.salvarPerfilPrestador.run({ perfil: { ...PERFIL(), preferencias: { transporte: 'publico', locomocao: ['so_transporte_da_empresa'], alimentacao: 'propria' } } }, ctx('p1'));
    p = (await db.doc('prestadores/p1').get()).data().preferencias;
    expect(p.transporte).toBe('fornecido_pela_empresa');
    expect((await erroDe(fns.salvarPerfilPrestador.run({ perfil: { ...PERFIL(), preferencias: { transporte: 'publico', locomocao: ['so_transporte_da_empresa', 'a_pe'], alimentacao: 'propria' } } }, ctx('p1')))).message).toMatch(/não combina/);
    expect((await erroDe(fns.salvarPerfilPrestador.run({ perfil: { ...PERFIL(), preferencias: { transporte: 'publico', locomocao: ['helicoptero'], alimentacao: 'propria' } } }, ctx('p1')))).code).toBe('invalid-argument');
    // Perfil antigo (só transporte) continua aceito, sem locomoção.
    await fns.salvarPerfilPrestador.run({ perfil: PERFIL() }, ctx('p1'));
    p = (await db.doc('prestadores/p1').get()).data().preferencias;
    expect(p.transporte).toBe('publico');
    expect(p.locomocao).toBeUndefined();
  });
});
