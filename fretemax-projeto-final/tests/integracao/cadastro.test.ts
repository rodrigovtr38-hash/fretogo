// =========================================================
// Etapa 1.1: Cloud Functions do cadastro único (functions/modulos/cadastro.js)
// contra os emuladores de Firestore e Auth. Executar: npm run test:integracao
// Projeto demo-fretogo: nenhum serviço real é acessado.
// =========================================================

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const PROJECT_ID = 'demo-fretogo';
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.APP_SECRET = process.env.APP_SECRET || 'segredo-ficticio-apenas-para-teste';

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));

let fns: any;
let admin: any;
let db: any;

// Documentos sintéticos com dígitos verificadores válidos.
const CNPJ_A = '11222333000181';
const CNPJ_B = '11444777000161';
const CPF_PRESTADOR = '52998224725';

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

async function limpar() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
}

async function registrar(uid: string) {
  await admin.auth().createUser({ uid, email: `${uid}@exemplo.test` });
  return fns.registrarUsuario.run({ nome: `Usuário ${uid}`, telefone: '11988887777', aceiteTermos: true }, ctx(uid));
}

const orgEntrada = (extra: Record<string, unknown> = {}) => ({
  razaoSocial: 'Empresa A Ltda',
  tipoDocumento: 'CNPJ',
  documento: CNPJ_A,
  telefone: '1133334444',
  papeis: { contratante: true, prestadora: true },
  modulos: { fretes: true, servicos: true },
  ...extra,
});

const perfil = (extra: Record<string, unknown> = {}) => ({
  funcoes: ['carga_descarga'],
  regiao: { cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06 },
  raioKm: 25,
  disponibilidade: { seg: [{ inicio: '08:00', fim: '17:00' }] },
  preferencias: { transporte: 'publico', alimentacao: 'fornecida_pela_empresa' },
  ...extra,
});

async function criarOrg(uid: string, extra: Record<string, unknown> = {}) {
  const r = await fns.criarOrganizacao.run({ organizacao: orgEntrada(extra) }, ctx(uid));
  return r.organizacaoId as string;
}

const membro = async (orgId: string, uid: string) => (await db.doc(`organizacoes/${orgId}/membros/${uid}`).get()).data();

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(limpar);

describe('registrarUsuario', () => {
  it('exige login e aceite dos termos no primeiro registro', async () => {
    expect((await erroDe(fns.registrarUsuario.run({ nome: 'X', telefone: '11988887777' }, {}))).code).toBe('unauthenticated');
    const e = await erroDe(fns.registrarUsuario.run({ nome: 'X', telefone: '11988887777' }, ctx('u1')));
    expect(e.code).toBe('failed-precondition');
    expect((await db.doc('usuarios/u1').get()).exists).toBe(false);
  });

  it('cria a identidade com consentimento carimbado pelo servidor', async () => {
    const r = await registrar('u1');
    expect(r).toMatchObject({ success: true, novo: true, motoristaLegado: false });
    const u = (await db.doc('usuarios/u1').get()).data();
    expect(u).toMatchObject({ uid: 'u1', telefone: '11988887777', organizacoesIds: [], atividades: {} });
    expect(u.consentimentos.termosUso.versao).toBe(r.versaoTermos);
  });

  it('ignora campos administrativos enviados pelo cliente', async () => {
    await admin.auth().createUser({ uid: 'u2' });
    await fns.registrarUsuario.run({
      nome: 'U2', telefone: '11988887777', aceiteTermos: true,
      atividades: { prestador: { habilitada: true, status: 'aprovado' } }, organizacoesIds: ['org_x'], admin: true,
    }, ctx('u2'));
    const u = (await db.doc('usuarios/u2').get()).data();
    expect(u.atividades).toEqual({});
    expect(u.organizacoesIds).toEqual([]);
    expect(u.admin).toBeUndefined();
  });

  it('motorista legado é reconhecido sem alterar motoristas_cadastros', async () => {
    const legado = { nome: 'Motorista Antigo', status: 'aprovado', categoria: 'truck', cpf: '00000000000' };
    await db.doc('motoristas_cadastros/mot_antigo').set(legado);
    const r = await registrar('mot_antigo');
    expect(r.motoristaLegado).toBe(true);
    const u = (await db.doc('usuarios/mot_antigo').get()).data();
    expect(u.atividades.motorista).toEqual({ habilitada: true, fonte: 'motoristas_cadastros' });
    expect(u.atividades.motorista.status).toBeUndefined();
    expect((await db.doc('motoristas_cadastros/mot_antigo').get()).data()).toEqual(legado);
  });
});

