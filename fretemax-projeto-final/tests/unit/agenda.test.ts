// =========================================================
// CONT-3: cópia da agenda e das preferências de aviso no app
// (src/lib/agenda.ts, src/lib/avisos.ts) comparada com o servidor
// (functions/lib/contrato-digital.js, functions/lib/lembretes.js), e as
// regras usadas no feed e no histórico. O servidor de verdade é testado em
// tests/integracao/agenda-lembretes.test.ts e tests/unit/lembretes.test.ts.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import * as agenda from '../../src/lib/agenda';
import * as avisos from '../../src/lib/avisos';
import { lerItemContrato } from '../../src/lib/contrato';

const require = createRequire(import.meta.url);
const cd = require(path.resolve(__dirname, '../../functions/lib/contrato-digital.js'));
const lembretes = require(path.resolve(__dirname, '../../functions/lib/lembretes.js'));

const T = (inicio: string, fim: string, h1: string, h2: string, dias: string[] | null = null) => ({ inicio, fim, diasDaSemana: dias, horario: { inicio: h1, fim: h2 } });

const CASOS = [
  [T('2027-03-01', '2027-03-05', '07:00', '16:00'), T('2027-03-03', '2027-03-03', '15:00', '20:00')],
  [T('2027-03-01', '2027-03-05', '07:00', '16:00'), T('2027-03-03', '2027-03-03', '16:00', '20:00')],
  [T('2027-03-01', '2027-03-01', '22:00', '06:00'), T('2027-03-02', '2027-03-02', '05:00', '09:00')],
  [T('2027-03-01', '2027-03-01', '22:00', '06:00'), T('2027-03-02', '2027-03-02', '06:00', '09:00')],
  [T('2027-03-01', '2027-03-14', '08:00', '12:00', ['seg', 'qua']), T('2027-03-02', '2027-03-02', '08:00', '12:00')],
  [T('2027-03-01', '2027-03-14', '08:00', '12:00', ['seg', 'qua']), T('2027-03-03', '2027-03-03', '11:00', '13:00')],
  [T('2027-03-01', '2027-03-01', '08:00', '12:00'), T('2027-03-10', '2027-03-10', '08:00', '12:00')],
  [T('2027-02-28', '2027-02-28', '23:00', '01:00'), T('2027-03-01', '2027-03-01', '00:30', '02:00')],
] as const;

describe('agenda: cópia do servidor (app × servidor)', () => {
  it('mesmo limite de contratos ativos', () => {
    expect(agenda.LIMITE_CONTRATOS_ATIVOS).toBe(cd.LIMITE_CONTRATOS_ATIVOS);
  });

  it('mesmas datas de trabalho, mesmo conflito e mesma frase em todos os casos', () => {
    for (const [a, b] of CASOS) {
      expect(agenda.datasDeTrabalho(a)).toEqual(cd.datasDeTrabalho({ ...a, dias: 0 }));
      expect(agenda.conflitoDeAgenda(a, b)).toBe(cd.conflitoDeAgenda(a, b));
      expect(agenda.conflitoDeAgenda(b, a)).toBe(cd.conflitoDeAgenda(b, a));
      const ativo = { termos: a, titulo: 'Descarga' };
      expect(agenda.textoDoConflito(b, ativo)).toBe(cd.textoDoConflito(b, ativo));
    }
  });

  it('casos esperados: sobreposto, seguido, noite, outros dias da semana', () => {
    const r = CASOS.map(([a, b]) => agenda.conflitoDeAgenda(a, b));
    expect(r).toEqual(['2027-03-03', null, '2027-03-02', null, null, '2027-03-03', null, '2027-03-01']);
  });
});

