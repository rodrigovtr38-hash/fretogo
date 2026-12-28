// =========================================================
// NOME DO ARQUIVO: functions/lib/presenca.js
// CONT-2: regras puras da presença comprovada (contratação por período).
// Usadas por functions/modulos/contratos.js (registrarPresenca,
// gerarPinPresenca, deslocamentoPresenca). Sem Firebase.
//
// PARÂMETROS PROVISÓRIOS (não são definitivos: precisam de teste em campo,
// em aparelhos reais e nos tipos de local da operação, como galpões):
// - RAIO_CHEGADA_M: distância máxima entre o aparelho e o ponto da vaga para
//   a entrada. O ponto da vaga vem da geocodificação da cidade/endereço e
//   pode estar a algumas centenas de metros da portaria em áreas grandes.
// - PRECISAO_MAXIMA_M: acima disto o servidor não confia na posição (GPS
//   em ambiente fechado costuma informar 50 a 150 m ou mais; ao ar livre,
//   5 a 30 m). A posição pedida é a do sensor, com alta precisão.
// Cópia dos números em src/lib/contrato.ts (comparada nos testes).
// =========================================================

const crypto = require('crypto');

const RAIO_CHEGADA_M = 300;
const PRECISAO_MAXIMA_M = 150;
const PIN_DIGITOS = 6;
const PIN_VALIDADE_MS = 2 * 3600 * 1000;
const PIN_TENTATIVAS = 5;
const DESLOCAMENTO_DURACAO_MS = 4 * 3600 * 1000;
const DESLOCAMENTO_INTERVALO_MS = 60 * 1000;
const ACOES_DESLOCAMENTO = Object.freeze(['iniciar', 'atualizar', 'parar']);

// Ponto de chegada: marcado pela empresa (endereço geocodificado ou o aparelho
// de quem está no local). Sem ele, a entrada não é registrada: o ponto da
// cidade, usado no feed, fica a quilômetros da portaria.
const ORIGENS_PONTO = Object.freeze(['endereco', 'aparelho']);
const DISTANCIA_MAXIMA_PONTO_KM = 100;

