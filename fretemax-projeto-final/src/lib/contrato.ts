// =========================================================
// NOME DO ARQUIVO: src/lib/contrato.ts
// Fase E4 (E4-1): "Meu contrato" no app. Tipos, leitura dos campos que o
// servidor grava na candidatura e cópia das regras de presença de
// functions/lib/contratos.js (tests/unit/contrato.test.ts compara as duas).
// O servidor continua sendo a autoridade: isto só decide o que a tela mostra.
// Sem Firebase.
// =========================================================

import { SELO_FISCAL, situacaoFiscal, type SituacaoFiscal } from './fiscal';

export type TipoPresenca = 'entrada' | 'saida';

export interface ResumoPresenca {
  /** Dias com entrada. */
  dias: number;
  /** Dias com entrada e saída. */
  completos: number;
  ultimoDia: string | null;
}

export interface Avaliacao {
  nota: number;
  comentario: string | null;
}

/** O que o servidor grava na candidatura depois da confirmação. */
export interface ResumoContrato {
  presenca: ResumoPresenca;
  avaliacaoDaEmpresa: Avaliacao | null;
  avaliacaoDoProfissional: Avaliacao | null;
  /** CONT-1: contrato digital (null em candidaturas sem contrato gerado). */
  digital: ContratoDigitalResumo | null;
}

// ---------------------------------------------------------
// CONT-1: contrato digital (cópia da leitura; quem decide é o servidor,
// functions/modulos/contrato-digital.js).
// ---------------------------------------------------------
export type EstadoContratoDigital = 'aguardando_empresa' | 'aguardando_profissional' | 'assinado' | 'recusado' | 'expirado' | 'cancelado';

export const NOME_ESTADO_CONTRATO: Record<EstadoContratoDigital, string> = {
  aguardando_empresa: 'Aguardando a assinatura da empresa',
  aguardando_profissional: 'Aguardando a assinatura do profissional',
  assinado: 'Assinado pelas duas partes',
  recusado: 'Recusado',
  expirado: 'Prazo de assinatura vencido',
  cancelado: 'Cancelado',
};

/** Termos em vigor: datas, dias da semana (null = todos), horário e quantidade de dias. */
export interface TermosContrato {
  inicio: string;
  fim: string;
  diasDaSemana: string[] | null;
  horario: { inicio: string; fim: string };
  dias: number;
}

export interface ContratoDigitalResumo {
  numero: string;
  versao: number;
  status: EstadoContratoDigital;
  hash: string;
  termos: TermosContrato | null;
  expiraEm: number | null;
  aditivoPendente: { versao: number; hash: string } | null;
}

const ESTADOS_CONTRATO = Object.keys(NOME_ESTADO_CONTRATO) as EstadoContratoDigital[];

function lerTermos(t: any): TermosContrato | null {
  if (!t || typeof t.inicio !== 'string' || typeof t.fim !== 'string' || !t.horario || typeof t.horario.inicio !== 'string') return null;
  return {
    inicio: t.inicio,
    fim: t.fim,
    diasDaSemana: Array.isArray(t.diasDaSemana) && t.diasDaSemana.length ? t.diasDaSemana.map(String) : null,
    horario: { inicio: t.horario.inicio, fim: String(t.horario.fim || '') },
    dias: numero(t.dias) ?? 0,
  };
}

/** candidatura.contratoDigital → resumo (ou null). */
export function lerContratoDigital(c: any): ContratoDigitalResumo | null {
  if (!c || typeof c !== 'object' || typeof c.numero !== 'string' || !ESTADOS_CONTRATO.includes(c.status)) return null;
  const ap = c.aditivoPendente;
  return {
    numero: c.numero,
    versao: numero(c.versao) ?? 1,
    status: c.status,
    hash: typeof c.hash === 'string' ? c.hash : '',
    termos: lerTermos(c.termos),
    expiraEm: numero(c.expiraEm),
    aditivoPendente: ap && typeof ap.hash === 'string' && numero(ap.versao) !== null ? { versao: ap.versao, hash: ap.hash } : null,
  };
}

/** A vaga com os dias e o horário do contrato em vigor (o aditivo muda o contrato, não a vaga). */
export function vagaComTermos(vaga: VagaDoContrato, termos: TermosContrato | null): VagaDoContrato {
  if (!termos) return vaga;
  return { ...vaga, inicio: termos.inicio, fim: termos.fim, diasDaSemana: termos.diasDaSemana || [], horario: termos.horario };
}

