// =========================================================
// ADMIN-2: painel da Torre calculado pelo servidor (functions/modulos/painel-torre.js)
// contra os emuladores. Números corretos com mais de 500 fretes, período no
// fuso de São Paulo, Serviços e Fretes separados, cache e permissão.
// Executar: npm run test:integracao. Projeto demo-fretogo.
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
let Timestamp: any;

const TORRE = { auth: { uid: 'torre-1', token: { admin: true, email: 'torre@exemplo.test' } } };
const valor = (painel: any, id: string) => painel.indicadores.find((i: any) => i.id === id);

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
}

/** Grava em lotes de até 400 (limite do lote do Firestore é 500). */
async function gravarMuitos(docs: Array<[string, Record<string, unknown>]>) {
  for (let i = 0; i < docs.length; i += 400) {
    const lote = db.batch();
    for (const [caminho, dados] of docs.slice(i, i + 400)) lote.set(db.doc(caminho), dados);
    await lote.commit();
  }
}

beforeAll(() => {
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
  Timestamp = requireFn('firebase-admin/firestore').Timestamp;
});

beforeEach(limpar);

describe('painelTorre', () => {
  it('só a Torre abre; período desconhecido é recusado', async () => {
    expect((await erroDe(fns.painelTorre.run({}, {}))).code).toBe('unauthenticated');
    expect((await erroDe(fns.painelTorre.run({}, { auth: { uid: 'cliente', token: {} } }))).code).toBe('permission-denied');
    expect((await erroDe(fns.painelTorre.run({ periodo: 'ano' }, TORRE))).code).toBe('invalid-argument');
  });

  it('conta todos os fretes, mesmo com mais de 500, e soma em centavos', async () => {
    const agora = Timestamp.now();
    const docs: Array<[string, Record<string, unknown>]> = [];
    // 520 fretes pagos de R$ 100,10 com comissão de R$ 15,01: o painel antigo parava em 500.
    for (let i = 0; i < 520; i += 1) {
      docs.push([`fretes/pago_${i}`, { createdAt: agora, status: 'aceito', pagamentoStatus: 'aprovado', valorTotal: 100.1, valorComissao: 15.01, valorMotorista: 85.09 }]);
    }
    docs.push(['fretes/aguardando', { createdAt: agora, status: 'aguardando_pagamento', pagamentoStatus: 'pendente', valorTotal: 50 }]);
    docs.push(['fretes/entregue_1', { createdAt: agora, status: 'entregue', pagamentoStatus: 'aprovado', valorTotal: 1000, valorComissao: 150, valorMotorista: 850 }]);
    docs.push(['fretes/entregue_2', { createdAt: agora, status: 'entregue', pagamentoStatus: 'aprovado', valorTotal: 500, valorComissao: 75, valorMotorista: 425, repasseEfetuado: true }]);
    docs.push(['fretes/estornado', { createdAt: agora, status: 'cancelado', pagamentoStatus: 'reembolsado', reembolsado: true, valorTotal: 300 }]);
    // Fretes de teste ficam fora de todos os números (o painel antigo também os tirava).
    docs.push(['fretes/qa_1', { createdAt: agora, status: 'entregue', pagamentoStatus: 'aprovado', isQA: true, valorTotal: 9999, valorComissao: 999, valorMotorista: 9000 }]);
    docs.push(['fretes/qa_2', { createdAt: agora, status: 'aguardando_pagamento', isQA: true, isQAFreight: true, valorTotal: 10 }]);
    docs.push(['fretes/revisao', { createdAt: agora, status: 'aceito', pagamentoStatus: 'reembolsado', reembolsado: true, statusReembolso: 'manual_review', valorTotal: 200 }]);
    await gravarMuitos(docs);

    const p = await fns.painelTorre.run({ periodo: 'tudo' }, TORRE);
    expect(valor(p, 'fretes_publicados').valor).toBe(525);
    expect(valor(p, 'fretes_pagos').valor).toBe(522);
    expect(valor(p, 'fretes_aguardando_pagamento').valor).toBe(1);
    // 520 × 100,10 + 1000 + 500 = 53.552,00
    expect(valor(p, 'fretes_recebido').valor).toBe(5355200);
    // 520 × 15,01 + 150 + 75 = 8.030,20
    expect(valor(p, 'fretes_comissao').valor).toBe(803020);
    expect(valor(p, 'fretes_entregues').valor).toBe(2);
    expect(valor(p, 'fretes_repassado').valor).toBe(42500);
    expect(valor(p, 'fretes_a_repassar').valor).toBe(85000);
    expect(valor(p, 'fretes_reembolsados').valor).toBe(50000);
    expect(valor(p, 'fretes_em_revisao').valor).toBe(1);
    expect(valor(p, 'fretes_cancelados').valor).toBe(1);
    expect(valor(p, 'fretes_teste').valor).toBe(2);
    expect(p.indicadores.every((i: any) => i.disponivel)).toBe(true);
    // Fretes e Serviços nunca se somam: Serviços continua zero.
    expect(valor(p, 'servicos_volume').valor).toBe(0);
  });

  it('Serviços: volume, taxa proposta, situações e pendências; período no fuso de São Paulo', async () => {
    const agora = Timestamp.now();
    const antigo = Timestamp.fromDate(new Date('2020-01-15T12:00:00Z'));
    const registro = (status: string, pendencias: string[], criadoEm: any, total = 115000, taxa = 15000) => ({
      mercado: 'servicos', status, pendencias, criadoEm,
      devido: { profissionalCentavos: total - taxa, taxaCentavos: taxa, totalCentavos: total },
    });
    await gravarMuitos([
      ['financeiro_servicos/a', registro('confirmada', [], agora)],
      ['financeiro_servicos/b', registro('concluida', ['documento_fiscal'], agora)],
      ['financeiro_servicos/c', registro('concluida', ['dias_divergentes', 'documento_fiscal'], agora)],
      ['financeiro_servicos/d', registro('cancelada', ['cancelado_apos_confirmar'], agora)],
      ['financeiro_servicos/antigo', registro('concluida', [], antigo, 230000, 30000)],
      ['motoristas_cadastros/m1', { status: 'pendente' }],
      ['motoristas_cadastros/m2', { status: 'aprovado' }],
      ['verificacoes/v1', { status: 'pendente' }],
      ['verificacoes/v2', { status: 'aprovada' }],
      ['solicitacoes_exclusao/u1', { status: 'pendente' }],
      ['organizacoes/o1', { razaoSocial: 'Empresa' }],
      ['vagas/va', { status: 'aberta', atividadeExigida: 'prestador' }],
      ['vagas/vm', { status: 'aberta', atividadeExigida: 'motoristaSemVeiculo' }],
      ['vagas/vf', { status: 'encerrada', atividadeExigida: 'prestador' }],
    ]);

    const mes = await fns.painelTorre.run({ periodo: 'mes_atual', atualizar: true }, TORRE);
    expect(valor(mes, 'servicos_contratos').valor).toBe(4);
    expect(valor(mes, 'servicos_volume').valor).toBe(460000);
    expect(valor(mes, 'servicos_taxa_proposta').valor).toBe(60000);
    expect(valor(mes, 'servicos_profissionais').valor).toBe(400000);
    expect(valor(mes, 'servicos_em_andamento').valor).toBe(1);
    expect(valor(mes, 'servicos_concluidos').valor).toBe(2);
    expect(valor(mes, 'servicos_cancelados').valor).toBe(1);
    expect(valor(mes, 'servicos_pend_fiscal').valor).toBe(2);
    expect(valor(mes, 'servicos_pend_dias').valor).toBe(1);
    expect(valor(mes, 'servicos_pend_cancelado').valor).toBe(1);
    // Cadastros mostram a situação de agora, sem período.
    expect(valor(mes, 'motoristas_pendentes').valor).toBe(1);
    expect(valor(mes, 'motoristas_aprovados').valor).toBe(1);
    expect(valor(mes, 'verificacoes_pendentes').valor).toBe(1);
    expect(valor(mes, 'exclusoes_pendentes').valor).toBe(1);
    expect(valor(mes, 'empresas').valor).toBe(1);
    expect(valor(mes, 'vagas_ajudante_abertas').valor).toBe(1);
    expect(valor(mes, 'vagas_motorista_abertas').valor).toBe(1);

    const tudo = await fns.painelTorre.run({ periodo: 'tudo', atualizar: true }, TORRE);
    expect(valor(tudo, 'servicos_contratos').valor).toBe(5);
    expect(valor(tudo, 'servicos_volume').valor).toBe(690000);
    expect(tudo.desde).toBeNull();
  });

  it('guarda o resultado por 5 minutos; "atualizar" recalcula', async () => {
    await db.doc('organizacoes/o1').set({ razaoSocial: 'Empresa' });
    const primeiro = await fns.painelTorre.run({ periodo: 'hoje' }, TORRE);
    expect(primeiro.doCache).toBe(false);
    await db.doc('organizacoes/o2').set({ razaoSocial: 'Outra' });
    const segundo = await fns.painelTorre.run({ periodo: 'hoje' }, TORRE);
    expect(segundo.doCache).toBe(true);
    expect(valor(segundo, 'empresas').valor).toBe(1);
    const novo = await fns.painelTorre.run({ periodo: 'hoje', atualizar: true }, TORRE);
    expect(novo.doCache).toBe(false);
    expect(valor(novo, 'empresas').valor).toBe(2);
  });

  it('não altera nenhum frete nem registro financeiro', async () => {
    const frete = { createdAt: Timestamp.now(), status: 'entregue', pagamentoStatus: 'aprovado', valorTotal: 10, valorMotorista: 8 };
    await db.doc('fretes/f1').set(frete);
    await fns.painelTorre.run({ periodo: 'tudo', atualizar: true }, TORRE);
    const depois = (await db.doc('fretes/f1').get()).data();
    expect(depois.status).toBe('entregue');
    expect(Object.keys(depois).sort()).toEqual(Object.keys(frete).sort());
  });
});
