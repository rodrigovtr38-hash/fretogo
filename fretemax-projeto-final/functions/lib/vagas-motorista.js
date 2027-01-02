// =========================================================
// NOME DO ARQUIVO: functions/lib/vagas-motorista.js
// Fase E3 (tarefa T5): motorista sem veículo (modalidade M2), sem Firebase.
// - Perfil da atividade motoristaSemVeiculo: CNH (conferida pela Torre),
//   experiência, região e dias disponíveis.
// - Vaga de motorista: a empresa diz qual veículo será dirigido (da frota ou
//   descrito); a CNH exigida é calculada aqui (functions/lib/habilitacao.js).
// - Elegibilidade: só candidata quem tem cadastro aprovado, CNH conferida,
//   válida até o fim da vaga e compatível, e a experiência pedida.
// Sem valores, taxas ou pagamento: decisões CM3 a CM5, fase E5.
// Cópia no app: src/lib/vagasMotorista.ts (tests/unit/vagas-motorista.test.tsx).
// =========================================================

const { cnhExigida, cnhAtende, exigeToxicologico, letrasDaCnh, COMPOSICOES_ARTICULADAS } = require('./habilitacao');
const { CATEGORIAS_VEICULO } = require('./frota');

class ErroVaga extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroVaga';
    this.campo = campo;
  }
}
const falhar = (mensagem, campo) => { throw new ErroVaga(mensagem, campo); };

