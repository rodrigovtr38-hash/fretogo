'use strict';
// =========================================================
// E5-3a: repasse manual por diária (Serviços: ajudante e motorista sem veículo).
// Regra pura, sem Firebase. Desenho: docs/E5-3-4-arquitetura-financeira-comercial.md.
//
// - Cada dia trabalhado (entrada e saída registradas) gera UMA obrigação de
//   pagamento: repasses/{candidaturaId}_{dia}. Contrato de 5 dias = 5 obrigações.
// - Só existe obrigação quando a contratação entrou no modelo pré-pago
//   (candidatura.pagamentoEmpresa). Sem isso, nada muda (fase "sem cobrança").
// - A empresa aprova o dia ou contesta em até 24 h depois da saída. Sem
//   contestação, o dia vai sozinho para a fila da Torre. Contestação segura só
//   aquele dia.
// - O app NÃO faz Pix. A Torre faz o Pix na conta da empresa FRETOGO, registra
//   (valor, data, identificação, provedor, comprovante) e depois confere. Só a
//   conferência marca "pago".
// - Nada é apagado: cada tentativa e decisão vai para o histórico.
// - Fretes não usa este arquivo.
//
// Cópia no app: src/lib/repasses.ts (comparada em tests/unit/repasses.test.ts).
// =========================================================

const { cpfValido, cnpjValido } = require('./cadastro-regras');

const PRAZO_CONTESTACAO_MS = 24 * 60 * 60 * 1000;
const COLECAO = 'repasses';
const COLECAO_DADOS = 'dados_pagamento';
const COLECAO_TRANSACOES = 'repasses_transacoes';

/** Estado gravado. 'aberta' vira um estado efetivo pela função estadoEfetivo. */
const ESTADOS_GRAVADOS = Object.freeze(['aberta', 'contestado', 'em_processamento', 'pago', 'falha', 'cancelado']);

const ESTADOS = Object.freeze({
  aguardando_pagamento_empresa: 'Aguardando o pagamento da empresa',
  aguardando_confirmacao: 'Aguardando a confirmação da empresa',
  contestado: 'Contestado pela empresa',
  aguardando_dados_pagamento: 'Aguardando a chave Pix do profissional',
  pronto_para_repasse: 'Pronto para o Pix manual',
  em_processamento: 'Pix registrado, em conferência',
  pago: 'Pago e conferido',
  falha: 'Repasse com falha',
  cancelado: 'Cancelado (reembolso pendente)',
});

/** O que o profissional lê. Nunca diz que o dinheiro caiu antes de "pago". */
const TEXTO_PROFISSIONAL = Object.freeze({
  aguardando_pagamento_empresa: 'Dia registrado. O pagamento da empresa ainda não foi confirmado.',
  aguardando_confirmacao: 'Dia concluído. A empresa tem até 24 horas para confirmar.',
  contestado: 'A empresa contestou este dia. A Torre vai analisar.',
  aguardando_dados_pagamento: 'Cadastre sua chave Pix em Minha conta para receber.',
  pronto_para_repasse: 'Serviço concluído. O valor foi encaminhado à Torre para o Pix.',
  em_processamento: 'O Pix foi registrado e está em conferência.',
  pago: 'Pagamento feito e conferido.',
  falha: 'O Pix não foi concluído. A Torre vai refazer.',
  cancelado: 'Este dia foi cancelado pela Torre.',
});

const TIPOS_CHAVE_PIX = Object.freeze({
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Celular',
  aleatoria: 'Chave aleatória',
});

const ACOES_EMPRESA = Object.freeze(['aprovar', 'contestar']);
const ACOES_TORRE = Object.freeze(['liberar', 'cancelar', 'atualizar_beneficiario']);
const LIMITE_MOTIVO = 500;
const TAMANHO_MAXIMO_COMPROVANTE = 5 * 1024 * 1024;
const TIPOS_COMPROVANTE = Object.freeze({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' });

class ErroRepasse extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroRepasse';
    this.campo = campo || null;
  }
}
const falhar = (mensagem, campo) => { throw new ErroRepasse(mensagem, campo); };

