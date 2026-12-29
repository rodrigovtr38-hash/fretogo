'use strict';
// =========================================================
// E5-2: livro financeiro de Fretes (transportador com veículo, agregado,
// frota). Regra pura, sem Firebase. Desenho: docs/livro-financeiro.md.
//
// Fretes já guarda os valores no próprio frete (criarFreteB2B,
// atualizarFreteB2B, reprecificarFreteB2B, recalcularAutoBid) e o pagamento
// é gravado pelo api/pagamento.js, api/webhook.js e api/reembolso.js.
// Este livro é uma LEITURA desses campos (projeção): não grava nada no
// frete, não recalcula a comissão e não muda o Mercado Pago. Fretes antigos
// aparecem como estão, sem migração.
//
// Por que não há gatilho em 'fretes': a coleção já tem 4 gatilhos e recebe a
// posição do motorista a cada poucos segundos; um quinto custaria uma
// execução a cada gravação. O registro gravado de Fretes entra na E5-3,
// escrito por quem recebe o evento do pagamento (webhook e reembolso).
//
// Serviços nunca entram aqui: o livro de Serviços é outro (livro-servicos.js).
// =========================================================

const MERCADO = 'fretes';

const TIPOS_LANCAMENTO = Object.freeze({
  contratado: 'Frete contratado',
  recebimento: 'Pagamento recebido',
  estorno: 'Pagamento estornado',
  entrega: 'Entrega concluída',
  repasse: 'Repasse ao motorista',
});

const ESTADOS_COBRANCA = Object.freeze({
  pendente: 'Aguardando pagamento',
  recusada: 'Pagamento recusado (o link continua válido)',
  recebida: 'Recebido pelo Mercado Pago',
  em_analise: 'Estorno em análise pela Torre',
  estornada: 'Estornado',
  cancelada: 'Cancelado sem pagamento',
});

const ESTADOS_REPASSE = Object.freeze({
  aguardando_pagamento: 'Aguardando o pagamento da empresa',
  aguardando_execucao: 'Aguardando a entrega',
  a_repassar: 'A repassar ao motorista',
  pago: 'Repassado ao motorista',
  em_analise: 'Em análise pela Torre',
  nao_se_aplica: 'Sem valor a repassar',
});

const CANCELADOS = new Set(['cancelado', 'cancelado_cliente', 'cancelado_motorista', 'expirado']);
const ENTREGUES = new Set(['entregue', 'finalizado']);

