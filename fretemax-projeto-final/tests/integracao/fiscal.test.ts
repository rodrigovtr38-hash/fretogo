// =========================================================
// CONT-4: documento fiscal da contratação por período
// (functions/modulos/fiscal.js e functions/lib/fiscal.js) contra os
// emuladores de Firestore, Auth e Storage.
// O caminho até a conclusão (seleção, contrato, presença) é coberto em
// contrato-digital.test.ts e presenca.test.ts; aqui o contrato concluído é
// semeado direto no banco para isolar o fluxo fiscal.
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

const ctx = (uid: string, token: Record<string, unknown> = {}) => ({ auth: { uid, token: { email: `${uid}@exemplo.test`, ...token } } });
const TORRE = ctx('torre', { admin: true });
const PDF = (texto = 'documento') => Buffer.from(`%PDF-1.4\n% ${texto}\n%%EOF\n`).toString('base64');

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

/** Vaga da organização org1, com dono, financeiro e operador; candidatura de `prof` no estado pedido. */
async function cenario(status = 'concluida', tipo = 'ajudante') {
  await db.doc('organizacoes/org1').set({ razaoSocial: 'Logística Teste Ltda', status: 'ativa' });
  await db.doc('organizacoes/org1/membros/dono').set({ papel: 'dono', status: 'ativo' });
  await db.doc('organizacoes/org1/membros/fin').set({ papel: 'financeiro', status: 'ativo' });
  await db.doc('organizacoes/org1/membros/oper').set({ papel: 'operador', status: 'ativo' });
  await db.doc('organizacoes/org1/membros/saiu').set({ papel: 'gestor', status: 'removido' });
  await db.doc('vagas/vaga1').set({ tipo, organizacaoId: 'org1', publicadoPor: 'dono', titulo: 'Descarga no CD', status: 'concluida' });
  await db.doc('candidaturas/vaga1_prof').set({ vagaId: 'vaga1', profissionalUid: 'prof', organizacaoId: 'org1', status, perfil: { nome: 'Pessoa prof' } });
}

const enviar = (uid = 'prof', extra: Record<string, unknown> = {}) =>
  fns.enviarDocumentoFiscal.run({ vagaId: 'vaga1', tipo: 'nfse', numero: '2026/123', arquivo: PDF(), ...extra }, ctx(uid));

beforeAll(() => {
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error('Emuladores não encontrados. Use: npm run test:integracao');
  }
  fns = requireFn('./index.js');
  admin = requireFn('firebase-admin');
  db = admin.firestore();
});

beforeEach(limpar);

describe('envio do documento fiscal', () => {
  it('o profissional envia o PDF depois da conclusão; fica "em_conferencia", com versão, hash e arquivo privado', async () => {
    await cenario();
    const r = await enviar();
    expect(r).toMatchObject({ success: true, versao: 1, status: 'em_conferencia' });
    const cand = (await db.doc('candidaturas/vaga1_prof').get()).data();
    expect(cand.documentoFiscal).toMatchObject({ versao: 1, tipo: 'nfse', numero: '2026/123', status: 'em_conferencia', hash: r.hash });
    expect(cand.documentoFiscal.caminho).toBeUndefined(); // o caminho nunca vai para o documento que o app lê
    const v1 = (await db.doc('candidaturas/vaga1_prof/documentos_fiscais/v1').get()).data();
    expect(v1.caminho).toMatch(/^contratos\/vaga1\/prof\/fiscal-v1-[0-9a-f]{12}\.pdf$/);
    const [existe] = await admin.storage().bucket().file(v1.caminho).exists();
    expect(existe).toBe(true);
    const auditoria = await db.collection('auditoria_cadastro').where('tipo', '==', 'documento_fiscal_enviado').get();
    expect(auditoria.size).toBe(1);
  });

  it('recusa antes da conclusão, de outra pessoa, envio repetido e arquivo que não é PDF', async () => {
    await cenario('confirmada');
    expect((await erroDe(enviar())).message).toMatch(/depois que a empresa conclui/);
    await limpar();
    await cenario();
    expect((await erroDe(fns.enviarDocumentoFiscal.run({ vagaId: 'vaga1', tipo: 'nfse', arquivo: PDF() }, ctx('outro')))).message).toMatch(/não encontrada/);
    expect((await erroDe(enviar('prof', { arquivo: Buffer.from('não é pdf').toString('base64') }))).message).toMatch(/precisa ser um PDF/);
    expect((await erroDe(enviar('prof', { tipo: 'mei' }))).message).toMatch(/tipo do documento/);
    expect((await erroDe(enviar('prof', { valor: 100 }))).message).toMatch(/não reconhecido: valor/);
    await enviar();
    expect((await erroDe(enviar())).message).toMatch(/Aguarde a conferência/);
    // Nenhum arquivo órfão das tentativas recusadas.
    const [arquivos] = await admin.storage().bucket().getFiles({ prefix: 'contratos/vaga1/prof/fiscal-' });
    expect(arquivos.length).toBeGreaterThanOrEqual(1);
    const caminhos = (await db.collection('candidaturas/vaga1_prof/documentos_fiscais').get()).docs.map((d: any) => d.data().caminho);
    for (const a of arquivos) expect(caminhos).toContain(a.name);
  });

  it('PDF acima de 5 MB é recusado', async () => {
    await cenario();
    const grande = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024)]).toString('base64');
    expect((await erroDe(enviar('prof', { arquivo: grande }))).message).toMatch(/passa de 5 MB/);
  });
});

