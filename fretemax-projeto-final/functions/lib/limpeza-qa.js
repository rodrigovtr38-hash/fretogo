'use strict';
// =========================================================
// ADMIN-1: quais fretes a limpeza de testes ("Zerar QA") pode apagar.
// Regra pura, sem Firebase. Usada por functions/modulos/limpeza-qa.js.
//
// Antes (Admin.tsx, no navegador): apagava TODO frete sem transactionId,
// o que incluía fretes reais ainda não pagos. Agora só sai o frete que:
//   1. foi marcado como teste na criação (isQA ou isQAFreight === true), e
//   2. não tem pagamento real (sem transactionId/pagamentoId, ou com o
//      identificador simulado QA_BYPASS_ gravado por api/pagamento.js).
// Qualquer dúvida = preservar.
// =========================================================

const PREFIXO_PAGAMENTO_TESTE = 'QA_BYPASS_';
const LIMITE_POR_EXECUCAO = 200;

const MOTIVOS_PRESERVAR = Object.freeze({
  nao_e_teste: 'Frete não marcado como teste (isQA): é tratado como real.',
  pagamento_real: 'Frete marcado como teste, mas com pagamento que não é simulado: precisa de análise manual.',
});

function ehFreteDeTeste(frete) {
  return !!frete && (frete.isQA === true || frete.isQAFreight === true);
}

function identificadoresDePagamento(frete) {
  return [frete && frete.transactionId, frete && frete.pagamentoId]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(String);
}

function temPagamentoReal(frete) {
  return identificadoresDePagamento(frete).some((id) => !id.startsWith(PREFIXO_PAGAMENTO_TESTE));
}

/** 'apagar' ou o código do motivo para preservar. */
function decidirLimpeza(frete) {
  if (!ehFreteDeTeste(frete)) return 'nao_e_teste';
  if (temPagamentoReal(frete)) return 'pagamento_real';
  return 'apagar';
}

module.exports = {
  PREFIXO_PAGAMENTO_TESTE,
  LIMITE_POR_EXECUCAO,
  MOTIVOS_PRESERVAR,
  ehFreteDeTeste,
  temPagamentoReal,
  decidirLimpeza,
};
