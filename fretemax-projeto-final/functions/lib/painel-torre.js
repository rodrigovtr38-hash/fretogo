'use strict';
// Fase ADMIN-2: números do painel da Torre, calculados pelo servidor.
//
// Antes, o painel somava no navegador os últimos 500 fretes: com mais de 500,
// os números ficavam errados. Agora cada número é uma contagem ou soma feita
// pelo próprio Firestore sobre a coleção inteira (consulta de agregação), sem
// baixar os documentos.
//
// Regras de nome (E5-0, seção 8): volume contratado nunca é "faturamento"; a
// taxa de Serviços é proposta e não cobrada; Fretes e Serviços nunca se somam.
// Este arquivo é puro (sem Firebase). Cópia dos textos em
// src/lib/painelTorre.ts, comparada em tests/unit/painel-torre-app.test.tsx.

const FUSO = 'America/Sao_Paulo';

const PERIODOS = Object.freeze({
  hoje: 'Hoje',
  mes_atual: 'Este mês',
  '30_dias': 'Últimos 30 dias',
  tudo: 'Desde o início',
});

const GRUPOS = Object.freeze({
  cadastros: 'Cadastros e filas',
  servicos: 'Serviços (ajudante e motorista sem veículo)',
  fretes: 'Fretes (transportadores e frotas)',
});