const soDigitos = v => String(v || '').replace(/\D/g, '');

function idRepasse(candidaturaId, dia) {
  return `${candidaturaId}_${dia}`;
}

// ---------------------------------------------------------
// Dados de pagamento (chave Pix)
// ---------------------------------------------------------
function normalizarChave(tipo, chave) {
  const bruto = String(chave || '').trim();
  if (!bruto) falhar('Informe a chave Pix.', 'chave');
  switch (tipo) {
    case 'cpf': {
      const d = soDigitos(bruto);
      if (!cpfValido(d)) falhar('CPF da chave Pix inválido.', 'chave');
      return d;
    }
    case 'cnpj': {
      const d = soDigitos(bruto);
      if (!cnpjValido(d)) falhar('CNPJ da chave Pix inválido.', 'chave');
      return d;
    }
    case 'email': {
      const e = bruto.toLowerCase();
      if (e.length > 77 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) falhar('E-mail da chave Pix inválido.', 'chave');
      return e;
    }
    case 'telefone': {
      let d = soDigitos(bruto);
      if (d.length === 10 || d.length === 11) d = `55${d}`;
      if (!/^55\d{10,11}$/.test(d)) falhar('Celular da chave Pix inválido. Use DDD e número.', 'chave');
      return `+${d}`;
    }
    case 'aleatoria': {
      const a = bruto.toLowerCase();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(a)) falhar('Chave aleatória inválida.', 'chave');
      return a;
    }
    default:
      return falhar('Escolha o tipo da chave Pix.', 'tipoChave');
  }
}

/** Valida e normaliza os dados de pagamento enviados pelo profissional. */
function validarDadosPagamento(entrada) {
  const e = entrada || {};
  const tipoChave = e.tipoChave;
  if (!Object.prototype.hasOwnProperty.call(TIPOS_CHAVE_PIX, tipoChave)) falhar('Escolha o tipo da chave Pix.', 'tipoChave');
  const chave = normalizarChave(tipoChave, e.chave);
  const nomeTitular = String(e.nomeTitular || '').trim().replace(/\s+/g, ' ');
  if (nomeTitular.length < 3 || nomeTitular.length > 120) falhar('Informe o nome do titular da conta.', 'nomeTitular');
  const documento = soDigitos(e.documentoTitular);
  let tipoDocumento;
  if (documento.length === 11 && cpfValido(documento)) tipoDocumento = 'CPF';
  else if (documento.length === 14 && cnpjValido(documento)) tipoDocumento = 'CNPJ';
  else falhar('CPF ou CNPJ do titular inválido.', 'documentoTitular');
  // Chave CPF/CNPJ tem de ser do próprio titular.
  if ((tipoChave === 'cpf' || tipoChave === 'cnpj') && chave !== documento) {
    falhar('A chave Pix CPF ou CNPJ precisa ser do mesmo titular informado.', 'chave');
  }
  return { tipoChave, chave, nomeTitular, documentoTitular: documento, tipoDocumento };
}

function mascarar(texto, inicio, fim) {
  const s = String(texto || '');
  if (s.length <= inicio + fim) return '*'.repeat(s.length);
  return s.slice(0, inicio) + '*'.repeat(Math.min(6, s.length - inicio - fim)) + s.slice(s.length - fim);
}

/** Chave protegida para telas e listas. Nunca a chave inteira. */
function mascararChave(tipoChave, chave) {
  const c = String(chave || '');
  if (tipoChave === 'email') {
    const [usuario, dominio] = c.split('@');
    return `${mascarar(usuario, 1, 1)}@${dominio || ''}`;
  }
  if (tipoChave === 'telefone') return mascarar(c, 3, 4);
  if (tipoChave === 'aleatoria') return mascarar(c, 4, 4);
  return mascarar(c, 3, 2);
}

