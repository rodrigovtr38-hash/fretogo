// =========================================================
// NOME DO ARQUIVO: src/lib/agenda.ts
// CONT-3: agenda do profissional nos feeds de Serviços (ajudante e
// motorista sem veículo). Cópia das regras do servidor
// (functions/lib/contrato-digital.js: datasDeTrabalho, conflitoDeAgenda,
// textoDoConflito, LIMITE_CONTRATOS_ATIVOS), comparada em
// tests/unit/agenda.test.ts. Quem decide é o servidor: a candidatura que
// choca com um contrato confirmado é recusada lá também.
// A agenda é da pessoa, nas duas modalidades; a seleção não reserva nada,
// só o contrato assinado pelas duas partes (status 'confirmada').
// =========================================================

import type { ItemContrato, TermosContrato } from './contrato';

export const LIMITE_CONTRATOS_ATIVOS = 10;
const LIMITE_DIAS = 366;
const DIA_POR_NUMERO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

export interface TermosAgenda {
  inicio: string;
  fim: string;
  diasDaSemana: readonly string[] | null;
  horario: { inicio: string; fim: string };
}

/** Um contrato confirmado da pessoa, como a agenda precisa. */
export interface ContratoNaAgenda {
  termos: TermosAgenda;
  titulo: string | null;
}

const diaDaSemana = (data: string) => DIA_POR_NUMERO[new Date(`${data}T12:00:00Z`).getUTCDay()];
const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const dataBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const textoHorario = (h: { inicio: string; fim: string }) => `${h.inicio} às ${h.fim}`;

/** Datas de trabalho (dias da semana escolhidos, ou todos quando null). */
export function datasDeTrabalho(termos: TermosAgenda): string[] {
  const datas: string[] = [];
  const fimMs = Date.parse(`${termos.fim}T12:00:00Z`);
  for (let t = Date.parse(`${termos.inicio}T12:00:00Z`); t <= fimMs && datas.length <= LIMITE_DIAS; t += 86400000) {
    const data = new Date(t).toISOString().slice(0, 10);
    if (!termos.diasDaSemana || termos.diasDaSemana.includes(diaDaSemana(data))) datas.push(data);
  }
  return datas;
}

function intervalos(termos: TermosAgenda) {
  const ini = minutos(termos.horario.inicio);
  let fim = minutos(termos.horario.fim);
  if (fim <= ini) fim += 1440;
  return datasDeTrabalho(termos).map(data => {
    const base = Math.round(Date.parse(`${data}T00:00:00Z`) / 60000);
    return { data, de: base + ini, ate: base + fim };
  });
}

/** Primeira data em que os dois se sobrepõem, ou null (aceita o turno que vira a noite). */
export function conflitoDeAgenda(a: TermosAgenda, b: TermosAgenda): string | null {
  const separados = (x: TermosAgenda, y: TermosAgenda) => Date.parse(`${y.inicio}T00:00:00Z`) - Date.parse(`${x.fim}T00:00:00Z`) > 86400000;
  if (separados(a, b) || separados(b, a)) return null;
  const ib = intervalos(b);
  for (const x of intervalos(a)) {
    const choque = ib.find(y => x.de < y.ate && y.de < x.ate);
    if (choque) return x.data < choque.data ? choque.data : x.data;
  }
  return null;
}

/** A mesma frase do servidor: data e os dois horários. */
export function textoDoConflito(novo: TermosAgenda, ativo: ContratoNaAgenda): string | null {
  const data = conflitoDeAgenda(novo, ativo.termos);
  if (!data) return null;
  const titulo = ativo.titulo ? ` ("${ativo.titulo}", ${textoHorario(ativo.termos.horario)})` : ` (${textoHorario(ativo.termos.horario)})`;
  return `Você já tem um contrato confirmado em ${dataBR(data)} nesse horário${titulo}. Este serviço é das ${textoHorario(novo.horario)}.`;
}

/** Vaga do feed → termos (ajudante: turno e dias da semana; motorista: horário, todos os dias). */
export function termosDaVagaDoFeed(vaga: { inicio: string; fim: string; diasDaSemana?: readonly string[] | null; turno?: { inicio: string; fim: string }; horario?: { inicio: string; fim: string } }): TermosAgenda | null {
  const h = vaga.turno || vaga.horario;
  if (!vaga.inicio || !vaga.fim || !h) return null;
  return { inicio: vaga.inicio, fim: vaga.fim, diasDaSemana: vaga.diasDaSemana && vaga.diasDaSemana.length ? vaga.diasDaSemana : null, horario: h };
}

/** Conflito da vaga com a agenda (texto do primeiro contrato que choca) ou null. */
export function conflitoNaAgenda(vaga: Parameters<typeof termosDaVagaDoFeed>[0], ativos: readonly ContratoNaAgenda[]): string | null {
  const termos = termosDaVagaDoFeed(vaga);
  if (!termos) return null;
  for (const a of ativos) {
    const texto = textoDoConflito(termos, a);
    if (texto) return texto;
  }
  return null;
}

/** Contratos em andamento (confirmados) da lista do histórico, com termos. */
export function agendaDosContratos(itens: readonly ItemContrato[]): ContratoNaAgenda[] {
  return itens
    .filter(i => i.status === 'confirmada' && i.termos)
    .map(i => ({ termos: i.termos as TermosContrato, titulo: i.titulo }));
}

export interface Compromisso {
  vagaId: string;
  tipo: ItemContrato['tipo'];
  titulo: string;
  organizacaoNome: string;
  data: string;
  horario: { inicio: string; fim: string };
}

/** Próximos dias de trabalho (de hoje até `dias` à frente), em ordem. */
export function proximosCompromissos(itens: readonly ItemContrato[], hoje: string, dias = 7, limite = 5): Compromisso[] {
  const ate = new Date(Date.parse(`${hoje}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
  const lista: Compromisso[] = [];
  for (const i of itens) {
    if (i.status !== 'confirmada' || !i.termos || i.termos.fim < hoje || i.termos.inicio > ate) continue;
    for (const data of datasDeTrabalho(i.termos)) {
      if (data >= hoje && data <= ate) lista.push({ vagaId: i.vagaId, tipo: i.tipo, titulo: i.titulo, organizacaoNome: i.organizacaoNome, data, horario: i.termos.horario });
    }
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data) || a.horario.inicio.localeCompare(b.horario.inicio)).slice(0, limite);
}