describe('agenda no feed e no histórico', () => {
  const confirmado = (extra: Record<string, unknown> = {}) => lerItemContrato({
    vagaId: 'v1', profissionalUid: 'u', tipo: 'ajudante', status: 'confirmada', organizacaoId: 'o',
    vaga: { titulo: 'Descarga', organizacaoNome: 'Empresa', inicio: '2027-03-01', fim: '2027-03-05', turno: { inicio: '07:00', fim: '16:00' }, diasDaSemana: [] },
    ...extra,
  })!;

  it('termos do item: do contrato assinado; sem contrato, da vaga gravada', () => {
    expect(confirmado().termos).toMatchObject({ inicio: '2027-03-01', horario: { inicio: '07:00', fim: '16:00' }, diasDaSemana: null });
    const comContrato = confirmado({ contratoDigital: { numero: 'C', versao: 2, status: 'assinado', termos: { inicio: '2027-03-02', fim: '2027-03-02', diasDaSemana: null, horario: { inicio: '13:00', fim: '20:00' }, dias: 1 } } });
    expect(comContrato.termos?.horario).toEqual({ inicio: '13:00', fim: '20:00' });
  });

  it('só contrato confirmado entra na agenda; a vaga que choca recebe a frase, as outras não', () => {
    const itens = [confirmado(), lerItemContrato({ ...{ vagaId: 'v2', profissionalUid: 'u', tipo: 'ajudante', status: 'concluida', organizacaoId: 'o' }, vaga: { titulo: 'Antigo', inicio: '2027-03-01', fim: '2027-03-01', turno: { inicio: '07:00', fim: '16:00' } } })!];
    const ativos = agenda.agendaDosContratos(itens);
    expect(ativos).toHaveLength(1);
    expect(agenda.conflitoNaAgenda({ inicio: '2027-03-03', fim: '2027-03-03', turno: { inicio: '15:00', fim: '18:00' }, diasDaSemana: [] }, ativos))
      .toBe('Você já tem um contrato confirmado em 03/03/2027 nesse horário ("Descarga", 07:00 às 16:00). Este serviço é das 15:00 às 18:00.');
    expect(agenda.conflitoNaAgenda({ inicio: '2027-03-08', fim: '2027-03-08', horario: { inicio: '07:00', fim: '16:00' } }, ativos)).toBeNull();
    expect(agenda.conflitoNaAgenda({ inicio: '2027-03-03', fim: '2027-03-03', turno: { inicio: '15:00', fim: '18:00' } }, [])).toBeNull();
  });

  it('próximos dias: só confirmados, de hoje a 7 dias, em ordem, com limite', () => {
    const lista = agenda.proximosCompromissos([confirmado()], '2027-03-04');
    expect(lista.map(c => c.data)).toEqual(['2027-03-04', '2027-03-05']);
    expect(agenda.proximosCompromissos([confirmado()], '2027-02-20')).toEqual([]);
    expect(agenda.proximosCompromissos([confirmado()], '2027-03-01', 7, 3)).toHaveLength(3);
  });
});

describe('preferências de aviso: cópia do servidor', () => {
  it('mesmo padrão e mesma leitura de preferências gravadas', () => {
    expect(avisos.PREFERENCIAS_PADRAO).toEqual(lembretes.PREFERENCIAS_PADRAO);
    expect([...avisos.CATEGORIAS_AVISO]).toEqual(lembretes.CATEGORIAS);
    for (const g of [null, {}, { lembretes: false }, { silencio: { ativo: true, inicio: '23:00', fim: '06:00' } }, { silencio: { ativo: 'sim', inicio: '25:00' } }]) {
      expect(avisos.preferenciasDe(g)).toEqual(lembretes.preferenciasDe(g));
    }
  });

  it('o que o app recusa, o servidor recusa com a mesma frase', () => {
    const base = avisos.PREFERENCIAS_PADRAO;
    for (const silencio of [{ ativo: true, inicio: '22:00', fim: '22:00' }, { ativo: true, inicio: '7:00', fim: '08:00' }]) {
      const p = { ...base, silencio };
      const motivo = avisos.motivoPreferenciasInvalidas(p);
      expect(motivo).not.toBeNull();
      expect(() => lembretes.validarPreferencias(p)).toThrow(motivo!);
    }
    expect(avisos.motivoPreferenciasInvalidas(base)).toBeNull();
    expect(lembretes.validarPreferencias(base)).toEqual(base);
  });
});
