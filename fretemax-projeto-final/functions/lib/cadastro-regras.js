// =========================================================
// NOME DO ARQUIVO: functions/lib/cadastro-regras.js
// Etapa 1.1: regras puras do cadastro único (sem Firebase).
// Usadas por functions/modulos/cadastro.js e cobertas por
// tests/unit/cadastro-regras.test.ts. Modelo: docs/modelo-dados-1.1.md.
// =========================================================

// Versão dos termos registrada no consentimento. Os textos jurídicos ainda
// estão pendentes (decisão J6); ao publicá-los, trocar esta versão.
const { CAPACIDADES, capacidadesLegadas, papeisEModulos } = require('./capacidades');

const VERSAO_TERMOS = '2026-12-v0-pendente-juridico';

const PAPEIS = Object.freeze(['dono', 'gestor', 'operador', 'financeiro']);
const STATUS_MEMBRO = Object.freeze(['ativo', 'suspenso']);
const STATUS_VERIFICACAO = Object.freeze(['pendente', 'aprovada', 'recusada', 'suspensa']);
const STATUS_ATIVIDADE = Object.freeze(['pendente', 'aprovado', 'recusado', 'suspenso']);

// Matriz padrão de permissões (docs/modelo-dados-1.1.md, seção 3).
const PERMISSOES = Object.freeze({
  dono: Object.freeze(['org.ver', 'org.editar', 'membros.ver', 'membros.gerir_equipe', 'membros.gerir_lideranca', 'operacoes.publicar', 'financeiro.ver', 'verificacao.solicitar']),
  gestor: Object.freeze(['org.ver', 'org.editar', 'membros.ver', 'membros.gerir_equipe', 'operacoes.publicar', 'verificacao.solicitar']),
  operador: Object.freeze(['org.ver', 'operacoes.publicar']),
  financeiro: Object.freeze(['org.ver', 'financeiro.ver']),
});

// Papéis que cada nível pode gerir (adicionar, mudar, suspender, remover).
const PAPEIS_DE_EQUIPE = Object.freeze(['operador', 'financeiro']);
const PAPEIS_DE_LIDERANCA = Object.freeze(['dono', 'gestor']);

// Listas iniciais do perfil de prestador: PENDENTES DE VALIDAÇÃO DO PRODUTO.
const FUNCOES_PRESTADOR = Object.freeze([
  'ajudante_geral', 'carga_descarga', 'conferente', 'separador', 'empilhadeira', 'motorista_auxiliar',
]);
const TRANSPORTE_PRESTADOR = Object.freeze(['proprio', 'publico', 'fornecido_pela_empresa']);
// UX-4c: como a pessoa se locomove, várias opções (como na PX). Opcional:
// perfil antigo só tem `transporte`. Quando vem, o servidor deriva o
// `transporte` (usado na candidatura e no contrato) a partir dela.
const LOCOMOCAO_PRESTADOR = Object.freeze(['carro_proprio', 'moto_propria', 'bicicleta', 'transporte_publico', 'aplicativo', 'a_pe', 'so_transporte_da_empresa']);

/** transporte antigo a partir da locomoção: só com a empresa > veículo próprio > o resto. */
function transporteDaLocomocao(locomocao) {
  if (locomocao.includes('so_transporte_da_empresa')) return 'fornecido_pela_empresa';
  if (locomocao.includes('carro_proprio') || locomocao.includes('moto_propria')) return 'proprio';
  return 'publico';
}
const ALIMENTACAO_PRESTADOR = Object.freeze(['propria', 'fornecida_pela_empresa', 'indiferente']);
// FEED-2: preferências de turno e de duração (opcionais; perfil antigo = indiferente).
const TURNO_PREFERIDO = Object.freeze(['diurno', 'noturno', 'indiferente']);
const DURACAO_PREFERIDA = Object.freeze(['curtinho', 'curto', 'medio', 'longo', 'indiferente']);
const DIAS_SEMANA = Object.freeze(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']);
const UFS = Object.freeze([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
  'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);
const TIPOS_DOCUMENTO_VERIFICACAO = Object.freeze([
  'cartao_cnpj', 'contrato_social', 'documento_identidade', 'comprovante_endereco', 'certificado', 'outro',
  // Fase E3 (T4): documentos do veículo da frota.
  'crlv', 'rntrc',
  // Fase E3 (T5): foto da CNH do motorista sem veículo (a Torre confere).
  'cnh',
]);

// Etapa 1.4: arquivos de documentos enviados pelo servidor (Admin SDK).
// Só imagem JPEG/PNG ou PDF, até 4 MB. O conteúdo é conferido pela assinatura
// do arquivo, não só pelo tipo informado pelo navegador.
const TIPOS_ARQUIVO_DOCUMENTO = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
});
const TAMANHO_MAXIMO_DOCUMENTO = 4 * 1024 * 1024;
// Limite de arquivos guardados por pessoa em verificacoes/{uid}/ (contra abuso).
const LIMITE_ARQUIVOS_POR_USUARIO = 30;
// Decisões da Torre sobre o cadastro legado do motorista (motoristas_cadastros.status).
const DECISOES_MOTORISTA = Object.freeze(['aprovado', 'rejeitado']);

class ErroValidacao extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroValidacao';
    this.campo = campo;
  }
}