/** O que falta para concluir: todos os dias comprovados ou exceção com justificativa. */
export function faltamParaConcluir(contrato: ResumoContrato): number {
  const previstos = contrato.digital?.termos?.dias ?? 0;
  return Math.max(0, previstos - contrato.presenca.completos);
}

export interface RegistroPresenca {
  hora: string;
  posicao: { lat: number; lng: number; precisao: number | null } | null;
  distanciaMetros: number | null;
  comFoto: boolean;
  /** CONT-2: posição a mais de RAIO_CHEGADA_M do local (só a saída pode ficar assim). */
  foraDoRaio: boolean;
  /** CONT-2: entrada conferida com o PIN da empresa (registros antigos: false). */
  pinConferido: boolean;
}

/** CONT-2: "Estou a caminho" de hoje (só enquanto ativo e no prazo). */
export interface DeslocamentoDoDia {
  ativo: boolean;
  expiraEmMs: number | null;
  atualizadoEmMs: number | null;
  distanciaMetros: number | null;
}

export interface PresencaDoDia {
  data: string;
  entrada: RegistroPresenca | null;
  saida: RegistroPresenca | null;
  deslocamento?: DeslocamentoDoDia | null;
}

/** Dados da vaga que importam para a presença (os dois tipos). */
export interface VagaDoContrato {
  inicio: string;
  fim: string;
  /** Ajudante: dias da semana escolhidos. Motorista: vazio (todos os dias do período). */
  diasDaSemana: readonly string[];
  /** `turno` (ajudante) ou `horario` (motorista). */
  horario: { inicio: string; fim: string } | null;
  status?: string;
}

const FUSO = 'America/Sao_Paulo';
const DIA_POR_NUMERO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
export const TOLERANCIA_ENTRADA_MIN = 120;

const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function lerAvaliacao(v: any): Avaliacao | null {
  if (!v || typeof v !== 'object' || typeof v.nota !== 'number') return null;
  return { nota: v.nota, comentario: typeof v.comentario === 'string' && v.comentario ? v.comentario : null };
}

/** Campos do contrato gravados pelo servidor na candidatura (ou zerados). */
export function lerResumoContrato(d: Record<string, any>): ResumoContrato {
  const p = d.presenca || {};
  return {
    presenca: { dias: numero(p.dias) ?? 0, completos: numero(p.completos) ?? 0, ultimoDia: typeof p.ultimoDia === 'string' ? p.ultimoDia : null },
    avaliacaoDaEmpresa: lerAvaliacao(d.avaliacaoDaEmpresa),
    avaliacaoDoProfissional: lerAvaliacao(d.avaliacaoDoProfissional),
    digital: lerContratoDigital(d.contratoDigital),
  };
}

function lerRegistro(r: any): RegistroPresenca | null {
  if (!r || typeof r !== 'object' || typeof r.hora !== 'string') return null;
  const pos = r.posicao && typeof r.posicao.lat === 'number' && typeof r.posicao.lng === 'number'
    ? { lat: r.posicao.lat, lng: r.posicao.lng, precisao: numero(r.posicao.precisao) }
    : null;
  return {
    hora: r.hora, posicao: pos, distanciaMetros: numero(r.distanciaMetros), comFoto: typeof r.foto === 'string' && r.foto.length > 0,
    foraDoRaio: r.foraDoRaio === true, pinConferido: r.pinConferido === true,
  };
}

function lerDeslocamento(d: any): DeslocamentoDoDia | null {
  if (!d || typeof d !== 'object') return null;
  return { ativo: d.ativo === true, expiraEmMs: numero(d.expiraEmMs), atualizadoEmMs: numero(d.atualizadoEmMs), distanciaMetros: numero(d.distanciaMetros) };
}

/** O deslocamento ainda vale agora? (o servidor também para de aceitar depois do prazo). */
export function deslocamentoAtivo(d: DeslocamentoDoDia | null | undefined, agora: number): boolean {
  return Boolean(d && d.ativo && d.expiraEmMs !== null && agora <= d.expiraEmMs);
}

/** Documento candidaturas/{id}/presencas/{dia}. O caminho da foto nunca sai daqui: só se sabe que existe. */
export function lerPresencaDoDia(id: string, d: Record<string, any>): PresencaDoDia {
  return { data: typeof d.data === 'string' ? d.data : id, entrada: lerRegistro(d.entrada), saida: lerRegistro(d.saida), deslocamento: lerDeslocamento(d.deslocamento) };
}

