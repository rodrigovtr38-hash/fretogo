'use strict';
// =========================================================
// E5-2: livro financeiro de Serviços (ajudante e motorista sem veículo).
// Regra pura, sem Firebase. Desenho: docs/livro-financeiro.md.
//
// - Um registro por contratação (candidatura), em
//   financeiro_servicos/{candidaturaId}, com os lançamentos em
//   financeiro_servicos/{id}/lancamentos/{lancamentoId}.
// - Lançamentos só são acrescentados, nunca alterados nem apagados.
//   O identificador é fixo por evento (contratado_v1, aditivo_v2,
//   cancelamento, conclusao), então repetir o cálculo não duplica.
// - Valores em centavos inteiros, pela regra da E5-1
//   (functions/lib/financeiro-servicos.js). A taxa e a versão da política
//   ficam gravadas no registro: mudar a política depois não muda nada aqui.
// - Nada é cobrado nem pago. Cobrança e repasse são estados separados.
// - Fretes nunca entram aqui: o livro de Fretes é outro (livro-fretes.js).
// =========================================================

const financeiro = require('./financeiro-servicos');

const MERCADO = 'servicos';

const TIPOS_LANCAMENTO = Object.freeze({
  contratado: 'Contrato assinado',
  aditivo: 'Aditivo assinado',
  cancelamento: 'Cancelado depois de confirmado',
  conclusao: 'Serviço concluído',
});

const ESTADOS_COBRANCA = Object.freeze({
  sem_cobranca: 'Sem cobrança nesta fase',
  pendente: 'Cobrança pendente',
  recebida: 'Recebido',
  estornada: 'Estornado',
  em_analise: 'Em análise pela Torre',
});

const ESTADOS_REPASSE = Object.freeze({
  fora_da_plataforma: 'Combinado direto entre a empresa e o profissional',
  aguardando_execucao: 'Aguardando o serviço',
  aguardando_pagamento: 'Aguardando o pagamento da empresa',
  em_analise: 'Valor em análise pela Torre',
  a_repassar: 'A repassar',
  autorizado: 'Repasse autorizado',
  pago: 'Pago',
  nao_se_aplica: 'Sem valor a repassar',
});

const ESTADOS_FISCAL = Object.freeze({
  nao_exigido_ainda: 'Pedido só depois da conclusão',
  pendente: 'Documento fiscal pendente',
  em_conferencia: 'Documento fiscal em conferência',
  conferido: 'Documento fiscal conferido',
  recusado: 'Documento fiscal recusado',
});

const PENDENCIAS = Object.freeze({
  dias_divergentes: 'Dias comprovados diferentes dos previstos: a Torre confirma o valor devido.',
  cancelado_apos_confirmar: 'Cancelado depois de confirmado: a Torre confirma o valor devido.',
  documento_fiscal: 'Documento fiscal ainda não conferido (a exigência para pagar depende da decisão contábil C1).',
});

const ZERO = Object.freeze({ profissionalCentavos: 0, taxaCentavos: 0, totalCentavos: 0 });

function soma(a, b) {
  return {
    profissionalCentavos: a.profissionalCentavos + b.profissionalCentavos,
    taxaCentavos: a.taxaCentavos + b.taxaCentavos,
    totalCentavos: a.totalCentavos + b.totalCentavos,
  };
}
function diferenca(a, b) {
  return {
    profissionalCentavos: a.profissionalCentavos - b.profissionalCentavos,
    taxaCentavos: a.taxaCentavos - b.taxaCentavos,
    totalCentavos: a.totalCentavos - b.totalCentavos,
  };
}

function valoresDe(valorDiaria, dias, politica) {
  const v = financeiro.calcularValores({ valorDiaria, dias, pessoas: 1 }, politica);
  return { profissionalCentavos: v.profissionaisCentavos, taxaCentavos: v.taxaCentavos, totalCentavos: v.totalEmpresaCentavos };
}

const CANCELADOS = new Set(['cancelada', 'desistiu']);

/** A contratação já passou pela confirmação (assinatura do profissional)? */
function foiConfirmada(cand) {
  if (!cand) return false;
  if (cand.status === 'confirmada' || cand.status === 'concluida') return true;
  return CANCELADOS.has(cand.status) && cand.statusAnterior === 'confirmada';
}