describe('organizações e membros', () => {
  it('cria a organização com o criador como dono e verificação pendente', async () => {
    await registrar('dono_a');
    const orgId = await criarOrg('dono_a');
    const org = (await db.doc(`organizacoes/${orgId}`).get()).data();
    expect(org).toMatchObject({ razaoSocial: 'Empresa A Ltda', documento: CNPJ_A, criadoPor: 'dono_a', verificacao: { status: 'pendente' } });
    expect(org.papeis).toEqual({ contratante: true, prestadora: true });
    expect(await membro(orgId, 'dono_a')).toMatchObject({ papel: 'dono', status: 'ativo' });
    expect((await db.doc('usuarios/dono_a').get()).data().organizacoesIds).toEqual([orgId]);
  });

  it('exige cadastro, rejeita status forjado e documento repetido', async () => {
    expect((await erroDe(fns.criarOrganizacao.run({ organizacao: orgEntrada() }, ctx('sem_registro')))).code).toBe('failed-precondition');
    await registrar('dono_a');
    await registrar('dono_b');
    const forjado = await erroDe(fns.criarOrganizacao.run({ organizacao: { ...orgEntrada(), verificacao: { status: 'aprovada' } } }, ctx('dono_a')));
    expect(forjado.code).toBe('invalid-argument');
    await criarOrg('dono_a');
    const repetido = await erroDe(fns.criarOrganizacao.run({ organizacao: orgEntrada({ documento: '11.222.333/0001-81' }) }, ctx('dono_b')));
    expect(repetido.code).toBe('already-exists');
    expect(JSON.stringify(repetido.details || {})).not.toContain('dono_a');
  });

  it('isolamento: quem não é membro não edita nem descobre se a organização existe', async () => {
    await registrar('dono_a');
    await registrar('dono_b');
    const orgA = await criarOrg('dono_a');
    const e1 = await erroDe(fns.atualizarOrganizacao.run({ organizacaoId: orgA, dados: { nomeFantasia: 'Invadida' } }, ctx('dono_b')));
    const e2 = await erroDe(fns.atualizarOrganizacao.run({ organizacaoId: 'nao_existe', dados: { nomeFantasia: 'X' } }, ctx('dono_b')));
    expect(e1.code).toBe('permission-denied');
    expect(e2.code).toBe('permission-denied');
    expect(e1.message).toBe(e2.message);
  });

  it('atualizar não aceita documento nem verificação', async () => {
    await registrar('dono_a');
    const orgA = await criarOrg('dono_a');
    for (const dados of [{ documento: CNPJ_B }, { verificacao: { status: 'aprovada' } }, { criadoPor: 'outro' }]) {
      expect((await erroDe(fns.atualizarOrganizacao.run({ organizacaoId: orgA, dados }, ctx('dono_a')))).code).toBe('invalid-argument');
    }
    await fns.atualizarOrganizacao.run({ organizacaoId: orgA, dados: { nomeFantasia: 'Marca A' } }, ctx('dono_a'));
    const org = (await db.doc(`organizacoes/${orgA}`).get()).data();
    expect(org.nomeFantasia).toBe('Marca A');
    expect(org.verificacao.status).toBe('pendente');
  });

  it('permissões por papel: gestor gere equipe; operador e financeiro não gerem', async () => {
    for (const uid of ['dono_a', 'gestor_a', 'operador_a', 'financeiro_a', 'novo_a']) await registrar(uid);
    const orgA = await criarOrg('dono_a');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'gestor_a@exemplo.test', papel: 'gestor' }, ctx('dono_a'));
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'operador_a@exemplo.test', papel: 'operador' }, ctx('gestor_a'));
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'financeiro_a@exemplo.test', papel: 'financeiro' }, ctx('dono_a'));

    // Gestor não cria liderança nem promove a dono.
    expect((await erroDe(fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'novo_a@exemplo.test', papel: 'gestor' }, ctx('gestor_a')))).code).toBe('permission-denied');
    expect((await erroDe(fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'operador_a', acao: 'alterar_papel', papel: 'dono' }, ctx('gestor_a')))).code).toBe('permission-denied');
    // Operador e financeiro não gerem membros; financeiro não edita a empresa.
    expect((await erroDe(fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'novo_a@exemplo.test', papel: 'operador' }, ctx('operador_a')))).code).toBe('permission-denied');
    expect((await erroDe(fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'operador_a', acao: 'suspender' }, ctx('financeiro_a')))).code).toBe('permission-denied');
    expect((await erroDe(fns.atualizarOrganizacao.run({ organizacaoId: orgA, dados: { nomeFantasia: 'X' } }, ctx('financeiro_a')))).code).toBe('permission-denied');
    // Ninguém altera o próprio vínculo.
    expect((await erroDe(fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'gestor_a', acao: 'alterar_papel', papel: 'dono' }, ctx('gestor_a')))).code).toBe('permission-denied');

    await fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'operador_a', acao: 'alterar_papel', papel: 'financeiro' }, ctx('gestor_a'));
    expect((await membro(orgA, 'operador_a')).papel).toBe('financeiro');
    expect(await membro(orgA, 'gestor_a')).toMatchObject({ papel: 'gestor', status: 'ativo' });
  });

  it('membro suspenso perde o acesso; adicionar exige conta registrada', async () => {
    await registrar('dono_a');
    await registrar('gestor_a');
    await admin.auth().createUser({ uid: 'sem_cadastro', email: 'sem_cadastro@exemplo.test' });
    const orgA = await criarOrg('dono_a');
    expect((await erroDe(fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'sem_cadastro@exemplo.test', papel: 'operador' }, ctx('dono_a')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'ninguem@exemplo.test', papel: 'operador' }, ctx('dono_a')))).code).toBe('not-found');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'gestor_a@exemplo.test', papel: 'gestor' }, ctx('dono_a'));
    await fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'gestor_a', acao: 'suspender' }, ctx('dono_a'));
    expect((await erroDe(fns.atualizarOrganizacao.run({ organizacaoId: orgA, dados: { nomeFantasia: 'X' } }, ctx('gestor_a')))).code).toBe('permission-denied');
  });

  it('a organização nunca fica sem dono ativo', async () => {
    await registrar('dono_a');
    await registrar('dono_2');
    const orgA = await criarOrg('dono_a');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'dono_2@exemplo.test', papel: 'dono' }, ctx('dono_a'));
    await fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'dono_a', acao: 'remover' }, ctx('dono_2'));
    expect(await membro(orgA, 'dono_a')).toBeUndefined();
    expect((await db.doc('usuarios/dono_a').get()).data().organizacoesIds).toEqual([]);
    // dono_2 é o último dono: ninguém pode removê-lo (ele próprio também não).
    expect((await erroDe(fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'dono_2', acao: 'remover' }, ctx('dono_2')))).code).toBe('permission-denied');
  });

  it('gestor não rebaixa o dono', async () => {
    await registrar('dono_a');
    await registrar('gestor_a');
    const orgA = await criarOrg('dono_a');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'gestor_a@exemplo.test', papel: 'gestor' }, ctx('dono_a'));
    expect((await erroDe(fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'dono_a', acao: 'alterar_papel', papel: 'operador' }, ctx('gestor_a')))).code).toBe('permission-denied');
    expect(await membro(orgA, 'dono_a')).toMatchObject({ papel: 'dono', status: 'ativo' });
  });
});

