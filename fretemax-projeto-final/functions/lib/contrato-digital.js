// =========================================================
// NOME DO ARQUIVO: functions/lib/contrato-digital.js
// CONT-1: contrato digital da contratação por período (ajudante e motorista
// sem veículo). Regras puras, sem Firebase.
//
// O contrato continua sendo a candidatura (candidaturas/{vagaId}_{uid}), que
// ganha `contratoDigital` (estado, versão em vigor, hash, termos). Cada versão
// fica em candidaturas/{id}/contrato_versoes/v{n} (só o servidor lê e grava):
// os dados congelados, o hash SHA-256 do PDF, o caminho do PDF no Storage e as
// assinaturas. Uma versão assinada nunca é alterada; mudança de valor,
// período, jornada, local ou atividades vira aditivo (versão nova).
//
// Fluxo: seleção → o servidor gera a versão 1 → a empresa confere e assina →
// o profissional lê e assina → só então a candidatura vira 'confirmada' e a
// agenda é reservada (limite de 10 contratos ativos, sem conflito de horário).
//
// A forma de assinatura (aceite eletrônico com sessão autenticada, hash do
// documento, hora do servidor e termo expresso) depende de validação jurídica
// antes do uso em produção: docs/contrato-digital.md.
// =========================================================

const crypto = require('crypto');

const DIA_POR_NUMERO = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']);
const DIAS_SEMANA = Object.freeze(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']);
const ESTADOS_CONTRATO = Object.freeze(['aguardando_empresa', 'aguardando_profissional', 'assinado', 'recusado', 'expirado', 'cancelado']);
const LIMITE_CONTRATOS_ATIVOS = 10;
const PRAZO_ASSINATURA_MS = 48 * 3600 * 1000;
const PRAZO_MINIMO_MS = 2 * 3600 * 1000;
const LIMITE_DIAS = 366;
const TERMO_ACEITE = 'Li o contrato completo, concordo com todas as condições e assino digitalmente.';
const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const NOME_DIA = Object.freeze({ seg: 'segunda', ter: 'terça', qua: 'quarta', qui: 'quinta', sex: 'sexta', sab: 'sábado', dom: 'domingo' });
const NOME_FUNCAO = Object.freeze({
  ajudante_geral: 'Ajudante geral', carga_descarga: 'Carga e descarga', conferente: 'Conferente',
  empilhadeira: 'Operador de empilhadeira', motorista_auxiliar: 'Motorista auxiliar',
});
const NOME_ALIMENTACAO = Object.freeze({
  fornecida: 'Refeição fornecida pela empresa',
  vale_refeicao: 'Vale-refeição pago pela empresa',
  nao_fornecida: 'Não fornecida: o profissional leva a própria marmita',
});
const NOME_TRANSPORTE = Object.freeze({
  fornecido: 'Transporte fornecido pela empresa',
  vale_transporte: 'Vale-transporte pago pela empresa',
  nao_fornecido: 'Não fornecido: o deslocamento é por conta do profissional',
});
const NOME_EPI = Object.freeze({
  bota: 'bota', luva: 'luva', capacete: 'capacete', colete: 'colete', oculos: 'óculos',
  protetor_auricular: 'protetor auricular', uniforme: 'uniforme', mascara: 'máscara',
});
const NOME_CATEGORIA = Object.freeze({
  moto: 'Moto', carro: 'Carro', utilitarios: 'Utilitário', toco: 'Toco', truck: 'Truck', carreta: 'Carreta', bitrem: 'Bitrem',
});

class ErroContratoDigital extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroContratoDigital';
    this.campo = campo || null;
  }
}
const falhar = (mensagem, campo) => { throw new ErroContratoDigital(mensagem, campo); };

const hashDe = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

/** Número único e estável do contrato (o mesmo em todas as versões). */
function numeroDoContrato(vagaId, uid, ano) {
  return `FG-${ano}-${hashDe(`${vagaId}_${uid}`).slice(0, 8).toUpperCase()}`;
}