function mascararDocumento(documento) {
  return mascarar(documento, 3, 2);
}

/** Resumo público (para o próprio perfil e para as listas): sem chave inteira. */
function resumoDosDados(dados, versao) {
  return {
    versao,
    tipoChave: dados.tipoChave,
    chaveMascarada: mascararChave(dados.tipoChave, dados.chave),
    nomeTitular: dados.nomeTitular,
    documentoMascarado: mascararDocumento(dados.documentoTitular),
  };
}

// ---------------------------------------------------------
// Obrigação por diária
// ---------------------------------------------------------
function taxaDoDia(diariaCentavos, taxaBp) {
  return Math.floor((diariaCentavos * taxaBp + 5000) / 10000);
}

/**
 * Nova obrigação de um dia. `saidaEmMs` é a hora oficial da saída (servidor).
 * `beneficiario` é o resumo dos dados no momento (ou null).
 */
function novaObrigacao({ candidaturaId, cand, vaga, dia, diariaCentavos, taxaBp, saidaEmMs, beneficiario }) {
  if (!Number.isInteger(diariaCentavos) || diariaCentavos <= 0) falhar('Diária inválida.');
  return {
    id: idRepasse(candidaturaId, dia),
    candidaturaId,
    vagaId: cand.vagaId,
    organizacaoId: cand.organizacaoId,
    profissionalUid: cand.profissionalUid,
    profissionalNome: (cand.perfil && cand.perfil.nome) || null,
    modalidade: cand.tipo || (vaga && vaga.tipo) || null,
    tituloVaga: (vaga && vaga.titulo) || null,
    numeroContrato: (cand.contratoDigital && cand.contratoDigital.numero) || null,
    dia,
    valorCentavos: diariaCentavos,
    taxaBp,
    taxaCentavos: taxaDoDia(diariaCentavos, taxaBp),
    concluidoEmMs: saidaEmMs,
    liberaEmMs: saidaEmMs + PRAZO_CONTESTACAO_MS,
    estado: 'aberta',
    aprovadoEmMs: null,
    aprovadoPor: null,
    contestacao: null,
    beneficiario: beneficiario || null,
    tentativas: [],
    historico: [{ evento: 'criada', emMs: saidaEmMs }],
  };
}

/**
 * Estado que vale agora.
 * @param {object} o obrigação gravada
 * @param {{ pagamentoConfirmado: boolean, agoraMs: number }} ctx
 */
function estadoEfetivo(o, { pagamentoConfirmado, agoraMs }) {
  if (o.estado !== 'aberta') return o.estado;
  if (!pagamentoConfirmado) return 'aguardando_pagamento_empresa';
  if (!o.aprovadoEmMs && agoraMs < o.liberaEmMs) return 'aguardando_confirmacao';
  if (!o.beneficiario) return 'aguardando_dados_pagamento';
  return 'pronto_para_repasse';
}

/** Entrou na fila da Torre agora? (para avisar uma vez só) */
function entrouNaFila(anterior, atual) {
  return anterior !== 'pronto_para_repasse' && atual === 'pronto_para_repasse';
}

function pagamentoConfirmadoDe(cand) {
  return Boolean(cand && cand.pagamentoEmpresa && cand.pagamentoEmpresa.status === 'confirmado');
}

function validarMotivo(motivo, campo = 'motivo') {
  const m = String(motivo || '').trim();
  if (m.length < 5) falhar('Explique o motivo (pelo menos 5 letras).', campo);
  return m.slice(0, LIMITE_MOTIVO);
}

/** Decisão da empresa sobre um dia. Devolve a mensagem de recusa ou null. */
function motivoDecisaoEmpresaRecusada(acao, o, efetivo, agoraMs) {
  if (!ACOES_EMPRESA.includes(acao)) return 'Ação inválida.';
  if (o.estado !== 'aberta') return 'Este dia já foi decidido.';
  if (o.aprovadoEmMs) return 'Este dia já foi aprovado.';
  if (acao === 'contestar' && agoraMs >= o.liberaEmMs) return 'O prazo de 24 horas para contestar este dia terminou. Fale com a Torre.';
  if (acao === 'aprovar' && efetivo === 'pronto_para_repasse') return 'Este dia já está na fila de pagamento.';
  return null;
}

