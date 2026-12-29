'use strict';
// Fase ADMIN-2: painel da Torre calculado pelo servidor.
//
// painelTorre({ periodo, atualizar? }) — só a Torre. Cada número é uma consulta
// de agregação do Firestore (contagem ou soma) sobre a coleção inteira: o
// servidor não baixa documentos e o resultado vale com milhões de registros.
// Cada indicador é independente: se um falhar (por exemplo, índice composto
// ainda não criado em produção), ele aparece como indisponível e os outros
// continuam. O resultado fica guardado 5 minutos em painel_torre_cache/{periodo}
// (fechado ao app) para não repetir as consultas a cada clique.
//
// Só leitura: nada aqui altera fretes, contratos ou valores. Regras dos nomes e
// do período: functions/lib/painel-torre.js.

const { AggregateField, Timestamp } = require('firebase-admin/firestore');
const painel = require('../lib/painel-torre');

const VALIDADE_CACHE_MS = 5 * 60 * 1000;

module.exports = function criarModuloPainelTorre({ functions, db, FieldValue, runtimeOpts, isAdminAuth }) {
  const onCall = (fn) => functions.runWith(runtimeOpts).https.onCall(fn);

  const contar = async (q) => (await q.count().get()).data().count;
  const somar = async (q, campo) => (await q.aggregate({ s: AggregateField.sum(campo) }).get()).data().s || 0;
  /** Total da consulta menos o dos fretes de teste (isQA == true). */
  const semTeste = async (medir, base) => {
    const [total, teste] = await Promise.all([medir(base), medir(base.where('isQA', '==', true))]);
    return total - teste;
  };

  /** Consultas de cada número. desde: Date ou null. */
  function consultas(desde) {
    const fretes = () => {
      const q = db.collection('fretes');
      return desde ? q.where('createdAt', '>=', Timestamp.fromDate(desde)) : q;
    };
    const servicos = () => {
      const q = db.collection('financeiro_servicos');
      return desde ? q.where('criadoEm', '>=', Timestamp.fromDate(desde)) : q;
    };
    return {
      motoristas_pendentes: () => contar(db.collection('motoristas_cadastros').where('status', '==', 'pendente')),
      motoristas_aprovados: () => contar(db.collection('motoristas_cadastros').where('status', '==', 'aprovado')),
      verificacoes_pendentes: () => contar(db.collection('verificacoes').where('status', '==', 'pendente')),
      exclusoes_pendentes: () => contar(db.collection('solicitacoes_exclusao').where('status', '==', 'pendente')),
      empresas: () => contar(db.collection('organizacoes')),
      ajudantes: () => contar(db.collection('prestadores')),
      motoristas_sem_veiculo: () => contar(db.collection('motoristas_sem_veiculo')),
      vagas_ajudante_abertas: () => contar(db.collection('vagas').where('status', '==', 'aberta').where('atividadeExigida', '==', 'prestador')),
      vagas_motorista_abertas: () => contar(db.collection('vagas').where('status', '==', 'aberta').where('atividadeExigida', '==', 'motoristaSemVeiculo')),

      servicos_contratos: () => contar(servicos()),
      servicos_volume: () => somar(servicos(), 'devido.totalCentavos'),
      servicos_profissionais: () => somar(servicos(), 'devido.profissionalCentavos'),
      servicos_taxa_proposta: () => somar(servicos(), 'devido.taxaCentavos'),
      servicos_em_andamento: () => contar(servicos().where('status', '==', 'confirmada')),
      servicos_concluidos: () => contar(servicos().where('status', '==', 'concluida')),
      servicos_cancelados: () => contar(servicos().where('status', 'in', ['cancelada', 'desistiu'])),
      servicos_pend_dias: () => contar(servicos().where('pendencias', 'array-contains', 'dias_divergentes')),
      servicos_pend_fiscal: () => contar(servicos().where('pendencias', 'array-contains', 'documento_fiscal')),
      servicos_pend_cancelado: () => contar(servicos().where('pendencias', 'array-contains', 'cancelado_apos_confirmar')),

      // Fretes: o painel antigo tirava os fretes de teste das contas. Aqui cada
      // número é o total menos o total dos marcados como teste (isQA), porque o
      // Firestore não filtra "isQA diferente de true" incluindo quem não tem o campo.
      fretes_publicados: () => semTeste(q => contar(q), fretes()),
      fretes_aguardando_pagamento: () => semTeste(q => contar(q.where('status', '==', 'aguardando_pagamento')), fretes()),
      fretes_pagos: () => semTeste(q => contar(q.where('pagamentoStatus', '==', 'aprovado')), fretes()),
      fretes_recebido: () => semTeste(q => somar(q.where('pagamentoStatus', '==', 'aprovado'), 'valorTotal'), fretes()),
      fretes_comissao: () => semTeste(q => somar(q.where('pagamentoStatus', '==', 'aprovado'), 'valorComissao'), fretes()),
      fretes_entregues: () => semTeste(q => contar(q.where('status', '==', 'entregue')), fretes()),
      _fretes_motorista_entregues: () => semTeste(q => somar(q.where('status', '==', 'entregue'), 'valorMotorista'), fretes()),
      fretes_repassado: () => semTeste(q => somar(q.where('repasseEfetuado', '==', true), 'valorMotorista'), fretes()),
      fretes_reembolsados: () => semTeste(q => somar(q.where('reembolsado', '==', true), 'valorTotal'), fretes()),
      fretes_em_revisao: () => semTeste(q => contar(q.where('statusReembolso', '==', 'manual_review')), fretes()),
      fretes_cancelados: () => semTeste(q => contar(q.where('status', '==', 'cancelado')), fretes()),
      fretes_teste: () => contar(fretes().where('isQA', '==', true)),
    };
  }

  async function calcular(periodo) {
    const desde = painel.inicioDoPeriodo(periodo);
    const lista = Object.entries(consultas(desde));
    const resultados = await Promise.allSettled(lista.map(([, fn]) => fn()));
    const brutos = {};
    const falhas = [];
    resultados.forEach((r, i) => {
      const id = lista[i][0];
      if (r.status === 'fulfilled') brutos[id] = r.value;
      else {
        falhas.push(id);
        // A mensagem do Firestore traz o link para criar o índice que falta.
        console.warn(`[painelTorre] indicador ${id} indisponível:`, r.reason && r.reason.message);
      }
    });
    return { ...painel.montarPainel(periodo, brutos, falhas), desde: desde ? desde.toISOString() : null };
  }

  const painelTorre = onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Entre na conta para continuar.');
    if (!isAdminAuth(context.auth)) throw new functions.https.HttpsError('permission-denied', 'Só a Torre de Controle vê o painel.');
    const periodo = (data && data.periodo) || 'mes_atual';
    if (!Object.prototype.hasOwnProperty.call(painel.PERIODOS, periodo)) {
      throw new functions.https.HttpsError('invalid-argument', 'Período desconhecido.');
    }
    const ref = db.collection('painel_torre_cache').doc(periodo);
    if (!(data && data.atualizar === true)) {
      const cache = await ref.get();
      const calculadoEm = cache.exists && cache.data().calculadoEm;
      if (calculadoEm && Date.now() - calculadoEm.toMillis() < VALIDADE_CACHE_MS) {
        const { calculadoEm: c, ...resto } = cache.data();
        return { ...resto, calculadoEm: c.toDate().toISOString(), doCache: true };
      }
    }
    const resultado = await calcular(periodo);
    const agora = Timestamp.now();
    await ref.set({ ...resultado, calculadoEm: agora });
    return { ...resultado, calculadoEm: agora.toDate().toISOString(), doCache: false };
  });

  return { painelTorre };
};
