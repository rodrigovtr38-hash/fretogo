// =========================================================
// FRETOGO: valores da contratação por período (E5-1)
// =========================================================
// Só cálculo. Nada aqui cobra, paga ou move dinheiro.
//
// - Política versionada: cada vaga grava a versão vigente na publicação
//   (`vaga.politicaServicos`), e o contrato nunca muda de taxa depois.
//   Uma versão publicada não se altera: mudança = versão nova no fim da lista.
// - Valores em centavos inteiros (sem erro de arredondamento). A taxa é
//   calculada em pontos-base sobre o total do profissional e arredondada
//   ao centavo mais próximo (meio centavo para cima).
// - A taxa só aparece para a empresa. O profissional vê o valor dele, cheio.
// - Fretes não usa este arquivo: as regras dos dois mercados não se misturam.
//
// Cópia no app: src/lib/financeiroServicos.ts (comparada em
// tests/unit/financeiro-servicos.test.ts).
// =========================================================

/**
 * Políticas de Serviços (ajudante e motorista sem veículo). `status: 'proposta'`
 * e `cobrancaAtiva: false` até a decisão comercial (CM3, CD1, CD2) e a E5-3.
 */
const POLITICAS_SERVICOS = Object.freeze([
  Object.freeze({
    versao: 'servicos-v1',
    status: 'proposta',
    taxaPadraoBp: 1500,
    taxaPromocionalBp: 1000,
    promocaoAtiva: false,
    cobrancaAtiva: false,
    desde: '2026-12-29',
    origem: 'Decisões CD1 e CD2 (docs/decisoes-comerciais.md) e E5-0 (docs/E5-0-especificacao.md)',
  }),
]);

const SITUACOES_PAGAMENTO = Object.freeze({
  sem_cobranca: 'Sem cobrança nesta fase',
});

const AVISO_EXTRATO = 'Valores previstos. Nesta fase o FRETOGO não cobra nem paga: o pagamento é combinado entre a empresa e o profissional.';
const AVISO_TAXA = 'Taxa FRETOGO proposta, ainda não cobrada.';

function politicaVigente() {
  return POLITICAS_SERVICOS[POLITICAS_SERVICOS.length - 1];
}

/** Política de uma versão gravada; desconhecida ou ausente = null. */
function politicaDaVersao(versao) {
  return POLITICAS_SERVICOS.find(p => p.versao === versao) || null;
}

function taxaBpDa(politica) {
  return politica.promocaoAtiva ? politica.taxaPromocionalBp : politica.taxaPadraoBp;
}

/** R$ (número) para centavos inteiros. Recusa negativo e não numérico. */
function paraCentavos(reais) {
  const v = Number(reais);
  if (!Number.isFinite(v) || v < 0) throw new Error('Valor inválido.');
  return Math.round(v * 100);
}

/** Taxa sobre um valor em centavos, em pontos-base (1500 = 15%). */
function taxaEmCentavos(baseCentavos, bp) {
  return Math.floor((baseCentavos * bp + 5000) / 10000);
}

/**
 * Valores de uma vaga ou contrato.
 * @param {{ valorDiaria: number, dias: number, pessoas: number }} p
 * @param {object} [politica]
 */
function calcularValores({ valorDiaria, dias, pessoas }, politica = politicaVigente()) {
  if (!Number.isInteger(dias) || dias < 0) throw new Error('Dias inválidos.');
  if (!Number.isInteger(pessoas) || pessoas < 1) throw new Error('Quantidade inválida.');
  const diariaCentavos = paraCentavos(valorDiaria);
  const porProfissionalCentavos = diariaCentavos * dias;
  const profissionaisCentavos = porProfissionalCentavos * pessoas;
  const bp = taxaBpDa(politica);
  const taxaCentavos = taxaEmCentavos(profissionaisCentavos, bp);
  return {
    politicaVersao: politica.versao,
    politicaStatus: politica.status,
    taxaBp: bp,
    diariaCentavos,
    porProfissionalCentavos,
    profissionaisCentavos,
    taxaCentavos,
    totalEmpresaCentavos: profissionaisCentavos + taxaCentavos,
    cobranca: politica.cobrancaAtiva ? 'ativa' : 'nenhuma',
  };
}

/**
 * Extrato de um contrato (um profissional).
 * @param {object} p
 * @param {number|null} p.valorDiaria       diária em vigor (contrato assinado ou vaga)
 * @param {number} p.diasPrevistos           dias de trabalho do contrato
 * @param {number} p.diasCompletos           dias com entrada e saída
 * @param {string|null} p.politicaVersao     versão gravada na vaga (null = vaga antiga)
 * @param {'profissional'|'empresa'} p.papel
 */
function extratoDoContrato({ valorDiaria, diasPrevistos, diasCompletos, politicaVersao, papel }) {
  if (valorDiaria === null || valorDiaria === undefined || !Number.isFinite(Number(valorDiaria))) {
    return { disponivel: false, motivo: 'Esta contratação não tem diária registrada no FRETOGO.' };
  }
  const gravada = politicaDaVersao(politicaVersao);
  const politica = gravada || politicaVigente();
  const previsto = calcularValores({ valorDiaria, dias: diasPrevistos, pessoas: 1 }, politica);
  const realizado = calcularValores({ valorDiaria, dias: Math.min(diasCompletos, diasPrevistos), pessoas: 1 }, politica);
  const base = {
    disponivel: true,
    diariaCentavos: previsto.diariaCentavos,
    diasPrevistos,
    diasCompletos,
    previstoProfissionalCentavos: previsto.profissionaisCentavos,
    realizadoProfissionalCentavos: realizado.profissionaisCentavos,
    situacaoPagamento: 'sem_cobranca',
    aviso: AVISO_EXTRATO,
  };
  if (papel !== 'empresa') return base;
  return {
    ...base,
    politicaVersao: politica.versao,
    politicaStatus: politica.status,
    politicaOrigem: gravada ? 'vaga' : 'simulacao',
    taxaBp: previsto.taxaBp,
    previstoTaxaCentavos: previsto.taxaCentavos,
    previstoTotalCentavos: previsto.totalEmpresaCentavos,
    realizadoTaxaCentavos: realizado.taxaCentavos,
    realizadoTotalCentavos: realizado.totalEmpresaCentavos,
    avisoTaxa: AVISO_TAXA,
  };
}

module.exports = {
  POLITICAS_SERVICOS,
  SITUACOES_PAGAMENTO,
  AVISO_EXTRATO,
  AVISO_TAXA,
  politicaVigente,
  politicaDaVersao,
  taxaBpDa,
  paraCentavos,
  taxaEmCentavos,
  calcularValores,
  extratoDoContrato,
};
