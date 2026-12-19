// =========================================================
// NOME DO ARQUIVO: functions/lib/regras-operacionais.js
// Etapa 0.3: regras operacionais puras (sem Firebase), usadas por
// functions/index.js e cobertas por testes de regressão.
//
// - Geração de PINs com gerador criptográfico.
// - Compatibilidade de categoria de veículo (fonte única, usada pelo
//   despacho automático e pelo aceite do motorista).
// - Validação de peso da carga contra a capacidade do veículo.
//
// O frontend mantém uma cópia desta tabela em src/lib/categoriasVeiculo.ts;
// o teste tests/unit/regras-operacionais.test.ts garante que as duas são iguais.
// =========================================================

const crypto = require('crypto');

// PIN numérico de 4 dígitos (1000–9999), mesmo formato já exibido ao cliente.
function gerarPin() {
  return String(crypto.randomInt(1000, 10000));
}

// Categorias equivalentes: um motorista só aceita fretes da própria categoria
// (ou de nomes equivalentes da mesma categoria). Mesmo critério que o despacho
// automático já aplicava.
const CATEGORIAS_EQUIVALENTES = Object.freeze({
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

function normalizarCategoria(valor) {
  if (typeof valor !== 'string') return '';
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function categoriasCompativeis(categoriaFrete, categoriaMotorista) {
  const frete = normalizarCategoria(categoriaFrete);
  const motorista = normalizarCategoria(categoriaMotorista);
  if (!frete || !motorista) return false;
  const equivalentes = CATEGORIAS_EQUIVALENTES[frete];
  return Array.isArray(equivalentes) && equivalentes.includes(motorista);
}

function lerPesoKg(frete) {
  const bruto = frete?.pesoKg ?? frete?.peso;
  if (bruto === undefined || bruto === null || bruto === '') return null;
  let numero = bruto;
  if (typeof numero === 'string') {
    let limpo = numero.replace(/[^\d.,]/g, '');
    if (limpo.includes(',')) limpo = limpo.replace(/\./g, '').replace(',', '.');
    numero = Number(limpo);
  } else {
    numero = Number(numero);
  }
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/**
 * Valida se o motorista pode aceitar o frete (categoria e peso).
 * @returns {{ ok: true } | { ok: false, motivo: string, mensagem: string }}
 */
function validarCompatibilidadeAceite(frete, motorista, limitesPesoKg) {
  const categoriaFrete = normalizarCategoria(frete?.categoria || frete?.veiculo);
  const categoriaMotorista = normalizarCategoria(motorista?.categoria);

  if (!CATEGORIAS_EQUIVALENTES[categoriaFrete]) {
    return {
      ok: false,
      motivo: 'categoria_frete_invalida',
      mensagem: 'Categoria do frete inválida. Contate a Torre.',
    };
  }

  if (!CATEGORIAS_EQUIVALENTES[categoriaMotorista]) {
    return {
      ok: false,
      motivo: 'categoria_motorista_invalida',
      mensagem: 'A categoria do seu veículo não está definida no cadastro. Contate a Torre para atualizar.',
    };
  }

  if (!categoriasCompativeis(categoriaFrete, categoriaMotorista)) {
    return {
      ok: false,
      motivo: 'categoria_incompativel',
      mensagem: 'Este frete exige outra categoria de veículo.',
    };
  }

  const pesoKg = lerPesoKg(frete);
  const capacidadeKg = Number(limitesPesoKg?.[categoriaMotorista]);
  if (pesoKg !== null && Number.isFinite(capacidadeKg) && pesoKg > capacidadeKg) {
    return {
      ok: false,
      motivo: 'peso_excedido',
      mensagem: 'O peso da carga excede a capacidade da categoria do seu veículo.',
    };
  }

  return { ok: true };
}

module.exports = {
  gerarPin,
  CATEGORIAS_EQUIVALENTES,
  normalizarCategoria,
  categoriasCompativeis,
  lerPesoKg,
  validarCompatibilidadeAceite,
};
