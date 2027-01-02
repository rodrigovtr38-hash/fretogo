// =========================================================
// NOME DO ARQUIVO: functions/lib/vagas-ajudante.js
// Fase E3 (T9): vagas de ajudante (mercado de Serviços, contratação por
// período), sem Firebase.
// - O cadastro do ajudante é o perfil de prestador da etapa 1.4
//   (prestadores/{uid}: funções, região com coordenadas, raio, disponibilidade
//   por dia, preferências de transporte e alimentação), aprovado pela Torre.
// - Vaga: funções, quantidade, datas, dias da semana, turno, local aproximado
//   (endereço exato só em privado/local), alimentação, transporte, EPIs e
//   remuneração por diária. A remuneração é só informativa: NÃO há cobrança,
//   taxa nem pagamento até a fase E5 (decisões CM3 a CM5).
// - Elegibilidade: cadastro aprovado, alguma função em comum, dentro do raio e
//   disponível no turno em todos os dias da semana da vaga.
// Cópia no app: src/lib/vagasAjudante.ts (tests/unit/vagas-ajudante.test.tsx).
// =========================================================

const { FUNCOES_PRESTADOR, DIAS_SEMANA, UFS } = require('./cadastro-regras');

class ErroVagaAjudante extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroVagaAjudante';
    this.campo = campo;
  }
}
const falhar = (mensagem, campo) => { throw new ErroVagaAjudante(mensagem, campo); };

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const LIMITE_DIAS_VAGA = 366;
const LIMITE_QUANTIDADE = 50;
const DIARIA_MINIMA = 30;
const DIARIA_MAXIMA = 3000;

const ALIMENTACAO_VAGA = Object.freeze(['fornecida', 'vale_refeicao', 'nao_fornecida']);
const TRANSPORTE_VAGA = Object.freeze(['fornecido', 'vale_transporte', 'nao_fornecido']);
const EPIS = Object.freeze(['bota', 'luva', 'capacete', 'colete', 'oculos', 'protetor_auricular', 'uniforme', 'mascara']);
// FEED-1: segmento da operação e esforço físico (opcionais: vagas antigas e o
// app antigo não mandam; a tela da empresa pede os dois).
const SEGMENTOS = Object.freeze(['logistica', 'varejo', 'industria', 'alimentos', 'construcao', 'eventos', 'agronegocio', 'outro']);
const ESFORCOS = Object.freeze(['leve', 'moderado', 'intenso']);
// getUTCDay(): 0 = domingo.
const DIA_POR_NUMERO = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']);
const NOME_DIA_CURTO = Object.freeze({ seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' });
const NOME_FUNCAO = Object.freeze({
  ajudante_geral: 'Ajudante geral', carga_descarga: 'Carga e descarga', conferente: 'Conferente',
  separador: 'Separador de pedidos', empilhadeira: 'Operador de empilhadeira', motorista_auxiliar: 'Motorista auxiliar',
});

function texto(valor, max, campo, { obrigatorio = false } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) falhar(`Campo obrigatório: ${campo}.`, campo);
    return null;
  }
  if (typeof valor !== 'string') falhar(`Campo inválido: ${campo}.`, campo);
  const limpo = valor.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!limpo) {
    if (obrigatorio) falhar(`Campo obrigatório: ${campo}.`, campo);
    return null;
  }
  if (limpo.length > max) falhar(`Campo ${campo} passa de ${max} caracteres.`, campo);
  return limpo;
}

function permitirSo(objeto, chaves, campo) {
  if (!objeto || typeof objeto !== 'object' || Array.isArray(objeto)) falhar(`Campo inválido: ${campo}.`, campo);
  for (const chave of Object.keys(objeto)) if (!chaves.includes(chave)) falhar(`Campo não permitido: ${campo}.${chave}.`, campo);
}

function data(valor, campo, nome) {
  if (typeof valor !== 'string' || !DATA.test(valor) || Number.isNaN(Date.parse(`${valor}T12:00:00Z`))) falhar(`Informe ${nome} (AAAA-MM-DD).`, campo);
  return valor;
}

function listaDe(valor, permitidos, campo, { minimo = 0, mensagem } = {}) {
  if (valor === undefined || valor === null) valor = [];
  if (!Array.isArray(valor)) falhar(`Campo inválido: ${campo}.`, campo);
  const unicos = [...new Set(valor)];
  if (unicos.some(v => !permitidos.includes(v))) falhar(`Valor não reconhecido em ${campo}.`, campo);
  if (unicos.length < minimo) falhar(mensagem || `Campo obrigatório: ${campo}.`, campo);
  return permitidos.filter(v => unicos.includes(v)); // ordem fixa
}

// Data de hoje no Brasil (America/Sao_Paulo), nunca em UTC: depois das 21 h
// o UTC já é o dia seguinte e recusava a vaga de hoje e a CNH que vence hoje.
function hojeIso(hoje = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(hoje);
}

