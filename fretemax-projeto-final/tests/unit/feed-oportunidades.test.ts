// Etapa UX-3: filtros por data e ordenação dos feeds de contratação por
// período (src/lib/feedOportunidades.ts).
import { describe, it, expect } from 'vitest';

import { aconteceEm, combinaComPreferencias, dataLocalISO, faixaDoTurno, naDuracao, noTurno, ordenarVagas, rotuloDias } from '../../src/lib/feedOportunidades';

const HOJE = '2026-12-27';
const v = (id: string, inicio: string, fim: string, extra: { km?: number | null; diaria?: number | null } = {}) => ({ id, inicio, fim, ...extra });

describe('quando', () => {
  it('hoje: inclui a vaga que já começou e continua hoje', () => {
    expect(aconteceEm(v('a', '2026-12-20', '2026-12-30'), 'hoje', HOJE)).toBe(true);
    expect(aconteceEm(v('b', '2026-12-27', '2026-12-27'), 'hoje', HOJE)).toBe(true);
    expect(aconteceEm(v('c', '2026-12-28', '2026-12-29'), 'hoje', HOJE)).toBe(false);
    expect(aconteceEm(v('d', '2026-12-01', '2026-12-26'), 'hoje', HOJE)).toBe(false);
  });

  it('amanhã: só o dia seguinte, inclusive na virada do ano', () => {
    expect(aconteceEm(v('a', '2026-12-28', '2026-12-28'), 'amanha', HOJE)).toBe(true);
    expect(aconteceEm(v('b', '2026-12-27', '2026-12-27'), 'amanha', HOJE)).toBe(false);
    expect(aconteceEm(v('c', '2027-01-01', '2027-01-02'), 'amanha', '2026-12-31')).toBe(true);
  });

  it('próximos 7 dias: de hoje até daqui a 6 dias', () => {
    expect(aconteceEm(v('a', '2027-01-02', '2027-01-05'), 'semana', HOJE)).toBe(true);
    expect(aconteceEm(v('b', '2027-01-03', '2027-01-05'), 'semana', HOJE)).toBe(false);
  });

  it('qualquer data: tudo', () => {
    expect(aconteceEm(v('a', '2030-01-01', '2030-01-02'), 'todos', HOJE)).toBe(true);
  });

  it('data local, não UTC', () => {
    expect(dataLocalISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('ordem', () => {
  const lista = [
    v('longe', '2027-01-03', '2027-01-04', { km: 25, diaria: 200 }),
    v('perto', '2027-01-05', '2027-01-05', { km: 2, diaria: 120 }),
    v('sem_km', '2027-01-01', '2027-01-02', { km: null, diaria: null }),
  ];
  const medidas = { distancia: (x: typeof lista[number]) => x.km ?? null, valor: (x: typeof lista[number]) => x.diaria ?? null };

  it('começa antes', () => {
    expect(ordenarVagas(lista, 'cedo', medidas).map(x => x.id)).toEqual(['sem_km', 'longe', 'perto']);
  });

  it('mais perto: sem distância vai para o fim', () => {
    expect(ordenarVagas(lista, 'perto', medidas).map(x => x.id)).toEqual(['perto', 'longe', 'sem_km']);
  });

  it('maior diária: sem valor vai para o fim', () => {
    expect(ordenarVagas(lista, 'valor', medidas).map(x => x.id)).toEqual(['longe', 'perto', 'sem_km']);
  });

  it('não altera a lista original', () => {
    const copia = lista.map(x => x.id);
    ordenarVagas(lista, 'perto', medidas);
    expect(lista.map(x => x.id)).toEqual(copia);
  });

  it('rótulo de dias', () => {
    expect(rotuloDias(1)).toBe('1 dia');
    expect(rotuloDias(5)).toBe('5 dias');
  });
});

describe('turno e duração (FEED-1)', () => {
  it('faixa do turno pelo horário de início', () => {
    expect(['04:59', '05:00', '11:59', '12:00', '17:59', '18:00', '23:30', '00:00', 'xx'].map(faixaDoTurno))
      .toEqual(['noite', 'manha', 'manha', 'tarde', 'tarde', 'noite', 'noite', 'noite', null]);
    expect(noTurno('07:00', 'todos')).toBe(true);
    expect(noTurno('07:00', 'manha')).toBe(true);
    expect(noTurno('07:00', 'tarde')).toBe(false);
  });

  it('duração pelos dias de trabalho, nas faixas da preferência', () => {
    const faixas = (dias: number) => (['todas', 'curtinho', 'curto', 'medio', 'longo'] as const).filter(f => naDuracao(dias, f));
    expect(faixas(1)).toEqual(['todas', 'curtinho']);
    expect(faixas(7)).toEqual(['todas', 'curtinho']);
    expect(faixas(8)).toEqual(['todas', 'curto']);
    expect(faixas(15)).toEqual(['todas', 'curto']);
    expect(faixas(16)).toEqual(['todas', 'medio']);
    expect(faixas(25)).toEqual(['todas', 'medio']);
    expect(faixas(26)).toEqual(['todas', 'longo']);
    expect(faixas(200)).toEqual(['todas', 'longo']);
  });

  it('combina com as preferências (FEED-2): só destaca; sem preferência, null', () => {
    const v = (turnoInicio: string, dias: number) => ({ turnoInicio, dias });
    expect(combinaComPreferencias(v('07:00', 5), undefined)).toBeNull();
    expect(combinaComPreferencias(v('07:00', 5), { turno: 'indiferente', duracao: 'indiferente' })).toBeNull();
    expect(combinaComPreferencias(v('07:00', 5), { turno: 'diurno', duracao: 'curtinho' })).toBe(true);
    expect(combinaComPreferencias(v('13:00', 5), { turno: 'diurno' })).toBe(true);
    expect(combinaComPreferencias(v('19:00', 5), { turno: 'diurno' })).toBe(false);
    expect(combinaComPreferencias(v('22:00', 5), { turno: 'noturno' })).toBe(true);
    expect(combinaComPreferencias(v('07:00', 20), { duracao: 'curtinho' })).toBe(false);
    expect(combinaComPreferencias(v('07:00', 20), { turno: 'indiferente', duracao: 'medio' })).toBe(true);
  });
});
