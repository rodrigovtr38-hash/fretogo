'use strict';
// =========================================================
// E5-3a: repasse manual por diária (Serviços). Regras em functions/lib/repasses.js.
// Desenho: docs/E5-3-4-arquitetura-financeira-comercial.md.
//
// - salvarDadosPagamento / lerDadosPagamento: chave Pix do profissional em
//   dados_pagamento/{uid} (fechado ao app). A pessoa vê os dela; a Torre lê a
//   chave de um repasse só com motivo, auditado em auditoria_torre.
// - espelharRepassesServicos: gatilho em candidaturas/{id}/presencas/{dia}.
//   Dia com saída numa contratação pré-paga => repasses/{id}_{dia} (create).
// - decidirDiaRepasse: empresa aprova ou contesta (24 h); Torre libera,
//   cancela ou troca o beneficiário de um dia.
// - registrarRepasseManual: a Torre informa o Pix que ELA fez fora do app
//   (valor, data, identificação, provedor, comprovante). Nada é transferido.
// - conferirRepasseManual: só a conferência marca "pago" (ou "falha").
// - lerComprovanteRepasse: Torre e o próprio profissional.
// - listarRepasses: profissional (os dele), empresa (da organização), Torre (tudo).
// - liberarRepassesVencidos: a cada 15 min, avisa a Torre dos dias que
//   entraram na fila sem contestação.
// - simularPagamentoEmpresa: SÓ homologação ou emulador (FRETOGO_AMBIENTE).
//   Marca o pagamento da empresa como confirmado, no lugar do Pix do Mercado
//   Pago, que vem na E5-3b. Em produção a função recusa sempre.
//
// Fretes não usa este módulo.
// =========================================================

const crypto = require('crypto');
const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const financeiro = require('../lib/financeiro-servicos');
const rep = require('../lib/repasses');
const contratoDigital = require('../lib/contrato-digital');
const { FieldPath } = require('firebase-admin/firestore');

const LIMITE_PADRAO = 30;
const LIMITE_MAXIMO = 100;

function ambienteDeTeste(env = process.env) {
  return env.FUNCTIONS_EMULATOR === 'true' || String(env.FRETOGO_AMBIENTE || '').trim() === 'homologacao';
}

