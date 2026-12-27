// =========================================================
// NOME DO ARQUIVO: functions/lib/contratos.js
// Fase E4 (E4-1): "Meu contrato" das contratações por período (motorista sem
// veículo e ajudante). Regras puras, sem Firebase.
//
// O contrato é a própria candidatura confirmada (candidaturas/{vagaId}_{uid}):
// não existe coleção paralela. Ela ganha:
//   candidaturas/{id}/presencas/{AAAA-MM-DD}  entrada e saída de cada dia
//   candidatura.presenca      resumo (dias com entrada, dias completos, último)
//   candidatura.status        'concluida' quando a empresa encerra
//   candidatura.avaliacaoDaEmpresa / avaliacaoDoProfissional
//
// Sem valores, taxas nem pagamento: isso é da E5 (decisões CM3 a CM5).
// Horário e data são sempre os do servidor, no fuso de São Paulo.
// =========================================================

const FUSO = 'America/Sao_Paulo';
const DIA_POR_NUMERO = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']);
const TIPOS_PRESENCA = Object.freeze(['entrada', 'saida']);
/** A entrada abre até 2 h antes do turno e fecha no fim dele. */
const TOLERANCIA_ENTRADA_MIN = 120;
const TIPOS_FOTO = Object.freeze({ 'image/jpeg': 'jpg', 'image/png': 'png' });
const TAMANHO_MAXIMO_FOTO = 2 * 1024 * 1024;
const NOTA_MINIMA = 1;
const NOTA_MAXIMA = 5;
const LIMITE_COMENTARIO = 500;

class ErroContrato extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroContrato';
    this.campo = campo || null;
  }
}

function falhar(mensagem, campo) {
  throw new ErroContrato(mensagem, campo);
}

/** Data (AAAA-MM-DD), hora (HH:MM) e dia da semana de um instante, no fuso de São Paulo. */
function momentoLocal(instante) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(instante)).map(p => [p.type, p.value]),
  );
  const data = `${partes.year}-${partes.month}-${partes.day}`;
  return { data, hora: `${partes.hour}:${partes.minute}`, diaSemana: DIA_POR_NUMERO[new Date(`${data}T12:00:00Z`).getUTCDay()] };
}

const minutos = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Horário de trabalho da vaga: `turno` (ajudante) ou `horario` (motorista). */
function horarioDaVaga(vaga) {
  const h = vaga.turno || vaga.horario;
  if (!h || typeof h.inicio !== 'string' || typeof h.fim !== 'string') return null;
  return { inicio: h.inicio, fim: h.fim };
}

/** A data é dia de trabalho? Ajudante: dentro do período e num dia da semana escolhido. Motorista: todo dia do período. */
function ehDiaDeTrabalho(vaga, data) {
  if (data < vaga.inicio || data > vaga.fim) return false;
  if (Array.isArray(vaga.diasDaSemana) && vaga.diasDaSemana.length > 0) {
    return vaga.diasDaSemana.includes(DIA_POR_NUMERO[new Date(`${data}T12:00:00Z`).getUTCDay()]);
  }
  return true;
}

/**
 * Pode registrar entrada ou saída agora? Devolve null ou o motivo, em português.
 * `registroDoDia` é o documento de presença de hoje (ou null).
 */
function motivoPresencaRecusada({ tipo, vaga, candidatura, registroDoDia, agora }) {
  if (!TIPOS_PRESENCA.includes(tipo)) return 'Registro inválido.';
  if (!candidatura || candidatura.status !== 'confirmada') return 'Só registra presença quem confirmou o serviço.';
  if (vaga.status === 'cancelada') return 'Este serviço foi cancelado.';
  const { data, hora } = momentoLocal(agora);
  if (!ehDiaDeTrabalho(vaga, data)) return 'Hoje não é um dia de trabalho deste serviço.';
  const horario = horarioDaVaga(vaga);
  if (tipo === 'entrada') {
    if (registroDoDia && registroDoDia.entrada) return 'A entrada de hoje já foi registrada.';
    if (horario) {
      if (minutos(hora) < minutos(horario.inicio) - TOLERANCIA_ENTRADA_MIN) return `A entrada abre 2 horas antes do início (${horario.inicio}).`;
      if (minutos(hora) > minutos(horario.fim)) return `O horário de hoje já terminou (${horario.fim}).`;
    }
    return null;
  }
  if (!registroDoDia || !registroDoDia.entrada) return 'Registre a entrada antes da saída.';
  if (registroDoDia.saida) return 'A saída de hoje já foi registrada.';
  return null;
}