const falhar = (mensagem, campo) => { throw new ErroValidacao(mensagem, campo); };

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
  if (limpo.length > max) falhar(`Campo ${campo} excede ${max} caracteres.`, campo);
  return limpo;
}

const somenteDigitos = valor => (typeof valor === 'string' || typeof valor === 'number' ? String(valor).replace(/\D/g, '') : '');

function cpfValido(valor) {
  const d = somenteDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (base, pesoInicial) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(d.slice(0, 9), 10) === Number(d[9]) && digito(d.slice(0, 10), 11) === Number(d[10]);
}

function cnpjValido(valor) {
  const d = somenteDigitos(valor);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = base => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = base.split('').reduce((acc, n, i) => acc + Number(n) * pesos[i], 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(d.slice(0, 12)) === Number(d[12]) && digito(d.slice(0, 13)) === Number(d[13]);
}

function validarTelefone(valor, campo = 'telefone', { obrigatorio = true } = {}) {
  if ((valor === undefined || valor === null || valor === '') && !obrigatorio) return null;
  const d = somenteDigitos(valor);
  // DDD + número (10 ou 11 dígitos), opcionalmente com 55 na frente.
  const nacional = d.length >= 12 && d.startsWith('55') ? d.slice(2) : d;
  if (nacional.length < 10 || nacional.length > 11) falhar('Telefone inválido: informe DDD e número.', campo);
  return nacional;
}

function validarEmail(valor, campo = 'email') {
  const limpo = texto(valor, 160, campo);
  if (limpo === null) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) falhar('E-mail inválido.', campo);
  return limpo.toLowerCase();
}

function validarDocumentoOrganizacao(tipoDocumento, documento) {
  if (tipoDocumento !== 'CNPJ' && tipoDocumento !== 'CPF') falhar('tipoDocumento deve ser CNPJ ou CPF.', 'tipoDocumento');
  const d = somenteDigitos(documento);
  const ok = tipoDocumento === 'CNPJ' ? cnpjValido(d) : cpfValido(d);
  if (!ok) falhar(`${tipoDocumento} inválido.`, 'documento');
  return d;
}

function validarEndereco(valor) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'object' || Array.isArray(valor)) falhar('Endereço inválido.', 'endereco');
  const uf = texto(valor.uf, 2, 'endereco.uf');
  if (uf !== null && !UFS.includes(uf.toUpperCase())) falhar('UF inválida.', 'endereco.uf');
  const cep = valor.cep === undefined || valor.cep === null || valor.cep === '' ? null : somenteDigitos(valor.cep);
  if (cep !== null && cep.length !== 8) falhar('CEP inválido.', 'endereco.cep');
  return {
    cep,
    logradouro: texto(valor.logradouro, 160, 'endereco.logradouro'),
    numero: texto(valor.numero, 20, 'endereco.numero'),
    bairro: texto(valor.bairro, 120, 'endereco.bairro'),
    cidade: texto(valor.cidade, 120, 'endereco.cidade'),
    uf: uf ? uf.toUpperCase() : null,
  };
}

function validarBooleanos(valor, chaves, campo) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) falhar(`Campo inválido: ${campo}.`, campo);
  const resultado = {};
  for (const chave of chaves) {
    if (valor[chave] !== undefined && typeof valor[chave] !== 'boolean') falhar(`Campo inválido: ${campo}.${chave}.`, campo);
    resultado[chave] = valor[chave] === true;
  }
  for (const chave of Object.keys(valor)) {
    if (!chaves.includes(chave)) falhar(`Campo não permitido: ${campo}.${chave}.`, campo);
  }
  return resultado;
}

