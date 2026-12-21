// =========================================================
// NOME DO ARQUIVO: src/lib/categoriasVeiculo.ts
// Etapa 0.3: compatibilidade de categoria de veículo no app.
//
// Cópia da tabela de functions/lib/regras-operacionais.js, que é a regra
// aplicada pelo servidor no aceite e no despacho. O teste
// tests/unit/regras-operacionais.test.ts falha se as duas divergirem.
// O feed do motorista usa esta tabela para não exibir fretes que o servidor
// recusaria no aceite.
// =========================================================

export const CATEGORIAS_EQUIVALENTES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  moto: ['moto'],
  carro: ['carro', 'carro_pequeno'],
  carro_pequeno: ['carro', 'carro_pequeno'],
  utilitarios: ['utilitarios', 'utilitario'],
  utilitario: ['utilitarios', 'utilitario'],
  toco: ['toco'],
  truck: ['truck'],
  carreta: ['carreta', 'carreta_ls'],
  carreta_ls: ['carreta', 'carreta_ls'],
  bitrem: ['bitrem', 'bi_trem_cegonha'],
  bi_trem_cegonha: ['bitrem', 'bi_trem_cegonha'],
});

export const normalizarCategoria = (valor: unknown): string => {
  if (typeof valor !== 'string') return '';
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
};

export const categoriasCompativeis = (categoriaFrete: unknown, categoriaMotorista: unknown): boolean => {
  const frete = normalizarCategoria(categoriaFrete);
  const motorista = normalizarCategoria(categoriaMotorista);
  if (!frete || !motorista) return false;
  const equivalentes = CATEGORIAS_EQUIVALENTES[frete];
  return Array.isArray(equivalentes) && equivalentes.includes(motorista);
};