describe('listarMembrosOrganizacao (etapa 1.3)', () => {
  it('dono e gestor veem a equipe com nome e e-mail, em ordem de papel', async () => {
    for (const uid of ['dono_a', 'gestor_a', 'operador_a']) await registrar(uid);
    const orgA = await criarOrg('dono_a');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'operador_a@exemplo.test', papel: 'operador' }, ctx('dono_a'));
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'gestor_a@exemplo.test', papel: 'gestor' }, ctx('dono_a'));

    for (const quem of ['dono_a', 'gestor_a']) {
      const r = await fns.listarMembrosOrganizacao.run({ organizacaoId: orgA }, ctx(quem));
      expect(r.membros).toEqual([
        { uid: 'dono_a', nome: 'Usuário dono_a', email: 'dono_a@exemplo.test', papel: 'dono', status: 'ativo' },
        { uid: 'gestor_a', nome: 'Usuário gestor_a', email: 'gestor_a@exemplo.test', papel: 'gestor', status: 'ativo' },
        { uid: 'operador_a', nome: 'Usuário operador_a', email: 'operador_a@exemplo.test', papel: 'operador', status: 'ativo' },
      ]);
    }
  });

  it('não devolve telefone, consentimentos nem outros dados pessoais', async () => {
    await registrar('dono_a');
    const orgA = await criarOrg('dono_a');
    const [m] = (await fns.listarMembrosOrganizacao.run({ organizacaoId: orgA }, ctx('dono_a'))).membros;
    expect(Object.keys(m).sort()).toEqual(['email', 'nome', 'papel', 'status', 'uid']);
  });

  it('operador, financeiro, suspenso e quem é de fora não listam', async () => {
    for (const uid of ['dono_a', 'operador_a', 'financeiro_a', 'gestor_a', 'dono_b']) await registrar(uid);
    const orgA = await criarOrg('dono_a');
    await criarOrg('dono_b', { documento: CNPJ_B, razaoSocial: 'Empresa B' });
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'operador_a@exemplo.test', papel: 'operador' }, ctx('dono_a'));
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'financeiro_a@exemplo.test', papel: 'financeiro' }, ctx('dono_a'));
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'gestor_a@exemplo.test', papel: 'gestor' }, ctx('dono_a'));
    await fns.alterarMembroOrganizacao.run({ organizacaoId: orgA, uid: 'gestor_a', acao: 'suspender' }, ctx('dono_a'));

    for (const quem of ['operador_a', 'financeiro_a', 'gestor_a', 'dono_b']) {
      expect((await erroDe(fns.listarMembrosOrganizacao.run({ organizacaoId: orgA }, ctx(quem)))).code, quem).toBe('permission-denied');
    }
    expect((await erroDe(fns.listarMembrosOrganizacao.run({ organizacaoId: 'nao_existe' }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.listarMembrosOrganizacao.run({ organizacaoId: orgA }, {}))).code).toBe('unauthenticated');
    expect((await erroDe(fns.listarMembrosOrganizacao.run({ organizacaoId: '../x' }, ctx('dono_a')))).code).toBe('invalid-argument');
  });
});