/** Dados editáveis da organização. `criacao` inclui documento e exige os obrigatórios. */
function validarDadosOrganizacao(entrada, { criacao = false } = {}) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) falhar('Dados da organização inválidos.', 'organizacao');
  const permitidos = ['razaoSocial', 'nomeFantasia', 'telefone', 'email', 'endereco', 'papeis', 'modulos', 'capacidades'];
  if (criacao) permitidos.push('tipoDocumento', 'documento');
  for (const chave of Object.keys(entrada)) {
    if (!permitidos.includes(chave)) falhar(`Campo não permitido: ${chave}.`, chave);
  }

  const dados = {};
  if (criacao || entrada.razaoSocial !== undefined) dados.razaoSocial = texto(entrada.razaoSocial, 160, 'razaoSocial', { obrigatorio: true });
  if (entrada.nomeFantasia !== undefined) dados.nomeFantasia = texto(entrada.nomeFantasia, 160, 'nomeFantasia');
  if (criacao || entrada.telefone !== undefined) dados.telefone = validarTelefone(entrada.telefone);
  if (entrada.email !== undefined) dados.email = validarEmail(entrada.email);
  if (entrada.endereco !== undefined) dados.endereco = validarEndereco(entrada.endereco);
  if (entrada.capacidades !== undefined) {
    // Fase E2: o app novo manda o que a empresa faz; papeis e modulos são derivados.
    if (entrada.papeis !== undefined || entrada.modulos !== undefined) {
      falhar('Envie as atividades da empresa ou papéis e módulos, não os dois.', 'capacidades');
    }
    dados.capacidades = validarBooleanos(entrada.capacidades, CAPACIDADES, 'capacidades');
    if (!CAPACIDADES.some(chave => dados.capacidades[chave])) falhar('Escolha ao menos uma atividade da empresa.', 'capacidades');
    Object.assign(dados, papeisEModulos(dados.capacidades));
  } else {
    // App antigo (PWA ainda não atualizado): continua aceito como antes.
    if (criacao || entrada.papeis !== undefined) {
      dados.papeis = validarBooleanos(entrada.papeis ?? {}, ['contratante', 'prestadora'], 'papeis');
      if (!dados.papeis.contratante && !dados.papeis.prestadora) falhar('Marque contratante, prestadora ou os dois.', 'papeis');
    }
    if (criacao || entrada.modulos !== undefined) {
      dados.modulos = validarBooleanos(entrada.modulos ?? {}, ['fretes', 'servicos'], 'modulos');
      if (!dados.modulos.fretes && !dados.modulos.servicos) falhar('Ative Fretes, Serviços ou os dois.', 'modulos');
    }
    if (criacao) dados.capacidades = capacidadesLegadas(dados.papeis, dados.modulos);
  }
  if (criacao) {
    dados.tipoDocumento = entrada.tipoDocumento;
    dados.documento = validarDocumentoOrganizacao(entrada.tipoDocumento, entrada.documento);
  }
  return dados;
}

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

function validarDisponibilidade(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) falhar('Disponibilidade inválida.', 'disponibilidade');
  const resultado = {};
  for (const chave of Object.keys(valor)) {
    if (!DIAS_SEMANA.includes(chave)) falhar(`Dia inválido: ${chave}.`, 'disponibilidade');
  }
  let algumHorario = false;
  for (const dia of DIAS_SEMANA) {
    const faixas = valor[dia] ?? [];
    if (!Array.isArray(faixas) || faixas.length > 3) falhar(`Até 3 faixas de horário por dia (${dia}).`, 'disponibilidade');
    resultado[dia] = faixas.map(faixa => {
      if (!faixa || !HORARIO.test(faixa.inicio) || !HORARIO.test(faixa.fim) || faixa.inicio >= faixa.fim) {
        falhar(`Horário inválido em ${dia}: use HH:MM e início antes do fim.`, 'disponibilidade');
      }
      algumHorario = true;
      return { inicio: faixa.inicio, fim: faixa.fim };
    });
  }
  if (!algumHorario) falhar('Informe ao menos uma faixa de disponibilidade.', 'disponibilidade');
  return resultado;
}

function validarRegiao(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) falhar('Região inválida.', 'regiao');
  const cidade = texto(valor.cidade, 120, 'regiao.cidade', { obrigatorio: true });
  const uf = texto(valor.uf, 2, 'regiao.uf', { obrigatorio: true }).toUpperCase();
  if (!UFS.includes(uf)) falhar('UF inválida.', 'regiao.uf');
  const lat = Number(valor.lat);
  const lng = Number(valor.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -34 || lat > 6 || lng < -75 || lng > -28) {
    falhar('Coordenadas da região fora do Brasil.', 'regiao');
  }
  return { cidade, uf, lat, lng };
}

