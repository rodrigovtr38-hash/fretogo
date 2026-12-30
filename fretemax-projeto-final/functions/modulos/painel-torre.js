'use strict';
// Fase ADMIN-2: painel da Torre calculado pelo servidor.
//
// painelTorre({ periodo, atualizar? }) — só a Torre. Cada número é uma consulta
// de agregação do Firestore (contagem ou soma): o servidor não baixa documentos.
// Cada indicador é independente: se um falhar (por exemplo, índice composto
// ainda não criado em produção), ele aparece como indisponível e os outros
// continuam. O resultado fica guardado 5 minutos em painel_torre_cache/{periodo}
// (fechado ao app) para não repetir as consultas a cada clique.
//
// ADMIN-2b: resumos diários. "Desde o início" deixa de contar a coleção inteira
// a cada atualização: os dias que saíram da janela ao vivo (JANELA_DIAS) vêm de
// torre_resumos/{dia}, somados em torre_resumos_controle/estado.acumulado, e a
// janela recente continua ao vivo. Hoje, Este mês e Últimos 30 dias não mudam.
//  - resumirTorreDiario (00:20 de São Paulo): resume os dias que saíram da
//    janela (até MAX_DIAS_RECONSTRUCAO por vez, para o histórico antigo) e, uma
//    vez por semana, confere resumos × contagem completa ao vivo.
//  - resumosTorre({ acao }) — só a Torre: 'estado', 'avancar', 'conferir' e
//    'reconstruir' ({ de, ate }), para corrigir dias depois de mudanças tardias.
// Sem resumo completo, "Desde o início" volta a ser contado ao vivo (ADMIN-2).
//
// Só leitura dos dados de negócio: nada aqui altera fretes, contratos ou
// valores. Regras dos nomes, do período e dos dias: functions/lib/painel-torre.js.

const { AggregateField, Timestamp } = require('firebase-admin/firestore');
const painel = require('../lib/painel-torre');

const VALIDADE_CACHE_MS = 5 * 60 * 1000;
const CONFERENCIA_A_CADA_MS = 7 * 24 * 60 * 60 * 1000;
const DIAS_EM_PARALELO = 4;
// Resumir e conferir pode levar minutos com histórico grande (o painel usa 30 s).
const OPCOES_RESUMO = { timeoutSeconds: 540, memory: '256MB', maxInstances: 1 };
const EPOCA = Timestamp.fromMillis(0);

