// =========================================================
// NOME DO ARQUIVO: functions/lib/fretes-frota.js
// Fase E3 (T6): "Fretes para minha frota" (modalidade M3), regras puras.
// - Quais fretes uma empresa com frota pode atender: os mesmos que um
//   transportador autônomo poderia aceitar (pagos, disponíveis, sem reembolso,
//   oferta não vencida), compatíveis com um veículo APROVADO e em uso da frota.
// - Compatibilidade: a mesma tabela do aceite (regras-operacionais.js) aplicada
//   à categoria do veículo da frota, mais a capacidade cadastrada do veículo.
// - Motorista da frota: vínculo ativo e CNH declarada que atende a CNH
//   exigida pelo veículo (habilitacao.js), ainda válida.
// - Resumo do frete para a empresa: sem contato, documento ou PIN do cliente.
// Este mercado é o de Fretes: não usa vagas nem candidaturas (motorista sem
// veículo e ajudantes), e não mexe em preço, comissão, pagamento ou despacho.
// =========================================================

const { validarCompatibilidadeAceite, lerPesoKg, normalizarCategoria } = require('./regras-operacionais');
const { cnhAtende } = require('./habilitacao');

const STATUS_FRETE_ABERTO = Object.freeze(['disponivel', 'buscando_motorista']);

function milissegundos(valor) {
  if (valor === null || valor === undefined) return NaN;
  if (typeof valor === 'number') return valor;
  if (typeof valor.toMillis === 'function') return valor.toMillis();
  if (typeof valor === 'string') return Date.parse(valor);
  if (typeof valor._seconds === 'number') return valor._seconds * 1000;
  return NaN;
}

const ehQA = obj => obj?.isQA === true || obj?.isQAFreight === true || obj?.isQADriver === true;

/** O frete ainda pode ser aceito por alguém (mesmas condições do aceite atual). */
function motivoFreteIndisponivel(frete, agora = Date.now()) {
  if (!frete) return 'Frete não encontrado.';
  if (!STATUS_FRETE_ABERTO.includes(frete.status)) return 'Este frete não está mais disponível.';
  if (frete.pagamentoStatus !== 'aprovado') return 'Pagamento do frete não está aprovado.';
  if (frete.statusReembolso === 'processing' || frete.reembolsado === true) return 'Este frete está em reembolso e não pode ser aceito.';
  if (frete.motoristaId) return 'Este frete já foi aceito.';
  const expira = milissegundos(frete.ofertaExpiraEm);
  if (Number.isFinite(expira) && expira < agora) return 'A oferta expirou e não pode mais ser aceita.';
  return null;
}

/** Motivo para o veículo não servir a este frete; null quando serve. */
function motivoVeiculoIncompativel(frete, veiculo, limitesPesoKg) {
  if (!veiculo) return 'Veículo não encontrado na frota.';
  if (veiculo.status !== 'aprovado') return 'Este veículo ainda não foi aprovado pela Torre.';
  if (veiculo.ativo === false) return 'Este veículo está fora de uso.';
  const compat = validarCompatibilidadeAceite(frete, { categoria: veiculo.categoria }, limitesPesoKg);
  if (!compat.ok) return compat.mensagem;
  const peso = lerPesoKg(frete);
  const capacidade = Number(veiculo.capacidadeKg);
  if (peso !== null && Number.isFinite(capacidade) && capacidade > 0 && peso > capacidade) {
    return `A carga (${peso} kg) passa da capacidade cadastrada do veículo (${capacidade} kg).`;
  }
  return null;
}

/** Motivo para o motorista da frota não conduzir este veículo; null quando pode. */
function motivoMotoristaInapto(vinculo, veiculo, hoje = new Date().toISOString().slice(0, 10)) {
  if (!vinculo || vinculo.status !== 'ativo') return 'Este motorista não está ativo na frota.';
  const cnh = vinculo.cnh || {};
  if (!cnhAtende(cnh.categoria, veiculo?.cnhExigida)) return `Este veículo exige CNH ${veiculo?.cnhExigida || '?'}.`;
  if (typeof cnh.validade !== 'string' || cnh.validade < hoje) return 'A CNH deste motorista está vencida. Peça para ele atualizar na frota.';
  return null;
}

const texto = (v, max = 160) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const numero = v => (Number.isFinite(Number(v)) ? Number(v) : null);

/** O que a empresa da frota vê de um frete aberto (nada de contato, documento ou PIN). */
function resumoFreteParaFrota(id, frete) {
  const origem = frete.origem || {};
  const destino = frete.destino || {};
  return {
    id,
    categoria: normalizarCategoria(frete.categoria || frete.veiculo),
    pesoKg: lerPesoKg(frete),
    tipoCarga: texto(frete.tipoCarga, 80),
    tipoMaterial: texto(frete.tipoMaterial, 80),
    qtdVolumes: numero(frete.qtdVolumes),
    cidadeOrigem: texto(frete.cidadeOrigem || origem.cidade, 120),
    cidadeDestino: texto(frete.cidadeDestinoFormatada || frete.cidadeDestino || destino.cidade, 120),
    distanciaKm: numero(frete.distanciaRealKm ?? frete.distanciaTotalKm ?? frete.distancia),
    quantidadeEntregas: numero(frete.quantidadeEntregas) || 1,
    // O mesmo valor que o transportador autônomo vê no app hoje (sem mudança de preço).
    valorTransportador: numero(frete.valorMotorista ?? frete.valorLiquidoMotorista),
    tipoFrete: frete.tipoFrete === 'agendado' ? 'agendado' : 'imediato',
    agendadoPara: Number.isFinite(milissegundos(frete.dataAgendada)) ? new Date(milissegundos(frete.dataAgendada)).toISOString() : null,
  };
}

module.exports = {
  STATUS_FRETE_ABERTO,
  ehQA,
  motivoFreteIndisponivel,
  motivoVeiculoIncompativel,
  motivoMotoristaInapto,
  resumoFreteParaFrota,
};
