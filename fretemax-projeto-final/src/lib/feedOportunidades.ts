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