module.exports = function criarModuloPainelTorre({ functions, db, FieldValue, runtimeOpts, isAdminAuth }) {
  const onCall = (fn) => functions.runWith(runtimeOpts).https.onCall(fn);
  const controleRef = db.collection('torre_resumos_controle').doc('estado');

  const contar = async (q) => (await q.count().get()).data().count;
  const somar = async (q, campo) => (await q.aggregate({ s: AggregateField.sum(campo) }).get()).data().s || 0;
  /** Total da consulta menos o dos fretes de teste (isQA == true). */
  const semTeste = async (medir, base) => {
    const [total, teste] = await Promise.all([medir(base), medir(base.where('isQA', '==', true))]);
    return total - teste;
  };

  /**
   * Consultas de cada número. filtro: { desde, ate, comData }.
   * desde/ate: Date ou null ([desde, ate)). comData: sem desde, conta só quem
   * tem data de criação (para separar os registros antigos sem data).
   */
  function consultas({ desde = null, ate = null, comData = false } = {}) {
    const porData = (q, campo) => {
      let r = q;
      if (desde) r = r.where(campo, '>=', Timestamp.fromDate(desde));
      else if (comData) r = r.where(campo, '>=', EPOCA);
      if (ate) r = r.where(campo, '<', Timestamp.fromDate(ate));
      return r;
    };
    const fretes = () => porData(db.collection('fretes'), 'createdAt');
    const servicos = () => porData(db.collection('financeiro_servicos'), 'criadoEm');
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

  /** Roda as consultas pedidas (ids) e separa o que deu certo do que falhou. */
  async function medir(filtro, ids) {
    const todas = consultas(filtro);
    const lista = ids.map(id => [id, todas[id]]);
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
    return { brutos, falhas };
  }

  const TODOS = Object.keys(consultas());
  const FORA_DO_RESUMO = TODOS.filter(id => !painel.IDS_DO_RESUMO.includes(id));

  /** Tudo ao vivo, como na ADMIN-2. */
  async function calcularAoVivo(periodo) {
    const desde = painel.inicioDoPeriodo(periodo);
    const { brutos, falhas } = await medir({ desde }, TODOS);
    return { ...painel.montarPainel(periodo, brutos, falhas), desde: desde ? desde.toISOString() : null, fonte: 'ao_vivo' };
  }

  /** "Desde o início" = acumulado dos resumos + sem data + janela ao vivo. */
  async function calcularComResumos(controle) {
    const desdeAoVivo = painel.limitesDoDia(painel.somarDias(controle.completoAte, 1))[0];
    const [fora, janela] = await Promise.all([
      medir({}, FORA_DO_RESUMO),
      medir({ desde: desdeAoVivo }, painel.IDS_DO_RESUMO),
    ]);
    const brutos = { ...fora.brutos, ...painel.somarBrutos([controle.acumulado, controle.semData, janela.brutos]) };
    for (const id of janela.falhas) delete brutos[id];
    return {
      ...painel.montarPainel('tudo', brutos, [...fora.falhas, ...janela.falhas]),
      desde: null,
      fonte: 'resumos',
      resumosAte: controle.completoAte,
      aoVivoDesde: desdeAoVivo.toISOString(),
    };
  }

  const resumoDaConferencia = (c) => (c ? {
    em: c.em && c.em.toDate ? c.em.toDate().toISOString() : c.em || null,
    divergencias: Array.isArray(c.divergencias) ? c.divergencias.length : null,
    falhou: c.falhou === true,
  } : null);

  async function calcular(periodo) {
    if (periodo !== 'tudo') return calcularAoVivo(periodo);
    const snap = await controleRef.get();
    const controle = snap.exists ? snap.data() : null;
    if (!painel.resumosCobrem(controle)) return calcularAoVivo('tudo');
    return { ...(await calcularComResumos(controle)), conferencia: resumoDaConferencia(controle.conferencia) };
  }

  // ---------------------------------------------------------
  // Resumos diários
  // ---------------------------------------------------------

  /** Calcula e grava o resumo de um dia. Mesmo dia = mesmo documento (sem duplicar). */
  async function resumirDia(dia, origem) {
    const [desde, ate] = painel.limitesDoDia(dia);
    const { brutos, falhas } = await medir({ desde, ate }, painel.IDS_DO_RESUMO);
    await db.collection('torre_resumos').doc(dia).set({
      dia, brutos, falhas, completo: falhas.length === 0, versao: painel.VERSAO_RESUMO, origem,
      calculadoEm: FieldValue.serverTimestamp(),
    });
    return { dia, brutos, ok: falhas.length === 0, falhas };
  }

  /** Resume vários dias, poucos de cada vez; para no primeiro que falhar. */
  async function resumirDias(dias, origem) {
    const feitos = [];
    for (let i = 0; i < dias.length; i += DIAS_EM_PARALELO) {
      const parte = await Promise.all(dias.slice(i, i + DIAS_EM_PARALELO).map(d => resumirDia(d, origem)));
      for (const r of parte) {
        if (!r.ok) return { feitos, falha: r };
        feitos.push(r);
      }
    }
    return { feitos, falha: null };
  }

  /** Dia (São Paulo) do registro mais antigo com data, entre fretes e Serviços. */
  async function primeiroDiaComRegistro() {
    const [f, s] = await Promise.all([
      db.collection('fretes').where('createdAt', '>=', EPOCA).orderBy('createdAt').limit(1).get(),
      db.collection('financeiro_servicos').where('criadoEm', '>=', EPOCA).orderBy('criadoEm').limit(1).get(),
    ]);
    const datas = [f.docs[0] && f.docs[0].get('createdAt'), s.docs[0] && s.docs[0].get('criadoEm')]
      .filter(Boolean).map(t => t.toDate());
    if (!datas.length) return null;
    return painel.diaSP(new Date(Math.min(...datas.map(d => d.getTime()))));
  }

  /** Soma todos os resumos até `ate` (relido do zero: usado depois de reconstruir). */
  async function acumuladoAte(ate) {
    if (!ate) return painel.somarBrutos([]);
    const snap = await db.collection('torre_resumos').where('dia', '<=', ate).get();
    return painel.somarBrutos(snap.docs.map(d => d.data().brutos));
  }

  /** Registros antigos sem data de criação: todos − os com data. */
  async function calcularSemData() {
    const [todos, comData] = await Promise.all([
      medir({}, painel.IDS_DO_RESUMO),
      medir({ comData: true }, painel.IDS_DO_RESUMO),
    ]);
    const falhas = [...new Set([...todos.falhas, ...comData.falhas])];
    if (falhas.length) return { ok: false, falhas };
    return { ok: true, semData: painel.subtrairBrutos(todos.brutos, comData.brutos) };
  }

  async function limparCache() {
    await db.collection('painel_torre_cache').doc('tudo').delete();
  }

  /**
   * Avança os resumos: dos dias depois de completoAte até o último que saiu da
   * janela ao vivo (no máximo `limite` dias por vez, para o histórico antigo).
   */
  async function avancar({ limite = painel.MAX_DIAS_RECONSTRUCAO, agora = new Date() } = {}) {
    const inicioMs = Date.now();
    const snap = await controleRef.get();
    const atual = snap.exists ? snap.data() : {};
    const primeiro = await primeiroDiaComRegistro();
    const ultimo = painel.ultimoDiaResumido(agora);
    // Apareceu registro mais antigo do que o conhecido (importação): recomeça.
    const recomecar = !!(atual.primeiroDia && primeiro && primeiro < atual.primeiroDia);
    let completoAte = recomecar ? null : (atual.completoAte || null);
    let acumulado = recomecar || !atual.acumulado ? painel.somarBrutos([]) : atual.acumulado;

    const inicio = completoAte ? painel.somarDias(completoAte, 1) : primeiro;
    let feitos = [];
    let falha = null;
    if (!inicio || inicio > ultimo) {
      // Nada antigo para resumir: a janela ao vivo cobre tudo.
      if (!completoAte || completoAte < ultimo) completoAte = !inicio ? ultimo : painel.somarDias(inicio, -1);
    } else {
      const dias = painel.diasEntre(inicio, ultimo).slice(0, limite);
      ({ feitos, falha } = await resumirDias(dias, 'agendada'));
      if (feitos.length) {
        completoAte = feitos[feitos.length - 1].dia;
        acumulado = painel.somarBrutos([acumulado, ...feitos.map(f => f.brutos)]);
      }
    }
    if (!completoAte && primeiro) completoAte = painel.somarDias(primeiro, -1);

    const dados = { primeiroDia: primeiro, completoAte, acumulado, atualizadoEm: FieldValue.serverTimestamp() };
    if (!atual.semData) {
      const sd = await calcularSemData();
      if (sd.ok) dados.semData = sd.semData;
    }
    await controleRef.set(dados, { merge: true });
    await limparCache();
    const pendentes = completoAte && completoAte < ultimo ? painel.diasEntre(painel.somarDias(completoAte, 1), ultimo).length : 0;
    return {
      resumidos: feitos.length, completoAte, primeiroDia: primeiro, pendentes, recomecou: recomecar,
      falha: falha ? { dia: falha.dia, indicadores: falha.falhas } : null, ms: Date.now() - inicioMs,
    };
  }

  /** Recalcula dias já resumidos (mudança tardia, correção). */
  async function reconstruir(de, ate, uid) {
    const inicioMs = Date.now();
    const snap = await controleRef.get();
    const atual = snap.exists ? snap.data() : null;
    if (!atual || !atual.completoAte) throw new functions.https.HttpsError('failed-precondition', 'Ainda não há resumos: use "avançar" primeiro.');
    if (!painel.diaValido(de) || !painel.diaValido(ate) || de > ate) throw new functions.https.HttpsError('invalid-argument', 'Informe os dias de início e fim (AAAA-MM-DD).');
    if (ate > atual.completoAte) throw new functions.https.HttpsError('invalid-argument', `Os dias depois de ${atual.completoAte} são contados ao vivo e não têm resumo.`);
    const dias = painel.diasEntre(de, ate);
    if (dias.length > painel.MAX_DIAS_RECONSTRUCAO) throw new functions.https.HttpsError('invalid-argument', `No máximo ${painel.MAX_DIAS_RECONSTRUCAO} dias por vez.`);

    const { feitos, falha } = await resumirDias(dias, 'reconstrucao');
    // Um dia que falhou fica sem resumo válido: os seguintes voltam a ser
    // contados ao vivo até a próxima vez que a tarefa avançar.
    const completoAte = falha ? painel.somarDias(falha.dia, -1) : atual.completoAte;
    const [acumulado, sd] = await Promise.all([acumuladoAte(completoAte), calcularSemData()]);
    await controleRef.set({
      completoAte, acumulado, ...(sd.ok ? { semData: sd.semData } : {}), atualizadoEm: FieldValue.serverTimestamp(),
    }, { merge: true });
    await limparCache();
    await db.collection('auditoria_torre').add({
      acao: 'reconstruir_resumos', por: uid, em: FieldValue.serverTimestamp(), de, ate,
      reconstruidos: feitos.length, falha: falha ? falha.dia : null,
    });
    return { reconstruidos: feitos.length, completoAte, falha: falha ? { dia: falha.dia, indicadores: falha.falhas } : null, ms: Date.now() - inicioMs };
  }

  /** Confere: resumos + janela × contagem completa ao vivo, e regrava "sem data". */
  async function conferir() {
    const inicioMs = Date.now();
    const sd = await calcularSemData();
    if (sd.ok) await controleRef.set({ semData: sd.semData }, { merge: true });
    const snap = await controleRef.get();
    const controle = snap.exists ? snap.data() : null;
    if (!painel.resumosCobrem(controle)) {
      return { conferido: false, motivo: 'sem_resumos', ms: Date.now() - inicioMs };
    }
    const t0 = Date.now();
    const comResumos = await calcularComResumos(controle);
    const msResumos = Date.now() - t0;
    const t1 = Date.now();
    const aoVivo = await calcularAoVivo('tudo');
    const msAoVivo = Date.now() - t1;
    const divergentes = painel.divergencias(comResumos, aoVivo);
    const falhou = !sd.ok || aoVivo.indicadores.some(i => !i.disponivel);
    await controleRef.set({
      conferencia: { em: FieldValue.serverTimestamp(), divergencias: divergentes, falhou, msResumos, msAoVivo },
    }, { merge: true });
    return { conferido: true, divergencias: divergentes, falhou, msResumos, msAoVivo, ms: Date.now() - inicioMs };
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

  const resumosTorre = functions.runWith(OPCOES_RESUMO).https.onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Entre na conta para continuar.');
    if (!isAdminAuth(context.auth)) throw new functions.https.HttpsError('permission-denied', 'Só a Torre de Controle gerencia os resumos.');
    const acao = data && data.acao;
    if (acao === 'estado') {
      const snap = await controleRef.get();
      const c = snap.exists ? snap.data() : null;
      return {
        primeiroDia: c ? c.primeiroDia || null : null,
        completoAte: c ? c.completoAte || null : null,
        emUso: painel.resumosCobrem(c),
        janelaDias: painel.JANELA_DIAS,
        ultimoDiaResumido: painel.ultimoDiaResumido(),
        conferencia: c ? resumoDaConferencia(c.conferencia) : null,
      };
    }
    if (acao === 'avancar') return avancar();
    if (acao === 'conferir') return conferir();
    if (acao === 'reconstruir') return reconstruir(data.de, data.ate, context.auth.uid);
    throw new functions.https.HttpsError('invalid-argument', 'Ação desconhecida.');
  });

  const resumirTorreDiario = functions.runWith(OPCOES_RESUMO).pubsub.schedule('20 0 * * *').timeZone(painel.FUSO)
    .onRun(async () => {
      const resultado = await avancar();
      const snap = await controleRef.get();
      const ultima = snap.exists && snap.data().conferencia && snap.data().conferencia.em;
      let conferencia = null;
      if (!ultima || !ultima.toMillis || Date.now() - ultima.toMillis() > CONFERENCIA_A_CADA_MS) {
        conferencia = await conferir().catch(e => ({ conferido: false, erro: String(e && e.message) }));
      }
      console.log('[RESUMOS_TORRE]', JSON.stringify({ ...resultado, conferencia }));
      return null;
    });

  return { painelTorre, resumosTorre, resumirTorreDiario, _interno: { avancar, conferir, reconstruir } };
};
