// =========================================================
// Fase E3 (T4): frota da empresa e motoristas vinculados
// (functions/modulos/frota.js) contra os emuladores de Firestore, Auth e
// Storage. Executar: npm run test:integracao (usa firebase.testes.json).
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

const CNPJ_A = '11222333000181';
const CNPJ_B = '11444777000161';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('crlv-de-teste')]);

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
    organizacao: { razaoSocial: `Transportes ${uid} Ltda`, tipoDocumento: 'CNPJ', documento, telefone: '1133334444', capacidades },
  }, ctx(uid));
  return r.organizacaoId as string;
}

/** CRLV enviado pelo próprio servidor (enviarDocumentoVerificacao). */
async function crlv(uid: string) {
  const r = await fns.enviarDocumentoVerificacao.run({ tipo: 'crlv', contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, ctx(uid));
  return { tipo: 'crlv', caminho: r.caminho };
}

const TRUCK = { categoria: 'truck', composicao: 'rigido', eixos: 3, carroceria: 'bau', pbtKg: 23000, capacidadeKg: 14000, placas: ['ABC1D23'], identificacao: 'Truck 01' };
const CARRETA = { categoria: 'carreta', composicao: 'cavalo_semirreboque', eixos: 5, carroceria: 'sider', pbtKg: 45000, capacidadeKg: 30000, placas: ['DEF2E34', 'GHI3F45'] };
const UTILITARIO = { categoria: 'utilitarios', composicao: 'rigido', eixos: 2, carroceria: 'bau', pbtKg: 3500, capacidadeKg: 1500, placas: ['JKL4G56'] };

const veiculo = async (orgId: string, id: string) => (await db.doc(`organizacoes/${orgId}/veiculos/${id}`).get()).data();
const usuario = async (uid: string) => (await db.doc(`usuarios/${uid}`).get()).data();

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(limpar);

describe('veículos da frota', () => {
  let orgId: string;
  beforeEach(async () => {
    await registrar('dono');
    orgId = await criarOrg('dono', { prestaFrete: true, contrataFrete: true });
  });

  it('cadastra vários veículos, com a CNH exigida calculada pelo servidor e análise pendente', async () => {
    const doc1 = await crlv('dono');
    const r1 = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: { ...TRUCK, cnhExigida: 'B', status: 'aprovado' }, documentos: [doc1] }, ctx('dono'));
    const r2 = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: CARRETA, documentos: [await crlv('dono')] }, ctx('dono'));
    const r3 = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: UTILITARIO, documentos: [await crlv('dono')] }, ctx('dono'));
    expect([r1.cnhExigida, r2.cnhExigida, r3.cnhExigida]).toEqual(['C', 'E', 'B']);

    const v1 = await veiculo(orgId, r1.veiculoId);
    // O navegador não define CNH nem status.
    expect(v1).toMatchObject({ status: 'pendente', ativo: true, cnhExigida: 'C', exigeToxicologico: true, placas: ['ABC1D23'], organizacaoId: orgId });
    const pedido = (await db.doc(`verificacoes/${v1.verificacao.verificacaoId}`).get()).data();
    expect(pedido).toMatchObject({ alvo: { tipo: 'veiculo', id: r1.veiculoId, organizacaoId: orgId }, status: 'pendente', documentos: [doc1] });
    expect(JSON.stringify(pedido)).not.toMatch(/https?:\/\//);
    expect((await db.doc('frota_placas/DEF2E34').get()).data()).toMatchObject({ organizacaoId: orgId, veiculoId: r2.veiculoId });
  });

  it('exige CRLV, documento já recebido pelo servidor e caminho da própria pessoa', async () => {
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [] }, ctx('dono')))).code).toBe('invalid-argument');
    const inexistente = { tipo: 'crlv', caminho: 'verificacoes/dono/crlv_nao_existe.jpg' };
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [inexistente] }, ctx('dono')))).code).toBe('failed-precondition');
    const alheio = { tipo: 'crlv', caminho: 'verificacoes/outra_pessoa/crlv_x.jpg' };
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [alheio] }, ctx('dono')))).code).toBe('invalid-argument');
    const url = { tipo: 'crlv', caminho: 'https://exemplo.test/crlv.jpg' };
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [url] }, ctx('dono')))).code).toBe('invalid-argument');
  });

  it('recusa dados técnicos incoerentes', async () => {
    const d = [await crlv('dono')];
    const casos = [
      { ...TRUCK, composicao: 'cavalo_semirreboque' },
      { ...TRUCK, eixos: 2 },
      { ...TRUCK, capacidadeKg: 30000 },
      { ...CARRETA, placas: ['DEF2E34'] },
      { ...TRUCK, placas: ['1234567'] },
      { ...TRUCK, categoria: 'caminhao' },
    ];
    for (const v of casos) {
      expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: v, documentos: d }, ctx('dono')))).code).toBe('invalid-argument');
    }
  });

  it('a mesma placa não fica ativa em duas frotas; inativar libera a placa', async () => {
    const { veiculoId } = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [await crlv('dono')] }, ctx('dono'));
    await registrar('dono_b');
    const orgB = await criarOrg('dono_b', { prestaFrete: true }, CNPJ_B);
    const docB = [await crlv('dono_b')];
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgB, veiculo: TRUCK, documentos: docB }, ctx('dono_b')))).code).toBe('already-exists');

    await fns.alterarVeiculoFrota.run({ organizacaoId: orgId, veiculoId, acao: 'inativar' }, ctx('dono'));
    expect((await veiculo(orgId, veiculoId)).ativo).toBe(false);
    await fns.salvarVeiculoFrota.run({ organizacaoId: orgB, veiculo: TRUCK, documentos: docB }, ctx('dono_b'));
    // Reativar com a placa em outra frota é recusado.
    expect((await erroDe(fns.alterarVeiculoFrota.run({ organizacaoId: orgId, veiculoId, acao: 'reativar' }, ctx('dono')))).code).toBe('already-exists');
  });

  it('editar dado técnico volta para análise e pede CRLV; editar só a identificação não', async () => {
    const { veiculoId } = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [await crlv('dono')] }, ctx('dono'));
    const v = await veiculo(orgId, veiculoId);
    await fns.decidirVerificacao.run({ verificacaoId: v.verificacao.verificacaoId, decisao: 'aprovada' }, TORRE);
    expect((await veiculo(orgId, veiculoId)).status).toBe('aprovado');

    await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculoId, veiculo: { ...TRUCK, identificacao: 'Truck da filial' } }, ctx('dono'));
    expect(await veiculo(orgId, veiculoId)).toMatchObject({ status: 'aprovado', identificacao: 'Truck da filial' });

    const semCrlv = await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculoId, veiculo: { ...TRUCK, pbtKg: 3000, capacidadeKg: 1000 } }, ctx('dono')));
    expect(semCrlv.code).toBe('invalid-argument');
    const r = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculoId, veiculo: { ...TRUCK, carroceria: 'sider' }, documentos: [await crlv('dono')] }, ctx('dono'));
    expect(r.status).toBe('pendente');
    expect((await veiculo(orgId, veiculoId)).status).toBe('pendente');
  });

  it('Torre aprova ou recusa (recusa exige motivo); só a Torre decide e lê o documento', async () => {
    const { veiculoId } = await fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [await crlv('dono')] }, ctx('dono'));
    const { verificacaoId } = (await veiculo(orgId, veiculoId)).verificacao;
    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId, decisao: 'aprovada' }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerDocumentoVerificacao.run({ verificacaoId, indice: 0 }, ctx('dono')))).code).toBe('permission-denied');
    expect((await erroDe(fns.decidirVerificacao.run({ verificacaoId, decisao: 'recusada' }, TORRE))).code).toBe('invalid-argument');

    const doc = await fns.lerDocumentoVerificacao.run({ verificacaoId, indice: 0 }, TORRE);
    expect(Buffer.from(doc.conteudoBase64, 'base64').equals(JPEG)).toBe(true);
    await fns.decidirVerificacao.run({ verificacaoId, decisao: 'recusada', motivo: 'CRLV ilegível' }, TORRE);
    expect(await veiculo(orgId, veiculoId)).toMatchObject({ status: 'recusado', verificacao: { status: 'recusada', motivo: 'CRLV ilegível' } });
  });

  it('permissões: operador, financeiro, outra empresa e empresa sem "minha frota" não cadastram', async () => {
    for (const [uid, papel] of [['oper', 'operador'], ['fin', 'financeiro']]) {
      await registrar(uid);
      await fns.adicionarMembroOrganizacao.run({ organizacaoId: orgId, email: `${uid}@exemplo.test`, papel }, ctx('dono'));
      const e = await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [await crlv(uid)] }, ctx(uid)));
      expect(e.code).toBe('permission-denied');
    }
    await registrar('dono_b');
    const orgB = await criarOrg('dono_b', { contrataFrete: true }, CNPJ_B);
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK, documentos: [await crlv('dono_b')] }, ctx('dono_b')))).code).toBe('permission-denied');
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgB, veiculo: TRUCK, documentos: [await crlv('dono_b')] }, ctx('dono_b')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.salvarVeiculoFrota.run({ organizacaoId: orgId, veiculo: TRUCK }, {}))).code).toBe('unauthenticated');
  });
});

