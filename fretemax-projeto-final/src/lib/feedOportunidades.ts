// =========================================================
// NOME DO ARQUIVO: src/lib/feedOportunidades.ts
// Etapa UX-3: filtros e ordenação dos feeds de contratação por período
// (ajudante e motorista sem veículo). Regras puras, sem React e sem
// Firebase, testadas em tests/unit/feed-oportunidades.test.ts.
//
// Só organizam o que o servidor já mandou: quem pode ver e se candidatar a
// cada vaga continua decidido pelas regras e pelas Cloud Functions.
// =========================================================

/** Datas no formato do servidor: AAAA-MM-DD. */
export interface PeriodoDaVaga {
  inicio: string;
  fim: string;
}

export type Quando = 'todos' | 'hoje' | 'amanha' | 'semana';

export const OPCOES_QUANDO: ReadonlyArray<{ valor: Quando; rotulo: string }> = Object.freeze([
  { valor: 'todos', rotulo: 'Qualquer data' },
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'amanha', rotulo: 'Amanhã' },
  { valor: 'semana', rotulo: 'Próximos 7 dias' },
]);

export type Ordem = 'cedo' | 'perto' | 'valor';

export const NOME_ORDEM: Readonly<Record<Ordem, string>> = Object.freeze({
  cedo: 'Começa antes',
  perto: 'Mais perto',
  valor: 'Maior diária',
});

/** Data local (não UTC) no formato AAAA-MM-DD. */
export function dataLocalISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return dataLocalISO(new Date(a, m - 1, d + dias));
}

/** A vaga tem trabalho dentro da janela pedida (inclui as que já começaram e continuam). */
export function aconteceEm(vaga: PeriodoDaVaga, quando: Quando, hoje: string): boolean {
  if (quando === 'todos') return true;
  const [de, ate] =
    quando === 'hoje' ? [hoje, hoje]
    : quando === 'amanha' ? [somarDias(hoje, 1), somarDias(hoje, 1)]
    : [hoje, somarDias(hoje, 6)];
  return vaga.inicio <= ate && vaga.fim >= de;
}

/**
 * Ordena sem alterar a lista original. Sem a informação pedida (distância ou
 * valor), a vaga vai para o fim. Empate: começa antes.
 */
export function ordenarVagas<T extends PeriodoDaVaga>(
  vagas: ReadonlyArray<T>,
  ordem: Ordem,
  medidas: { distancia?: (v: T) => number | null; valor?: (v: T) => number | null } = {},
): T[] {
  const porData = (a: T, b: T) => a.inicio.localeCompare(b.inicio) || a.fim.localeCompare(b.fim);
  const comNulosNoFim = (x: number | null | undefined, y: number | null | undefined, crescente: boolean) => {
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return crescente ? x - y : y - x;
  };
  return [...vagas].sort((a, b) => {
    if (ordem === 'perto' && medidas.distancia) return comNulosNoFim(medidas.distancia(a), medidas.distancia(b), true) || porData(a, b);
    if (ordem === 'valor' && medidas.valor) return comNulosNoFim(medidas.valor(a), medidas.valor(b), false) || porData(a, b);
    return porData(a, b);
  });
}

/** "5 dias", "1 dia". */
export function rotuloDias(dias: number): string {
  return `${dias} dia${dias === 1 ? '' : 's'}`;
}

// ---------------------------------------------------------
// FEED-1: turno e duração (servem aos dois feeds de Serviços)
// ---------------------------------------------------------
export type FaixaTurno = 'todos' | 'manha' | 'tarde' | 'noite';

export const OPCOES_TURNO: ReadonlyArray<{ valor: FaixaTurno; rotulo: string }> = Object.freeze([
  { valor: 'todos', rotulo: 'Qualquer horário' },
  { valor: 'manha', rotulo: 'Começa de manhã' },
  { valor: 'tarde', rotulo: 'Começa à tarde' },
  { valor: 'noite', rotulo: 'Começa à noite' },
]);

/** Pelo horário de início (HH:MM): manhã de 05:00 a 11:59, tarde de 12:00 a 17:59, noite no resto. */
export function faixaDoTurno(inicio: string): Exclude<FaixaTurno, 'todos'> | null {
  const m = /^([01]\d|2[0-3]):[0-5]\d$/.exec(inicio || '');
  if (!m) return null;
  const hora = Number(m[1]);
  if (hora >= 5 && hora < 12) return 'manha';
  if (hora >= 12 && hora < 18) return 'tarde';
  return 'noite';
}

export function noTurno(inicio: string, faixa: FaixaTurno): boolean {
  return faixa === 'todos' || faixaDoTurno(inicio) === faixa;
}

export type FaixaDuracao = 'todas' | 'um' | 'semana' | 'longa';

export const OPCOES_DURACAO: ReadonlyArray<{ valor: FaixaDuracao; rotulo: string }> = Object.freeze([
  { valor: 'todas', rotulo: 'Qualquer duração' },
  { valor: 'um', rotulo: '1 dia' },
  { valor: 'semana', rotulo: '2 a 7 dias' },
  { valor: 'longa', rotulo: 'Mais de 7 dias' },
]);

/** Pelos dias de trabalho da vaga (não pelos dias corridos). */
export function naDuracao(dias: number, faixa: FaixaDuracao): boolean {
  if (faixa === 'todas') return true;
  if (faixa === 'um') return dias <= 1;
  if (faixa === 'semana') return dias >= 2 && dias <= 7;
  return dias > 7;
}
