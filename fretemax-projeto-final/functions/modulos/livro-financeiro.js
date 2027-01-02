'use strict';
// =========================================================
// E5-2: livro financeiro dos dois mercados, separados.
// Desenho: docs/livro-financeiro.md. Nada cobra nem paga.
//
// Serviços (ajudante e motorista sem veículo):
//   espelharFinanceiroServicos: gatilho em candidaturas/{id}. Recalcula o
//   livro pelo estado atual (functions/lib/livro-servicos.js) e grava em
//   financeiro_servicos/{id} o resumo e só os lançamentos que ainda não
//   existem (create): nada é alterado nem apagado, e repetir não duplica.
// Fretes (transportador, agregado, frota):
//   leitura dos campos atuais do frete (functions/lib/livro-fretes.js), sem
//   gravar nada. O registro gravado de Fretes vem na E5-3.
//
// lerFinanceiro({ mercado, vagaId, uid? } | { mercado, freteId })
// listarFinanceiro({ mercado, organizacaoId?, cursor?, limite? })
//   - Serviços: profissional vê só o valor dele; membro ativo com
//     operacoes.publicar ou financeiro.ver e a Torre veem taxa e total.
//   - Fretes: quem publicou e membro ativo veem o valor pago; o motorista vê o
//     valor dele; a Torre vê tudo.
//   - Lista paginada por cursor (id do documento), sem índice composto.
//   - financeiro_servicos é fechado ao app (sem regra): só por estas funções.
// =========================================================

const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const contratoDigital = require('../lib/contrato-digital');
const livroServicos = require('../lib/livro-servicos');
const livroFretes = require('../lib/livro-fretes');
const { FieldPath } = require('firebase-admin/firestore');

const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 50;
const MERCADOS = new Set(['servicos', 'fretes']);

