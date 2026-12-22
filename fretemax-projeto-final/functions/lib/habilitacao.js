// =========================================================
// NOME DO ARQUIVO: functions/lib/habilitacao.js
// Fase E3 (tarefa T4): CNH exigida para conduzir um veículo, calculada pelo
// servidor a partir das características cadastradas. Nunca é digitada pela
// empresa e nunca é nome de categoria de frete.
//
// Base (resumo do Código de Trânsito, art. 143; docs/cadastro-veiculos-e-cnh.md):
//   A  motocicleta
//   B  veículo até 3.500 kg de PBT
//   C  veículo de carga acima de 3.500 kg de PBT, ou combinação cuja unidade
//      acoplada tenha menos de 6.000 kg
//   E  combinação cuja unidade acoplada tenha 6.000 kg ou mais
// DEPENDE DE VALIDAÇÃO JURÍDICA: se a CNH D atende veículo de carga que exige C.
// Enquanto isso, a regra é conservadora: D só atende B e D.
// =========================================================

const CATEGORIAS_CNH = Object.freeze(['A', 'B', 'C', 'D', 'E']);
const LIMITE_PBT_CATEGORIA_B = 3500;
const LIMITE_ACOPLADO_CATEGORIA_C = 6000;

/** Composições com unidade acoplada (cavalo com semirreboque, reboque etc.). */
const COMPOSICOES_ARTICULADAS = Object.freeze(['cavalo_semirreboque', 'bitrem', 'rodotrem', 'caminhao_reboque']);

/** O que cada letra da CNH permite conduzir (conservador; ver nota acima). */
const CNH_ATENDE = Object.freeze({
  A: Object.freeze(['A']),
  B: Object.freeze(['B']),
  C: Object.freeze(['B', 'C']),
  D: Object.freeze(['B', 'D']),
  E: Object.freeze(['B', 'C', 'D', 'E']),
});

/**
 * CNH exigida para conduzir o veículo.
 * @param {{ composicao: string, pbtKg?: number|null, pbtAcopladoKg?: number|null }} veiculo
 * @returns {'A'|'B'|'C'|'E'}
 */
function cnhExigida(veiculo) {
  const composicao = veiculo && veiculo.composicao;
  if (composicao === 'motocicleta') return 'A';
  if (COMPOSICOES_ARTICULADAS.includes(composicao)) {
    const acoplado = Number(veiculo.pbtAcopladoKg);
    // Sem o peso da unidade acoplada, vale a exigência maior.
    if (Number.isFinite(acoplado) && acoplado > 0 && acoplado < LIMITE_ACOPLADO_CATEGORIA_C) return 'C';
    return 'E';
  }
  const pbt = Number(veiculo && veiculo.pbtKg);
  return Number.isFinite(pbt) && pbt > LIMITE_PBT_CATEGORIA_B ? 'C' : 'B';
}

/** Letras de uma CNH ("AE", "b", "A/D") sem repetição, só as válidas. */
function letrasDaCnh(valor) {
  if (typeof valor !== 'string') return [];
  const letras = valor.toUpperCase().replace(/[^A-E]/g, '').split('');
  return CATEGORIAS_CNH.filter(l => letras.includes(l));
}

/** A CNH informada permite conduzir um veículo que exige `exigida`? */
function cnhAtende(cnhMotorista, exigida) {
  if (!CATEGORIAS_CNH.includes(exigida)) return false;
  return letrasDaCnh(cnhMotorista).some(letra => CNH_ATENDE[letra].includes(exigida));
}

/** Exame toxicológico periódico (CTB, art. 148-A) vale para C, D e E. */
function exigeToxicologico(exigida) {
  return exigida === 'C' || exigida === 'D' || exigida === 'E';
}

module.exports = {
  CATEGORIAS_CNH,
  LIMITE_PBT_CATEGORIA_B,
  LIMITE_ACOPLADO_CATEGORIA_C,
  COMPOSICOES_ARTICULADAS,
  CNH_ATENDE,
  cnhExigida,
  letrasDaCnh,
  cnhAtende,
  exigeToxicologico,
};