function situacaoFiscal(cand) {
  const s = cand && cand.documentoFiscal && cand.documentoFiscal.status;
  if (s === 'em_conferencia' || s === 'conferido' || s === 'recusado') return s;
  return cand && cand.status === 'concluida' ? 'pendente' : 'nao_exigido_ainda';
}

/**
 * Situação do repasse, separada da cobrança. Nesta fase a cobrança é
 * sempre 'sem_cobranca' (política proposta), então o repasse fica
 * 'fora_da_plataforma'. Os outros caminhos já existem para a E5-3.
 */
function estadoDoRepasse({ cobranca, status, cancelado, diasPrevistos, diasCompletos, repasse }) {
  if (cobranca === 'sem_cobranca') return 'fora_da_plataforma';
  if (cobranca === 'estornada') return 'nao_se_aplica';
  if (cobranca === 'em_analise') return 'em_analise';
  if (repasse === 'pago' || repasse === 'autorizado') return repasse; // decisão da Torre (E5-4) não volta atrás
  if (cancelado) return 'em_analise';
  if (status === 'concluida') {
    if (diasCompletos < diasPrevistos) return 'em_analise';
    return cobranca === 'recebida' ? 'a_repassar' : 'aguardando_pagamento';
  }
  return 'aguardando_execucao';
}

/**
 * Plano do livro de uma contratação a partir do estado atual.
 * entrada:
 *   candidaturaId, cand (candidatura), vaga,
 *   versoes: [{ versao, valorDiaria, dias }] das versões ASSINADAS, em ordem,
 *   cobranca (estado atual gravado, padrão pela política), repasse (gravado).
 * Devolve null quando ainda não há contrato confirmado.
 */
function planoServicos({ candidaturaId, cand, vaga, versoes, cobranca: cobrancaGravada, repasse: repasseGravado }) {
  if (!foiConfirmada(cand)) return null;
  const assinadas = (versoes || []).filter(v => Number.isInteger(v.versao)).sort((a, b) => a.versao - b.versao);
  if (!assinadas.length) return null;

  const politicaGravada = vaga && vaga.politicaServicos ? financeiro.politicaDaVersao(vaga.politicaServicos) : null;
  const politica = politicaGravada || financeiro.politicaVigente();
  const politicaOrigem = politicaGravada ? 'vaga' : 'simulacao';
  const taxaBp = financeiro.taxaBpDa(politica);
  const atual = assinadas[assinadas.length - 1];
  const semDiaria = !Number.isFinite(atual.valorDiaria);
  const diasCompletos = Math.min((cand.presenca && cand.presenca.completos) || 0, atual.dias);
  const cancelado = CANCELADOS.has(cand.status);

  const lancamentos = [];
  let devido = { ...ZERO };
  if (!semDiaria) {
    let anterior = null;
    for (const v of assinadas) {
      if (!Number.isFinite(v.valorDiaria)) continue;
      const valores = valoresDe(v.valorDiaria, v.dias, politica);
      const delta = anterior ? diferenca(valores, anterior) : valores;
      lancamentos.push({
        id: anterior ? `aditivo_v${v.versao}` : `contratado_v${v.versao}`,
        tipo: anterior ? 'aditivo' : 'contratado',
        versaoContrato: v.versao,
        diariaCentavos: financeiro.paraCentavos(v.valorDiaria),
        dias: v.dias,
        ...delta,
      });
      devido = soma(devido, delta);
      anterior = valores;
    }
    // Cancelamento e conclusão: o valor sugerido é o dos dias comprovados,
    // mas o devido só muda por decisão da Torre (E5-4). O lançamento registra o
    // fato com valor zero e o sugerido ao lado; nada é decidido aqui.
    const realizado = valoresDe(atual.valorDiaria, diasCompletos, politica);
    if (cancelado) {
      lancamentos.push({ id: 'cancelamento', tipo: 'cancelamento', versaoContrato: atual.versao, dias: diasCompletos, ...ZERO, sugerido: realizado });
    } else if (cand.status === 'concluida') {
      lancamentos.push({ id: 'conclusao', tipo: 'conclusao', versaoContrato: atual.versao, dias: diasCompletos, ...ZERO, sugerido: realizado });
    }
  }

  const cobranca = cobrancaGravada && ESTADOS_COBRANCA[cobrancaGravada]
    ? cobrancaGravada
    : (politica.cobrancaAtiva ? 'pendente' : 'sem_cobranca');
  const repasse = estadoDoRepasse({ cobranca, status: cand.status, cancelado, diasPrevistos: atual.dias, diasCompletos, repasse: repasseGravado });
  const fiscal = situacaoFiscal(cand);
  const pendencias = [];
  if (cancelado) pendencias.push('cancelado_apos_confirmar');
  else if (cand.status === 'concluida' && diasCompletos < atual.dias) pendencias.push('dias_divergentes');
  if (cand.status === 'concluida' && fiscal !== 'conferido') pendencias.push('documento_fiscal');

  const resumo = {
    mercado: MERCADO,
    candidaturaId,
    vagaId: cand.vagaId,
    organizacaoId: cand.organizacaoId,
    profissionalUid: cand.profissionalUid,
    profissionalNome: (cand.perfil && cand.perfil.nome) || null,
    tipoVaga: cand.tipo || (vaga && vaga.tipo) || null,
    tituloVaga: (vaga && vaga.titulo) || null,
    status: cand.status,
    politicaVersao: politica.versao,
    politicaStatus: politica.status,
    politicaOrigem,
    taxaBp,
    versaoContrato: atual.versao,
    semDiaria,
    diariaCentavos: semDiaria ? null : financeiro.paraCentavos(atual.valorDiaria),
    diasPrevistos: atual.dias,
    diasCompletos,
    devido,
    cobranca,
    repasse,
    fiscal,
    pendencias,
  };
  resumo.chave = chaveDoResumo(resumo, lancamentos);
  return { resumo, lancamentos };
}

