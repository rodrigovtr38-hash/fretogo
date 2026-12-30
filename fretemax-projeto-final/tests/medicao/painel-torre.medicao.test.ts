// =========================================================
// ADMIN-2b: MEDIÇÃO (não roda no CI). Gera volume no emulador e mede o
// tempo de "Desde o início" ao vivo × com resumos. Ver docs/torre-admin.md.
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

// Executar: npx firebase --config firebase.testes.json emulators:exec --only firestore,auth,storage
//   --project demo-fretogo "npx vitest run tests/medicao"
// O emulador NÃO representa a velocidade nem a cobrança da produção: os tempos
// servem para comparar os dois caminhos entre si. As leituras cobradas são
// estimadas pela regra oficial (1 leitura por lote de até 1000 entradas de
// índice lidas, mínimo 1), contando os documentos que cada consulta alcança.
import { writeFileSync } from 'fs';

const FRETES = Number(process.env.MEDIR_FRETES || 12000);
const CONTRATOS = Number(process.env.MEDIR_CONTRATOS || 3000);
const DIAS = Number(process.env.MEDIR_DIAS || 400);

describe('medição dos resumos da Torre', () => {
  it(`${FRETES} fretes e ${CONTRATOS} contratos em ${DIAS} dias`, async () => {
    const DIA_MS = 86400000;
    const docs: Array<[string, Record<string, unknown>]> = [];
    const st = ['entregue', 'cancelado', 'aguardando_pagamento', 'em_rota'];
    for (let i = 0; i < FRETES; i++) {
      const s = st[i % st.length];
      docs.push([`fretes/f${i}`, {
        createdAt: Timestamp.fromDate(new Date(Date.now() - (i % DIAS) * DIA_MS - 3600000)), status: s,
        pagamentoStatus: s === 'aguardando_pagamento' || s === 'cancelado' ? 'pendente' : 'aprovado',
        valorTotal: 350.5, valorComissao: 70.1, valorMotorista: 280.4, ...(i % 50 === 0 ? { isQA: true } : {}),
        ...(i % 7 === 0 ? { repasseEfetuado: true } : {}),
      }]);
    }
    for (let i = 0; i < CONTRATOS; i++) {
      docs.push([`financeiro_servicos/c${i}`, {
        mercado: 'servicos', status: i % 3 ? 'concluida' : 'confirmada', pendencias: i % 5 ? [] : ['documento_fiscal'],
        criadoEm: Timestamp.fromDate(new Date(Date.now() - (i % DIAS) * DIA_MS - 3600000)),
        devido: { profissionalCentavos: 20000, taxaCentavos: 3000, totalCentavos: 23000 },
      }]);
    }
    let t = Date.now();
    await gravarMuitos(docs);
    const msGravar = Date.now() - t;

    t = Date.now();
    const vivo = await fns.painelTorre.run({ periodo: 'tudo', atualizar: true }, TORRE);
    const msAoVivo = Date.now() - t;

    t = Date.now();
    let passos = 0;
    let r;
    do { r = await fns.resumosTorre.run({ acao: 'avancar' }, TORRE); passos++; } while (r.pendentes > 0);
    const msPreencher = Date.now() - t;

    t = Date.now();
    const comResumos = await fns.painelTorre.run({ periodo: 'tudo', atualizar: true }, TORRE);
    const msResumos = Date.now() - t;

    t = Date.now();
    await fns.resumirTorreDiario.run({});
    const msNoite = Date.now() - t;

    const num = (p: any) => Object.fromEntries(p.indicadores.map((i: any) => [i.id, i.valor]));
    expect(comResumos.fonte).toBe('resumos');
    expect(num(comResumos)).toEqual(num(vivo));

    // Leituras estimadas: ~30 consultas por atualização (fretes contam o total e
    // o de teste). Ao vivo, cada uma alcança até todos os registros; com resumos,
    // só os 35 dias da janela + 1 leitura do controle.
    const consultas = 31;
    const lotes = (n: number) => Math.max(1, Math.ceil(n / 1000));
    const janela = Math.round((FRETES + CONTRATOS) * Math.min(1, 35 / DIAS));
    const leiturasAoVivo = consultas * lotes(FRETES + CONTRATOS);
    const leiturasResumos = consultas * lotes(janela) + 1;
    const linha = { fretes: FRETES, contratos: CONTRATOS, dias: DIAS, msGravar, msAoVivo, msResumos, msPreencher, passos, msNoite, leiturasAoVivo, leiturasResumos };
    console.log('[MEDICAO]', JSON.stringify(linha));
    if (process.env.MEDIR_SAIDA) writeFileSync(process.env.MEDIR_SAIDA, JSON.stringify(linha, null, 2));
  }, 900000);
});