describe('motoristas vinculados', () => {
  let orgA: string;
  let orgB: string;
  beforeEach(async () => {
    await registrar('dono_a');
    await registrar('dono_b');
    await registrar('mot');
    orgA = await criarOrg('dono_a', { prestaFrete: true });
    orgB = await criarOrg('dono_b', { prestaFrete: true }, CNPJ_B);
  });

  const CNH = { categoria: 'E', validade: '2031-05-20' };

  it('convite, aceite com CNH e vínculo com duas empresas na mesma conta', async () => {
    await fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'mot@exemplo.test' }, ctx('dono_a'));
    await fns.vincularMotoristaFrota.run({ organizacaoId: orgB, email: 'mot@exemplo.test' }, ctx('dono_b'));
    expect((await usuario('mot')).frotasIds.sort()).toEqual([orgA, orgB].sort());
    expect((await db.doc(`organizacoes/${orgA}/motoristas/mot`).get()).data()).toMatchObject({ status: 'convidado', organizacaoId: orgA, cnh: null });

    const semCnh = await erroDe(fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'aceitar' }, ctx('mot')));
    expect(semCnh.code).toBe('invalid-argument');
    const vencida = await erroDe(fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'aceitar', cnh: { categoria: 'E', validade: '2020-01-01' } }, ctx('mot')));
    expect(vencida.code).toBe('invalid-argument');

    await fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'aceitar', cnh: CNH }, ctx('mot'));
    await fns.responderVinculoFrota.run({ organizacaoId: orgB, resposta: 'recusar' }, ctx('mot'));
    expect((await db.doc(`organizacoes/${orgA}/motoristas/mot`).get()).data()).toMatchObject({
      status: 'ativo', cnh: { categoria: 'E', validade: '2031-05-20', declarada: true, conferida: false },
    });
    expect((await db.doc(`organizacoes/${orgB}/motoristas/mot`).get()).data().status).toBe('recusado');
    expect((await usuario('mot')).frotasIds).toEqual([orgA]);
    // Nenhum cadastro antigo de motorista foi criado ou tocado.
    expect((await db.doc('motoristas_cadastros/mot').get()).exists).toBe(false);
  });

  it('a empresa suspende, reativa e desvincula; outra empresa não mexe', async () => {
    await fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'mot@exemplo.test' }, ctx('dono_a'));
    await fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'aceitar', cnh: CNH }, ctx('mot'));
    expect((await erroDe(fns.alterarVinculoMotoristaFrota.run({ organizacaoId: orgA, uid: 'mot', acao: 'suspender' }, ctx('dono_b')))).code).toBe('permission-denied');

    await fns.alterarVinculoMotoristaFrota.run({ organizacaoId: orgA, uid: 'mot', acao: 'suspender' }, ctx('dono_a'));
    await fns.alterarVinculoMotoristaFrota.run({ organizacaoId: orgA, uid: 'mot', acao: 'reativar' }, ctx('dono_a'));
    await fns.alterarVinculoMotoristaFrota.run({ organizacaoId: orgA, uid: 'mot', acao: 'remover' }, ctx('dono_a'));
    expect((await db.doc(`organizacoes/${orgA}/motoristas/mot`).get()).data().status).toBe('removido');
    expect((await usuario('mot')).frotasIds).toEqual([]);
    // Desvinculado pode ser convidado de novo.
    await fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'mot@exemplo.test' }, ctx('dono_a'));
    expect((await db.doc(`organizacoes/${orgA}/motoristas/mot`).get()).data().status).toBe('convidado');
  });

  it('convite exige conta registrada e não duplica; motorista sai sozinho', async () => {
    await admin.auth().createUser({ uid: 'sem_cadastro', email: 'sem_cadastro@exemplo.test' });
    expect((await erroDe(fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'sem_cadastro@exemplo.test' }, ctx('dono_a')))).code).toBe('failed-precondition');
    expect((await erroDe(fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'ninguem@exemplo.test' }, ctx('dono_a')))).code).toBe('not-found');

    await fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'mot@exemplo.test' }, ctx('dono_a'));
    expect((await erroDe(fns.vincularMotoristaFrota.run({ organizacaoId: orgA, email: 'mot@exemplo.test' }, ctx('dono_a')))).code).toBe('already-exists');
    // Quem não foi convidado não responde por outro.
    expect((await erroDe(fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'aceitar', cnh: CNH }, ctx('dono_b')))).code).toBe('not-found');

    await fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'aceitar', cnh: CNH }, ctx('mot'));
    await fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'atualizar_cnh', cnh: { categoria: 'AE', validade: '2032-01-10' } }, ctx('mot'));
    expect((await db.doc(`organizacoes/${orgA}/motoristas/mot`).get()).data().cnh.categoria).toBe('AE');
    await fns.responderVinculoFrota.run({ organizacaoId: orgA, resposta: 'sair' }, ctx('mot'));
    expect((await db.doc(`organizacoes/${orgA}/motoristas/mot`).get()).data().status).toBe('removido');
  });
});