/** Data (AAAA-MM-DD) e hora (HH:MM) de um instante no fuso de São Paulo (o mesmo do servidor). */
export function momentoLocal(instante: number): { data: string; hora: string } {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(instante)).map(p => [p.type, p.value]),
  );
  return { data: `${partes.year}-${partes.month}-${partes.day}`, hora: `${partes.hour}:${partes.minute}` };
}

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function ehDiaDeTrabalho(vaga: VagaDoContrato, data: string): boolean {
  if (data < vaga.inicio || data > vaga.fim) return false;
  if (vaga.diasDaSemana.length > 0) return vaga.diasDaSemana.includes(DIA_POR_NUMERO[new Date(`${data}T12:00:00Z`).getUTCDay()]);
  return true;
}

/** Cópia de motivoPresencaRecusada do servidor (mesmos textos). */
export function motivoPresencaRecusada({ tipo, vaga, statusCandidatura, registroDoDia, agora }: {
  tipo: TipoPresenca;
  vaga: VagaDoContrato;
  statusCandidatura: string;
  registroDoDia: PresencaDoDia | null;
  agora: number;
}): string | null {
  if (statusCandidatura !== 'confirmada') return 'Só registra presença quem confirmou o serviço.';
  if (vaga.status === 'cancelada') return 'Este serviço foi cancelado.';
  const { data, hora } = momentoLocal(agora);
  if (!ehDiaDeTrabalho(vaga, data)) return 'Hoje não é um dia de trabalho deste serviço.';
  if (tipo === 'entrada') {
    if (registroDoDia?.entrada) return 'A entrada de hoje já foi registrada.';
    if (vaga.horario) {
      if (minutos(hora) < minutos(vaga.horario.inicio) - TOLERANCIA_ENTRADA_MIN) return `A entrada abre 2 horas antes do início (${vaga.horario.inicio}).`;
      if (minutos(hora) > minutos(vaga.horario.fim)) return `O horário de hoje já terminou (${vaga.horario.fim}).`;
    }
    return null;
  }
  if (!registroDoDia?.entrada) return 'Registre a entrada antes da saída.';
  if (registroDoDia.saida) return 'A saída de hoje já foi registrada.';
  return null;
}

export type SituacaoDeHoje =
  | { acao: 'entrada' | 'saida' }
  | { acao: 'nenhuma'; texto: string };

/** O que a tela "Meu contrato" oferece agora: registrar entrada, saída ou nada (com o porquê). */
export function situacaoDeHoje(vaga: VagaDoContrato, statusCandidatura: string, hoje: PresencaDoDia | null, agora: number): SituacaoDeHoje {
  if (statusCandidatura === 'concluida') return { acao: 'nenhuma', texto: 'Serviço concluído pela empresa.' };
  if (hoje?.entrada && hoje.saida) return { acao: 'nenhuma', texto: `Dia completo: entrada às ${hoje.entrada.hora} e saída às ${hoje.saida.hora}.` };
  const tipo: TipoPresenca = hoje?.entrada ? 'saida' : 'entrada';
  const motivo = motivoPresencaRecusada({ tipo, vaga, statusCandidatura, registroDoDia: hoje, agora });
  return motivo ? { acao: 'nenhuma', texto: motivo } : { acao: tipo };
}

/** Distância para mostrar: "a 120 m do local" / "a 2,3 km do local". */
export function rotuloDistancia(metros: number | null): string | null {
  if (metros === null) return null;
  if (metros < 1000) return `a ${metros} m do local`;
  return `a ${(metros / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km do local`;
}

// CONT-2: cópia de functions/lib/presenca.js (comparada em tests/unit/presenca.test.ts).
// Valores provisórios: dependem de teste em campo (ver docs/presenca.md).
export const RAIO_CHEGADA_M = 300;
export const PRECISAO_MAXIMA_M = 150;
export const PIN_DIGITOS = 6;

/** Acima disto, a empresa vê um alerta. Desde a CONT-2 é o mesmo raio da entrada. */
export const DISTANCIA_DE_ALERTA_M = RAIO_CHEGADA_M;