module.exports = function criarModuloLivroFinanceiro({ functions, db, FieldValue, runtimeOpts, isAdminAuth }) {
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
  function exigirMercado(valor) {
    if (!MERCADOS.has(valor)) throw new HttpsError('invalid-argument', 'Mercado inválido: use servicos ou fretes.');
    return valor;
  }
  /** Membro ativo com papel que vê valores; devolve true/false. */
  async function membroQueVeValores(organizacaoId, uid) {
    if (!organizacaoId) return false;
    const m = await db.collection('organizacoes').doc(organizacaoId).collection('membros').doc(uid).get();
    if (!m.exists || m.data().status !== 'ativo') return false;
    return regras.temPermissao(m.data().papel, 'operacoes.publicar') || regras.temPermissao(m.data().papel, 'financeiro.ver');
  }

  // ---------------------------------------------------------
  // Serviços: cálculo e gravação
  // ---------------------------------------------------------
  async function versoesAssinadas(candRef) {
    const snap = await candRef.collection('contrato_versoes').get();
    return snap.docs
      .map(d => d.data())
      .filter(v => (v.situacao === 'assinada' || v.situacao === 'substituida') && v.assinaturas && v.assinaturas.profissional)
      .map(v => ({
        versao: v.versao,
        valorDiaria: v.dados && v.dados.remuneracao && Number.isFinite(v.dados.remuneracao.valorDiaria) ? v.dados.remuneracao.valorDiaria : null,
        dias: v.termos && Number.isInteger(v.termos.dias) ? v.termos.dias : 0,
      }));
  }

  async function planoDe(candidaturaId, gravado) {
    const candRef = db.collection('candidaturas').doc(candidaturaId);
    const candSnap = await candRef.get();
    if (!candSnap.exists) return null;
    const cand = candSnap.data();
    if (!livroServicos.foiConfirmada(cand)) return null;
    const vagaSnap = await db.collection('vagas').doc(cand.vagaId).get();
    const vaga = vagaSnap.exists ? vagaSnap.data() : null;
    const versoes = await versoesAssinadas(candRef);
    // Contrato anterior ao contrato digital (sem versão assinada): usa a vaga.
    if (!versoes.length && vaga) {
      const termos = contratoDigital.termosEmVigor(vaga, cand);
      const diaria = vaga.remuneracao && Number.isFinite(vaga.remuneracao.valorDiaria) ? vaga.remuneracao.valorDiaria : null;
      versoes.push({ versao: 1, valorDiaria: diaria, dias: termos.dias });
    }
    return livroServicos.planoServicos({
      candidaturaId, cand, vaga, versoes,
      // E5-3a: pagamento da empresa confirmado (Pix do contrato ou simulação da homologação).
      cobranca: cand.pagamentoEmpresa && cand.pagamentoEmpresa.status === 'confirmado' ? 'recebida' : (gravado && gravado.cobranca),
      repasse: gravado && gravado.repasse,
    });
  }

  async function sincronizarServicos(candidaturaId) {
    const ref = db.collection('financeiro_servicos').doc(candidaturaId);
    const gravadoSnap = await ref.get();
    const gravado = gravadoSnap.exists ? gravadoSnap.data() : null;
    const plano = await planoDe(candidaturaId, gravado);
    if (!plano) return { gravado: false };
    if (gravado && gravado.chave === plano.resumo.chave) return { gravado: false };
    await db.runTransaction(async (t) => {
      const existentes = await Promise.all(plano.lancamentos.map(l => t.get(ref.collection('lancamentos').doc(l.id))));
      t.set(ref, { ...plano.resumo, atualizadoEm: FieldValue.serverTimestamp(), ...(gravado ? {} : { criadoEm: FieldValue.serverTimestamp() }) }, { merge: true });
      plano.lancamentos.forEach((l, i) => {
        if (!existentes[i].exists) t.create(ref.collection('lancamentos').doc(l.id), { ...l, criadoEm: FieldValue.serverTimestamp() });
      });
    });
    return { gravado: true };
  }

  const espelharFinanceiroServicos = functions.runWith(runtimeOpts).firestore
    .document('candidaturas/{candidaturaId}')
    .onWrite(async (_change, context) => {
      await sincronizarServicos(context.params.candidaturaId);
      return null;
    });

  const dataIso = v => (v && typeof v.toDate === 'function' ? v.toDate().toISOString() : null);

  async function livroServicosLido(candidaturaId) {
    const ref = db.collection('financeiro_servicos').doc(candidaturaId);
    const snap = await ref.get();
    if (snap.exists) {
      const lanc = await ref.collection('lancamentos').get();
      const lancamentos = lanc.docs.map(d => ({ ...d.data(), criadoEm: dataIso(d.data().criadoEm) }))
        .sort((a, b) => (a.criadoEm || '').localeCompare(b.criadoEm || '') || a.id.localeCompare(b.id));
      const { atualizadoEm, criadoEm, ...resumo } = snap.data();
      return { gravado: true, resumo, lancamentos };
    }
    // Ainda não gravado (gatilho não rodou, ou contrato antigo): mostra o cálculo.
    const plano = await planoDe(candidaturaId, null);
    return plano ? { gravado: false, ...plano } : null;
  }

  // ---------------------------------------------------------
  // Leitura de um registro
  // ---------------------------------------------------------
  const lerFinanceiro = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const mercado = exigirMercado(data.mercado);

    if (mercado === 'servicos') {
      const vagaId = exigirId(data.vagaId, 'vagaId');
      const profissionalUid = data.uid === undefined || data.uid === null ? uid : exigirId(data.uid, 'uid');
      const candidaturaId = contratacoes.idCandidatura(vagaId, profissionalUid);
      const candSnap = await db.collection('candidaturas').doc(candidaturaId).get();
      if (!candSnap.exists) throw new HttpsError('not-found', 'Contratação não encontrada.');
      let papel = 'profissional';
      if (uid !== profissionalUid) {
        if (isAdminAuth(context.auth)) papel = 'torre';
        else if (await membroQueVeValores(candSnap.data().organizacaoId, uid)) papel = 'empresa';
        else throw new HttpsError('permission-denied', 'Você não tem acesso aos valores desta contratação.');
      }
      const livro = await livroServicosLido(candidaturaId);
      if (!livro) return { success: true, mercado, papel, disponivel: false, motivo: 'O registro financeiro começa quando o contrato é assinado pelas duas partes.' };
      const visao = papel === 'profissional' ? livroServicos.paraProfissional(livro.resumo, livro.lancamentos) : livroServicos.paraEmpresa(livro.resumo, livro.lancamentos);
      return { success: true, mercado, papel, disponivel: true, gravado: livro.gravado, ...visao };
    }

    const freteId = exigirId(data.freteId, 'freteId');
    const freteSnap = await db.collection('fretes').doc(freteId).get();
    if (!freteSnap.exists) throw new HttpsError('not-found', 'Frete não encontrado.');
    const frete = freteSnap.data();
    let papel;
    if (isAdminAuth(context.auth)) papel = 'torre';
    else if (frete.clienteId === uid || await membroQueVeValores(frete.organizacaoId, uid)) papel = 'empresa';
    else if (frete.motoristaId === uid) papel = 'motorista';
    else throw new HttpsError('permission-denied', 'Você não tem acesso aos valores deste frete.');
    const projecao = livroFretes.projecaoFrete(freteId, frete);
    const visao = papel === 'torre' ? projecao : papel === 'empresa' ? livroFretes.paraEmpresa(projecao) : livroFretes.paraMotorista(projecao);
    return { success: true, mercado, papel, disponivel: true, gravado: false, ...visao };
  });

  // ---------------------------------------------------------
  // Lista paginada (empresa e Torre)
  // ---------------------------------------------------------
  const listarFinanceiro = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const mercado = exigirMercado(data.mercado);
    const torre = isAdminAuth(context.auth);
    const organizacaoId = data.organizacaoId === undefined || data.organizacaoId === null ? null : exigirId(data.organizacaoId, 'organizacaoId');
    if (!organizacaoId && !torre) throw new HttpsError('invalid-argument', 'Informe a empresa.');
    if (organizacaoId && !torre && !(await membroQueVeValores(organizacaoId, uid))) {
      throw new HttpsError('permission-denied', 'Seu papel nesta empresa não permite ver valores.');
    }
    const limite = Number.isInteger(data.limite) ? Math.min(Math.max(data.limite, 1), LIMITE_MAXIMO) : LIMITE_PADRAO;
    const cursor = data.cursor === undefined || data.cursor === null ? null : exigirId(data.cursor, 'cursor');

    let consulta = db.collection(mercado === 'servicos' ? 'financeiro_servicos' : 'fretes');
    if (organizacaoId) consulta = consulta.where('organizacaoId', '==', organizacaoId);
    consulta = consulta.orderBy(FieldPath.documentId());
    if (cursor) consulta = consulta.startAfter(cursor);
    const snap = await consulta.limit(limite + 1).get();
    const docs = snap.docs.slice(0, limite);

    const itens = docs.map((d) => {
      if (mercado === 'servicos') {
        const { atualizadoEm, criadoEm, chave, ...resumo } = d.data();
        return { ...resumo, atualizadoEm: dataIso(atualizadoEm) };
      }
      const projecao = livroFretes.projecaoFrete(d.id, d.data());
      return torre ? projecao.resumo : livroFretes.paraEmpresa(projecao).resumo;
    });
    const proximo = snap.docs.length > limite ? docs[docs.length - 1].id : null;
    return { success: true, mercado, itens, proximoCursor: proximo };
  });

  return { espelharFinanceiroServicos, lerFinanceiro, listarFinanceiro };
};