/** Reais (número do frete) para centavos inteiros; inválido = null. */
function centavos(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

function data(v) {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  if (v instanceof Date) return v.toISOString();
  return typeof v === 'string' ? v : null;
}

function estadoDaCobranca(f) {
  if (f.statusReembolso === 'manual_review') return 'em_analise';
  if (f.reembolsado === true || f.pagamentoStatus === 'reembolsado') return 'estornada';
  if (f.pagamentoStatus === 'aprovado') return 'recebida';
  if (CANCELADOS.has(f.status)) return 'cancelada';
  if (f.pagamentoStatus === 'recusado') return 'recusada';
  return 'pendente';
}

function estadoDoRepasse(f, cobranca) {
  if (cobranca === 'em_analise') return 'em_analise';
  if (cobranca === 'estornada' || cobranca === 'cancelada') return 'nao_se_aplica';
  if (cobranca !== 'recebida') return 'aguardando_pagamento';
  if (f.repasseEfetuado === true) return 'pago';
  if (ENTREGUES.has(f.status)) return 'a_repassar';
  if (CANCELADOS.has(f.status)) return 'em_analise'; // pago e cancelado sem estorno: a Torre decide
  return 'aguardando_execucao';
}

/** Projeção do livro de um frete a partir dos campos atuais. */
function projecaoFrete(freteId, f) {
  const brutoCentavos = centavos(f.valorTotal ?? f.valorBruto ?? f.valorFreteBruto);
  const pedagioCentavos = centavos(f.valorPedagio || 0);
  const taxaCentavos = centavos(f.valorComissao ?? f.lucroPlataforma);
  const motoristaCentavos = centavos(f.valorMotorista ?? f.valorLiquidoMotorista);
  const cobranca = estadoDaCobranca(f);
  const repasse = estadoDoRepasse(f, cobranca);
  const pagamentoId = f.pagamentoId || f.transactionId || null;

  const lancamentos = [];
  const foiRecebido = ['recebida', 'em_analise', 'estornada'].includes(cobranca) || Boolean(pagamentoId && f.pagoEm);
  if (foiRecebido) {
    lancamentos.push({ id: 'contratado', tipo: 'contratado', brutoCentavos, pedagioCentavos, taxaCentavos, motoristaCentavos, em: data(f.pagoEm) });
    lancamentos.push({ id: `recebimento_${pagamentoId || 'sem_id'}`, tipo: 'recebimento', brutoCentavos, em: data(f.pagoEm) });
  }
  if (cobranca === 'estornada' || cobranca === 'em_analise') {
    lancamentos.push({ id: 'estorno', tipo: 'estorno', brutoCentavos: brutoCentavos === null ? null : -brutoCentavos, em: data(f.dataReembolso || f.reembolsoData), situacao: f.statusReembolso || null });
  }
  if (ENTREGUES.has(f.status) && f.liquidadoEm) {
    lancamentos.push({ id: 'entrega', tipo: 'entrega', motoristaCentavos, em: data(f.liquidadoEm) });
  }
  if (f.repasseEfetuado === true) {
    lancamentos.push({ id: 'repasse', tipo: 'repasse', motoristaCentavos: motoristaCentavos === null ? null : -motoristaCentavos, em: data(f.repasseData) });
  }

  const resumo = {
    mercado: MERCADO,
    freteId,
    organizacaoId: f.organizacaoId || null,
    clienteId: f.clienteId || null,
    motoristaId: f.motoristaId || null,
    teste: f.isQA === true || f.isQAFreight === true,
    origem: f.cidadeOrigem || f.origemCidade || null,
    destino: f.cidadeDestinoFormatada || f.cidadeDestino || null,
    categoria: f.categoria || f.veiculo || null,
    status: f.status || null,
    brutoCentavos,
    pedagioCentavos,
    taxaPercentual: Number.isFinite(Number(f.taxaFreto)) ? Number(f.taxaFreto) : null,
    taxaCentavos,
    motoristaCentavos,
    // A tarifa do Mercado Pago não é gravada no frete hoje: entra na E5-3.
    tarifaMeioPagamentoCentavos: null,
    cobranca,
    repasse,
  };
  return { resumo, lancamentos };
}

/** Empresa (quem publicou ou membro): valor pago e situação, sem a comissão do motorista. */
function paraEmpresa({ resumo, lancamentos }) {
  const { taxaPercentual, taxaCentavos, motoristaCentavos, tarifaMeioPagamentoCentavos, clienteId, motoristaId, ...r } = resumo;
  const l = lancamentos
    .filter(x => x.tipo === 'contratado' || x.tipo === 'recebimento' || x.tipo === 'estorno' || x.tipo === 'entrega')
    .map(x => ({ id: x.id, tipo: x.tipo, valorCentavos: x.tipo === 'entrega' ? null : (x.brutoCentavos ?? null), em: x.em || null }));
  return { resumo: r, lancamentos: l };
}

/** Motorista: o valor dele e o repasse. */
function paraMotorista({ resumo, lancamentos }) {
  const r = {
    mercado: resumo.mercado, freteId: resumo.freteId, origem: resumo.origem, destino: resumo.destino,
    categoria: resumo.categoria, status: resumo.status, motoristaCentavos: resumo.motoristaCentavos,
    cobranca: resumo.cobranca, repasse: resumo.repasse, teste: resumo.teste,
  };
  const l = lancamentos
    .filter(x => x.tipo !== 'recebimento')
    .map(x => ({ id: x.id, tipo: x.tipo, valorCentavos: x.tipo === 'estorno' ? null : (x.motoristaCentavos ?? null), em: x.em || null }));
  return { resumo: r, lancamentos: l };
}

module.exports = {
  MERCADO,
  TIPOS_LANCAMENTO,
  ESTADOS_COBRANCA,
  ESTADOS_REPASSE,
  centavos,
  estadoDaCobranca,
  estadoDoRepasse,
  projecaoFrete,
  paraEmpresa,
  paraMotorista,
};