/** Perfil do prestador (sem vínculo, que depende de consulta ao banco). */
function validarPerfilPrestador(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) falhar('Perfil inválido.', 'perfil');
  const permitidos = ['funcoes', 'regiao', 'raioKm', 'disponibilidade', 'preferencias', 'vinculo', 'cpf'];
  for (const chave of Object.keys(entrada)) {
    if (!permitidos.includes(chave)) falhar(`Campo não permitido: ${chave}.`, chave);
  }

  if (!Array.isArray(entrada.funcoes) || entrada.funcoes.length === 0) falhar('Informe ao menos uma função.', 'funcoes');
  const funcoes = [...new Set(entrada.funcoes)];
  if (funcoes.some(f => !FUNCOES_PRESTADOR.includes(f))) falhar('Função não reconhecida.', 'funcoes');

  const raioKm = Number(entrada.raioKm);
  if (!Number.isInteger(raioKm) || raioKm < 1 || raioKm > 200) falhar('Raio de atendimento deve ser de 1 a 200 km.', 'raioKm');

  const pref = entrada.preferencias;
  if (!pref || typeof pref !== 'object') falhar('Preferências obrigatórias.', 'preferencias');
  let locomocao = null;
  if (pref.locomocao !== undefined) {
    if (!Array.isArray(pref.locomocao) || pref.locomocao.length === 0) falhar('Marque ao menos uma forma de locomoção.', 'preferencias.locomocao');
    locomocao = [...new Set(pref.locomocao)];
    if (locomocao.some(l => !LOCOMOCAO_PRESTADOR.includes(l))) falhar('Forma de locomoção não reconhecida.', 'preferencias.locomocao');
    if (locomocao.includes('so_transporte_da_empresa') && locomocao.length > 1) falhar('"Só com transporte da empresa" não combina com outras opções.', 'preferencias.locomocao');
  }
  const transporte = locomocao ? transporteDaLocomocao(locomocao) : pref.transporte;
  if (!TRANSPORTE_PRESTADOR.includes(transporte)) falhar('Preferência de transporte inválida.', 'preferencias.transporte');
  if (!ALIMENTACAO_PRESTADOR.includes(pref.alimentacao)) falhar('Preferência de alimentação inválida.', 'preferencias.alimentacao');
  for (const chave of Object.keys(pref)) {
    if (!['transporte', 'locomocao', 'alimentacao', 'turno', 'duracao', 'feriados'].includes(chave)) falhar(`Campo não permitido: preferencias.${chave}.`, 'preferencias');
  }
  const turno = pref.turno ?? 'indiferente';
  if (!TURNO_PREFERIDO.includes(turno)) falhar('Preferência de turno inválida.', 'preferencias.turno');
  const duracao = pref.duracao ?? 'indiferente';
  if (!DURACAO_PREFERIDA.includes(duracao)) falhar('Preferência de duração inválida.', 'preferencias.duracao');
  if (pref.feriados !== undefined && typeof pref.feriados !== 'boolean') falhar('Preferência de feriados inválida.', 'preferencias.feriados');

  let cpf = null;
  if (entrada.cpf !== undefined && entrada.cpf !== null && entrada.cpf !== '') {
    if (!cpfValido(entrada.cpf)) falhar('CPF inválido.', 'cpf');
    cpf = somenteDigitos(entrada.cpf);
  }

  const vinculo = entrada.vinculo ?? { tipo: 'autonomo' };
  if (vinculo.tipo !== 'autonomo' && vinculo.tipo !== 'organizacao') falhar('Vínculo inválido.', 'vinculo');
  if (vinculo.tipo === 'organizacao' && !idValido(vinculo.organizacaoId)) falhar('Organização do vínculo inválida.', 'vinculo');

  return {
    funcoes,
    regiao: validarRegiao(entrada.regiao),
    raioKm,
    disponibilidade: validarDisponibilidade(entrada.disponibilidade),
    preferencias: { transporte, ...(locomocao ? { locomocao } : {}), alimentacao: pref.alimentacao, turno, duracao, feriados: pref.feriados === true },
    vinculo: vinculo.tipo === 'autonomo' ? { tipo: 'autonomo' } : { tipo: 'organizacao', organizacaoId: vinculo.organizacaoId },
    cpf,
  };
}

function idValido(valor) {
  return typeof valor === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(valor);
}

function temPermissao(papel, permissao) {
  return Boolean(PERMISSOES[papel]?.includes(permissao));
}

/**
 * Pode `ator` (papel de quem age) gerir um membro com `papelAlvo`, levando-o a `papelNovo`?
 * Dono gere todos; gestor só a equipe (operador e financeiro), nos dois lados.
 */