const metrosOuKm = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`);

/** Mesma regra do servidor (functions/lib/presenca.js): a posição serve para o registro? */
export function motivoPosicaoRecusada({ tipo, posicao, distanciaMetros }: {
  tipo: TipoPresenca;
  posicao: { lat: number; lng: number; precisao: number | null } | null;
  distanciaMetros: number | null;
}): string | null {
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

export const NOTAS = [1, 2, 3, 4, 5] as const;
export const NOME_NOTA: Record<number, string> = { 1: 'Ruim', 2: 'Regular', 3: 'Bom', 4: 'Muito bom', 5: 'Excelente' };

/** Data por extenso curta: "seg, 04/01". */
export function rotuloDia(data: string): string {
  const d = new Date(`${data}T12:00:00Z`);
  return `${DIA_POR_NUMERO[d.getUTCDay()]}, ${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

// ---------------------------------------------------------
// E4-2: histórico dos contratos
// ---------------------------------------------------------
export type TipoContrato = 'ajudante' | 'motorista';

/** Uma linha do histórico (lista da empresa ou do profissional). */
export interface ItemContrato {
  vagaId: string;
  tipo: TipoContrato;
  profissionalUid: string;
  profissionalNome: string;
  organizacaoId: string;
  organizacaoNome: string;
  titulo: string;
  cidade: string;
  uf: string;
  inicio: string;
  fim: string;
  /** 'cancelado': a empresa cancelou a vaga ou o profissional desistiu depois de confirmar. */
  status: 'confirmada' | 'concluida' | 'cancelado';
  /** Só em 'cancelado': quem encerrou. */
  canceladoPor: 'empresa' | 'profissional' | null;
  contrato: ResumoContrato;
  /** CONT-3: termos em vigor (do contrato assinado ou, em contrato antigo, da vaga gravada). */
  termos: TermosContrato | null;
  /** CONT-4: situação do documento fiscal (só em contrato concluído). */
  fiscal: SituacaoFiscal;
}

/**
 * Candidatura que virou contrato (confirmada, concluída ou cancelada depois
 * de confirmada), ou null. Cancelamentos anteriores à E4-2 não guardam o
 * estado anterior e por isso não aparecem como contrato.
 */
export function lerItemContrato(d: Record<string, any>): ItemContrato | null {
  const cancelado = (d.status === 'cancelada' || d.status === 'desistiu') && d.statusAnterior === 'confirmada';
  if (d.status !== 'confirmada' && d.status !== 'concluida' && !cancelado) return null;
  const v = d.vaga || {};
  const texto = (x: unknown, padrao = '') => (typeof x === 'string' && x.trim() ? x.trim() : padrao);
  return {
    vagaId: String(d.vagaId || ''),
    tipo: d.tipo === 'motorista' ? 'motorista' : 'ajudante',
    profissionalUid: String(d.profissionalUid || ''),
    profissionalNome: texto(d.perfil?.nome, d.tipo === 'motorista' ? 'Motorista' : 'Ajudante'),
    organizacaoId: String(d.organizacaoId || ''),
    organizacaoNome: texto(v.organizacaoNome, 'Empresa'),
    titulo: texto(v.titulo, 'Serviço'),
    cidade: texto(v.cidade),
    uf: texto(v.uf),
    inicio: String(v.inicio || ''),
    fim: String(v.fim || ''),
    status: cancelado ? 'cancelado' : d.status,
    canceladoPor: cancelado ? (d.status === 'desistiu' ? 'profissional' : 'empresa') : null,
    contrato: lerResumoContrato(d),
    termos: termosDaCandidatura(d),
    fiscal: situacaoFiscal(d),
  };
}

/** Termos em vigor da candidatura (mesma regra de termosEmVigor no servidor). */
function termosDaCandidatura(d: Record<string, any>): TermosContrato | null {
  const doContrato = lerTermos(d.contratoDigital?.termos);
  if (doContrato) return doContrato;
  const v = d.vaga || {};
  const h = v.turno || v.horario;
  if (typeof v.inicio !== 'string' || typeof v.fim !== 'string' || !h || typeof h.inicio !== 'string' || typeof h.fim !== 'string') return null;
  return { inicio: v.inicio, fim: v.fim, diasDaSemana: Array.isArray(v.diasDaSemana) && v.diasDaSemana.length ? v.diasDaSemana.map(String) : null, horario: { inicio: h.inicio, fim: h.fim }, dias: 0 };
}

export interface HistoricoContratos {
  andamento: ItemContrato[];
  concluidos: ItemContrato[];
  cancelados: ItemContrato[];
}

/** Em andamento primeiro pelo início mais próximo; concluídos do mais recente ao mais antigo. */
export function separarContratos(itens: readonly ItemContrato[], tipo?: TipoContrato): HistoricoContratos {
  const doTipo = tipo ? itens.filter(i => i.tipo === tipo) : [...itens];
  return {
    andamento: doTipo.filter(i => i.status === 'confirmada').sort((a, b) => a.inicio.localeCompare(b.inicio) || a.titulo.localeCompare(b.titulo)),
    concluidos: doTipo.filter(i => i.status === 'concluida').sort((a, b) => b.fim.localeCompare(a.fim) || a.titulo.localeCompare(b.titulo)),
    cancelados: doTipo.filter(i => i.status === 'cancelado').sort((a, b) => b.inicio.localeCompare(a.inicio) || a.titulo.localeCompare(b.titulo)),
  };
}

/** Situação em uma frase, para a lista. */
export function situacaoDoContrato(i: ItemContrato, eu: 'empresa' | 'profissional'): string {
  const { presenca, avaliacaoDaEmpresa, avaliacaoDoProfissional } = i.contrato;
  if (i.status === 'cancelado') {
    const quem = i.canceladoPor === 'empresa' ? 'A empresa cancelou o serviço' : eu === 'profissional' ? 'Você desistiu' : 'O profissional desistiu';
    return `${quem}${presenca.dias > 0 ? ` depois de ${presenca.dias} dia(s) registrado(s)` : ' antes do início'}.`;
  }
  if (i.status === 'confirmada') {
    if (presenca.dias === 0) return 'Confirmado. Nenhum dia registrado ainda.';
    const sem = presenca.dias - presenca.completos;
    return `${presenca.completos} dia(s) completo(s)${sem > 0 ? `, ${sem} sem saída` : ''}.`;
  }
  const minha = eu === 'empresa' ? avaliacaoDaEmpresa : avaliacaoDoProfissional;
  const base = minha ? `Concluído com ${presenca.completos} dia(s). Avaliação enviada.` : `Concluído com ${presenca.completos} dia(s). Falta a sua avaliação.`;
  // CONT-4: pendência do documento fiscal, quando houver.
  const fiscal = i.fiscal && i.fiscal !== 'nao_se_aplica' && i.fiscal !== 'conferido' ? ` ${SELO_FISCAL[i.fiscal].texto}.` : '';
  return base + fiscal;
}

/** Rótulo e tom do selo de cada contrato (mesma regra nas telas da empresa e do profissional). */
export function seloDoContrato(i: ItemContrato): { texto: string; tom: 'ok' | 'neutro' | 'erro' } {
  if (i.status === 'cancelado') return { texto: 'Cancelado', tom: 'erro' };
  if (i.status === 'concluida') return { texto: 'Concluído', tom: 'neutro' };
  return { texto: 'Em andamento', tom: 'ok' };
}

/** Seções do histórico, na ordem da tela. Cancelados só aparecem quando existem. */
export function secoesDoHistorico(h: HistoricoContratos): { id: 'andamento' | 'concluidos' | 'cancelados'; titulo: string; itens: ItemContrato[]; vazio: string }[] {
  const secoes: { id: 'andamento' | 'concluidos' | 'cancelados'; titulo: string; itens: ItemContrato[]; vazio: string }[] = [
    { id: 'andamento', titulo: 'Em andamento', itens: h.andamento, vazio: 'Nenhum contrato em andamento.' },
    { id: 'concluidos', titulo: 'Concluídos', itens: h.concluidos, vazio: 'Nenhum contrato concluído ainda.' },
  ];
  if (h.cancelados.length > 0) secoes.push({ id: 'cancelados', titulo: 'Cancelados', itens: h.cancelados, vazio: '' });
  return secoes;
}

export const historicoVazio = (h: HistoricoContratos): boolean => h.andamento.length + h.concluidos.length + h.cancelados.length === 0;

// ---------------------------------------------------------
// FEED-2: texto da reputação (média de 1 a 5 e quantidade)
// ---------------------------------------------------------
/** "4,6 de 5 (12 avaliações)"; sem avaliação, "Sem avaliações ainda". */
export function textoReputacao(r: { media: number; quantidade: number } | null | undefined): string {
  if (!r || !Number.isFinite(r.media) || !(r.quantidade >= 1)) return 'Sem avaliações ainda';
  const media = r.media.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${media} de 5 (${r.quantidade} ${r.quantidade === 1 ? 'avaliação' : 'avaliações'})`;
}

/** Versão curta para o cartão do feed: "★ 4,6". */
export function notaCurta(r: { media: number; quantidade: number } | null | undefined): string | null {
  if (!r || !Number.isFinite(r.media) || !(r.quantidade >= 1)) return null;
  return `★ ${r.media.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} empresa`;
}