const metrosOuKm = m => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`);

/**
 * A posição serve para o registro? Entrada: obrigatória, precisa e dentro do
 * raio. Saída: obrigatória e precisa; a distância só é registrada (a pessoa
 * pode já estar saindo), e a empresa vê o alerta.
 */
function motivoPosicaoRecusada({ tipo, posicao, distanciaMetros }) {
  const nome = tipo === 'entrada' ? 'a entrada' : 'a saída';
  if (!posicao) return `Para registrar ${nome}, permita a localização do aparelho e tente de novo.`;
  if (posicao.precisao === null || posicao.precisao === undefined || posicao.precisao > PRECISAO_MAXIMA_M) {
    const p = posicao.precisao === null || posicao.precisao === undefined ? 'desconhecida' : `de ${metrosOuKm(posicao.precisao)}`;
    return `O sinal do GPS está fraco (precisão ${p}). Vá para uma área aberta, perto da entrada, e tente de novo.`;
  }
  if (tipo === 'entrada') {
    if (distanciaMetros === null || distanciaMetros === undefined) return 'A empresa ainda não marcou o ponto de chegada deste serviço. Peça para ela marcar e tente de novo.';
    if (distanciaMetros > RAIO_CHEGADA_M) {
      return `Você está a ${metrosOuKm(distanciaMetros)} do local do serviço. A entrada só é registrada a até ${RAIO_CHEGADA_M} m.`;
    }
  }
  return null;
}

class ErroPresenca extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroPresenca';
    this.campo = campo;
  }
}

/**
 * Valida o ponto de chegada enviado pela empresa. `referencia` é o ponto
 * aproximado da vaga (cidade), quando houver: o ponto não pode ficar a mais de
 * DISTANCIA_MAXIMA_PONTO_KM dele (evita marcar outra cidade por engano).
 */
function validarPontoChegada(entrada, { referencia, distanciaMetros }) {
  if (!entrada || typeof entrada !== 'object') throw new ErroPresenca('Ponto de chegada inválido.', 'ponto');
  const desconhecidos = Object.keys(entrada).filter(k => !['lat', 'lng', 'precisao', 'origem'].includes(k));
  if (desconhecidos.length) throw new ErroPresenca('Ponto de chegada inválido.', 'ponto');
  if (!ORIGENS_PONTO.includes(entrada.origem)) throw new ErroPresenca('Informe como o ponto foi marcado.', 'origem');
  const lat = Number(entrada.lat);
  const lng = Number(entrada.lng);
  // Território brasileiro, com folga.
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -34.5 || lat > 6 || lng < -74.5 || lng > -28.5) {
    throw new ErroPresenca('O ponto precisa ficar no Brasil.', 'ponto');
  }
  let precisao = null;
  if (entrada.precisao !== undefined && entrada.precisao !== null) {
    precisao = Math.round(Number(entrada.precisao));
    if (!Number.isFinite(precisao) || precisao < 0) throw new ErroPresenca('Ponto de chegada inválido.', 'ponto');
  }
  if (entrada.origem === 'aparelho' && (precisao === null || precisao > PRECISAO_MAXIMA_M)) {
    throw new ErroPresenca(`O sinal do GPS está fraco${precisao === null ? '' : ` (precisão de ${metrosOuKm(precisao)})`}. Vá para a entrada do local, em área aberta, e tente de novo.`, 'ponto');
  }
  const ponto = { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, precisao, origem: entrada.origem };
  if (referencia && typeof distanciaMetros === 'function' && distanciaMetros(ponto, referencia) > DISTANCIA_MAXIMA_PONTO_KM * 1000) {
    throw new ErroPresenca(`O ponto marcado fica a mais de ${DISTANCIA_MAXIMA_PONTO_KM} km da cidade da vaga. Confira o endereço.`, 'ponto');
  }
  return ponto;
}

/** Fora do raio (só alerta, usado na saída). */
const foraDoRaio = distanciaMetros => distanciaMetros !== null && distanciaMetros !== undefined && distanciaMetros > RAIO_CHEGADA_M;

// -------------------------------------------------------
// PIN de entrada: individual por contrato, do dia, temporário, de uso único,
// com tentativas limitadas. Guardado só como hash com sal.
// -------------------------------------------------------
function gerarPin() {
  return String(crypto.randomInt(0, 10 ** PIN_DIGITOS)).padStart(PIN_DIGITOS, '0');
}

function hashPin(pin, sal) {
  return crypto.createHash('sha256').update(`${sal}:${pin}`).digest('hex');
}

/** Registro a gravar ao gerar um PIN (o PIN em si só volta para a empresa, uma vez). */
function novoRegistroDePin({ pin, dia, agora, geradoPor }) {
  const sal = crypto.randomBytes(16).toString('hex');
  return { hash: hashPin(pin, sal), sal, dia, geradoEmMs: agora, expiraEmMs: agora + PIN_VALIDADE_MS, tentativas: 0, usadoEmMs: null, geradoPor };
}

/**
 * Confere o PIN digitado. Devolve { motivo, contarTentativa }:
 * motivo null = confere. contarTentativa = o erro conta para o limite.
 */
function conferirPin(registro, pin, { dia, agora }) {
  if (typeof pin !== 'string' || !new RegExp(`^\\d{${PIN_DIGITOS}}$`).test(pin)) {
    return { motivo: `Digite o PIN de entrada (${PIN_DIGITOS} números) que a empresa mostra no local.`, contarTentativa: false };
  }
  if (!registro) return { motivo: 'A empresa ainda não gerou o PIN de entrada de hoje. Peça no local.', contarTentativa: false };
  if (registro.dia !== dia) return { motivo: 'Este PIN não vale para hoje. Peça um novo à empresa.', contarTentativa: false };
  if (registro.usadoEmMs) return { motivo: 'Este PIN já foi usado. Peça um novo à empresa.', contarTentativa: false };
  if (agora > registro.expiraEmMs) return { motivo: 'O PIN venceu. Peça um novo à empresa.', contarTentativa: false };
  if ((registro.tentativas || 0) >= PIN_TENTATIVAS) return { motivo: 'Muitas tentativas erradas. Peça um novo PIN à empresa.', contarTentativa: false };
  const esperado = Buffer.from(registro.hash, 'hex');
  const digitado = Buffer.from(hashPin(pin, registro.sal), 'hex');
  if (esperado.length === digitado.length && crypto.timingSafeEqual(esperado, digitado)) return { motivo: null, contarTentativa: false };
  const restam = PIN_TENTATIVAS - (registro.tentativas || 0) - 1;
  return { motivo: restam > 0 ? `PIN incorreto. Restam ${restam} tentativa(s).` : 'PIN incorreto. Este PIN foi bloqueado; peça um novo à empresa.', contarTentativa: true };
}

// -------------------------------------------------------
// "Estou a caminho": acompanhamento autorizado, só no dia de trabalho, antes
// da entrada e por no máximo DESLOCAMENTO_DURACAO_MS. A posição é apagada na
// chegada (entrada) ou quando a pessoa para de compartilhar.
// -------------------------------------------------------
function motivoDeslocamentoRecusado({ acao, deslocamento, registroDoDia, agora }) {
  if (!ACOES_DESLOCAMENTO.includes(acao)) return 'Ação inválida.';
  if (registroDoDia && registroDoDia.entrada) return 'A entrada de hoje já foi registrada.';
  if (acao === 'iniciar') return null;
  if (!deslocamento || !deslocamento.ativo) return 'O acompanhamento não está ativo.';
  if (acao === 'atualizar' && agora > deslocamento.expiraEmMs) return 'O acompanhamento terminou. Toque em "Estou a caminho" de novo.';
  return null;
}

/** Atualização cedo demais é ignorada (não é erro): evita gravação a cada segundo. */
const atualizacaoCedoDemais = (deslocamento, agora) => Boolean(deslocamento && deslocamento.atualizadoEmMs && agora - deslocamento.atualizadoEmMs < DESLOCAMENTO_INTERVALO_MS);

// Limpeza do trajeto vencido (CONT-2b): a função agendada roda a cada 15 min
// e trata no máximo este número de trajetos por rodada.
const DESLOCAMENTO_LIMPEZA_LOTE = 200;
const COLECAO_DESLOCAMENTOS_ATIVOS = 'deslocamentos_ativos';

/** Id do índice de trajetos ativos (um por contrato por dia). */
const idDeslocamentoAtivo = (candidaturaId, dia) => `${candidaturaId}_${dia}`;

/**
 * Trajeto vencido sem a posição: mantém só os horários e quem encerrou.
 * Devolve null quando não há o que limpar (já limpo, ainda no prazo ou sem
 * trajeto), o que torna a limpeza segura para repetir.
 */
function deslocamentoEncerradoPorPrazo(deslocamento, agora) {
  if (!deslocamento || typeof deslocamento !== 'object') return null;
  const temPosicao = deslocamento.posicao != null || deslocamento.distanciaMetros != null;
  if (!deslocamento.ativo && !temPosicao) return null;
  const expira = Number(deslocamento.expiraEmMs);
  // Ativo e ainda no prazo: continua. Encerrado com posição esquecida: limpa já.
  if (deslocamento.ativo && Number.isFinite(expira) && expira > agora) return null;
  return {
    ...deslocamento,
    ativo: false,
    posicao: null,
    distanciaMetros: null,
    encerradoPor: deslocamento.encerradoPor || 'prazo',
    encerradoEmMs: deslocamento.encerradoEmMs || agora,
  };
}

module.exports = {
  DESLOCAMENTO_LIMPEZA_LOTE,
  COLECAO_DESLOCAMENTOS_ATIVOS,
  idDeslocamentoAtivo,
  deslocamentoEncerradoPorPrazo,
  RAIO_CHEGADA_M,
  PRECISAO_MAXIMA_M,
  PIN_DIGITOS,
  PIN_VALIDADE_MS,
  PIN_TENTATIVAS,
  DESLOCAMENTO_DURACAO_MS,
  DESLOCAMENTO_INTERVALO_MS,
  ACOES_DESLOCAMENTO,
  ORIGENS_PONTO,
  DISTANCIA_MAXIMA_PONTO_KM,
  ErroPresenca,
  validarPontoChegada,
  motivoPosicaoRecusada,
  foraDoRaio,
  gerarPin,
  hashPin,
  novoRegistroDePin,
  conferirPin,
  motivoDeslocamentoRecusado,
  atualizacaoCedoDemais,
};
