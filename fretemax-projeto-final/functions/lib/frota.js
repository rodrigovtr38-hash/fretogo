// =========================================================
// NOME DO ARQUIVO: functions/lib/frota.js
// Fase E3 (tarefa T4): catálogo e validação dos veículos da frota de uma
// empresa (organizacoes/{id}/veiculos). Sem Firebase.
//
// O usuário escolhe nomes simples (as 7 categorias que já existem) e o banco
// guarda os campos técnicos separados: composição, eixos, carroceria, PBT e
// capacidade. A CNH exigida é calculada (habilitacao.js), nunca digitada.
// Cópia no app: src/lib/frota.ts (tests/unit/frota.test.ts compara).
// =========================================================

const { cnhExigida, exigeToxicologico } = require('./habilitacao');

class ErroFrota extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroFrota';
    this.campo = campo;
  }
}
const falhar = (mensagem, campo) => { throw new ErroFrota(mensagem, campo); };

/** As 7 categorias comerciais e o que cada uma pode ser tecnicamente. */
const CATEGORIAS_VEICULO = Object.freeze({
  moto: Object.freeze({ composicoes: ['motocicleta'], eixos: [2, 2] }),
  carro: Object.freeze({ composicoes: ['automovel'], eixos: [2, 2] }),
  utilitarios: Object.freeze({ composicoes: ['automovel', 'rigido'], eixos: [2, 2] }),
  toco: Object.freeze({ composicoes: ['rigido'], eixos: [2, 2] }),
  truck: Object.freeze({ composicoes: ['rigido', 'caminhao_reboque'], eixos: [3, 6] }),
  carreta: Object.freeze({ composicoes: ['cavalo_semirreboque'], eixos: [3, 7] }),
  bitrem: Object.freeze({ composicoes: ['bitrem', 'rodotrem'], eixos: [7, 9] }),
});

/** Quantas placas cada composição tem (cavalo e cada unidade acoplada). */
const PLACAS_POR_COMPOSICAO = Object.freeze({
  motocicleta: 1, automovel: 1, rigido: 1, caminhao_reboque: 2, cavalo_semirreboque: 2, bitrem: 3, rodotrem: 3,
});

const CARROCERIAS = Object.freeze([
  'nenhuma', 'bau', 'sider', 'aberta', 'graneleira', 'cacamba', 'frigorifico', 'tanque', 'prancha', 'cegonha', 'porta_container', 'outra',
]);

/** Tipos de documento do veículo (cópia em functions/lib/cadastro-regras.js). */
const DOCUMENTOS_VEICULO = Object.freeze(['crlv', 'rntrc', 'outro']);

const PLACA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/; // antiga (ABC1234) e Mercosul (ABC1D23)

function normalizarPlaca(valor) {
  return typeof valor === 'string' ? valor.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}

function textoOpcional(valor, max, campo) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string') falhar('Texto inválido.', campo);
  const limpo = valor.trim().replace(/\s+/g, ' ');
  if (limpo.length > max) falhar(`Use até ${max} caracteres.`, campo);
  return limpo || null;
}

function inteiro(valor, min, max, campo, mensagem) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) falhar(mensagem, campo);
  return n;
}

/**
 * Valida o que a empresa informou e devolve só os campos aceitos, com a CNH
 * exigida calculada. Status, documentos e vínculo nunca vêm daqui.
 */