/** Datas de `inicio` a `fim` que caem nos dias da semana escolhidos. */
function diasDeTrabalho(inicio, fim, diasDaSemana) {
  const datas = [];
  const fimMs = Date.parse(`${fim}T12:00:00Z`);
  for (let t = Date.parse(`${inicio}T12:00:00Z`); t <= fimMs; t += 86400000) {
    if (diasDaSemana.includes(DIA_POR_NUMERO[new Date(t).getUTCDay()])) datas.push(new Date(t).toISOString().slice(0, 10));
  }
  return datas;
}

const centavos = valor => Math.round(valor * 100) / 100;

/** Diária × dias × pessoas. Só informativo: sem taxa nem cobrança (fase E5). */
function remuneracaoDaVaga(valorDiaria, dias, quantidade) {
  return {
    forma: 'diaria',
    valorDiaria: centavos(valorDiaria),
    porProfissional: centavos(valorDiaria * dias),
    totalEstimado: centavos(valorDiaria * dias * quantidade),
    cobranca: 'nenhuma', // E5 decide taxa e pagamento (CM3 a CM5)
  };
}

function validarVagaAjudante(entrada, hoje = new Date()) {
  permitirSo(entrada, [
    'titulo', 'descricao', 'funcoes', 'quantidade', 'cidade', 'uf', 'local', 'inicio', 'fim', 'diasDaSemana', 'turno',
    'alimentacao', 'transporte', 'epis', 'episFornecidos', 'requisitos', 'valorDiaria', 'endereco', 'contato',
    'segmento', 'esforco',
  ], 'vaga');
  const titulo = texto(entrada.titulo, 80, 'titulo', { obrigatorio: true });
  const funcoes = listaDe(entrada.funcoes, FUNCOES_PRESTADOR, 'funcoes', { minimo: 1, mensagem: 'Escolha ao menos uma atividade.' });
  const quantidade = Number(entrada.quantidade);
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITE_QUANTIDADE) falhar(`Quantidade de ajudantes: de 1 a ${LIMITE_QUANTIDADE}.`, 'quantidade');

  const uf = String(texto(entrada.uf, 2, 'uf', { obrigatorio: true })).toUpperCase();
  if (!UFS.includes(uf)) falhar('UF inválida.', 'uf');
  const cidade = texto(entrada.cidade, 120, 'cidade', { obrigatorio: true });
  permitirSo(entrada.local, ['lat', 'lng'], 'local');
  const lat = Number(entrada.local.lat);
  const lng = Number(entrada.local.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -34 || lat > 6 || lng < -75 || lng > -28) {
    falhar('Confirme a localização do serviço (fora do Brasil ou ausente).', 'local');
  }

  const inicio = data(entrada.inicio, 'inicio', 'a data de início');
  const fim = data(entrada.fim, 'fim', 'a data de fim');
  if (inicio < hojeIso(hoje)) falhar('A data de início já passou.', 'inicio');
  if (fim < inicio) falhar('O fim precisa ser no dia do início ou depois.', 'fim');
  const corridos = Math.round((Date.parse(`${fim}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / 86400000) + 1;
  if (corridos > LIMITE_DIAS_VAGA) falhar('A vaga pode durar até 1 ano. Para mais tempo, publique de novo.', 'fim');
  const diasDaSemana = listaDe(entrada.diasDaSemana, DIAS_SEMANA, 'diasDaSemana', { minimo: 1, mensagem: 'Escolha ao menos um dia da semana.' });
  const datas = diasDeTrabalho(inicio, fim, diasDaSemana);
  if (datas.length === 0) falhar('Nenhum dia de trabalho entre as datas escolhidas. Confira os dias da semana.', 'diasDaSemana');

  permitirSo(entrada.turno, ['inicio', 'fim'], 'turno');
  const turno = { inicio: entrada.turno.inicio, fim: entrada.turno.fim };
  if (!HORARIO.test(turno.inicio) || !HORARIO.test(turno.fim)) falhar('Turno: use HH:MM.', 'turno');
  if (turno.inicio >= turno.fim) falhar('O turno precisa terminar depois de começar, no mesmo dia.', 'turno');

  if (!ALIMENTACAO_VAGA.includes(entrada.alimentacao)) falhar('Diga se a alimentação é fornecida.', 'alimentacao');
  if (!TRANSPORTE_VAGA.includes(entrada.transporte)) falhar('Diga se o transporte é fornecido.', 'transporte');
  const epis = listaDe(entrada.epis, EPIS, 'epis');
  if (entrada.episFornecidos !== undefined && typeof entrada.episFornecidos !== 'boolean') falhar('Campo inválido: episFornecidos.', 'episFornecidos');

  const opcional = (valor, permitidos, campo, mensagem) => {
    if (valor === undefined || valor === null || valor === '') return null;
    if (!permitidos.includes(valor)) falhar(mensagem, campo);
    return valor;
  };
  const segmento = opcional(entrada.segmento, SEGMENTOS, 'segmento', 'Segmento não reconhecido.');
  const esforco = opcional(entrada.esforco, ESFORCOS, 'esforco', 'Esforço físico não reconhecido.');

  const valorDiaria = Number(entrada.valorDiaria);
  if (!Number.isFinite(valorDiaria) || valorDiaria < DIARIA_MINIMA || valorDiaria > DIARIA_MAXIMA) {
    falhar(`Diária por ajudante: de R$ ${DIARIA_MINIMA} a R$ ${DIARIA_MAXIMA}.`, 'valorDiaria');
  }

  return {
    titulo,
    descricao: texto(entrada.descricao, 1000, 'descricao', { obrigatorio: true }),
    funcoes,
    quantidade,
    cidade,
    uf,
    // Público só com 2 casas (≈1 km): o endereço exato fica em privado/local.
    localAproximado: { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 },
    inicio,
    fim,
    diasDaSemana,
    dias: datas.length,
    turno,
    alimentacao: entrada.alimentacao,
    transporte: entrada.transporte,
    epis,
    episFornecidos: epis.length > 0 && entrada.episFornecidos === true,
    requisitos: texto(entrada.requisitos, 500, 'requisitos'),
    segmento,
    esforco,
    remuneracao: remuneracaoDaVaga(valorDiaria, datas.length, quantidade),
    privado: {
      endereco: texto(entrada.endereco, 200, 'endereco', { obrigatorio: true }),
      contato: texto(entrada.contato, 120, 'contato'),
      local: { lat, lng },
    },
  };
}

/** Distância em km (haversine), arredondada. */
function distanciaKm(a, b) {
  const rad = g => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)));
}

/** Dias da vaga em que o turno não cabe na disponibilidade declarada. */
function diasSemDisponibilidade(disponibilidade, vaga) {
  return (vaga.diasDaSemana || []).filter(dia => {
    const faixas = Array.isArray(disponibilidade?.[dia]) ? disponibilidade[dia] : [];
    return !faixas.some(f => f && f.inicio <= vaga.turno.inicio && f.fim >= vaga.turno.fim);
  });
}

/**
 * Pode `perfil` (prestadores/{uid}) se candidatar a `vaga` de ajudante?
 * Devolve null quando pode, ou o motivo (texto para a tela).
 */
function motivoDeInelegibilidadeAjudante(perfil, vaga) {
  if (!perfil) return 'Faça o cadastro de prestador para encontrar serviços.';
  const status = perfil.verificacao?.status;
  if (status !== 'aprovada') {
    if (status === 'recusada') return 'Seu cadastro de prestador foi recusado. Corrija e envie de novo.';
    if (status === 'suspensa') return 'Seu cadastro de prestador está suspenso. Fale com o suporte.';
    return 'Seu cadastro de prestador ainda está em análise pela Torre.';
  }
  const funcoes = Array.isArray(perfil.funcoes) ? perfil.funcoes : [];
  if (!(vaga.funcoes || []).some(f => funcoes.includes(f))) {
    return `Esta vaga pede: ${(vaga.funcoes || []).map(f => NOME_FUNCAO[f] || f).join(', ')}. Inclua a atividade no seu perfil se você faz esse trabalho.`;
  }
  const regiao = perfil.regiao || {};
  if (!Number.isFinite(regiao.lat) || !Number.isFinite(regiao.lng)) return 'Confirme a localização da sua região no perfil.';
  if (vaga.localAproximado) {
    const km = distanciaKm(regiao, vaga.localAproximado);
    const raio = Number(perfil.raioKm) || 0;
    if (km > raio) return `Fica a ${km} km da sua região; você atende até ${raio} km.`;
  }
  const faltam = diasSemDisponibilidade(perfil.disponibilidade, vaga);
  if (faltam.length > 0) {
    return `Você não está disponível no turno (${vaga.turno.inicio}–${vaga.turno.fim}) em: ${faltam.map(d => NOME_DIA_CURTO[d]).join(', ')}. Ajuste sua disponibilidade se puder.`;
  }
  return null;
}

module.exports = {
  ErroVagaAjudante,
  ALIMENTACAO_VAGA,
  TRANSPORTE_VAGA,
  EPIS,
  SEGMENTOS,
  ESFORCOS,
  LIMITE_QUANTIDADE,
  DIARIA_MINIMA,
  DIARIA_MAXIMA,
  diasDeTrabalho,
  remuneracaoDaVaga,
  validarVagaAjudante,
  distanciaKm,
  diasSemDisponibilidade,
  motivoDeInelegibilidadeAjudante,
};