/** Posição opcional enviada pelo aparelho: devolve {lat, lng, precisao} ou null. */
function validarPosicao(entrada) {
  if (entrada === undefined || entrada === null) return null;
  if (typeof entrada !== 'object') falhar('Localização inválida.', 'posicao');
  const desconhecidos = Object.keys(entrada).filter(k => !['lat', 'lng', 'precisao'].includes(k));
  if (desconhecidos.length) falhar('Localização inválida.', 'posicao');
  const lat = Number(entrada.lat);
  const lng = Number(entrada.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) falhar('Localização inválida.', 'posicao');
  let precisao = null;
  if (entrada.precisao !== undefined && entrada.precisao !== null) {
    precisao = Number(entrada.precisao);
    if (!Number.isFinite(precisao) || precisao < 0 || precisao > 100000) falhar('Localização inválida.', 'posicao');
    precisao = Math.round(precisao);
  }
  // 5 casas (~1 m) bastam; não guarda mais do que o necessário.
  return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, precisao };
}

/** Distância em metros (haversine). */
function distanciaMetros(a, b) {
  const rad = x => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
}

function assinaturaDeImagem(contentType, buffer) {
  if (contentType === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (contentType === 'image/png') return buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
}

/** Foto opcional da presença: devolve {contentType, extensao, buffer} ou null. */
function validarFoto(entrada) {
  if (entrada === undefined || entrada === null) return null;
  if (typeof entrada !== 'object') falhar('Foto inválida.', 'foto');
  const extensao = TIPOS_FOTO[entrada.contentType];
  if (!extensao) falhar('Envie a foto em JPG ou PNG.', 'foto');
  if (typeof entrada.conteudoBase64 !== 'string' || entrada.conteudoBase64.length === 0) falhar('Foto vazia.', 'foto');
  if (entrada.conteudoBase64.length > Math.ceil(TAMANHO_MAXIMO_FOTO / 3) * 4 + 4) falhar('Foto maior que 2 MB.', 'foto');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(entrada.conteudoBase64)) falhar('Foto corrompida.', 'foto');
  const buffer = Buffer.from(entrada.conteudoBase64, 'base64');
  if (buffer.length === 0 || buffer.length > TAMANHO_MAXIMO_FOTO) falhar('Foto maior que 2 MB.', 'foto');
  if (!assinaturaDeImagem(entrada.contentType, buffer)) falhar('O conteúdo não é uma foto válida.', 'foto');
  return { contentType: entrada.contentType, extensao, buffer };
}

/** Novo resumo de presença da candidatura depois de um registro. */
function resumoDepoisDoRegistro(resumoAtual, tipo, data) {
  const atual = resumoAtual || { dias: 0, completos: 0, ultimoDia: null };
  return {
    dias: atual.dias + (tipo === 'entrada' ? 1 : 0),
    completos: atual.completos + (tipo === 'saida' ? 1 : 0),
    ultimoDia: data,
  };
}

/** A empresa pode encerrar? Pede ao menos um dia com entrada e saída. */
function motivoConclusaoRecusada(candidatura) {
  if (!candidatura) return 'Contratação não encontrada.';
  if (candidatura.status === 'concluida') return 'Esta contratação já foi concluída.';
  if (candidatura.status !== 'confirmada') return 'Só conclui quem confirmou o serviço.';
  if (!candidatura.presenca || !(candidatura.presenca.completos > 0)) {
    return 'Ainda não há nenhum dia com entrada e saída. Se o serviço não aconteceu, cancele a vaga.';
  }
  return null;
}

/** Avaliação de 1 a 5, com comentário opcional. */
function validarAvaliacao(entrada) {
  const nota = Number(entrada && entrada.nota);
  if (!Number.isInteger(nota) || nota < NOTA_MINIMA || nota > NOTA_MAXIMA) falhar('Dê uma nota de 1 a 5.', 'nota');
  let comentario = null;
  if (entrada.comentario !== undefined && entrada.comentario !== null && entrada.comentario !== '') {
    if (typeof entrada.comentario !== 'string') falhar('Comentário inválido.', 'comentario');
    comentario = entrada.comentario.trim().slice(0, LIMITE_COMENTARIO) || null;
  }
  return { nota, comentario };
}

/** Média com uma casa a partir de {soma, quantidade}. */
function mediaDaReputacao(reputacao) {
  if (!reputacao || !(reputacao.quantidade > 0)) return null;
  return Math.round((reputacao.soma / reputacao.quantidade) * 10) / 10;
}

module.exports = {
  FUSO,
  TIPOS_PRESENCA,
  TOLERANCIA_ENTRADA_MIN,
  TIPOS_FOTO,
  TAMANHO_MAXIMO_FOTO,
  ErroContrato,
  momentoLocal,
  horarioDaVaga,
  ehDiaDeTrabalho,
  motivoPresencaRecusada,
  validarPosicao,
  distanciaMetros,
  validarFoto,
  resumoDepoisDoRegistro,
  motivoConclusaoRecusada,
  validarAvaliacao,
  mediaDaReputacao,
};