describe('prestadores e verificações', () => {
  it('autônomo cria o perfil sem CNPJ; status começa pendente e não é forjável', async () => {
    await registrar('prest_1');
    const forjado = await erroDe(fns.salvarPerfilPrestador.run({ perfil: { ...perfil(), verificacao: { status: 'aprovada' } } }, ctx('prest_1')));
    expect(forjado.code).toBe('invalid-argument');
    const r = await fns.salvarPerfilPrestador.run({ perfil: perfil() }, ctx('prest_1'));
    expect(r).toEqual({ success: true, verificacao: 'pendente' });
    const p = (await db.doc('prestadores/prest_1').get()).data();
    expect(p).toMatchObject({ uid: 'prest_1', vinculo: { tipo: 'autonomo' }, cpf: null, raioKm: 25, verificacao: { status: 'pendente' } });
    expect((await db.doc('usuarios/prest_1').get()).data().atividades.prestador).toEqual({ habilitada: true, status: 'pendente' });
  });

  it('motorista legado também habilita o perfil de prestador, na mesma conta', async () => {
    await db.doc('motoristas_cadastros/mot_1').set({ status: 'aprovado', categoria: 'carro' });
    await registrar('mot_1');
    await fns.salvarPerfilPrestador.run({ perfil: perfil() }, ctx('mot_1'));
    const u = (await db.doc('usuarios/mot_1').get()).data();
    expect(u.atividades.motorista).toEqual({ habilitada: true, fonte: 'motoristas_cadastros' });
    expect(u.atividades.prestador.habilitada).toBe(true);
  });

  it('vínculo com empresa prestadora exige ser membro ativo dela', async () => {
    await registrar('dono_a');
    await registrar('dono_b');
    await registrar('prest_1');
    const prestadora = await criarOrg('dono_a');
    const soContratante = await criarOrg('dono_b', { documento: CNPJ_B, papeis: { contratante: true } });

    const semVinculo = await erroDe(fns.salvarPerfilPrestador.run({ perfil: perfil({ vinculo: { tipo: 'organizacao', organizacaoId: prestadora } }) }, ctx('prest_1')));
    expect(semVinculo.code).toBe('permission-denied');

    await fns.adicionarMembroOrganizacao.run({ organizacaoId: prestadora, email: 'prest_1@exemplo.test', papel: 'operador' }, ctx('dono_a'));
    await fns.salvarPerfilPrestador.run({ perfil: perfil({ vinculo: { tipo: 'organizacao', organizacaoId: prestadora } }) }, ctx('prest_1'));
    expect((await db.doc('prestadores/prest_1').get()).data().vinculo).toEqual({ tipo: 'organizacao', organizacaoId: prestadora });

    await fns.adicionarMembroOrganizacao.run({ organizacaoId: soContratante, email: 'prest_1@exemplo.test', papel: 'operador' }, ctx('dono_b'));
    const naoPrestadora = await erroDe(fns.salvarPerfilPrestador.run({ perfil: perfil({ vinculo: { tipo: 'organizacao', organizacaoId: soContratante } }) }, ctx('prest_1')));
    expect(naoPrestadora.code).toBe('failed-precondition');

    // Removido da empresa, o prestador volta a ser autônomo.
    await fns.alterarMembroOrganizacao.run({ organizacaoId: prestadora, uid: 'prest_1', acao: 'remover' }, ctx('dono_a'));
    expect((await db.doc('prestadores/prest_1').get()).data().vinculo).toEqual({ tipo: 'autonomo' });
  });

  it('verificação: só a Torre decide; o pedido guarda caminhos internos, não URLs', async () => {
    await registrar('prest_1');
    await fns.salvarPerfilPrestador.run({ perfil: perfil({ cpf: CPF_PRESTADOR }) }, ctx('prest_1'));
    const url = await erroDe(fns.solicitarVerificacao.run({
      alvo: { tipo: 'prestador', id: 'prest_1' }, documentos: [{ tipo: 'documento_identidade', caminho: 'https://exemplo.test/rg.jpg' }],
    }, ctx('prest_1')));
    expect(url.code).toBe('invalid-argument');

    const { verificacaoId } = await fns.solicitarVerificacao.run({
      alvo: { tipo: 'prestador', id: 'prest_1' }, documentos: [{ tipo: 'documento_identidade', caminho: 'verificacoes/prest_1/rg.jpg' }],
    }, ctx('prest_1'));
    expect((await erroDe(fns.solicitarVerificacao.run({
      alvo: { tipo: 'prestador', id: 'prest_1' }, documentos: [{ tipo: 'outro', caminho: 'verificacoes/prest_1/x.jpg' }],
    }, ctx('prest_1')))).code).toBe('already-exists');

    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId, decisao: 'aprovada' }, ctx('prest_1')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId, decisao: 'recusada' }, TORRE))).code).toBe('invalid-argument');

    await fns.decidirVerificacao.run({ verificacaoId, decisao: 'aprovada' }, TORRE);
    expect((await db.doc('prestadores/prest_1').get()).data().verificacao.status).toBe('aprovada');
    expect((await db.doc('usuarios/prest_1').get()).data().atividades.prestador.status).toBe('aprovado');
    expect((await db.doc(`verificacoes/${verificacaoId}`).get()).data()).toMatchObject({ status: 'aprovada', decididoPor: 'torre' });
    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId, decisao: 'recusada', motivo: 'x' }, TORRE))).code).toBe('failed-precondition');

    // Aprovado não volta a pendente por pedido do cliente; trocar o CPF exige nova verificação.
    expect((await erroDe(fns.solicitarVerificacao.run({
      alvo: { tipo: 'prestador', id: 'prest_1' }, documentos: [{ tipo: 'outro', caminho: 'verificacoes/prest_1/y.jpg' }],
    }, ctx('prest_1')))).code).toBe('failed-precondition');
    await fns.salvarPerfilPrestador.run({ perfil: perfil({ raioKm: 40, cpf: CPF_PRESTADOR }) }, ctx('prest_1'));
    expect((await db.doc('prestadores/prest_1').get()).data().verificacao.status).toBe('aprovada');
    await fns.salvarPerfilPrestador.run({ perfil: perfil() }, ctx('prest_1'));
    expect((await db.doc('prestadores/prest_1').get()).data().verificacao.status).toBe('pendente');
  });

  it('verificação da organização: só quem tem permissão pede; documentos da pasta do próprio usuário', async () => {
    await registrar('dono_a');
    await registrar('fin_a');
    await registrar('dono_b');
    const orgA = await criarOrg('dono_a');
    await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgA, email: 'fin_a@exemplo.test', papel: 'financeiro' }, ctx('dono_a'));
    const doc = (uid: string) => [{ tipo: 'cartao_cnpj', caminho: `verificacoes/${uid}/cnpj.pdf` }];
    expect((await erroDe(fns.solicitarVerificacao.run({ alvo: { tipo: 'organizacao', id: orgA }, documentos: doc('fin_a') }, ctx('fin_a')))).code).toBe('permission-denied');
    expect((await erroDe(fns.solicitarVerificacao.run({ alvo: { tipo: 'organizacao', id: orgA }, documentos: doc('dono_b') }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.solicitarVerificacao.run({ alvo: { tipo: 'organizacao', id: orgA }, documentos: doc('outro') }, ctx('dono_a')))).code).toBe('invalid-argument');

    const { verificacaoId } = await fns.solicitarVerificacao.run({ alvo: { tipo: 'organizacao', id: orgA }, documentos: doc('dono_a') }, ctx('dono_a'));
    await fns.decidirVerificacao.run({ verificacaoId, decisao: 'recusada', motivo: 'Cartão CNPJ ilegível' }, TORRE);
    expect((await db.doc(`organizacoes/${orgA}`).get()).data().verificacao).toMatchObject({ status: 'recusada', motivo: 'Cartão CNPJ ilegível' });
    // Recusada pode pedir de novo.
    await fns.solicitarVerificacao.run({ alvo: { tipo: 'organizacao', id: orgA }, documentos: doc('dono_a') }, ctx('dono_a'));
    expect((await db.doc(`organizacoes/${orgA}`).get()).data().verificacao.status).toBe('pendente');
  });

  it('cada ação relevante gera registro de auditoria', async () => {
    await registrar('dono_a');
    await criarOrg('dono_a');
    const tipos = (await db.collection('auditoria_cadastro').get()).docs.map((d: any) => d.data().tipo).sort();
    expect(tipos).toEqual(['organizacao_criada', 'usuario_registrado']);
  });
});
