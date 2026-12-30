'use strict';
// UX-4c: foto de perfil e contato de emergência da conta (não de uma atividade).
//
// salvarFotoPerfil({ foto } | { remover: true })   — a própria pessoa.
// lerFotoPerfil({ uid?, vagaId? })                  — a própria pessoa; a Torre;
//   membro ativo da empresa da vaga, se a pessoa se candidatou a ela.
// salvarContatoEmergencia({ contato } | { remover: true }) — a própria pessoa.
// lerContatoEmergencia({ uid?, motivo? })           — a própria pessoa; a Torre
//   com motivo (auditado em auditoria_torre). A empresa nunca lê.
//
// A foto vai para perfis/{uid}/ pelo Admin SDK, sem link público; o app nunca
// recebe o caminho. O contato fica em contatos_emergencia/{uid}, fechado ao app.
// Os dois são apagados na exclusão de conta (functions/modulos/conta.js).

const crypto = require('crypto');
const contratos = require('../lib/contratos');
const regras = require('../lib/perfil-pessoal');
const { ErroValidacao } = require('../lib/cadastro-regras');

module.exports = function criarModuloPerfilPessoal({ functions, admin, db, FieldValue, runtimeOpts, isAdminAuth }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof ErroValidacao || erro instanceof contratos.ErroContrato) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });
  const bucket = () => admin.storage().bucket();
  const usuarios = () => db.collection('usuarios');
  const contatos = () => db.collection('contatos_emergencia');
  const ID = /^[A-Za-z0-9_-]{1,128}$/;

  const exigirLogin = (context) => {
    if (!context.auth) throw new HttpsError('unauthenticated', 'Entre na conta para continuar.');
    return context.auth.uid;
  };
  async function exigirCadastro(uid) {
    const snap = await usuarios().doc(uid).get();
    if (!snap.exists || snap.data().excluido === true) throw new HttpsError('failed-precondition', 'Complete seu cadastro primeiro.');
    return snap;
  }
  async function apagarFotos(uid) {
    const [arquivos] = await bucket().getFiles({ prefix: regras.PREFIXO_FOTO(uid) });
    await Promise.all(arquivos.map(a => a.delete().catch(() => undefined)));
    return arquivos.length;
  }

  // -------------------------------------------------------
  // Foto de perfil
  // -------------------------------------------------------
  const salvarFotoPerfil = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    await exigirCadastro(uid);
    if (data.remover === true) {
      await apagarFotos(uid);
      await usuarios().doc(uid).set({ foto: null, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
      return { success: true, foto: null };
    }
    const foto = contratos.validarFoto(data.foto);
    if (!foto) throw new HttpsError('invalid-argument', 'Escolha uma foto.', { campo: 'foto' });
    const hash = crypto.createHash('sha256').update(foto.buffer).digest('hex').slice(0, 12);
    await apagarFotos(uid);
    await bucket().file(`${regras.PREFIXO_FOTO(uid)}foto-${hash}.${foto.extensao}`).save(foto.buffer, {
      resumable: false,
      contentType: foto.contentType,
      metadata: { cacheControl: 'private, no-store', metadata: { enviadoPor: uid } },
    });
    const resumo = { versao: hash, contentType: foto.contentType, extensao: foto.extensao };
    await usuarios().doc(uid).set({ foto: { ...resumo, atualizadoEm: FieldValue.serverTimestamp() }, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
    return { success: true, foto: { versao: hash } };
  });

  const lerFotoPerfil = onCall(async (data, context) => {
    const quem = exigirLogin(context);
    const uid = data.uid === undefined ? quem : data.uid;
    if (typeof uid !== 'string' || !ID.test(uid)) throw new HttpsError('invalid-argument', 'Pessoa inválida.');
    if (uid !== quem && !isAdminAuth(context.auth)) {
      // Empresa: só de quem se candidatou a uma vaga dela.
      if (typeof data.vagaId !== 'string' || !ID.test(data.vagaId)) throw new HttpsError('permission-denied', 'Você não tem acesso a esta foto.');
      const cand = await db.collection('candidaturas').doc(`${data.vagaId}_${uid}`).get();
      const orgId = cand.exists && cand.data().organizacaoId;
      const membro = orgId ? await db.collection('organizacoes').doc(orgId).collection('membros').doc(quem).get() : null;
      if (!membro || !membro.exists || membro.data().status !== 'ativo') throw new HttpsError('permission-denied', 'Você não tem acesso a esta foto.');
    }
    const usuario = await usuarios().doc(uid).get();
    const foto = usuario.exists && usuario.data().excluido !== true ? usuario.data().foto : null;
    if (!foto || !foto.versao) return { success: true, foto: null };
    const arquivo = bucket().file(`${regras.PREFIXO_FOTO(uid)}foto-${foto.versao}.${foto.extensao || 'jpg'}`);
    const [existe] = await arquivo.exists();
    if (!existe) return { success: true, foto: null };
    const [conteudo] = await arquivo.download();
    return { success: true, foto: { versao: foto.versao, contentType: foto.contentType || 'image/jpeg', conteudoBase64: conteudo.toString('base64') } };
  });

  // -------------------------------------------------------
  // Contato de emergência
  // -------------------------------------------------------
  const salvarContatoEmergencia = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    await exigirCadastro(uid);
    const agora = FieldValue.serverTimestamp();
    if (data.remover === true) {
      await contatos().doc(uid).delete();
      await usuarios().doc(uid).set({ temContatoEmergencia: false, atualizadoEm: agora }, { merge: true });
      return { success: true, contato: null };
    }
    const contato = regras.validarContatoEmergencia(data.contato);
    await contatos().doc(uid).set({
      ...contato,
      consentimento: { versao: regras.VERSAO_CONSENTIMENTO_EMERGENCIA, texto: regras.TEXTO_CONSENTIMENTO_EMERGENCIA, aceitoEm: agora },
      atualizadoEm: agora,
    });
    await usuarios().doc(uid).set({ temContatoEmergencia: true, atualizadoEm: agora }, { merge: true });
    return { success: true, contato };
  });

  const lerContatoEmergencia = onCall(async (data, context) => {
    const quem = exigirLogin(context);
    const uid = data.uid === undefined ? quem : data.uid;
    if (typeof uid !== 'string' || !ID.test(uid)) throw new HttpsError('invalid-argument', 'Pessoa inválida.');
    let motivo = null;
    if (uid !== quem) {
      if (!isAdminAuth(context.auth)) throw new HttpsError('permission-denied', 'Só a própria pessoa e a Torre veem o contato de emergência.');
      motivo = regras.validarMotivoLeitura(data.motivo);
    }
    const snap = await contatos().doc(uid).get();
    if (motivo) {
      await db.collection('auditoria_torre').add({
        acao: 'ler_contato_emergencia', por: quem, sobre: uid, motivo, encontrado: snap.exists, em: FieldValue.serverTimestamp(),
      });
    }
    if (!snap.exists) return { success: true, contato: null };
    const c = snap.data();
    return { success: true, contato: { nome: c.nome, telefone: c.telefone, relacao: c.relacao } };
  });

  return { salvarFotoPerfil, lerFotoPerfil, salvarContatoEmergencia, lerContatoEmergencia, apagarFotos };
};