const DIAS = Object.freeze(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']);
const UFS = Object.freeze([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
  'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);
const CATEGORIAS = Object.freeze(Object.keys(CATEGORIAS_VEICULO));
const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const LIMITE_DIAS_VAGA = 366;
const LIMITE_QUANTIDADE = 50;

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

function inteiro(valor, min, max, campo, mensagem) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) falhar(mensagem, campo);
  return n;
}

// Data de hoje no Brasil (America/Sao_Paulo), nunca em UTC: depois das 21 h
// o UTC já é o dia seguinte e recusava a vaga de hoje e a CNH que vence hoje.
function hojeIso(hoje = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(hoje);
}

function data(valor, campo, rotulo) {
  if (typeof valor !== 'string' || !DATA.test(valor)) falhar(`Informe ${rotulo}.`, campo);
  const d = new Date(`${valor}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor) falhar(`Data inválida: ${rotulo}.`, campo);
  return valor;
}

function permitirSo(entrada, permitidos, nome) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) falhar(`${nome} inválido.`, nome);
  for (const chave of Object.keys(entrada)) {
    if (!permitidos.includes(chave)) falhar(`Campo não permitido: ${chave}.`, chave);
  }
}

// ---------------------------------------------------------
// Perfil do motorista sem veículo
// ---------------------------------------------------------
/** Dados do perfil (sem status, conferência ou nome: quem define é o servidor). */
function validarPerfilMotoristaSemVeiculo(entrada, hoje = new Date()) {
  permitirSo(entrada, ['cnh', 'experienciaAnos', 'categoriasExperiencia', 'regiao', 'raioKm', 'dias', 'apresentacao'], 'perfil');
  const cnh = entrada.cnh;
  permitirSo(cnh, ['categoria', 'validade', 'ear'], 'cnh');
  const letras = letrasDaCnh(cnh.categoria);
  if (letras.length === 0) falhar('Informe a categoria da CNH (A, B, C, D ou E).', 'cnh.categoria');
  if (!letras.some(l => l !== 'A')) falhar('Para dirigir veículo de empresa, a CNH precisa ter B, C, D ou E.', 'cnh.categoria');
  const validade = data(cnh.validade, 'cnh.validade', 'a validade da CNH');
  if (validade < hojeIso(hoje)) falhar('A CNH informada está vencida.', 'cnh.validade');
  if (typeof cnh.ear !== 'boolean') falhar('Diga se a CNH tem a observação EAR (exerce atividade remunerada).', 'cnh.ear');

  const categoriasExperiencia = Array.isArray(entrada.categoriasExperiencia) ? [...new Set(entrada.categoriasExperiencia)] : [];
  if (categoriasExperiencia.length === 0) falhar('Escolha ao menos um tipo de veículo que você já dirigiu.', 'categoriasExperiencia');
  if (categoriasExperiencia.some(c => !CATEGORIAS.includes(c))) falhar('Tipo de veículo não reconhecido.', 'categoriasExperiencia');

  const regiao = entrada.regiao;
  permitirSo(regiao, ['cidade', 'uf'], 'regiao');
  const uf = String(texto(regiao.uf, 2, 'regiao.uf', { obrigatorio: true })).toUpperCase();
  if (!UFS.includes(uf)) falhar('UF inválida.', 'regiao.uf');

  const dias = Array.isArray(entrada.dias) ? DIAS.filter(d => entrada.dias.includes(d)) : [];
  if (dias.length === 0 || entrada.dias.some(d => !DIAS.includes(d))) falhar('Escolha os dias em que pode trabalhar.', 'dias');

  return {
    cnh: { categoria: letras.join(''), validade, ear: cnh.ear },
    experienciaAnos: inteiro(entrada.experienciaAnos, 0, 60, 'experienciaAnos', 'Anos de experiência: de 0 a 60.'),
    categoriasExperiencia: CATEGORIAS.filter(c => categoriasExperiencia.includes(c)),
    regiao: { cidade: texto(regiao.cidade, 120, 'regiao.cidade', { obrigatorio: true }), uf },
    raioKm: inteiro(entrada.raioKm, 1, 1000, 'raioKm', 'Distância que aceita viajar: de 1 a 1.000 km.'),
    dias,
    apresentacao: texto(entrada.apresentacao, 500, 'apresentacao'),
  };
}

/** A CNH mudou (categoria, validade ou EAR)? Então a Torre precisa conferir de novo. */
function mudouCnh(atual, novo) {
  const a = atual?.cnh || {};
  return a.categoria !== novo.cnh.categoria || a.validade !== novo.cnh.validade || a.ear !== novo.cnh.ear;
}

// ---------------------------------------------------------
// Vaga de motorista
// ---------------------------------------------------------
/** Veículo descrito pela empresa (quando não vem da frota cadastrada). */
function validarVeiculoDescrito(entrada) {
  permitirSo(entrada, ['categoria', 'composicao', 'pbtKg', 'pbtAcopladoKg'], 'veiculo');
  const regra = CATEGORIAS_VEICULO[entrada.categoria];
  if (!regra) falhar('Escolha a categoria do veículo.', 'veiculo.categoria');
  if (!regra.composicoes.includes(entrada.composicao)) falhar('Composição não combina com a categoria.', 'veiculo.composicao');
  const moto = entrada.composicao === 'motocicleta';
  const pbtKg = moto && (entrada.pbtKg === undefined || entrada.pbtKg === null || entrada.pbtKg === '')
    ? null
    : inteiro(entrada.pbtKg, 100, 100000, 'veiculo.pbtKg', 'Peso bruto total (PBT): de 100 a 100.000 kg.');
  let pbtAcopladoKg = null;
  if (entrada.pbtAcopladoKg !== undefined && entrada.pbtAcopladoKg !== null && entrada.pbtAcopladoKg !== '') {
    if (!COMPOSICOES_ARTICULADAS.includes(entrada.composicao)) falhar('PBT da unidade acoplada só vale para composição articulada.', 'veiculo.pbtAcopladoKg');
    pbtAcopladoKg = inteiro(entrada.pbtAcopladoKg, 100, 90000, 'veiculo.pbtAcopladoKg', 'PBT da unidade acoplada: de 100 a 90.000 kg.');
  }
  return { categoria: entrada.categoria, composicao: entrada.composicao, pbtKg, pbtAcopladoKg };
}

/**
 * Dados da vaga. `veiculo` pode ser `{ veiculoId }` (frota da empresa, resolvido
 * no servidor) ou a descrição do veículo. O endereço exato e o contato vão
 * separados (vagas/{id}/privado/local).
 */
function validarVagaMotorista(entrada, hoje = new Date()) {
  permitirSo(entrada, [
    'titulo', 'descricao', 'veiculo', 'cidade', 'uf', 'inicio', 'fim', 'horario', 'quantidade',
    'experienciaMinimaAnos', 'exigeEar', 'requisitos', 'endereco', 'contato', 'valorDiaria',
  ], 'vaga');
  const titulo = texto(entrada.titulo, 80, 'titulo', { obrigatorio: true });
  const uf = String(texto(entrada.uf, 2, 'uf', { obrigatorio: true })).toUpperCase();
  if (!UFS.includes(uf)) falhar('UF inválida.', 'uf');

  const inicio = data(entrada.inicio, 'inicio', 'a data de início');
  const fim = data(entrada.fim, 'fim', 'a data de fim');
  if (inicio < hojeIso(hoje)) falhar('A data de início já passou.', 'inicio');
  if (fim < inicio) falhar('O fim precisa ser no dia do início ou depois.', 'fim');
  const dias = Math.round((new Date(`${fim}T12:00:00Z`) - new Date(`${inicio}T12:00:00Z`)) / 86400000) + 1;
  if (dias > LIMITE_DIAS_VAGA) falhar('A vaga pode durar até 1 ano. Para mais tempo, publique de novo.', 'fim');

  const horario = entrada.horario;
  permitirSo(horario, ['inicio', 'fim'], 'horario');
  if (!HORARIO.test(horario.inicio) || !HORARIO.test(horario.fim)) falhar('Horário: use HH:MM.', 'horario');

  let veiculo;
  if (entrada.veiculo && typeof entrada.veiculo === 'object' && 'veiculoId' in entrada.veiculo) {
    permitirSo(entrada.veiculo, ['veiculoId'], 'veiculo');
    if (typeof entrada.veiculo.veiculoId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(entrada.veiculo.veiculoId)) {
      falhar('Veículo da frota inválido.', 'veiculo');
    }
    veiculo = { veiculoId: entrada.veiculo.veiculoId };
  } else {
    veiculo = validarVeiculoDescrito(entrada.veiculo);
  }

  if (entrada.exigeEar !== undefined && typeof entrada.exigeEar !== 'boolean') falhar('Campo inválido: exigeEar.', 'exigeEar');

  // Diária opcional (E5-1): só informativa, sem cobrança. Sem ela, o valor
  // continua combinado fora do FRETOGO, como antes.
  let remuneracao = null;
  if (entrada.valorDiaria !== undefined && entrada.valorDiaria !== null && entrada.valorDiaria !== '') {
    const v = Number(entrada.valorDiaria);
    if (!Number.isFinite(v) || v < 1 || v > 10000) falhar('Diária: de R$ 1 a R$ 10.000.', 'valorDiaria');
    const diaria = Math.round(v * 100) / 100;
    remuneracao = { forma: 'diaria', valorDiaria: diaria, cobranca: 'nenhuma' };
  }

  return {
    titulo,
    descricao: texto(entrada.descricao, 1000, 'descricao'),
    veiculo,
    cidade: texto(entrada.cidade, 120, 'cidade', { obrigatorio: true }),
    uf,
    inicio,
    fim,
    dias,
    horario: { inicio: horario.inicio, fim: horario.fim },
    quantidade: inteiro(entrada.quantidade, 1, LIMITE_QUANTIDADE, 'quantidade', `Quantidade de motoristas: de 1 a ${LIMITE_QUANTIDADE}.`),
    experienciaMinimaAnos: inteiro(entrada.experienciaMinimaAnos ?? 0, 0, 40, 'experienciaMinimaAnos', 'Experiência mínima: de 0 a 40 anos.'),
    exigeEar: entrada.exigeEar !== false,
    requisitos: texto(entrada.requisitos, 500, 'requisitos'),
    remuneracao,
    privado: {
      endereco: texto(entrada.endereco, 200, 'endereco', { obrigatorio: true }),
      contato: texto(entrada.contato, 120, 'contato'),
    },
  };
}

/** CNH e exame calculados a partir do veículo (nunca do navegador). */
function exigenciasDoVeiculo(veiculo) {
  const exigida = cnhExigida(veiculo);
  return { cnhExigida: exigida, exigeToxicologico: exigeToxicologico(exigida) };
}

// ---------------------------------------------------------
// Quem pode se candidatar
// ---------------------------------------------------------
/**
 * Pode `perfil` (motoristas_sem_veiculo/{uid}) se candidatar a `vaga`?
 * Devolve null quando pode, ou o motivo (texto para a tela).
 */
function motivoDeInelegibilidade(perfil, vaga) {
  if (!perfil) return 'Faça o cadastro de motorista para dirigir veículo de empresa.';
  const status = perfil.verificacao?.status;
  if (status !== 'aprovada') {
    return status === 'recusada' ? 'Seu cadastro de motorista foi recusado. Corrija e envie de novo.' : 'Seu cadastro de motorista ainda está em análise.';
  }
  const cnh = perfil.cnh || {};
  if (cnh.conferida !== true) return 'A Torre ainda não conferiu a sua CNH.';
  if (typeof cnh.validade !== 'string' || cnh.validade < vaga.fim) return 'Sua CNH vence antes do fim da vaga. Atualize o cadastro.';
  if (!cnhAtende(cnh.categoria, vaga.cnhExigida)) return `Esta vaga exige CNH ${vaga.cnhExigida}.`;
  if (vaga.exigeEar && cnh.ear !== true) return 'Esta vaga exige a observação EAR na CNH.';
  if ((perfil.experienciaAnos || 0) < (vaga.experienciaMinimaAnos || 0)) return `Esta vaga pede ${vaga.experienciaMinimaAnos} ano(s) de experiência.`;
  return null;
}

module.exports = {
  ErroVaga,
  DIAS,
  UFS,
  LIMITE_DIAS_VAGA,
  LIMITE_QUANTIDADE,
  validarPerfilMotoristaSemVeiculo,
  mudouCnh,
  validarVeiculoDescrito,
  validarVagaMotorista,
  exigenciasDoVeiculo,
  motivoDeInelegibilidade,
};
