// =========================================================
// FRETOGO: extrato da contratação por período (E5-1)
// =========================================================
// - lerExtratoContrato: profissional (só o valor dele), membro ativo da
//   empresa com operacoes.publicar ou financeiro.ver (valor, taxa proposta e
//   total) ou Torre (visão da empresa).
// - A diária vem da versão em vigor do contrato assinado
//   (candidaturas/{id}/contrato_versoes/v{n}, que o app não lê) ou, antes da
//   assinatura, da vaga. A taxa vem da política gravada na vaga.
// - Só leitura: não grava, não cobra e não paga nada.
// =========================================================

const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const financeiro = require('../lib/financeiro-servicos');
const contratoDigital = require('../lib/contrato-digital');

module.exports = function criarModuloFinanceiroServicos({ functions, db, runtimeOpts, isAdminAuth }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => handler(data || {}, context));

  function exigirLogin(context) {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    return context.auth.uid;
  }
  function exigirId(valor, campo) {
    if (!regras.idValido(valor)) throw new HttpsError('invalid-argument', `Identificador inválido: ${campo}.`);
    return valor;
  }

  const lerExtratoContrato = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = data.uid === undefined || data.uid === null ? uid : exigirId(data.uid, 'uid');

    const vagaSnap = await db.collection('vagas').doc(vagaId).get();
    if (!vagaSnap.exists || !contratacoes.TIPOS_VAGA[vagaSnap.data().tipo]) throw new HttpsError('not-found', 'Vaga não encontrada.');
    const vaga = vagaSnap.data();

    let papel = 'profissional';
    if (uid !== profissionalUid) {
      if (isAdminAuth(context.auth)) papel = 'empresa';
      else {
        const m = await db.collection('organizacoes').doc(vaga.organizacaoId).collection('membros').doc(uid).get();
        if (!m.exists || m.data().status !== 'ativo') throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
        if (!regras.temPermissao(m.data().papel, 'operacoes.publicar') && !regras.temPermissao(m.data().papel, 'financeiro.ver')) {
          throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite ver valores.');
        }
        papel = 'empresa';
      }
    }

    const candRef = db.collection('candidaturas').doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const candSnap = await candRef.get();
    if (!candSnap.exists) throw new HttpsError('not-found', 'Contratação não encontrada.');
    const cand = candSnap.data();

    let valorDiaria = vaga.remuneracao && Number.isFinite(vaga.remuneracao.valorDiaria) ? vaga.remuneracao.valorDiaria : null;
    let origemDiaria = 'vaga';
    const versao = cand.contratoDigital && cand.contratoDigital.status === 'assinado' ? cand.contratoDigital.versao : null;
    if (versao) {
      const v = await candRef.collection('contrato_versoes').doc(`v${versao}`).get();
      const r = v.exists && v.data().dados && v.data().dados.remuneracao;
      if (r && Number.isFinite(r.valorDiaria)) { valorDiaria = r.valorDiaria; origemDiaria = 'contrato'; }
    }
    const termos = contratoDigital.termosEmVigor(vaga, cand);
    const extrato = financeiro.extratoDoContrato({
      valorDiaria,
      diasPrevistos: termos.dias,
      diasCompletos: (cand.presenca && cand.presenca.completos) || 0,
      politicaVersao: vaga.politicaServicos || null,
      papel,
    });
    // E5-3a: contrato pago antecipadamente pela empresa (hoje só a simulação da homologação).
    const pagoAntecipado = !!(cand.pagamentoEmpresa && cand.pagamentoEmpresa.status === 'confirmado');
    return { success: true, papel, origemDiaria, status: cand.status, pagoAntecipado, extrato };
  });

  return { lerExtratoContrato };
};