describe('conferência pela empresa e pela Torre', () => {
  it('financeiro confere; o profissional não envia de novo depois de conferido', async () => {
    await cenario();
    await enviar();
    const r = await fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'conferir', versao: 1 }, ctx('fin'));
    expect(r).toEqual({ success: true, status: 'conferido' });
    const cand = (await db.doc('candidaturas/vaga1_prof').get()).data();
    expect(cand.documentoFiscal).toMatchObject({ status: 'conferido', decididoPor: 'empresa', motivo: null });
    expect(cand.status).toBe('concluida'); // a conferência não muda o contrato nem libera pagamento
    expect(cand.pagamento).toBeUndefined();
    expect((await erroDe(enviar())).message).toMatch(/já foi conferido/);
  });

  it('recusa com motivo; o profissional envia a versão 2; a decisão sobre a versão antiga é recusada', async () => {
    await cenario();
    await enviar();
    expect((await erroDe(fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'recusar', motivo: 'x' }, ctx('dono')))).message).toMatch(/motivo/);
    await fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'recusar', motivo: 'CNPJ do tomador errado.' }, ctx('oper'));
    let cand = (await db.doc('candidaturas/vaga1_prof').get()).data();
    expect(cand.documentoFiscal).toMatchObject({ status: 'recusado', motivo: 'CNPJ do tomador errado.' });
    const r2 = await enviar('prof', { arquivo: PDF('corrigido') });
    expect(r2.versao).toBe(2);
    expect((await erroDe(fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'conferir', versao: 1 }, ctx('dono')))).message).toMatch(/outro documento/);
    await fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'conferir', versao: 2 }, TORRE);
    cand = (await db.doc('candidaturas/vaga1_prof').get()).data();
    expect(cand.documentoFiscal).toMatchObject({ versao: 2, status: 'conferido', decididoPor: 'torre' });
    const v1 = (await db.doc('candidaturas/vaga1_prof/documentos_fiscais/v1').get()).data();
    expect(v1.status).toBe('recusado'); // a versão recusada fica no histórico
  });

  it('quem não é membro ativo não confere; o próprio profissional não confere; nada a conferir é recusado', async () => {
    await cenario();
    expect((await erroDe(fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'conferir' }, ctx('dono')))).message).toMatch(/Não há documento/);
    await enviar();
    for (const uid of ['saiu', 'estranho', 'prof']) {
      const e = await erroDe(fns.conferirDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof', decisao: 'conferir' }, ctx(uid)));
      expect(e.code, uid).toBe('permission-denied');
    }
  });
});

describe('leitura do documento', () => {
  it('profissional, membro ativo e Torre leem o PDF íntegro; a leitura por terceiros é auditada; estranho não lê', async () => {
    await cenario();
    await enviar();
    const proprio = await fns.lerDocumentoFiscal.run({ vagaId: 'vaga1' }, ctx('prof'));
    expect(proprio.situacao).toBe('em_conferencia');
    expect(proprio.pdf).toMatchObject({ versao: 1, integro: true });
    expect(Buffer.from(proprio.pdf.conteudoBase64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    expect(JSON.stringify(proprio)).not.toMatch(/contratos\/vaga1/); // sem caminho do arquivo

    const empresa = await fns.lerDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof' }, ctx('oper'));
    expect(empresa.pdf.integro).toBe(true);
    await fns.lerDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof' }, TORRE);
    const leituras = await db.collection('auditoria_cadastro').where('tipo', '==', 'documento_fiscal_lido').get();
    expect(leituras.size).toBe(2);

    expect((await erroDe(fns.lerDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof' }, ctx('estranho')))).code).toBe('permission-denied');
    expect((await erroDe(fns.lerDocumentoFiscal.run({ vagaId: 'vaga1', uid: 'prof' }, ctx('saiu')))).code).toBe('permission-denied');
  });

  it('arquivo alterado no Storage aparece como não íntegro', async () => {
    await cenario();
    await enviar();
    const v1 = (await db.doc('candidaturas/vaga1_prof/documentos_fiscais/v1').get()).data();
    await admin.storage().bucket().file(v1.caminho).save(Buffer.from('%PDF-1.4\n% adulterado\n'), { resumable: false, contentType: 'application/pdf' });
    const r = await fns.lerDocumentoFiscal.run({ vagaId: 'vaga1' }, ctx('prof'));
    expect(r.pdf.integro).toBe(false);
  });

  it('sem documento: situação "aguardando_envio" e nenhum PDF; contrato não concluído: "nao_se_aplica"', async () => {
    await cenario();
    expect(await fns.lerDocumentoFiscal.run({ vagaId: 'vaga1' }, ctx('prof'))).toMatchObject({ situacao: 'aguardando_envio', pdf: null, versoes: [] });
    await db.doc('candidaturas/vaga1_prof').update({ status: 'confirmada' });
    expect((await fns.lerDocumentoFiscal.run({ vagaId: 'vaga1' }, ctx('prof'))).situacao).toBe('nao_se_aplica');
  });

  it('vale também para o motorista sem veículo', async () => {
    await cenario('concluida', 'motorista');
    expect((await enviar('prof', { tipo: 'rpa', numero: null })).status).toBe('em_conferencia');
  });
});