/** Muda quando algo financeiro muda: o servidor só grava quando a chave muda. */
function chaveDoResumo(resumo, lancamentos) {
  // O nome entra na chave: na exclusão de conta a candidatura fica com o nome
  // anônimo e o registro financeiro é regravado com ele (LGPD).
  return JSON.stringify([
    resumo.profissionalNome, resumo.status, resumo.versaoContrato, resumo.diasCompletos, resumo.cobranca, resumo.repasse, resumo.fiscal,
    resumo.devido.totalCentavos, lancamentos.map(l => l.id),
  ]);
}

/** O que o profissional vê: só o valor dele, nunca taxa, total ou política. */
function paraProfissional(resumo, lancamentos) {
  const r = {
    mercado: resumo.mercado,
    tituloVaga: resumo.tituloVaga,
    status: resumo.status,
    versaoContrato: resumo.versaoContrato,
    semDiaria: resumo.semDiaria,
    diariaCentavos: resumo.diariaCentavos,
    diasPrevistos: resumo.diasPrevistos,
    diasCompletos: resumo.diasCompletos,
    devidoCentavos: resumo.devido.profissionalCentavos,
    cobranca: resumo.cobranca,
    repasse: resumo.repasse,
    fiscal: resumo.fiscal,
    pendencias: [...resumo.pendencias],
  };
  const l = lancamentos.map(x => ({
    id: x.id, tipo: x.tipo, versaoContrato: x.versaoContrato, dias: x.dias,
    diariaCentavos: x.diariaCentavos === undefined ? null : x.diariaCentavos,
    valorCentavos: x.profissionalCentavos,
    sugeridoCentavos: x.sugerido ? x.sugerido.profissionalCentavos : null,
    criadoEm: x.criadoEm || null,
  }));
  return { resumo: r, lancamentos: l };
}

/** O que a empresa e a Torre veem: tudo, com a taxa proposta separada. */
function paraEmpresa(resumo, lancamentos) {
  const { chave, ...r } = resumo;
  const l = lancamentos.map(x => ({
    id: x.id, tipo: x.tipo, versaoContrato: x.versaoContrato, dias: x.dias,
    diariaCentavos: x.diariaCentavos === undefined ? null : x.diariaCentavos,
    profissionalCentavos: x.profissionalCentavos, taxaCentavos: x.taxaCentavos, totalCentavos: x.totalCentavos,
    sugerido: x.sugerido || null,
    criadoEm: x.criadoEm || null,
  }));
  return { resumo: r, lancamentos: l };
}

module.exports = {
  MERCADO,
  TIPOS_LANCAMENTO,
  ESTADOS_COBRANCA,
  ESTADOS_REPASSE,
  ESTADOS_FISCAL,
  PENDENCIAS,
  foiConfirmada,
  situacaoFiscal,
  estadoDoRepasse,
  planoServicos,
  paraProfissional,
  paraEmpresa,
};