function podeGerirMembro(papelAtor, papelAlvo, papelNovo) {
  const envolvidos = [papelAlvo, papelNovo].filter(Boolean);
  if (envolvidos.some(p => !PAPEIS.includes(p))) return false;
  if (temPermissao(papelAtor, 'membros.gerir_lideranca')) return true;
  if (temPermissao(papelAtor, 'membros.gerir_equipe')) return envolvidos.every(p => PAPEIS_DE_EQUIPE.includes(p));
  return false;
}

function validarDocumentosVerificacao(lista, uid) {
  if (!Array.isArray(lista) || lista.length === 0 || lista.length > 10) falhar('Envie de 1 a 10 documentos.', 'documentos');
  return lista.map((item, i) => {
    if (!item || !TIPOS_DOCUMENTO_VERIFICACAO.includes(item.tipo)) falhar(`Tipo de documento inválido (${i + 1}).`, 'documentos');
    const caminho = texto(item.caminho, 300, 'documentos.caminho', { obrigatorio: true });
    // Só caminho interno do Storage, dentro da pasta do próprio usuário. URLs nunca.
    const prefixo = `verificacoes/${uid}/`;
    if (!caminho.startsWith(prefixo) || caminho.includes('..') || /^[a-z]+:\/\//i.test(caminho) || !/^[A-Za-z0-9_./-]+$/.test(caminho)) {
      falhar(`Caminho do documento deve ficar em ${prefixo}.`, 'documentos');
    }
    return { tipo: item.tipo, caminho };
  });
}

function assinaturaConfere(contentType, buffer) {
  if (contentType === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (contentType === 'image/png') return buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (contentType === 'application/pdf') return buffer.length > 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';
  return false;
}

/** Arquivo de documento enviado ao servidor: tipo, formato, tamanho e conteúdo. */
function validarArquivoDocumento(entrada) {
  if (!entrada || typeof entrada !== 'object') falhar('Arquivo inválido.', 'arquivo');
  if (!TIPOS_DOCUMENTO_VERIFICACAO.includes(entrada.tipo)) falhar('Tipo de documento inválido.', 'tipo');
  const extensao = TIPOS_ARQUIVO_DOCUMENTO[entrada.contentType];
  if (!extensao) falhar('Envie uma foto (JPG ou PNG) ou um PDF.', 'contentType');
  if (typeof entrada.conteudoBase64 !== 'string' || entrada.conteudoBase64.length === 0) falhar('Arquivo vazio.', 'arquivo');
  // base64 ocupa 4/3 do tamanho: recusa cedo o que certamente passa do limite.
  if (entrada.conteudoBase64.length > Math.ceil(TAMANHO_MAXIMO_DOCUMENTO / 3) * 4 + 4) falhar('Arquivo maior que 4 MB.', 'arquivo');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(entrada.conteudoBase64)) falhar('Arquivo corrompido.', 'arquivo');
  const buffer = Buffer.from(entrada.conteudoBase64, 'base64');
  if (buffer.length === 0) falhar('Arquivo vazio.', 'arquivo');
  if (buffer.length > TAMANHO_MAXIMO_DOCUMENTO) falhar('Arquivo maior que 4 MB.', 'arquivo');
  if (!assinaturaConfere(entrada.contentType, buffer)) falhar('O conteúdo do arquivo não corresponde ao formato informado.', 'arquivo');
  return { tipo: entrada.tipo, contentType: entrada.contentType, extensao, buffer };
}

module.exports = {
  VERSAO_TERMOS,
  PAPEIS,
  STATUS_MEMBRO,
  STATUS_VERIFICACAO,
  STATUS_ATIVIDADE,
  PERMISSOES,
  PAPEIS_DE_EQUIPE,
  PAPEIS_DE_LIDERANCA,
  FUNCOES_PRESTADOR,
  TRANSPORTE_PRESTADOR,
  LOCOMOCAO_PRESTADOR,
  transporteDaLocomocao,
  ALIMENTACAO_PRESTADOR,
  TURNO_PREFERIDO,
  DURACAO_PREFERIDA,
  DIAS_SEMANA,
  UFS,
  TIPOS_DOCUMENTO_VERIFICACAO,
  TIPOS_ARQUIVO_DOCUMENTO,
  TAMANHO_MAXIMO_DOCUMENTO,
  LIMITE_ARQUIVOS_POR_USUARIO,
  DECISOES_MOTORISTA,
  ErroValidacao,
  texto,
  somenteDigitos,
  cpfValido,
  cnpjValido,
  validarTelefone,
  validarEmail,
  validarDocumentoOrganizacao,
  validarDadosOrganizacao,
  validarPerfilPrestador,
  validarDocumentosVerificacao,
  validarArquivoDocumento,
  idValido,
  temPermissao,
  podeGerirMembro,
};