/** Decisão da Torre. */
function motivoDecisaoTorreRecusada(acao, o) {
  if (!ACOES_TORRE.includes(acao)) return 'Ação inválida.';
  if (acao === 'liberar' && o.estado !== 'contestado') return 'Só um dia contestado pode ser liberado.';
  if (acao === 'cancelar' && !['aberta', 'contestado', 'falha'].includes(o.estado)) return 'Este dia não pode mais ser cancelado.';
  if (acao === 'atualizar_beneficiario' && !['aberta', 'falha'].includes(o.estado)) return 'A chave só pode ser trocada antes de um Pix registrado.';
  return null;
}

/** Identificação da transação, do jeito que o provedor mostra. */
function validarIdTransacao(id) {
  const s = String(id || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9-]{8,64}$/.test(s)) falhar('Identificação da transação inválida (8 a 64 letras e números).', 'idTransacao');
  return s;
}

/**
 * Registro do Pix manual feito pela Torre.
 * @returns {{ valorCentavos, dataHoraMs, idTransacao, provedor }}
 */
function validarRegistroManual(entrada, o, agoraMs) {
  const e = entrada || {};
  const valor = Number(e.valorCentavos);
  if (!Number.isInteger(valor) || valor <= 0) falhar('Informe o valor enviado.', 'valorCentavos');
  if (valor !== o.valorCentavos) falhar(`O valor enviado precisa ser igual ao devido deste dia (${valor} ≠ ${o.valorCentavos} centavos).`, 'valorCentavos');
  const dataHoraMs = Date.parse(e.dataHora);
  if (!Number.isFinite(dataHoraMs)) falhar('Informe a data e a hora do Pix.', 'dataHora');
  if (dataHoraMs > agoraMs + 5 * 60 * 1000) falhar('A data do Pix não pode estar no futuro.', 'dataHora');
  if (dataHoraMs < o.concluidoEmMs) falhar('A data do Pix é anterior ao dia trabalhado.', 'dataHora');
  const idTransacao = validarIdTransacao(e.idTransacao);
  const provedor = String(e.provedor || '').trim().replace(/\s+/g, ' ');
  if (provedor.length < 2 || provedor.length > 60) falhar('Informe o banco ou provedor de origem.', 'provedor');
  return { valorCentavos: valor, dataHoraMs, idTransacao, provedor };
}

function motivoRegistroRecusado(efetivo) {
  if (efetivo === 'pronto_para_repasse' || efetivo === 'falha') return null;
  if (efetivo === 'em_processamento') return 'Já existe um Pix registrado para este dia, aguardando conferência.';
  if (efetivo === 'pago') return 'Este dia já foi pago.';
  return `Este dia ainda não está pronto para o Pix (${ESTADOS[efetivo] || efetivo}).`;
}

/** Chave única da transação (impede usar o mesmo comprovante em dois dias). */
function chaveTransacao(provedor, idTransacao) {
  return `${String(provedor).trim().toLowerCase()}|${idTransacao}`;
}

/** Resumo para a fila e o painel da Torre (valores em centavos). */
function resumoDaFila(itens) {
  const r = { pendentes: 0, valorPendenteCentavos: 0, emProcessamento: 0, pagos: 0, valorPagoCentavos: 0, contestados: 0, falhas: 0, aguardando: 0 };
  for (const i of itens) {
    if (i.efetivo === 'pronto_para_repasse') { r.pendentes += 1; r.valorPendenteCentavos += i.valorCentavos; }
    else if (i.efetivo === 'em_processamento') r.emProcessamento += 1;
    else if (i.efetivo === 'pago') { r.pagos += 1; r.valorPagoCentavos += i.valorCentavos; }
    else if (i.efetivo === 'contestado') r.contestados += 1;
    else if (i.efetivo === 'falha') r.falhas += 1;
    else if (i.efetivo !== 'cancelado') r.aguardando += 1;
  }
  return r;
}