module.exports = function criarModuloRepasses({ functions, admin, db, FieldValue, runtimeOpts, isAdminAuth, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof rep.ErroRepasse) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });
  const repasses = () => db.collection(rep.COLECAO);
  const bucket = () => admin.storage().bucket();
  const privadoRef = id => repasses().doc(id).collection('privado').doc('beneficiario');

  function exigirLogin(context) {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    return context.auth.uid;
  }
  function exigirTorre(context) {
    exigirLogin(context);
    if (!isAdminAuth(context.auth)) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
    return context.auth.uid;
  }
  function exigirId(valor, campo) {
    if (!regras.idValido(valor)) throw new HttpsError('invalid-argument', `Identificador inválido: ${campo}.`);
    return valor;
  }
  function exigirIdRepasse(valor) {
    if (typeof valor !== 'string' || !/^[A-Za-z0-9_-]{3,200}_\d{4}-\d{2}-\d{2}$/.test(valor)) throw new HttpsError('invalid-argument', 'Repasse inválido.');
    return valor;
  }
  async function papelNaEmpresa(organizacaoId, uid, permissao) {
    if (!organizacaoId) return false;
    const m = await db.collection('organizacoes').doc(organizacaoId).collection('membros').doc(uid).get();
    return m.exists && m.data().status === 'ativo' && regras.temPermissao(m.data().papel, permissao);
  }
  function auditarTorre(transaction, registro) {
    const doc = { ...registro, criadoEm: FieldValue.serverTimestamp() };
    if (transaction) transaction.set(db.collection('auditoria_torre').doc(), doc);
    else return db.collection('auditoria_torre').add(doc);
    return null;
  }
  function avisar(uid, titulo, corpo, dados) {
    if (typeof enviarPush !== 'function' || !regras.idValido(uid)) return Promise.resolve();
    return Promise.resolve(enviarPush(uid, 'prestador', titulo, corpo, dados)).catch(() => false);
  }
  /** Fila da Torre: registro em avisos_torre (fechado) e push para os uids cadastrados em torre_config/avisos. */
  async function avisarTorre(titulo, corpo, dados) {
    await db.collection('avisos_torre').add({ titulo, corpo, dados, lido: false, criadoEm: FieldValue.serverTimestamp() }).catch(() => null);
    const cfg = await db.collection('torre_config').doc('avisos').get().catch(() => null);
    const uids = cfg && cfg.exists && Array.isArray(cfg.data().uids) ? cfg.data().uids.filter(regras.idValido).slice(0, 20) : [];
    await Promise.all(uids.map(u => Promise.resolve(enviarPush && enviarPush(u, 'cliente', titulo, corpo, dados)).catch(() => false)));
  }
  const historico = (evento, extra = {}) => ({ evento, emMs: Date.now(), ...extra });

  // ---------------------------------------------------------
  // Diária e taxa do contrato em vigor
  // ---------------------------------------------------------
  async function valoresDoContrato(candRef, cand, vaga) {
    const versoes = await candRef.collection('contrato_versoes').get();
    const assinadas = versoes.docs.map(d => d.data())
      .filter(v => (v.situacao === 'assinada' || v.situacao === 'substituida') && v.assinaturas && v.assinaturas.profissional)
      .sort((a, b) => a.versao - b.versao);
    const atual = assinadas[assinadas.length - 1];
    let diaria = atual && atual.dados && atual.dados.remuneracao ? atual.dados.remuneracao.valorDiaria : null;
    if (!Number.isFinite(diaria) && vaga && vaga.remuneracao) diaria = vaga.remuneracao.valorDiaria;
    // Dias do contrato em vigor (os mesmos que a presença usa), não os da vaga original.
    const termos = vaga ? contratoDigital.termosEmVigor(vaga, cand) : null;
    const dias = termos && Number.isInteger(termos.dias) ? termos.dias : null;
    const politica = (vaga && financeiro.politicaDaVersao(vaga.politicaServicos)) || financeiro.politicaVigente();
    if (!Number.isFinite(diaria) || diaria <= 0) return null;
    return {
      diariaCentavos: financeiro.paraCentavos(diaria),
      valorDiaria: diaria,
      dias: Number.isInteger(dias) ? dias : 0,
      taxaBp: financeiro.taxaBpDa(politica),
      politica,
      versaoContrato: atual ? atual.versao : null,
    };
  }

  async function beneficiarioAtual(uid) {
    const snap = await db.collection(rep.COLECAO_DADOS).doc(uid).get();
    if (!snap.exists) return null;
    const d = snap.data();
    return { resumo: rep.resumoDosDados(d, d.versao), completo: { tipoChave: d.tipoChave, chave: d.chave, nomeTitular: d.nomeTitular, documentoTitular: d.documentoTitular, tipoDocumento: d.tipoDocumento, versao: d.versao } };
  }

  /** Cria as obrigações que faltam (dias com saída). Nunca altera as existentes. */
  async function sincronizarCandidatura(candidaturaId) {
    const candRef = db.collection('candidaturas').doc(candidaturaId);
    const candSnap = await candRef.get();
    if (!candSnap.exists) return { criadas: 0 };
    const cand = candSnap.data();
    if (!cand.pagamentoEmpresa) return { criadas: 0 }; // fora do pré-pago: nada a fazer
    const vagaSnap = await db.collection('vagas').doc(cand.vagaId).get();
    const vaga = vagaSnap.exists ? vagaSnap.data() : null;
    const valores = await valoresDoContrato(candRef, cand, vaga);
    if (!valores) return { criadas: 0 };
    const presencas = await candRef.collection('presencas').get();
    const dias = presencas.docs.filter(d => d.data().saida && d.data().saida.em);
    if (!dias.length) return { criadas: 0 };
    const benef = await beneficiarioAtual(cand.profissionalUid);
    let criadas = 0;
    for (const d of dias) {
      const saidaEmMs = typeof d.data().saida.em.toMillis === 'function' ? d.data().saida.em.toMillis() : Date.now();
      const id = rep.idRepasse(candidaturaId, d.id);
      const criou = await db.runTransaction(async t => {
        const ref = repasses().doc(id);
        const atual = await t.get(ref);
        if (atual.exists) return false;
        const o = rep.novaObrigacao({ candidaturaId, cand, vaga, dia: d.id, diariaCentavos: valores.diariaCentavos, taxaBp: valores.taxaBp, saidaEmMs, beneficiario: benef ? benef.resumo : null });
        t.create(ref, { ...o, criadoEm: FieldValue.serverTimestamp(), atualizadoEm: FieldValue.serverTimestamp() });
        if (benef) t.create(privadoRef(id), { ...benef.completo, copiadoEm: FieldValue.serverTimestamp() });
        return true;
      });
      if (criou) criadas += 1;
    }
    return { criadas };
  }

  const espelharRepassesServicos = functions.runWith(runtimeOpts).firestore
    .document('candidaturas/{candidaturaId}/presencas/{dia}')
    .onWrite(async change => {
      const depois = change.after.exists ? change.after.data() : null;
      if (!depois || !depois.saida) return null; // só a saída gera obrigação
      const antes = change.before.exists ? change.before.data() : null;
      if (antes && antes.saida) return null; // saída já existia: nada novo
      await sincronizarCandidatura(change.after.ref.parent.parent.id);
      return null;
    });

  async function lerObrigacao(t, id) {
    const snap = t ? await t.get(repasses().doc(id)) : await repasses().doc(id).get();
    if (!snap.exists) throw new HttpsError('not-found', 'Repasse não encontrado.');
    return snap.data();
  }
  async function pagamentoConfirmado(t, candidaturaId) {
    const ref = db.collection('candidaturas').doc(candidaturaId);
    const snap = t ? await t.get(ref) : await ref.get();
    return rep.pagamentoConfirmadoDe(snap.exists ? snap.data() : null);
  }

  // ---------------------------------------------------------
  // Dados de pagamento
  // ---------------------------------------------------------
  const salvarDadosPagamento = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const dados = rep.validarDadosPagamento(data);
    const ref = db.collection(rep.COLECAO_DADOS).doc(uid);
    const resultado = await db.runTransaction(async t => {
      const atual = await t.get(ref);
      const versao = atual.exists ? (atual.data().versao || 0) + 1 : 1;
      t.set(ref, { ...dados, versao, uid, atualizadoEm: FieldValue.serverTimestamp() });
      const resumo = rep.resumoDosDados(dados, versao);
      t.set(db.collection('usuarios').doc(uid), { dadosPagamento: { ...resumo, atualizadoEm: FieldValue.serverTimestamp() } }, { merge: true });
      t.set(db.collection('auditoria_cadastro').doc(), { tipo: 'dados_pagamento_salvos', uid, versao, tipoChave: dados.tipoChave, criadoEm: FieldValue.serverTimestamp() });
      return { versao, resumo };
    });
    // Dias já criados sem beneficiário recebem a chave agora (só os que ainda não têm).
    const sem = await repasses().where('profissionalUid', '==', uid).where('beneficiario', '==', null).get();
    for (const d of sem.docs) {
      if (!['aberta', 'falha'].includes(d.data().estado)) continue;
      await db.runTransaction(async t => {
        const o = await t.get(d.ref);
        if (!o.exists || o.data().beneficiario) return;
        t.update(d.ref, { beneficiario: resultado.resumo, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('beneficiario_cadastrado', { versao: resultado.versao })) });
        t.set(privadoRef(d.id), { ...dados, versao: resultado.versao, copiadoEm: FieldValue.serverTimestamp() });
      });
    }
    return { success: true, dadosPagamento: resultado.resumo };
  });

  const lerDadosPagamento = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    if (data.repasseId === undefined || data.repasseId === null) {
      const snap = await db.collection(rep.COLECAO_DADOS).doc(uid).get();
      if (!snap.exists) return { success: true, existe: false };
      const d = snap.data();
      // A própria pessoa vê a chave inteira (é dela).
      return { success: true, existe: true, dados: { ...rep.resumoDosDados(d, d.versao), chave: d.chave } };
    }
    exigirTorre(context);
    const repasseId = exigirIdRepasse(data.repasseId);
    const motivo = rep.validarMotivo(data.motivo || 'fazer o Pix manual');
    const priv = await privadoRef(repasseId).get();
    if (!priv.exists) throw new HttpsError('failed-precondition', 'Este dia ainda não tem chave Pix do profissional.');
    await auditarTorre(null, { tipo: 'repasse_chave_lida', repasseId, uid, motivo });
    const p = priv.data();
    return { success: true, existe: true, dados: { versao: p.versao, tipoChave: p.tipoChave, chave: p.chave, nomeTitular: p.nomeTitular, documentoTitular: p.documentoTitular, tipoDocumento: p.tipoDocumento } };
  });

  // ---------------------------------------------------------
  // Decisões sobre um dia
  // ---------------------------------------------------------
  const decidirDiaRepasse = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const repasseId = exigirIdRepasse(data.repasseId);
    const acao = data.acao;
    const torre = isAdminAuth(context.auth);
    const agora = Date.now();
    const efeito = await db.runTransaction(async t => {
      const ref = repasses().doc(repasseId);
      const o = await lerObrigacao(t, repasseId);
      const pago = await pagamentoConfirmado(t, o.candidaturaId);
      const antes = rep.estadoEfetivo(o, { pagamentoConfirmado: pago, agoraMs: agora });
      if (rep.ACOES_EMPRESA.includes(acao)) {
        if (!(await papelNaEmpresa(o.organizacaoId, uid, 'operacoes.publicar'))) throw new HttpsError('permission-denied', 'Só quem publica pela empresa aprova ou contesta um dia.');
        const recusa = rep.motivoDecisaoEmpresaRecusada(acao, o, antes, agora);
        if (recusa) throw new HttpsError('failed-precondition', recusa);
        if (acao === 'aprovar') {
          t.update(ref, { aprovadoEmMs: agora, aprovadoPor: uid, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('aprovado_empresa', { por: uid })) });
        } else {
          const motivo = rep.validarMotivo(data.motivo);
          t.update(ref, { estado: 'contestado', contestacao: { motivo, por: uid, emMs: agora, resolucao: null }, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('contestado', { por: uid })) });
        }
      } else if (rep.ACOES_TORRE.includes(acao)) {
        if (!torre) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
        const recusa = rep.motivoDecisaoTorreRecusada(acao, o);
        if (recusa) throw new HttpsError('failed-precondition', recusa);
        const motivo = rep.validarMotivo(data.motivo);
        if (acao === 'liberar') {
          t.update(ref, { estado: 'aberta', aprovadoEmMs: agora, aprovadoPor: uid, 'contestacao.resolucao': { decisao: 'liberado', motivo, por: uid, emMs: agora }, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('contestacao_liberada', { por: uid })) });
        } else if (acao === 'cancelar') {
          t.update(ref, { estado: 'cancelado', reembolso: 'pendente', cancelamento: { motivo, por: uid, emMs: agora }, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('cancelado', { por: uid })) });
        } else {
          const benef = await beneficiarioAtual(o.profissionalUid);
          if (!benef) throw new HttpsError('failed-precondition', 'O profissional ainda não cadastrou a chave Pix.');
          t.update(ref, { beneficiario: benef.resumo, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('beneficiario_atualizado', { por: uid, versao: benef.resumo.versao })) });
          t.set(privadoRef(repasseId), { ...benef.completo, copiadoEm: FieldValue.serverTimestamp() });
        }
        auditarTorre(t, { tipo: `repasse_${acao}`, repasseId, uid, motivo });
      } else {
        throw new HttpsError('invalid-argument', 'Ação inválida.');
      }
      return { antes };
    });
    const o = await lerObrigacao(null, repasseId);
    const pago = await pagamentoConfirmado(null, o.candidaturaId);
    const depois = rep.estadoEfetivo(o, { pagamentoConfirmado: pago, agoraMs: Date.now() });
    if (efeito && rep.entrouNaFila(efeito.antes, depois)) {
      await avisarTorre('Repasse na fila', `Dia ${o.dia}: ${o.profissionalNome || 'profissional'} aguarda o Pix.`, { tipo: 'repasse_na_fila', repasseId });
      await avisar(o.profissionalUid, 'Dia confirmado', rep.TEXTO_PROFISSIONAL.pronto_para_repasse, { tipo: 'repasse', repasseId });
    }
    if (depois === 'contestado') await avisarTorre('Dia contestado', `A empresa contestou o dia ${o.dia} de ${o.profissionalNome || 'um profissional'}.`, { tipo: 'repasse_contestado', repasseId });
    return { success: true, estado: depois };
  });

  // ---------------------------------------------------------
  // Pix manual: registro e conferência (só a Torre)
  // ---------------------------------------------------------
  function lerComprovante(entrada) {
    if (!entrada || typeof entrada !== 'object') throw new HttpsError('invalid-argument', 'Anexe o comprovante do Pix.', { campo: 'comprovante' });
    const ext = rep.TIPOS_COMPROVANTE[entrada.contentType];
    if (!ext) throw new HttpsError('invalid-argument', 'Comprovante em PDF, JPG ou PNG.', { campo: 'comprovante' });
    if (typeof entrada.conteudoBase64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(entrada.conteudoBase64)) throw new HttpsError('invalid-argument', 'Comprovante corrompido.', { campo: 'comprovante' });
    const buffer = Buffer.from(entrada.conteudoBase64, 'base64');
    if (!buffer.length || buffer.length > rep.TAMANHO_MAXIMO_COMPROVANTE) throw new HttpsError('invalid-argument', 'Comprovante vazio ou maior que 5 MB.', { campo: 'comprovante' });
    return { buffer, ext, contentType: entrada.contentType };
  }

  const registrarRepasseManual = onCall(async (data, context) => {
    const uid = exigirTorre(context);
    const repasseId = exigirIdRepasse(data.repasseId);
    const agora = Date.now();
    const o0 = await lerObrigacao(null, repasseId);
    const dados = rep.validarRegistroManual(data, o0, agora);
    const comprovante = lerComprovante(data.comprovante);
    const hash = crypto.createHash('sha256').update(comprovante.buffer).digest('hex');
    const numero = (o0.tentativas || []).length + 1;
    const caminho = `${rep.COLECAO}/${repasseId}/comprovante-t${numero}-${hash.slice(0, 12)}.${comprovante.ext}`;
    await bucket().file(caminho).save(comprovante.buffer, { resumable: false, contentType: comprovante.contentType, metadata: { cacheControl: 'private, no-store' } });
    const chaveTx = crypto.createHash('sha256').update(rep.chaveTransacao(dados.provedor, dados.idTransacao)).digest('hex');
    try {
      await db.runTransaction(async t => {
        const ref = repasses().doc(repasseId);
        const txRef = db.collection(rep.COLECAO_TRANSACOES).doc(chaveTx);
        const [snap, txSnap, pago] = await Promise.all([t.get(ref), t.get(txRef), pagamentoConfirmado(t, o0.candidaturaId)]);
        const o = snap.data();
        const efetivo = rep.estadoEfetivo(o, { pagamentoConfirmado: pago, agoraMs: agora });
        const recusa = rep.motivoRegistroRecusado(efetivo);
        if (recusa) throw new HttpsError('failed-precondition', recusa);
        if ((o.tentativas || []).length + 1 !== numero) throw new HttpsError('aborted', 'Outro registro aconteceu ao mesmo tempo. Atualize a tela.');
        if (txSnap.exists) throw new HttpsError('already-exists', 'Esta identificação de Pix já foi usada em outro repasse.');
        t.create(txRef, { repasseId, tentativa: numero, criadoEm: FieldValue.serverTimestamp() });
        const tentativa = { numero, ...dados, comprovante: caminho, comprovanteHash: hash, registradoPor: uid, registradoEmMs: agora, conferencia: null };
        t.update(ref, { estado: 'em_processamento', tentativas: [...(o.tentativas || []), tentativa], atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico('pix_registrado', { por: uid, tentativa: numero })) });
        auditarTorre(t, { tipo: 'repasse_pix_registrado', repasseId, uid, tentativa: numero, valorCentavos: dados.valorCentavos, provedor: dados.provedor });
      });
    } catch (erro) {
      await bucket().file(caminho).delete().catch(() => undefined);
      throw erro;
    }
    return { success: true, estado: 'em_processamento', tentativa: numero };
  });

  const conferirRepasseManual = onCall(async (data, context) => {
    const uid = exigirTorre(context);
    const repasseId = exigirIdRepasse(data.repasseId);
    const decisao = data.decisao;
    if (decisao !== 'confirmar' && decisao !== 'falha') throw new HttpsError('invalid-argument', 'Decisão inválida: confirmar ou falha.');
    const motivo = decisao === 'falha' ? rep.validarMotivo(data.motivo) : null;
    const agora = Date.now();
    const o = await db.runTransaction(async t => {
      const ref = repasses().doc(repasseId);
      const atual = await lerObrigacao(t, repasseId);
      if (atual.estado !== 'em_processamento') throw new HttpsError('failed-precondition', 'Não há Pix registrado aguardando conferência neste dia.');
      const tentativas = [...atual.tentativas];
      const ultima = { ...tentativas[tentativas.length - 1], conferencia: { decisao, motivo, por: uid, emMs: agora } };
      tentativas[tentativas.length - 1] = ultima;
      const mudanca = decisao === 'confirmar'
        ? { estado: 'pago', pagoEmMs: agora, pagoValorCentavos: ultima.valorCentavos }
        : { estado: 'falha' };
      t.update(ref, { ...mudanca, tentativas, atualizadoEm: FieldValue.serverTimestamp(), historico: FieldValue.arrayUnion(historico(decisao === 'confirmar' ? 'pago_conferido' : 'pix_falhou', { por: uid, tentativa: ultima.numero })) });
      auditarTorre(t, { tipo: `repasse_conferido_${decisao}`, repasseId, uid, tentativa: ultima.numero, ...(motivo ? { motivo } : {}) });
      return atual;
    });
    if (decisao === 'confirmar') await avisar(o.profissionalUid, 'Pagamento feito', `O Pix do dia ${o.dia} foi feito e conferido.`, { tipo: 'repasse_pago', repasseId });
    return { success: true, estado: decisao === 'confirmar' ? 'pago' : 'falha' };
  });

  const lerComprovanteRepasse = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const repasseId = exigirIdRepasse(data.repasseId);
    const o = await lerObrigacao(null, repasseId);
    const torre = isAdminAuth(context.auth);
    if (!torre && o.profissionalUid !== uid) throw new HttpsError('permission-denied', 'Só a Torre e o profissional veem o comprovante.');
    const tentativas = o.tentativas || [];
    const numero = Number.isInteger(data.tentativa) ? data.tentativa : tentativas.length;
    const t = tentativas.find(x => x.numero === numero);
    if (!t) throw new HttpsError('not-found', 'Comprovante não encontrado.');
    if (!torre && !(t.conferencia && t.conferencia.decisao === 'confirmar')) throw new HttpsError('failed-precondition', 'O comprovante aparece depois da conferência.');
    const [buffer] = await bucket().file(t.comprovante).download();
    const ext = t.comprovante.split('.').pop();
    const contentType = ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg';
    return { success: true, contentType, conteudoBase64: buffer.toString('base64') };
  });

  // ---------------------------------------------------------
  // Listas
  // ---------------------------------------------------------
  const listarRepasses = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const torre = isAdminAuth(context.auth);
    const agora = Date.now();
    const limite = Number.isInteger(data.limite) ? Math.min(Math.max(data.limite, 1), LIMITE_MAXIMO) : LIMITE_PADRAO;
    const cursor = data.cursor === undefined || data.cursor === null ? null : exigirIdRepasse(data.cursor);
    let consulta = repasses();
    let papel;
    if (data.organizacaoId !== undefined && data.organizacaoId !== null) {
      const organizacaoId = exigirId(data.organizacaoId, 'organizacaoId');
      if (!torre && !(await papelNaEmpresa(organizacaoId, uid, 'operacoes.publicar')) && !(await papelNaEmpresa(organizacaoId, uid, 'financeiro.ver'))) {
        throw new HttpsError('permission-denied', 'Seu papel nesta empresa não permite ver os pagamentos.');
      }
      consulta = consulta.where('organizacaoId', '==', organizacaoId);
      papel = 'empresa';
    } else if (data.todos === true) {
      if (!torre) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
      papel = 'torre';
    } else {
      consulta = consulta.where('profissionalUid', '==', uid);
      papel = 'profissional';
    }
    if (data.vagaId !== undefined && data.vagaId !== null) consulta = consulta.where('vagaId', '==', exigirId(data.vagaId, 'vagaId'));
    consulta = consulta.orderBy(FieldPath.documentId());
    if (cursor) consulta = consulta.startAfter(cursor);
    const snap = await consulta.limit(limite + 1).get();
    const docs = snap.docs.slice(0, limite);
    // Pagamento da empresa: uma leitura por contratação.
    const ids = [...new Set(docs.map(d => d.data().candidaturaId))];
    const cands = await Promise.all(ids.map(id => db.collection('candidaturas').doc(id).get()));
    const confirmado = new Map(cands.map(c => [c.id, rep.pagamentoConfirmadoDe(c.exists ? c.data() : null)]));
    const itens = docs.map(d => {
      const o = d.data();
      const efetivo = rep.estadoEfetivo(o, { pagamentoConfirmado: confirmado.get(o.candidaturaId), agoraMs: agora });
      if (papel === 'torre') return { ...rep.paraTorre(o, efetivo, agora), pagamentoEmpresa: confirmado.get(o.candidaturaId) ? 'confirmado' : 'pendente' };
      if (papel === 'empresa') return rep.paraEmpresa(o, efetivo);
      return rep.paraProfissional(o, efetivo);
    });
    const filtro = typeof data.estado === 'string' ? data.estado : null;
    const visiveis = filtro ? itens.filter(i => i.estado === filtro) : itens;
    const resumo = papel === 'torre' ? rep.resumoDaFila(itens.map(i => ({ efetivo: i.estado, valorCentavos: i.valorCentavos }))) : null;
    return { success: true, papel, itens: visiveis, resumo, proximoCursor: snap.docs.length > limite ? docs[docs.length - 1].id : null };
  });

  // ---------------------------------------------------------
  // Liberação depois de 24 h (aviso à Torre e ao profissional, uma vez)
  // ---------------------------------------------------------
  async function liberarVencidos(agora = Date.now()) {
    const snap = await repasses().where('estado', '==', 'aberta').where('liberaEmMs', '<=', agora).limit(200).get();
    let avisados = 0;
    for (const d of snap.docs) {
      const o = d.data();
      if (o.avisoFilaEmMs || o.aprovadoEmMs) continue; // aprovado pela empresa já avisou na hora
      const pago = await pagamentoConfirmado(null, o.candidaturaId);
      if (rep.estadoEfetivo(o, { pagamentoConfirmado: pago, agoraMs: agora }) !== 'pronto_para_repasse') continue;
      const marcou = await db.runTransaction(async t => {
        const atual = await t.get(d.ref);
        if (!atual.exists || atual.data().avisoFilaEmMs) return false;
        t.update(d.ref, { avisoFilaEmMs: agora, historico: FieldValue.arrayUnion(historico('liberado_sem_contestacao')) });
        return true;
      });
      if (!marcou) continue;
      avisados += 1;
      await avisarTorre('Repasse na fila', `Dia ${o.dia}: ${o.profissionalNome || 'profissional'} aguarda o Pix.`, { tipo: 'repasse_na_fila', repasseId: d.id });
      await avisar(o.profissionalUid, 'Dia confirmado', rep.TEXTO_PROFISSIONAL.pronto_para_repasse, { tipo: 'repasse', repasseId: d.id });
    }
    return { avisados };
  }
  const liberarRepassesVencidos = functions.runWith(runtimeOpts).pubsub.schedule('every 15 minutes')
    .timeZone('America/Sao_Paulo').onRun(async () => { await liberarVencidos(); return null; });

  // ---------------------------------------------------------
  // Homologação: confirma o pagamento da empresa sem Mercado Pago
  // ---------------------------------------------------------
  const simularPagamentoEmpresa = onCall(async (data, context) => {
    const uid = exigirTorre(context);
    if (!ambienteDeTeste()) throw new HttpsError('failed-precondition', 'Simulação de pagamento só existe na homologação.');
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const candidaturaId = contratacoes.idCandidatura(vagaId, profissionalUid);
    const candRef = db.collection('candidaturas').doc(candidaturaId);
    const candSnap = await candRef.get();
    if (!candSnap.exists) throw new HttpsError('not-found', 'Contratação não encontrada.');
    const cand = candSnap.data();
    if (!['confirmada', 'concluida'].includes(cand.status)) throw new HttpsError('failed-precondition', 'O pagamento só vale para contrato assinado pelas duas partes.');
    if (rep.pagamentoConfirmadoDe(cand)) return { success: true, jaConfirmado: true };
    const vagaSnap = await db.collection('vagas').doc(vagaId).get();
    const valores = await valoresDoContrato(candRef, cand, vagaSnap.exists ? vagaSnap.data() : null);
    if (!valores) throw new HttpsError('failed-precondition', 'Este contrato não tem diária registrada.');
    const calc = financeiro.calcularValores({ valorDiaria: valores.valorDiaria, dias: valores.dias, pessoas: 1 }, valores.politica);
    await candRef.update({
      pagamentoEmpresa: {
        status: 'confirmado', origem: 'simulacao_homologacao', confirmadoPor: uid, confirmadoEm: FieldValue.serverTimestamp(),
        profissionalCentavos: calc.profissionaisCentavos, taxaCentavos: calc.taxaCentavos, totalCentavos: calc.totalEmpresaCentavos, taxaBp: calc.taxaBp, politicaVersao: calc.politicaVersao,
      },
    });
    await auditarTorre(null, { tipo: 'pagamento_empresa_simulado', candidaturaId, uid, totalCentavos: calc.totalEmpresaCentavos });
    const sinc = await sincronizarCandidatura(candidaturaId);
    return { success: true, totalCentavos: calc.totalEmpresaCentavos, diasCriados: sinc.criadas };
  });

  return {
    funcoes: {
      salvarDadosPagamento, lerDadosPagamento, decidirDiaRepasse, registrarRepasseManual, conferirRepasseManual,
      lerComprovanteRepasse, listarRepasses, espelharRepassesServicos, liberarRepassesVencidos, simularPagamentoEmpresa,
    },
    internos: { sincronizarCandidatura, liberarVencidos, ambienteDeTeste },
  };
};

module.exports.ambienteDeTeste = ambienteDeTeste;