// tipo: 'contagem' (número inteiro) ou 'centavos' (valor em centavos).
// periodo: true quando o número respeita o período escolhido; os de cadastro
// mostram a situação de agora (fila aberta não tem período).
const INDICADORES = Object.freeze([
  { id: 'motoristas_pendentes', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Transportadores aguardando análise', explicacao: 'Cadastros de motorista com veículo com situação pendente.' },
  { id: 'motoristas_aprovados', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Transportadores aprovados', explicacao: 'Cadastros de motorista com veículo aprovados pela Torre.' },
  { id: 'verificacoes_pendentes', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Documentos na fila', explicacao: 'Ajudantes, motoristas sem veículo, empresas e veículos aguardando a Torre.' },
  { id: 'exclusoes_pendentes', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Pedidos de exclusão de conta', explicacao: 'Pedidos (LGPD) aguardando decisão.' },
  { id: 'empresas', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Empresas cadastradas', explicacao: 'Organizações criadas na plataforma.' },
  { id: 'ajudantes', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Perfis de ajudante', explicacao: 'Perfis de prestador (ajudante) criados.' },
  { id: 'motoristas_sem_veiculo', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Motoristas sem veículo', explicacao: 'Cadastros de motorista sem veículo criados.' },
  { id: 'vagas_ajudante_abertas', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Vagas de ajudante abertas', explicacao: 'Publicadas e recebendo candidaturas agora.' },
  { id: 'vagas_motorista_abertas', grupo: 'cadastros', tipo: 'contagem', periodo: false, rotulo: 'Vagas de motorista abertas', explicacao: 'Vagas de motorista sem veículo recebendo candidaturas agora.' },

  { id: 'servicos_contratos', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Contratos assinados', explicacao: 'Contratos assinados pelas duas partes e registrados no livro financeiro.' },
  { id: 'servicos_volume', grupo: 'servicos', tipo: 'centavos', periodo: true, rotulo: 'Volume contratado', explicacao: 'Diárias combinadas mais a taxa proposta. Não é faturamento: nada é cobrado nesta fase.' },
  { id: 'servicos_profissionais', grupo: 'servicos', tipo: 'centavos', periodo: true, rotulo: 'Valor dos profissionais', explicacao: 'Soma das diárias combinadas com os profissionais.' },
  { id: 'servicos_taxa_proposta', grupo: 'servicos', tipo: 'centavos', periodo: true, rotulo: 'Taxa FRETOGO (proposta, não cobrada)', explicacao: 'Quanto a taxa proposta daria. Não é receita: a cobrança está desligada.' },
  { id: 'servicos_em_andamento', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Em andamento', explicacao: 'Contratos confirmados ainda não concluídos.' },
  { id: 'servicos_concluidos', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Concluídos', explicacao: 'Contratos concluídos pela empresa.' },
  { id: 'servicos_cancelados', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Cancelados depois de assinados', explicacao: 'Cancelamento ou desistência depois da assinatura.' },
  { id: 'servicos_pend_dias', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Pendência: dias divergentes', explicacao: 'Concluídos com menos dias comprovados do que o contrato. A Torre decide o valor (E5-4).' },
  { id: 'servicos_pend_fiscal', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Pendência: documento fiscal', explicacao: 'Concluídos sem documento fiscal conferido.' },
  { id: 'servicos_pend_cancelado', grupo: 'servicos', tipo: 'contagem', periodo: true, rotulo: 'Pendência: cancelado depois de assinar', explicacao: 'A Torre decide se há valor devido pelos dias comprovados.' },

  { id: 'fretes_publicados', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Fretes publicados', explicacao: 'Fretes criados no período. Os de teste (isQA) ficam fora de todos os números de Fretes.' },
  { id: 'fretes_teste', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Fretes de teste (fora das contas)', explicacao: 'Marcados como teste. Podem ser apagados em "Limpar fretes de teste".' },
  { id: 'fretes_aguardando_pagamento', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Aguardando pagamento', explicacao: 'Publicados e ainda sem pagamento aprovado.' },
  { id: 'fretes_pagos', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Fretes pagos', explicacao: 'Pagamento aprovado pelo Mercado Pago.' },
  { id: 'fretes_recebido', grupo: 'fretes', tipo: 'centavos', periodo: true, rotulo: 'Recebido (Mercado Pago)', explicacao: 'Valor dos fretes com pagamento aprovado, antes da tarifa do Mercado Pago (gravada a partir da E5-3).' },
  { id: 'fretes_comissao', grupo: 'fretes', tipo: 'centavos', periodo: true, rotulo: 'Comissão FRETOGO dos fretes pagos', explicacao: 'Comissão gravada em cada frete pago, pelas taxas atuais de Fretes.' },
  { id: 'fretes_entregues', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Entregues', explicacao: 'Entrega concluída com PIN e liquidação pedida pelo motorista.' },
  { id: 'fretes_a_repassar', grupo: 'fretes', tipo: 'centavos', periodo: true, rotulo: 'A repassar aos motoristas', explicacao: 'Valor dos motoristas nos fretes entregues menos o que já foi marcado como repassado.' },
  { id: 'fretes_repassado', grupo: 'fretes', tipo: 'centavos', periodo: true, rotulo: 'Repassado aos motoristas', explicacao: 'Fretes marcados como repassados pela Torre.' },
  { id: 'fretes_reembolsados', grupo: 'fretes', tipo: 'centavos', periodo: true, rotulo: 'Reembolsado', explicacao: 'Valor dos fretes estornados ao cliente.' },
  { id: 'fretes_em_revisao', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Estornos em revisão', explicacao: 'Estorno concluído com viagem aceita: depende da Torre.' },
  { id: 'fretes_cancelados', grupo: 'fretes', tipo: 'contagem', periodo: true, rotulo: 'Cancelados', explicacao: 'Fretes cancelados.' },
]);

const IDS = INDICADORES.map(i => i.id);

/** Partes da data no fuso de São Paulo. */
function partesSP(data) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(data);
  const v = (t) => Number(p.find(x => x.type === t).value);
  return { ano: v('year'), mes: v('month'), dia: v('day') };
}

/** Meia-noite de São Paulo (UTC−3, sem horário de verão desde 2019) em Date. */
function meiaNoiteSP(ano, mes, dia) {
  return new Date(Date.UTC(ano, mes - 1, dia, 3, 0, 0));
}

/** Início do período em Date, ou null para "desde o início". */
function inicioDoPeriodo(periodo, agora = new Date()) {
  if (!Object.prototype.hasOwnProperty.call(PERIODOS, periodo)) throw new Error('periodo-invalido');
  if (periodo === 'tudo') return null;
  if (periodo === '30_dias') return new Date(agora.getTime() - 30 * 24 * 60 * 60 * 1000);
  const { ano, mes, dia } = partesSP(agora);
  return periodo === 'hoje' ? meiaNoiteSP(ano, mes, dia) : meiaNoiteSP(ano, mes, 1);
}

/** Valor de Fretes (reais, com centavos em número decimal) para centavos inteiros. */
function reaisParaCentavos(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/**
 * Monta o painel a partir dos resultados brutos.
 * brutos: { [id]: number } para os que deram certo; ausentes = indisponíveis.
 * Os valores de Fretes chegam em reais e viram centavos aqui. "A repassar" é
 * derivado (entregues − repassados) e nunca fica negativo.
 */
function montarPainel(periodo, brutos, falhas = []) {
  const valores = { ...brutos };
  for (const id of ['fretes_recebido', 'fretes_comissao', 'fretes_repassado', 'fretes_reembolsados', '_fretes_motorista_entregues']) {
    if (valores[id] !== undefined) valores[id] = reaisParaCentavos(valores[id]);
  }
  if (valores._fretes_motorista_entregues !== undefined && valores.fretes_repassado !== undefined) {
    valores.fretes_a_repassar = Math.max(0, valores._fretes_motorista_entregues - valores.fretes_repassado);
  }
  const indisponiveis = new Set(falhas);
  if (indisponiveis.has('_fretes_motorista_entregues') || indisponiveis.has('fretes_repassado')) indisponiveis.add('fretes_a_repassar');
  const indicadores = INDICADORES.map(def => {
    const valor = valores[def.id];
    const ok = valor !== undefined && !indisponiveis.has(def.id);
    return { id: def.id, grupo: def.grupo, tipo: def.tipo, valor: ok ? Math.round(Number(valor) || 0) : null, disponivel: ok };
  });
  return { periodo, indicadores };
}

// ---------------------------------------------------------
// ADMIN-2b: resumos diários (torre_resumos/{AAAA-MM-DD}).
//
// Ideia: o que muda depois de criado (pagamento, entrega, cancelamento,
// aditivo, repasse, estorno) quase sempre muda nas primeiras semanas. Então:
//  - os últimos JANELA_DIAS dias são sempre contados AO VIVO (agregação);
//  - os dias mais antigos que isso vêm do resumo do dia, gravado quando o dia
//    sai da janela e "congela";
//  - "Desde o início" = soma dos resumos antigos + janela ao vivo.
// Hoje, Este mês e Últimos 30 dias cabem na janela: continuam ao vivo.
// Cada resumo guarda os números BRUTOS (os mesmos da ADMIN-2) dos registros
// criados naquele dia de São Paulo; somar dias é igual a contar o intervalo.
// Alteração tardia (depois da janela) não entra sozinha: a conferência semanal
// compara resumos × ao vivo e acusa a divergência; a Torre reconstrói os dias.
// ---------------------------------------------------------

const JANELA_DIAS = 35;
/** Máximo de dias por pedido de reconstrução (cada dia são ~30 agregações). */
const MAX_DIAS_RECONSTRUCAO = 93;
const VERSAO_RESUMO = 1;

/** Números que dependem do período e vão para o resumo do dia. Os de teste
 * (fretes_teste) e os de cadastro ficam sempre ao vivo: os de teste somem com a
 * limpeza de QA e os de cadastro não têm período. */
const IDS_DO_RESUMO = Object.freeze([
  ...INDICADORES.filter(i => i.periodo && i.id !== 'fretes_teste' && i.id !== 'fretes_a_repassar').map(i => i.id),
  '_fretes_motorista_entregues',
]);

const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

/** Dia (AAAA-MM-DD) de São Paulo de uma data. */
function diaSP(data) {
  const { ano, mes, dia } = partesSP(data);
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function diaValido(dia) {
  if (typeof dia !== 'string' || !RE_DIA.test(dia)) return false;
  const [a, m, d] = dia.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  return data.getUTCFullYear() === a && data.getUTCMonth() === m - 1 && data.getUTCDate() === d;
}

/** [início, fim) do dia de São Paulo, em Date. */
function limitesDoDia(dia) {
  if (!diaValido(dia)) throw new Error('dia-invalido');
  const [a, m, d] = dia.split('-').map(Number);
  const inicio = meiaNoiteSP(a, m, d);
  return [inicio, new Date(inicio.getTime() + 24 * 60 * 60 * 1000)];
}

/** Soma dias a um AAAA-MM-DD (pode ser negativo). */
function somarDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d + n));
  return data.toISOString().slice(0, 10);
}

/** Lista de dias de `de` até `ate`, inclusive. */
function diasEntre(de, ate) {
  if (!diaValido(de) || !diaValido(ate)) throw new Error('dia-invalido');
  const lista = [];
  for (let dia = de; dia <= ate; dia = somarDias(dia, 1)) lista.push(dia);
  return lista;
}

/** Primeiro dia que ainda é contado ao vivo. Antes dele, valem os resumos. */
function primeiroDiaAoVivo(agora = new Date()) {
  return somarDias(diaSP(agora), -JANELA_DIAS);
}

/** Último dia que já deve ter resumo (o dia que acabou de sair da janela). */
function ultimoDiaResumido(agora = new Date()) {
  return somarDias(primeiroDiaAoVivo(agora), -1);
}

/**
 * Os resumos podem ser usados? controle = torre_resumos_controle/estado:
 * { primeiroDia, completoAte, acumulado, semData }.
 */
function resumosCobrem(controle) {
  // Os resumos valem quando cobrem, sem buracos, do primeiro dia com registro
  // até completoAte; o que vem depois de completoAte é contado ao vivo (por
  // isso um dia em que a tarefa não rodou só aumenta a parte ao vivo).
  // semData: registros antigos sem data de criação, contados na conferência.
  return !!controle && diaValido(controle.completoAte) && !!controle.acumulado && !!controle.semData;
}

/** Soma os números brutos de vários resumos (ids do resumo). */
function somarBrutos(listas) {
  const total = Object.fromEntries(IDS_DO_RESUMO.map(id => [id, 0]));
  for (const brutos of listas) {
    for (const id of IDS_DO_RESUMO) total[id] += Number((brutos && brutos[id]) || 0);
  }
  return total;
}

/** Diferença a − b por id (registros sem data = todos − com data). */
function subtrairBrutos(a, b) {
  return Object.fromEntries(IDS_DO_RESUMO.map(id => [id, Number(a[id] || 0) - Number(b[id] || 0)]));
}

/**
 * Compara dois painéis (ex.: resumos+janela × tudo ao vivo). Devolve os ids que
 * divergem. Valores em centavos depois de montarPainel (sem ruído de reais).
 */
function divergencias(painelA, painelB) {
  const b = new Map(painelB.indicadores.map(i => [i.id, i]));
  return painelA.indicadores
    .filter(i => i.disponivel && b.get(i.id) && b.get(i.id).disponivel && i.valor !== b.get(i.id).valor)
    .map(i => ({ id: i.id, resumos: i.valor, aoVivo: b.get(i.id).valor }));
}

module.exports = {
  FUSO, PERIODOS, GRUPOS, INDICADORES, IDS,
  inicioDoPeriodo, reaisParaCentavos, montarPainel,
  JANELA_DIAS, MAX_DIAS_RECONSTRUCAO, VERSAO_RESUMO, IDS_DO_RESUMO,
  diaSP, diaValido, limitesDoDia, somarDias, diasEntre,
  primeiroDiaAoVivo, ultimoDiaResumido, resumosCobrem, somarBrutos, subtrairBrutos, divergencias,
};