const diaDaSemana = data => DIA_POR_NUMERO[new Date(`${data}T12:00:00Z`).getUTCDay()];
const diasCorridos = (inicio, fim) => Math.round((Date.parse(`${fim}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / 86400000) + 1;
const minutos = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const dataBR = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const reais = v => `R$ ${Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

/** Datas de trabalho dos termos (ajudante: dias da semana escolhidos; motorista: todos). */
function datasDeTrabalho(termos) {
  const datas = [];
  const fimMs = Date.parse(`${termos.fim}T12:00:00Z`);
  for (let t = Date.parse(`${termos.inicio}T12:00:00Z`); t <= fimMs && datas.length <= LIMITE_DIAS; t += 86400000) {
    const data = new Date(t).toISOString().slice(0, 10);
    if (!termos.diasDaSemana || termos.diasDaSemana.includes(diaDaSemana(data))) datas.push(data);
  }
  return datas;
}

/** Termos que valem para presença, agenda e conclusão, tirados da vaga. */
function termosDaVaga(vaga) {
  const h = vaga.turno || vaga.horario;
  const termos = {
    inicio: vaga.inicio,
    fim: vaga.fim,
    diasDaSemana: Array.isArray(vaga.diasDaSemana) && vaga.diasDaSemana.length ? [...vaga.diasDaSemana] : null,
    horario: { inicio: h.inicio, fim: h.fim },
  };
  return { ...termos, dias: datasDeTrabalho(termos).length };
}

/**
 * Termos em vigor de uma candidatura: os do contrato assinado (que podem ter
 * mudado por aditivo) ou, antes dele, os da vaga.
 */
function termosEmVigor(vaga, candidatura) {
  const t = candidatura && candidatura.contratoDigital && candidatura.contratoDigital.termos;
  return t && t.inicio && t.fim && t.horario ? t : termosDaVaga(vaga);
}

/** A vaga vista com os termos do contrato (para as regras de presença da E4-1). */
function vagaComTermos(vaga, candidatura) {
  const t = termosEmVigor(vaga, candidatura);
  const comHorario = vaga.turno ? { turno: t.horario } : { horario: t.horario };
  return { ...vaga, inicio: t.inicio, fim: t.fim, diasDaSemana: t.diasDaSemana || [], dias: t.dias, ...comHorario };
}

// ---------------------------------------------------------
// Dados congelados do contrato e o PDF
// ---------------------------------------------------------

/**
 * Monta os dados congelados de uma versão. Tudo o que o PDF mostra sai daqui.
 * @param {object} p
 */
function montarDadosDoContrato(p) {
  const { vaga, organizacao, privado, profissional, numero, versao, geradoEm, termos } = p;
  const ajudante = vaga.tipo === 'ajudante';
  const valorDiaria = p.valorDiaria !== undefined ? p.valorDiaria : (vaga.remuneracao && vaga.remuneracao.valorDiaria) || null;
  const funcoes = p.funcoes || vaga.funcoes || [];
  let veiculo = null;
  if (!ajudante && vaga.veiculo) {
    const v = vaga.veiculo;
    veiculo = [NOME_CATEGORIA[v.categoria] || v.categoria, v.placa ? `placa ${v.placa}` : null, v.cnhExigida || vaga.cnhExigida ? `CNH ${v.cnhExigida || vaga.cnhExigida}` : null]
      .filter(Boolean).join(' · ');
  }
  return {
    numero,
    versao,
    geradoEm,
    modalidade: ajudante ? 'ajudante' : 'motorista',
    contratante: {
      organizacaoId: vaga.organizacaoId,
      nome: organizacao.razaoSocial || organizacao.nome || vaga.organizacaoNome || 'Empresa',
      documento: organizacao.documento || null,
      tipoDocumento: organizacao.tipoDocumento || null,
    },
    profissional: { uid: profissional.uid, nome: profissional.nome || 'Profissional', cpf: profissional.cpf || null },
    servico: {
      titulo: vaga.titulo,
      descricao: vaga.descricao || null,
      atividades: ajudante ? funcoes.map(f => NOME_FUNCAO[f] || f) : ['Dirigir o veículo indicado pela empresa'],
      funcoes: ajudante ? [...funcoes] : null,
      veiculo,
      requisitos: vaga.requisitos || null,
    },
    periodo: {
      inicio: termos.inicio,
      fim: termos.fim,
      diasDaSemana: termos.diasDaSemana,
      diasDeTrabalho: termos.dias,
      diasCorridos: diasCorridos(termos.inicio, termos.fim),
      horario: termos.horario,
    },
    remuneracao: Number.isFinite(valorDiaria)
      ? { valorDiaria, totalPrevisto: Math.round(valorDiaria * termos.dias * 100) / 100 }
      : null,
    condicoes: {
      alimentacao: ajudante ? NOME_ALIMENTACAO[vaga.alimentacao] || null : null,
      transporte: ajudante ? NOME_TRANSPORTE[vaga.transporte] || null : null,
      epis: ajudante ? (vaga.epis || []).map(e => NOME_EPI[e] || e) : [],
      episFornecidos: ajudante ? vaga.episFornecidos === true : false,
    },
    local: { endereco: (p.endereco !== undefined ? p.endereco : privado && privado.endereco) || null, cidade: vaga.cidade, uf: vaga.uf },
    aditivo: p.aditivo || null,
  };
}

function formatarDocumento(numero) {
  const d = String(numero || '').replace(/\D/g, '');
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  return String(numero || '');
}
const documentoParte = (tipo, numero) => (numero ? `${tipo ? String(tipo).toUpperCase() : (String(numero).replace(/\D/g, '').length === 14 ? 'CNPJ' : 'CPF')} ${formatarDocumento(numero)}` : 'documento não informado no cadastro');

/** Texto do PDF, em seções. Termos próprios do FRETOGO, sujeitos a validação jurídica. */
function documentoDoContrato(d) {
  const p = d.periodo;
  const dias = p.diasDaSemana ? p.diasDaSemana.map(x => NOME_DIA[x]).join(', ') : 'todos os dias do período';
  const virada = minutos(p.horario.fim) <= minutos(p.horario.inicio) ? ' (termina no dia seguinte)' : '';
  const secoes = [];
  secoes.push({ titulo: '1. Identificação', linhas: [
    `Contrato nº ${d.numero} · versão ${d.versao}${d.aditivo ? ` (aditivo à versão ${d.aditivo.versaoAnterior})` : ''}.`,
    `Gerado pelo FRETOGO em ${d.geradoEm.slice(8, 10)}/${d.geradoEm.slice(5, 7)}/${d.geradoEm.slice(0, 4)} às ${d.geradoEm.slice(11, 16)} (horário de Brasília).`,
    `Modalidade: ${d.modalidade === 'ajudante' ? 'serviço operacional (ajudante), contratação por período' : 'motorista sem veículo próprio, dirigindo veículo da contratante, contratação por período'}.`,
  ] });
  secoes.push({ titulo: '2. Partes', linhas: [
    `CONTRATANTE: ${d.contratante.nome}, ${documentoParte(d.contratante.tipoDocumento, d.contratante.documento)}, representada pela pessoa da sua equipe que assina este documento.`,
    `PROFISSIONAL: ${d.profissional.nome}, ${d.profissional.cpf ? `CPF ${formatarDocumento(d.profissional.cpf)}` : 'CPF não informado no cadastro'}.`,
    'O FRETOGO é a plataforma que aproxima as partes e registra este contrato; não é parte da prestação do serviço.',
  ] });
  const objeto = [`Serviço: ${d.servico.titulo}.`, `Atividades: ${d.servico.atividades.join(', ')}.`];
  if (d.servico.descricao) objeto.push(`Descrição: ${d.servico.descricao}`);
  if (d.servico.veiculo) objeto.push(`Veículo: ${d.servico.veiculo}.`);
  if (d.servico.requisitos) objeto.push(`Requisitos: ${d.servico.requisitos}`);
  secoes.push({ titulo: '3. Objeto', linhas: objeto });
  secoes.push({ titulo: '4. Período e jornada', linhas: [
    `De ${dataBR(p.inicio)} a ${dataBR(p.fim)}: ${p.diasCorridos} dia(s) corrido(s).`,
    `Dias de trabalho: ${dias}, totalizando ${p.diasDeTrabalho} dia(s) de trabalho.`,
    `Horário: das ${p.horario.inicio} às ${p.horario.fim}${virada}.`,
  ] });
  secoes.push({ titulo: '5. Remuneração e pagamento', linhas: d.remuneracao ? [
    `Diária: ${reais(d.remuneracao.valorDiaria)}. Remuneração total prevista: ${reais(d.remuneracao.totalPrevisto)} (${p.diasDeTrabalho} dia(s) × diária).`,
    'O valor de cada dia é devido pelos dias efetivamente trabalhados e comprovados conforme as cláusulas 8 e 9.',
    'Enquanto o pagamento pela plataforma não estiver disponível, a forma e o prazo de pagamento são combinados diretamente entre as partes. O FRETOGO não cobra nem retém valores deste contrato.',
  ] : [
    'O valor do serviço é combinado diretamente entre as partes e não é registrado no FRETOGO.',
    'O FRETOGO não cobra nem retém valores deste contrato.',
  ] });
  const condicoes = [];
  if (d.condicoes.alimentacao) condicoes.push(`Alimentação: ${d.condicoes.alimentacao}.`);
  if (d.condicoes.transporte) condicoes.push(`Transporte: ${d.condicoes.transporte}.`);
  if (d.condicoes.epis.length) condicoes.push(`EPIs exigidos: ${d.condicoes.epis.join(', ')}${d.condicoes.episFornecidos ? ', fornecidos pela contratante' : ', a cargo do profissional'}.`);
  else condicoes.push('EPIs: nenhum exigido na oportunidade.');
  if (d.modalidade === 'motorista') condicoes.push('O veículo, o combustível, a manutenção e os documentos do veículo são de responsabilidade da contratante.');
  secoes.push({ titulo: '6. Condições e benefícios', linhas: condicoes });
  secoes.push({ titulo: '7. Local da prestação', linhas: [
    `${d.local.endereco || 'Endereço informado pela contratante no aplicativo'}, ${d.local.cidade}/${d.local.uf}.`,
  ] });
  secoes.push({ titulo: '8. Presença', linhas: [
    'Cada dia de trabalho tem entrada e saída registradas pelo profissional no aplicativo, com a hora do servidor do FRETOGO.',
    'A contratante acompanha os registros, com as evidências enviadas (como foto e localização), pelo aplicativo.',
  ] });
  secoes.push({ titulo: '9. Conclusão', linhas: [
    'O contrato é concluído pela contratante quando todos os dias de trabalho estiverem comprovados por entrada e saída, ou quando a contratante registrar no aplicativo uma justificativa para os dias não realizados, que fica guardada e é informada ao profissional.',
    'Depois da conclusão, cada parte pode avaliar a outra uma única vez.',
  ] });
  secoes.push({ titulo: '10. Responsabilidades', linhas: [
    'Da contratante: informar corretamente as condições, garantir local seguro, fornecer o que se comprometeu (cláusula 6) e acompanhar a execução.',
    'Do profissional: comparecer nos dias e horários, executar as atividades com cuidado, usar os EPIs exigidos e registrar a presença.',
  ] });
  secoes.push({ titulo: '11. Documento fiscal', linhas: [
    'O documento fiscal aplicável (por exemplo, nota fiscal de serviço ou recibo) depende do enquadramento de cada parte e será definido após validação jurídica e contábil. O FRETOGO não emite documento fiscal em nome das partes.',
  ] });
  secoes.push({ titulo: '12. Cancelamento e alteração', linhas: [
    'Antes do primeiro dia registrado, o profissional pode desistir pelo aplicativo, e a contratante pode cancelar a oportunidade; a outra parte é avisada.',
    'Depois do primeiro dia registrado, o encerramento antecipado é tratado entre as partes e registrado pela contratante na conclusão.',
    'Qualquer mudança de valor, período, jornada, local ou atividades só vale por aditivo: uma nova versão deste contrato, com a justificativa, aceita pelas duas partes. A versão anterior continua guardada.',
  ] });
  secoes.push({ titulo: '13. Suporte', linhas: ['Dúvidas e problemas sobre este contrato podem ser levados ao suporte do FRETOGO pelo aplicativo.'] });
  secoes.push({ titulo: '14. Assinatura eletrônica', linhas: [
    `Cada parte assina pelo aplicativo, com a sua conta autenticada, marcando a declaração: "${TERMO_ACEITE}"`,
    'O FRETOGO registra quem assinou, a versão, o código de integridade (SHA-256) deste arquivo, a data e a hora do servidor e o meio de autenticação. Este contrato só vale depois das duas assinaturas sobre a mesma versão.',
    'Modelo de contrato e forma de assinatura sujeitos a validação jurídica.',
  ] });
  if (d.aditivo) {
    secoes.push({ titulo: `15. Aditivo (mudanças em relação à versão ${d.aditivo.versaoAnterior})`, linhas: [
      ...d.aditivo.diferencas.map(x => `${x.rotulo}: de "${x.de}" para "${x.para}".`),
      `Justificativa da contratante: ${d.aditivo.justificativa}`,
    ] });
  }
  return {
    titulo: `Contrato de prestação de serviço por período`,
    subtitulo: `${d.contratante.nome} e ${d.profissional.nome} · nº ${d.numero} · versão ${d.versao}`,
    secoes,
    rodape: `FRETOGO · Contrato ${d.numero} · versão ${d.versao}`,
  };
}

// ---------------------------------------------------------
// Prazo para assinar, aditivo, agenda e conclusão
// ---------------------------------------------------------

/** Até quando o profissional pode assinar, depois que a empresa assinou. */
function prazoParaAssinar(assinadoPelaEmpresaMs, termos) {
  const inicioServico = Date.parse(`${termos.inicio}T${termos.horario.inicio}:00-03:00`);
  const limite = Math.min(assinadoPelaEmpresaMs + PRAZO_ASSINATURA_MS, Number.isFinite(inicioServico) ? inicioServico : Infinity);
  return Math.max(limite, assinadoPelaEmpresaMs + PRAZO_MINIMO_MS);
}

function textoHorario(h) { return `${h.inicio} às ${h.fim}`; }

/**
 * Valida a proposta de aditivo da empresa. Campos aceitos: valorDiaria
 * (ajudante), fim, horario, endereco, funcoes (ajudante) e justificativa.
 * Devolve os termos, valores e diferenças da nova versão.
 */
function validarAditivo(entrada, atual, { tipo, hoje, ultimoDiaTrabalhado }) {
  if (!entrada || typeof entrada !== 'object') falhar('Proposta de aditivo inválida.');
  const permitidos = ['valorDiaria', 'fim', 'horario', 'endereco', 'funcoes', 'justificativa'];
  for (const k of Object.keys(entrada)) if (!permitidos.includes(k)) falhar(`Campo não permitido no aditivo: ${k}.`, k);
  const justificativa = typeof entrada.justificativa === 'string' ? entrada.justificativa.trim() : '';
  if (justificativa.length < 10 || justificativa.length > 500) falhar('Explique o motivo do aditivo (10 a 500 caracteres).', 'justificativa');

  const termos = { ...atual.termos, horario: { ...atual.termos.horario } };
  let valorDiaria = atual.valorDiaria;
  let endereco = atual.endereco;
  let funcoes = atual.funcoes;
  const diferencas = [];

  if (entrada.valorDiaria !== undefined) {
    if (tipo !== 'ajudante' && !Number.isFinite(valorDiaria)) falhar('O valor deste contrato não é registrado no FRETOGO.', 'valorDiaria');
    const v = Number(entrada.valorDiaria);
    if (!Number.isFinite(v) || v < 1 || v > 10000) falhar('Diária: de R$ 1 a R$ 10.000.', 'valorDiaria');
    const novo = Math.round(v * 100) / 100;
    if (novo !== valorDiaria) { diferencas.push({ campo: 'valorDiaria', rotulo: 'Diária', de: reais(valorDiaria), para: reais(novo) }); valorDiaria = novo; }
  }
  if (entrada.fim !== undefined) {
    if (typeof entrada.fim !== 'string' || !DATA.test(entrada.fim) || Number.isNaN(Date.parse(`${entrada.fim}T12:00:00Z`))) falhar('Data de fim inválida.', 'fim');
    if (entrada.fim < termos.inicio) falhar('O fim precisa ser no dia do início ou depois.', 'fim');
    if (entrada.fim < hoje) falhar('O novo fim não pode estar no passado.', 'fim');
    if (ultimoDiaTrabalhado && entrada.fim < ultimoDiaTrabalhado) falhar('O novo fim não pode ser antes de um dia já trabalhado.', 'fim');
    if (diasCorridos(termos.inicio, entrada.fim) > LIMITE_DIAS) falhar('O contrato pode durar até 1 ano.', 'fim');
    if (entrada.fim !== termos.fim) { diferencas.push({ campo: 'fim', rotulo: 'Data de fim', de: dataBR(termos.fim), para: dataBR(entrada.fim) }); termos.fim = entrada.fim; }
  }
  if (entrada.horario !== undefined) {
    const h = entrada.horario;
    if (!h || typeof h !== 'object' || Object.keys(h).some(k => !['inicio', 'fim'].includes(k)) || !HORARIO.test(h.inicio) || !HORARIO.test(h.fim) || h.inicio === h.fim) {
      falhar('Horário inválido: use HH:MM, com início diferente do fim.', 'horario');
    }
    if (h.inicio !== termos.horario.inicio || h.fim !== termos.horario.fim) {
      diferencas.push({ campo: 'horario', rotulo: 'Horário', de: textoHorario(termos.horario), para: textoHorario(h) });
      termos.horario = { inicio: h.inicio, fim: h.fim };
    }
  }
  if (entrada.endereco !== undefined) {
    const e = typeof entrada.endereco === 'string' ? entrada.endereco.trim() : '';
    if (e.length < 5 || e.length > 200) falhar('Endereço: de 5 a 200 caracteres.', 'endereco');
    if (e !== endereco) { diferencas.push({ campo: 'endereco', rotulo: 'Local', de: endereco || '-', para: e }); endereco = e; }
  }
  if (entrada.funcoes !== undefined) {
    if (tipo !== 'ajudante') falhar('As atividades do motorista não mudam por aditivo.', 'funcoes');
    if (!Array.isArray(entrada.funcoes) || entrada.funcoes.length === 0 || entrada.funcoes.some(f => !NOME_FUNCAO[f])) falhar('Escolha atividades válidas.', 'funcoes');
    const novas = Object.keys(NOME_FUNCAO).filter(f => entrada.funcoes.includes(f));
    if (novas.join(',') !== (funcoes || []).join(',')) {
      diferencas.push({ campo: 'funcoes', rotulo: 'Atividades', de: (funcoes || []).map(f => NOME_FUNCAO[f]).join(', '), para: novas.map(f => NOME_FUNCAO[f]).join(', ') });
      funcoes = novas;
    }
  }
  if (diferencas.length === 0) falhar('Nada mudou em relação ao contrato em vigor.');
  termos.dias = datasDeTrabalho(termos).length;
  if (termos.dias === 0) falhar('Com essas datas não sobra nenhum dia de trabalho.', 'fim');
  return { termos, valorDiaria, endereco, funcoes, diferencas, justificativa };
}

/** Intervalos de trabalho em minutos absolutos (dia × 1440 + minuto). */
function intervalos(termos) {
  const ini = minutos(termos.horario.inicio);
  let fim = minutos(termos.horario.fim);
  if (fim <= ini) fim += 1440;
  return datasDeTrabalho(termos).map(data => {
    const base = Math.round(Date.parse(`${data}T00:00:00Z`) / 60000);
    return { data, de: base + ini, ate: base + fim };
  });
}

/** Primeira data em que os dois contratos se sobrepõem, ou null. */
function conflitoDeAgenda(a, b) {
  // Períodos separados por mais de um dia nunca se encontram (um dia de folga
  // cobre o turno que vira a noite).
  const separados = (x, y) => Date.parse(`${y.inicio}T00:00:00Z`) - Date.parse(`${x.fim}T00:00:00Z`) > 86400000;
  if (separados(a, b) || separados(b, a)) return null;
  const ib = intervalos(b);
  for (const x of intervalos(a)) {
    const choque = ib.find(y => x.de < y.ate && y.de < x.ate);
    if (choque) return x.data < choque.data ? choque.data : x.data;
  }
  return null;
}

/**
 * Pode assumir mais este contrato? `ativos` são os termos dos contratos
 * confirmados da pessoa. Devolve null ou o motivo.
 */
function motivoAgendaRecusada(novo, ativos) {
  if (ativos.length >= LIMITE_CONTRATOS_ATIVOS) {
    return `Você já tem ${LIMITE_CONTRATOS_ATIVOS} contratos ativos, o limite do FRETOGO. Conclua um deles antes de assinar outro.`;
  }
  for (const a of ativos) {
    const texto = textoDoConflito(novo, a);
    if (texto) return texto;
  }
  return null;
}

/**
 * CONT-3: explicação do conflito (data e os dois horários), a mesma no
 * servidor e no feed (cópia em src/lib/agenda.ts). null se não há conflito.
 */
function textoDoConflito(novo, ativo) {
  const data = conflitoDeAgenda(novo, ativo.termos);
  if (!data) return null;
  const titulo = ativo.titulo ? ` ("${ativo.titulo}", ${textoHorario(ativo.termos.horario)})` : ` (${textoHorario(ativo.termos.horario)})`;
  return `Você já tem um contrato confirmado em ${dataBR(data)} nesse horário${titulo}. Este serviço é das ${textoHorario(novo.horario)}.`;
}

/**
 * A empresa pode concluir? Todos os dias de trabalho com entrada e saída ou,
 * se faltar algum, uma justificativa (exceção registrada e auditada).
 */
function motivoConclusaoRecusada(candidatura, termos, excecao) {
  if (!candidatura) return 'Contratação não encontrada.';
  if (candidatura.status === 'concluida') return 'Esta contratação já foi concluída.';
  if (candidatura.status !== 'confirmada') return 'Só conclui quem confirmou o serviço.';
  const completos = (candidatura.presenca && candidatura.presenca.completos) || 0;
  if (completos === 0) return 'Ainda não há nenhum dia com entrada e saída. Se o serviço não aconteceu, cancele a vaga.';
  const faltam = Math.max(0, termos.dias - completos);
  if (faltam === 0) return null;
  const justificativa = excecao && typeof excecao.justificativa === 'string' ? excecao.justificativa.trim() : '';
  if (justificativa.length < 10) {
    return `Faltam ${faltam} de ${termos.dias} dia(s) com entrada e saída. Para concluir assim, registre uma justificativa (exceção).`;
  }
  if (justificativa.length > 500) return 'A justificativa pode ter até 500 caracteres.';
  return null;
}

module.exports = {
  DIAS_SEMANA,
  ESTADOS_CONTRATO,
  LIMITE_CONTRATOS_ATIVOS,
  PRAZO_ASSINATURA_MS,
  TERMO_ACEITE,
  ErroContratoDigital,
  hashDe,
  numeroDoContrato,
  datasDeTrabalho,
  termosDaVaga,
  termosEmVigor,
  vagaComTermos,
  montarDadosDoContrato,
  documentoDoContrato,
  prazoParaAssinar,
  validarAditivo,
  conflitoDeAgenda,
  textoDoConflito,
  motivoAgendaRecusada,
  motivoConclusaoRecusada,
};
