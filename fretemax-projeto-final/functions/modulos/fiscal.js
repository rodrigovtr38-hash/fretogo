// =========================================================
// NOME DO ARQUIVO: functions/modulos/fiscal.js
// CONT-4: documento fiscal da contratação por período. Regras em
// functions/lib/fiscal.js; desenho e limites em docs/fiscal.md.
//
// - enviarDocumentoFiscal: o profissional envia o PDF depois da conclusão.
// - lerDocumentoFiscal: profissional, membro ativo da empresa da vaga ou Torre
//   (auditado). O app nunca recebe o caminho do arquivo.
// - conferirDocumentoFiscal: empresa (papel com operacoes.publicar ou
//   financeiro.ver) ou Torre marca "conferido" ou "recusado" com motivo.
//
// Não emite nota, não calcula tributo nem retenção e não mexe em pagamento.
// =========================================================

const crypto = require('crypto');
const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const fiscal = require('../lib/fiscal');

const hashDe = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

module.exports = function criarModuloFiscal({ functions, admin, db, FieldValue, runtimeOpts, isAdminAuth, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof fiscal.ErroFiscal) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });
  const bucket = () => admin.storage().bucket();
  const candidaturas = () => db.collection('candidaturas');
  const versoesDe = ref => ref.collection('documentos_fiscais');

  function exigirLogin(context) {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    return context.auth.uid;
  }
  function exigirId(valor, campo) {
    if (!regras.idValido(valor)) throw new HttpsError('invalid-argument', `Identificador inválido: ${campo}.`);
    return valor;
  }
  function auditar(transaction, registro) {
    transaction.set(db.collection('auditoria_cadastro').doc(), { ...registro, criadoEm: FieldValue.serverTimestamp() });
  }
  function avisar(uid, titulo, corpo, dados) {
    if (typeof enviarPush !== 'function' || !regras.idValido(uid)) return Promise.resolve();
    return Promise.resolve(enviarPush(uid, 'prestador', titulo, corpo, dados)).catch(() => false);
  }

  async function lerVaga(vagaId) {
    const snap = await db.collection('vagas').doc(vagaId).get();
    if (!snap.exists || !contratacoes.TIPOS_VAGA[snap.data().tipo]) throw new HttpsError('not-found', 'Vaga não encontrada.');
    return snap.data();
  }

  /** Membro ativo da empresa da vaga; `decidir` exige operacoes.publicar ou financeiro.ver. */
  async function exigirMembro(transaction, vaga, uid, { decidir }) {
    const ref = db.collection('organizacoes').doc(vaga.organizacaoId).collection('membros').doc(uid);
    const snap = await (transaction ? transaction.get(ref) : ref.get());
    if (!snap.exists || snap.data().status !== 'ativo') throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    const papel = snap.data().papel;
    if (decidir && !regras.temPermissao(papel, 'operacoes.publicar') && !regras.temPermissao(papel, 'financeiro.ver')) {
      throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite conferir documentos fiscais.');
    }
  }

  // -------------------------------------------------------
  // Envio (profissional)
  // -------------------------------------------------------
  const enviarDocumentoFiscal = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const vaga = await lerVaga(vagaId);
    const envio = fiscal.validarEnvio(data, vaga.tipo);
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));

    // Conferência antes de gravar o arquivo (evita arquivo órfão no caso comum).
    const antes = await candidaturaRef.get();
    const motivoAntes = fiscal.motivoEnvioRecusado(antes.exists ? antes.data() : null, uid);
    if (motivoAntes) throw new HttpsError('failed-precondition', motivoAntes);

    const versao = ((antes.data().documentoFiscal && antes.data().documentoFiscal.versao) || 0) + 1;
    const hash = hashDe(envio.bytes);
    const caminho = fiscal.caminhoDoDocumento(vagaId, uid, versao, hash);
    await bucket().file(caminho).save(envio.bytes, {
      resumable: false,
      contentType: 'application/pdf',
      metadata: { cacheControl: 'private, no-store', metadata: { vagaId, versao: String(versao), sha256: hash, tipo: 'fiscal' } },
    });

    const agora = Date.now();
    let efeito;
    try {
      efeito = await db.runTransaction(async transaction => {
        const snap = await transaction.get(candidaturaRef);
        const candidatura = snap.exists ? snap.data() : null;
        const motivo = fiscal.motivoEnvioRecusado(candidatura, uid);
        if (motivo) throw new HttpsError('failed-precondition', motivo);
        const atual = (candidatura.documentoFiscal && candidatura.documentoFiscal.versao) || 0;
        if (atual + 1 !== versao) throw new HttpsError('aborted', 'Outro envio aconteceu ao mesmo tempo. Tente de novo.');
        transaction.set(versoesDe(candidaturaRef).doc(`v${versao}`), {
          versao, tipo: envio.tipo, numero: envio.numero, caminho, hash, bytes: envio.bytes.length,
          enviadoPor: uid, enviadoEmMs: agora, status: 'em_conferencia',
        });
        transaction.update(candidaturaRef, {
          documentoFiscal: { versao, tipo: envio.tipo, numero: envio.numero, status: 'em_conferencia', hash, enviadoEmMs: agora, decididoEmMs: null, decididoPor: null, motivo: null },
          atualizadoEm: FieldValue.serverTimestamp(),
        });
        auditar(transaction, { tipo: 'documento_fiscal_enviado', vagaId, organizacaoId: vaga.organizacaoId, uid, versao, tipoDocumento: envio.tipo, hash });
        return { nome: (candidatura.perfil && candidatura.perfil.nome) || 'O profissional' };
      });
    } catch (erro) {
      // Nada foi registrado: o arquivo enviado não fica sem dono.
      await bucket().file(caminho).delete().catch(() => undefined);
      throw erro;
    }
    await avisar(vaga.publicadoPor, 'Documento fiscal recebido', `${efeito.nome} enviou o documento fiscal de "${vaga.titulo}". Confira na área de contratos.`, { tipo: 'documento_fiscal_enviado', vagaId, uid });
    return { success: true, versao, status: 'em_conferencia', hash };
  });

  // -------------------------------------------------------
  // Leitura (profissional, empresa, Torre)
  // -------------------------------------------------------
  const lerDocumentoFiscal = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = data.uid === undefined || data.uid === null ? uid : exigirId(data.uid, 'uid');
    const vaga = await lerVaga(vagaId);
    const torre = isAdminAuth(context.auth);
    if (uid !== profissionalUid && !torre) await exigirMembro(null, vaga, uid, { decidir: false });
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const candSnap = await candidaturaRef.get();
    if (!candSnap.exists) throw new HttpsError('not-found', 'Contratação não encontrada.');
    const resumo = candSnap.data().documentoFiscal || null;
    const situacao = fiscal.situacaoFiscal(candSnap.data());
    if (!resumo) return { success: true, situacao, versoes: [], pdf: null };

    const versoes = (await versoesDe(candidaturaRef).get()).docs.map(d => d.data()).sort((a, b) => a.versao - b.versao);
    const pedida = Number.isInteger(data.versao) ? data.versao : resumo.versao;
    const alvo = versoes.find(v => v.versao === pedida);
    if (!alvo) throw new HttpsError('not-found', 'Versão não encontrada.');
    let pdf = null;
    if (data.conteudo !== false) {
      const [conteudo] = await bucket().file(alvo.caminho).download();
      pdf = { versao: alvo.versao, conteudoBase64: conteudo.toString('base64'), integro: hashDe(conteudo) === alvo.hash };
      // Quem abriu o documento de outra pessoa fica registrado.
      if (uid !== profissionalUid) {
        await db.collection('auditoria_cadastro').add({ tipo: 'documento_fiscal_lido', vagaId, profissionalUid, uid, torre, versao: alvo.versao, criadoEm: FieldValue.serverTimestamp() });
      }
    }
    return {
      success: true,
      situacao,
      versoes: versoes.map(v => ({
        versao: v.versao, tipo: v.tipo, numero: v.numero || null, hash: v.hash, status: v.status,
        enviadoEm: v.enviadoEmMs, decididoEm: v.decididoEmMs || null, motivo: v.motivo || null,
      })),
      pdf,
    };
  });

  // -------------------------------------------------------
  // Conferência (empresa ou Torre)
  // -------------------------------------------------------
  const conferirDocumentoFiscal = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const { decisao, motivo } = fiscal.validarDecisao(data);
    const vaga = await lerVaga(vagaId);
    const torre = isAdminAuth(context.auth);
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const agora = Date.now();
    const status = decisao === 'conferir' ? 'conferido' : 'recusado';
    const titulo = await db.runTransaction(async transaction => {
      if (!torre) await exigirMembro(transaction, vaga, uid, { decidir: true });
      const snap = await transaction.get(candidaturaRef);
      const candidatura = snap.exists ? snap.data() : null;
      const recusa = fiscal.motivoDecisaoRecusada(candidatura, data.versao);
      if (recusa) throw new HttpsError('failed-precondition', recusa);
      const versao = candidatura.documentoFiscal.versao;
      const papel = torre ? 'torre' : 'empresa';
      transaction.update(versoesDe(candidaturaRef).doc(`v${versao}`), { status, decididoPor: uid, papel, decididoEmMs: agora, motivo });
      transaction.update(candidaturaRef, {
        'documentoFiscal.status': status,
        'documentoFiscal.decididoEmMs': agora,
        'documentoFiscal.decididoPor': papel,
        'documentoFiscal.motivo': motivo,
        atualizadoEm: FieldValue.serverTimestamp(),
      });
      auditar(transaction, { tipo: `documento_fiscal_${status}`, vagaId, organizacaoId: vaga.organizacaoId, uid, profissionalUid, papel, versao, ...(motivo ? { motivo } : {}) });
      return vaga.titulo;
    });
    const corpo = status === 'conferido'
      ? `A empresa conferiu o documento fiscal de "${titulo}".`
      : `O documento fiscal de "${titulo}" foi recusado: ${motivo} Envie um novo documento.`;
    await avisar(profissionalUid, status === 'conferido' ? 'Documento fiscal conferido' : 'Documento fiscal recusado', corpo, { tipo: `documento_fiscal_${status}`, vagaId });
    return { success: true, status };
  });

  return { enviarDocumentoFiscal, lerDocumentoFiscal, conferirDocumentoFiscal };
};
