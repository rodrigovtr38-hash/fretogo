// =========================================================
// NOME DO ARQUIVO: functions/modulos/lembretes.js
// CONT-3: lembretes da contratação por período e preferências de aviso.
// - lembretesContratos (agendada, a cada 15 min): percorre contratos
//   selecionados e confirmados, calcula o que é devido
//   (functions/lib/lembretes.js), confere no banco o que falta (entrada,
//   saída, PIN, ponto de chegada), respeita a preferência e o silêncio da
//   pessoa e envia uma vez só (registro em lembretes_enviados, fechado ao
//   app). Durante o silêncio nada é registrado: o aviso sai na próxima
//   rodada fora do silêncio, se ainda fizer sentido.
// - salvarPreferenciasNotificacao: a pessoa liga/desliga categorias e
//   define o silêncio (usuarios/{uid}.preferenciasNotificacao).
// Não toca em Fretes, pagamentos nem nos registros dos contratos.
// =========================================================

const regras = require('../lib/cadastro-regras');
const lembretes = require('../lib/lembretes');
const { momentoLocal } = require('../lib/contratos');

const LOTE = 500;

module.exports = function criarModuloLembretes({ functions, db, FieldValue, runtimeOpts, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const enviados = () => db.collection('lembretes_enviados');

  const salvarPreferenciasNotificacao = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
    const uid = context.auth.uid;
    let preferencias;
    try {
      preferencias = lembretes.validarPreferencias(data && data.preferencias);
    } catch (e) {
      if (e instanceof lembretes.ErroLembretes) throw new HttpsError('invalid-argument', e.message, { campo: e.campo });
      throw e;
    }
    const ref = db.collection('usuarios').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError('failed-precondition', 'Conclua o cadastro antes de escolher os avisos.');
    await ref.update({ preferenciasNotificacao: preferencias, atualizadoEm: FieldValue.serverTimestamp() });
    return { success: true, preferencias };
  });

  /** Confere no banco o que o lembrete exige; true = ainda faz sentido enviar. */
  async function exigenciaAtendida(item, candidaturaRef, vagaId) {
    if (!item.exige) return true;
    if (item.exige === 'sem_ponto') {
      const local = await db.collection('vagas').doc(vagaId).collection('privado').doc('local').get();
      return !(local.exists && local.data().ponto);
    }
    if (item.exige === 'sem_pin') {
      const pin = await candidaturaRef.collection('presenca_pins').doc(item.dia).get();
      return !pin.exists;
    }
    const dia = await candidaturaRef.collection('presencas').doc(item.dia).get();
    const registro = dia.exists ? dia.data() : {};
    if (item.exige === 'sem_entrada') return !registro.entrada;
    if (item.exige === 'entrada_sem_saida') return Boolean(registro.entrada) && !registro.saida;
    return false;
  }

  async function preferenciasDoUsuario(cache, uid) {
    if (!cache.has(uid)) {
      const snap = await db.collection('usuarios').doc(uid).get();
      const dados = snap.exists ? snap.data() : null;
      // Conta excluída não recebe aviso.
      cache.set(uid, dados && !dados.excluido ? lembretes.preferenciasDe(dados.preferenciasNotificacao) : null);
    }
    return cache.get(uid);
  }

  /** Uma rodada. Devolve o resumo (usado nos testes e no log). */
  async function enviarLembretes(agora = Date.now()) {
    const resumo = { contratos: 0, enviados: 0, repetidos: 0, silencio: 0, desligados: 0, dispensados: 0, falhas: 0 };
    const { hora } = momentoLocal(agora);
    const cachePreferencias = new Map();
    const [confirmadas, selecionadas] = await Promise.all([
      db.collection('candidaturas').where('status', '==', 'confirmada').limit(LOTE).get(),
      db.collection('candidaturas').where('status', '==', 'selecionada').limit(LOTE).get(),
    ]);
    for (const docCand of [...confirmadas.docs, ...selecionadas.docs]) {
      resumo.contratos += 1;
      const candidatura = docCand.data();
      const vagaId = candidatura.vagaId;
      if (!regras.idValido(vagaId)) continue;
      for (const item of lembretes.lembretesDevidos({ candidatura, agora })) {
        try {
          let destinatario = null;
          if (item.para === 'profissional') destinatario = candidatura.profissionalUid;
          else {
            const vaga = await db.collection('vagas').doc(vagaId).get();
            destinatario = vaga.exists ? vaga.data().publicadoPor : null;
          }
          if (!regras.idValido(destinatario)) continue;
          const preferencias = await preferenciasDoUsuario(cachePreferencias, destinatario);
          if (!preferencias) continue;
          if (!preferencias[item.categoria]) { resumo.desligados += 1; continue; }
          if (lembretes.emSilencio(preferencias, hora)) { resumo.silencio += 1; continue; }
          if (!(await exigenciaAtendida(item, docCand.ref, vagaId))) { resumo.dispensados += 1; continue; }
          const referencia = item.porVaga ? vagaId : docCand.id;
          const id = lembretes.idEnviado({ destinatario, tipo: item.tipo, referencia, chave: item.chave });
          try {
            // create() falha se já existe: o mesmo aviso nunca sai duas vezes.
            await enviados().doc(id).create({
              uid: destinatario, tipo: item.tipo, referencia, chave: item.chave, vagaId, enviadoEmMs: agora,
              enviadoEm: FieldValue.serverTimestamp(),
            });
          } catch (erro) {
            if (erro && (erro.code === 6 || /already exists/i.test(erro.message || ''))) { resumo.repetidos += 1; continue; }
            throw erro;
          }
          if (typeof enviarPush === 'function') {
            await Promise.resolve(enviarPush(destinatario, 'prestador', item.titulo, item.corpo, { tipo: `lembrete_${item.tipo}`, vagaId })).catch(() => false);
          }
          resumo.enviados += 1;
        } catch (erro) {
          resumo.falhas += 1;
          console.error('[LEMBRETES] falha', docCand.id, item.tipo, erro && erro.message);
        }
      }
    }
    // Registros de "já enviado" com mais de 30 dias não servem mais.
    const velhos = await enviados().where('enviadoEmMs', '<', agora - lembretes.RETENCAO_ENVIADOS_MS).limit(LOTE).get();
    if (!velhos.empty) {
      const lote = db.batch();
      velhos.docs.forEach(d => lote.delete(d.ref));
      await lote.commit();
    }
    if (resumo.enviados || resumo.falhas) console.log('[LEMBRETES]', JSON.stringify(resumo));
    return resumo;
  }

  const lembretesContratos = functions.runWith(runtimeOpts).pubsub.schedule('every 15 minutes')
    .onRun(async () => { await enviarLembretes(); return null; });

  return { funcoes: { salvarPreferenciasNotificacao, lembretesContratos }, enviarLembretes };
};