function validarVeiculo(entrada) {
  if (!entrada || typeof entrada !== 'object') falhar('Informe os dados do veículo.', 'veiculo');
  const categoria = entrada.categoria;
  const regra = CATEGORIAS_VEICULO[categoria];
  if (!regra) falhar('Escolha a categoria do veículo.', 'categoria');

  const composicao = entrada.composicao;
  if (!regra.composicoes.includes(composicao)) falhar('Esta composição não combina com a categoria escolhida.', 'composicao');

  const [eixosMin, eixosMax] = regra.eixos;
  const eixos = inteiro(entrada.eixos, eixosMin, eixosMax, 'eixos',
    eixosMin === eixosMax ? `Esta categoria tem ${eixosMin} eixos.` : `Informe de ${eixosMin} a ${eixosMax} eixos (total da composição).`);

  const carroceria = entrada.carroceria;
  if (!CARROCERIAS.includes(carroceria)) falhar('Escolha a carroceria.', 'carroceria');

  const moto = composicao === 'motocicleta';
  const pbtKg = moto && (entrada.pbtKg === undefined || entrada.pbtKg === null || entrada.pbtKg === '')
    ? null
    : inteiro(entrada.pbtKg, 100, 100000, 'pbtKg', 'Informe o peso bruto total (PBT ou PBTC) em kg, de 100 a 100.000.');
  const capacidadeKg = inteiro(entrada.capacidadeKg, 1, 80000, 'capacidadeKg', 'Informe a capacidade de carga em kg.');
  if (pbtKg !== null && capacidadeKg >= pbtKg) falhar('A capacidade de carga precisa ser menor que o peso bruto total.', 'capacidadeKg');

  const articulado = PLACAS_POR_COMPOSICAO[composicao] > 1;
  let pbtAcopladoKg = null;
  if (articulado && entrada.pbtAcopladoKg !== undefined && entrada.pbtAcopladoKg !== null && entrada.pbtAcopladoKg !== '') {
    pbtAcopladoKg = inteiro(entrada.pbtAcopladoKg, 100, 90000, 'pbtAcopladoKg', 'Informe o PBT da unidade acoplada em kg.');
  }

  const placasEntrada = Array.isArray(entrada.placas) ? entrada.placas : [];
  const placas = placasEntrada.map(normalizarPlaca).filter(Boolean);
  const esperadas = PLACAS_POR_COMPOSICAO[composicao];
  if (placas.length !== esperadas) {
    falhar(esperadas === 1 ? 'Informe a placa.' : `Informe as ${esperadas} placas (cavalo e unidades acopladas).`, 'placas');
  }
  if (placas.some(p => !PLACA.test(p))) falhar('Placa inválida. Use o formato ABC1D23 ou ABC1234.', 'placas');
  if (new Set(placas).size !== placas.length) falhar('As placas não podem se repetir.', 'placas');

  let volumeM3 = null;
  if (entrada.volumeM3 !== undefined && entrada.volumeM3 !== null && entrada.volumeM3 !== '') {
    const v = Number(entrada.volumeM3);
    if (!Number.isFinite(v) || v <= 0 || v > 300) falhar('Volume inválido (m³).', 'volumeM3');
    volumeM3 = Math.round(v * 10) / 10;
  }

  const rntrc = textoOpcional(entrada.rntrc, 20, 'rntrc');
  if (rntrc && !/^\d{8,12}$/.test(rntrc.replace(/\D/g, ''))) falhar('RNTRC deve ter de 8 a 12 números.', 'rntrc');

  const tecnico = { categoria, composicao, eixos, carroceria, pbtKg, pbtAcopladoKg, capacidadeKg, placas };
  const cnh = cnhExigida(tecnico);
  return {
    ...tecnico,
    volumeM3,
    identificacao: textoOpcional(entrada.identificacao, 60, 'identificacao'),
    modelo: textoOpcional(entrada.modelo, 80, 'modelo'),
    rntrc: rntrc ? rntrc.replace(/\D/g, '') : null,
    cnhExigida: cnh,
    exigeToxicologico: exigeToxicologico(cnh),
  };
}

/** Campos que, se mudarem, exigem nova análise da Torre. */
const CAMPOS_ANALISADOS = Object.freeze(['categoria', 'composicao', 'eixos', 'carroceria', 'pbtKg', 'pbtAcopladoKg', 'capacidadeKg', 'placas', 'rntrc']);

function mudouCampoAnalisado(atual, novo) {
  return CAMPOS_ANALISADOS.some(c => JSON.stringify(atual?.[c] ?? null) !== JSON.stringify(novo?.[c] ?? null));
}

/** Validade de CNH informada (AAAA-MM-DD), não vencida em `hoje`. */
function validarValidadeCnh(valor, hoje = new Date()) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) falhar('Informe a validade da CNH.', 'cnh.validade');
  const data = new Date(`${valor}T23:59:59Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor) falhar('Data de validade inválida.', 'cnh.validade');
  if (data < hoje) falhar('A CNH informada está vencida.', 'cnh.validade');
  return valor;
}

module.exports = {
  ErroFrota,
  CATEGORIAS_VEICULO,
  PLACAS_POR_COMPOSICAO,
  CARROCERIAS,
  DOCUMENTOS_VEICULO,
  CAMPOS_ANALISADOS,
  normalizarPlaca,
  validarVeiculo,
  mudouCampoAnalisado,
  validarValidadeCnh,
};