/** Visão do profissional: valor dele e situação, sem taxa, sem comprovante. */
function paraProfissional(o, efetivo) {
  return {
    id: o.id, vagaId: o.vagaId, dia: o.dia, tituloVaga: o.tituloVaga, modalidade: o.modalidade,
    valorCentavos: o.valorCentavos, estado: efetivo, texto: TEXTO_PROFISSIONAL[efetivo] || '',
    pagoEmMs: o.pagoEmMs || null,
    liberaEmMs: o.liberaEmMs,
  };
}

/** Visão da empresa: valor, taxa, prazo e contestação. Sem chave nem comprovante. */
function paraEmpresa(o, efetivo) {
  return {
    id: o.id, vagaId: o.vagaId, dia: o.dia, tituloVaga: o.tituloVaga, modalidade: o.modalidade,
    profissionalUid: o.profissionalUid, profissionalNome: o.profissionalNome, numeroContrato: o.numeroContrato,
    valorCentavos: o.valorCentavos, taxaCentavos: o.taxaCentavos, estado: efetivo, rotulo: ESTADOS[efetivo] || efetivo,
    liberaEmMs: o.liberaEmMs, aprovadoEmMs: o.aprovadoEmMs || null,
    contestacao: o.contestacao ? { motivo: o.contestacao.motivo, emMs: o.contestacao.emMs, resolucao: o.contestacao.resolucao || null } : null,
    pagoEmMs: o.pagoEmMs || null,
  };
}

/** Visão da Torre: tudo, menos a chave inteira (só por lerDadosPagamento, auditado). */
function paraTorre(o, efetivo, agoraMs) {
  const ultima = o.tentativas && o.tentativas.length ? o.tentativas[o.tentativas.length - 1] : null;
  return {
    ...paraEmpresa(o, efetivo),
    concluidoEmMs: o.concluidoEmMs,
    aguardandoHa: efetivo === 'pronto_para_repasse' ? Math.max(0, agoraMs - Math.max(o.liberaEmMs, o.aprovadoEmMs || 0)) : null,
    beneficiario: o.beneficiario,
    tentativas: (o.tentativas || []).map(t => ({
      numero: t.numero, valorCentavos: t.valorCentavos, dataHoraMs: t.dataHoraMs, idTransacao: t.idTransacao, provedor: t.provedor,
      registradoPor: t.registradoPor, registradoEmMs: t.registradoEmMs, conferencia: t.conferencia || null,
    })),
    ultimaTentativa: ultima ? ultima.numero : null,
    historico: o.historico || [],
  };
}

module.exports = {
  PRAZO_CONTESTACAO_MS,
  COLECAO,
  COLECAO_DADOS,
  COLECAO_TRANSACOES,
  ESTADOS_GRAVADOS,
  ESTADOS,
  TEXTO_PROFISSIONAL,
  TIPOS_CHAVE_PIX,
  ACOES_EMPRESA,
  ACOES_TORRE,
  TAMANHO_MAXIMO_COMPROVANTE,
  TIPOS_COMPROVANTE,
  ErroRepasse,
  idRepasse,
  normalizarChave,
  validarDadosPagamento,
  mascararChave,
  mascararDocumento,
  resumoDosDados,
  taxaDoDia,
  novaObrigacao,
  estadoEfetivo,
  entrouNaFila,
  pagamentoConfirmadoDe,
  validarMotivo,
  motivoDecisaoEmpresaRecusada,
  motivoDecisaoTorreRecusada,
  validarIdTransacao,
  validarRegistroManual,
  motivoRegistroRecusado,
  chaveTransacao,
  resumoDaFila,
  paraProfissional,
  paraEmpresa,
  paraTorre,
};
