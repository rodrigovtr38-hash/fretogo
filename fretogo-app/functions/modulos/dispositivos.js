// =========================================================
// NOME DO ARQUIVO: functions/modulos/dispositivos.js
// Etapa 1.5: aparelhos que recebem notificações (token do FCM).
//
// Antes, o app gravava o token direto em clientes/{uid}, coleção sem regra no
// Firestore: a gravação falhava e o cliente não recebia push. Agora o app
// chama registrarDispositivo, e o servidor guarda o token em
// dispositivos/{sha256(token)}, coleção fechada para o app (regras: read,
// write false). O token nunca sai do servidor: não aparece em feeds, listas
// da empresa nem nas respostas destas funções.
//
// Transição: o envio (sendPushInternal) também usa o token antigo
// (clientes/{uid}.fcmToken e motoristas_cadastros/{uid}.fcmToken), que não é
// apagado nem migrado.
// =========================================================

const regras = require('../lib/dispositivos');

module.exports = function criarModuloDispositivos({ functions, db, admin, FieldValue, runtimeOpts }) {
  const HttpsError = functions.https.HttpsError;
  const col = () => db.collection('dispositivos');

  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    try {
      return await handler(data || {}, context.auth.uid);
    } catch (erro) {
      if (erro instanceof regras.ErroDispositivo) throw new HttpsError('invalid-argument', erro.message);
      throw erro;
    }
  });

  /** Registra (ou atualiza) este aparelho para a conta logada. */
  const registrarDispositivo = onCall(async (data, uid) => {
    const token = regras.validarToken(data.token);
    const perfil = regras.validarPerfil(data.perfil);
    const plataforma = regras.plataformaSegura(data.plataforma);
    const ref = col().doc(regras.idDoDispositivo(token));

    await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      const existente = snap.exists ? snap.data() : null;
      transaction.set(ref, {
        uid,
        token,
        perfis: regras.perfisAposRegistro(existente, uid, perfil),
        plataforma,
        criadoEm: existente && existente.uid === uid && existente.criadoEm ? existente.criadoEm : FieldValue.serverTimestamp(),
        atualizadoEm: FieldValue.serverTimestamp(),
      });
    });

    // Limite por conta: os aparelhos mais antigos saem (fora da transação; é só limpeza).
    const daConta = await col().where('uid', '==', uid).get();
    const apagar = regras.excedentes(daConta.docs.map(d => ({
      id: d.id,
      atualizadoEmMs: d.data().atualizadoEm?.toMillis ? d.data().atualizadoEm.toMillis() : 0,
    })));
    await Promise.all(apagar.map(id => col().doc(id).delete()));

    return { success: true };
  });

  /** Desliga as notificações deste aparelho (ao sair da conta). Só o dono remove. */
  const removerDispositivo = onCall(async (data, uid) => {
    const token = regras.validarToken(data.token);
    const ref = col().doc(regras.idDoDispositivo(token));
    const removido = await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      if (!snap.exists || snap.data().uid !== uid) return false;
      transaction.delete(ref);
      return true;
    });
    return { success: true, removido };
  });

  return { registrarDispositivo, removerDispositivo };
};

/**
 * Para o envio de push (sendPushInternal): aparelhos da conta e limpeza dos
 * tokens que o FCM recusou. Fora do objeto exportado para não virar Function.
 */
module.exports.auxiliaresDeEnvio = function auxiliaresDeEnvio({ db }) {
  const col = () => db.collection('dispositivos');
  return {
    async aparelhosDaConta(uid) {
      const snap = await col().where('uid', '==', uid).limit(regras.LIMITE_DISPOSITIVOS_POR_USUARIO * 2).get();
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    /** O token antigo passou para outra conta (outra pessoa entrou no aparelho)? */
    async tokenEhDeOutraConta(token, uid) {
      const snap = await col().doc(regras.idDoDispositivo(token)).get();
      return snap.exists && snap.data().uid !== uid;
    },
    async esquecerAparelho(dispositivoId) {
      await col().doc(dispositivoId).delete();
    },
  };
};
