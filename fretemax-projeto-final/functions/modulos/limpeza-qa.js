'use strict';
// =========================================================
// ADMIN-1: limpeza dos fretes de teste pela Torre (substitui o
// "Zerar QA" que apagava pelo navegador). Desenho: docs/torre-admin.md.
//
// limparFretesQA({ confirmar? })
//   - só a Torre (claim admin; QA não apaga);
//   - sem confirmar: só simula e devolve o que sairia e o que fica;
//   - confirmar === 'ZERAR': apaga até LIMITE_POR_EXECUCAO fretes de teste,
//     com as subcoleções (chat, secrets), relendo cada um antes de apagar;
//   - nunca apaga frete sem a marca de teste nem com pagamento real;
//   - grava a execução em auditoria_torre (fechada ao app).
// =========================================================

const regras = require('../lib/limpeza-qa');

module.exports = function criarModuloLimpezaQA({ functions, db, FieldValue, runtimeOpts, isAdminAuth }) {
  const onCall = (fn) => functions.runWith(runtimeOpts).https.onCall(fn);

  async function candidatos() {
    // Duas consultas de campo único (índice automático): nunca lê a coleção inteira.
    const [a, b] = await Promise.all([
      db.collection('fretes').where('isQA', '==', true).limit(regras.LIMITE_POR_EXECUCAO).get(),
      db.collection('fretes').where('isQAFreight', '==', true).limit(regras.LIMITE_POR_EXECUCAO).get(),
    ]);
    const porId = new Map();
    for (const d of [...a.docs, ...b.docs]) porId.set(d.id, d);
    return [...porId.values()];
  }

  const limparFretesQA = onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Entre na conta para continuar.');
    if (!isAdminAuth(context.auth)) throw new functions.https.HttpsError('permission-denied', 'Só a Torre de Controle limpa os fretes de teste.');
    const confirmar = data && data.confirmar;
    if (confirmar !== undefined && confirmar !== 'ZERAR') {
      throw new functions.https.HttpsError('invalid-argument', 'Para apagar, confirme com a palavra ZERAR.');
    }

    const docs = await candidatos();
    const apagar = [];
    const preservados = [];
    for (const d of docs) {
      const decisao = regras.decidirLimpeza(d.data());
      if (decisao === 'apagar') apagar.push(d.id);
      else preservados.push({ id: d.id, motivo: regras.MOTIVOS_PRESERVAR[decisao] });
    }

    if (confirmar !== 'ZERAR') {
      return { success: true, simulacao: true, apagaveis: apagar.length, preservados, limite: regras.LIMITE_POR_EXECUCAO };
    }

    const apagados = [];
    for (const id of apagar) {
      const ref = db.collection('fretes').doc(id);
      const atual = await ref.get(); // Relê: o frete pode ter mudado desde a consulta.
      if (!atual.exists) continue;
      const decisao = regras.decidirLimpeza(atual.data());
      if (decisao !== 'apagar') {
        preservados.push({ id, motivo: regras.MOTIVOS_PRESERVAR[decisao] });
        continue;
      }
      await db.recursiveDelete(ref); // Inclui chat e secrets.
      apagados.push(id);
    }

    await db.collection('auditoria_torre').add({
      acao: 'limpar_fretes_qa',
      por: context.auth.uid,
      em: FieldValue.serverTimestamp(),
      apagados,
      preservados: preservados.map((p) => p.id),
    });

    return { success: true, simulacao: false, apagados: apagados.length, preservados, limite: regras.LIMITE_POR_EXECUCAO };
  });

  return { limparFretesQA };
};
