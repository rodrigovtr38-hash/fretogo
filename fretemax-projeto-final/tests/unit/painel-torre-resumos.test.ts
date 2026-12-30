// =========================================================
// ADMIN-2b: regras puras dos resumos diários da Torre
// (functions/lib/painel-torre.js) e a frase da tela (src/lib/painelTorre.ts).
// =========================================================
import { describe, expect, it } from 'vitest';
import { createRequire } from 'module';
import path from 'path';
import { textoDaFonte, type PainelCalculado } from '../../src/lib/painelTorre';

const require = createRequire(import.meta.url);
const p = require(path.resolve(__dirname, '../../functions/lib/painel-torre.js'));

describe('dias no fuso de São Paulo', () => {
  it('o dia vira à meia-noite de São Paulo, não à de Greenwich', () => {
    expect(p.diaSP(new Date('2026-12-30T02:59:00Z'))).toBe('2026-12-29');
    expect(p.diaSP(new Date('2026-12-30T03:00:00Z'))).toBe('2026-12-30');
    const [ini, fim] = p.limitesDoDia('2026-12-29');
    expect(ini.toISOString()).toBe('2026-12-29T03:00:00.000Z');
    expect(fim.toISOString()).toBe('2026-12-30T03:00:00.000Z');
  });

  it('valida a data e atravessa meses e anos bissextos', () => {
    expect(p.diaValido('2028-02-29')).toBe(true);
    expect(p.diaValido('2027-02-29')).toBe(false);
    expect(p.diaValido('2026-13-01')).toBe(false);
    expect(p.diaValido('26-01-01')).toBe(false);
    expect(() => p.limitesDoDia('ontem')).toThrow('dia-invalido');
    expect(p.diasEntre('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(p.somarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('janela ao vivo de 35 dias; o dia anterior a ela é o último resumido', () => {
    const agora = new Date('2026-12-30T15:00:00Z');
    expect(p.JANELA_DIAS).toBe(35);
    expect(p.primeiroDiaAoVivo(agora)).toBe('2026-11-25');
    expect(p.ultimoDiaResumido(agora)).toBe('2026-11-24');
    // "Este mês" e "Últimos 30 dias" sempre cabem na janela ao vivo.
    expect(p.inicioDoPeriodo('30_dias', agora).getTime()).toBeGreaterThan(p.limitesDoDia(p.primeiroDiaAoVivo(agora))[0].getTime());
    expect(p.inicioDoPeriodo('mes_atual', new Date('2026-12-31T23:00:00Z')).getTime())
      .toBeGreaterThanOrEqual(p.limitesDoDia(p.primeiroDiaAoVivo(new Date('2026-12-31T23:00:00Z')))[0].getTime());
  });
});

describe('o que entra no resumo do dia', () => {
  it('só os números com período; cadastros e fretes de teste ficam ao vivo', () => {
    expect(p.IDS_DO_RESUMO).toContain('servicos_volume');
    expect(p.IDS_DO_RESUMO).toContain('fretes_recebido');
    expect(p.IDS_DO_RESUMO).toContain('_fretes_motorista_entregues');
    for (const id of ['fretes_teste', 'fretes_a_repassar', 'empresas', 'motoristas_pendentes', 'verificacoes_pendentes']) {
      expect(p.IDS_DO_RESUMO).not.toContain(id);
    }
  });

  it('somar dias é somar números brutos; sem data = todos − com data', () => {
    const s = p.somarBrutos([{ fretes_publicados: 2, fretes_recebido: 100.1 }, { fretes_publicados: 1, fretes_recebido: 0.2 }, undefined]);
    expect(s.fretes_publicados).toBe(3);
    expect(s.fretes_recebido).toBeCloseTo(100.3);
    expect(s.servicos_volume).toBe(0);
    expect(p.subtrairBrutos({ fretes_publicados: 5 }, { fretes_publicados: 4 }).fretes_publicados).toBe(1);
    // Reais viram centavos inteiros depois de somar (sem ruído de ponto flutuante).
    const painel = p.montarPainel('tudo', { ...s, fretes_repassado: 0 });
    expect(painel.indicadores.find((i: any) => i.id === 'fretes_recebido').valor).toBe(10030);
  });

  it('resumos só valem com dia final, acumulado e "sem data" gravados', () => {
    expect(p.resumosCobrem(null)).toBe(false);
    expect(p.resumosCobrem({ completoAte: '2026-11-24', acumulado: {} })).toBe(false);
    expect(p.resumosCobrem({ completoAte: 'x', acumulado: {}, semData: {} })).toBe(false);
    expect(p.resumosCobrem({ primeiroDia: null, completoAte: '2026-11-24', acumulado: {}, semData: {} })).toBe(true);
  });

  it('divergência compara os valores em centavos, só entre números disponíveis', () => {
    const a = { indicadores: [{ id: 'x', disponivel: true, valor: 1 }, { id: 'y', disponivel: true, valor: 2 }, { id: 'z', disponivel: false, valor: null }] };
    const b = { indicadores: [{ id: 'x', disponivel: true, valor: 1 }, { id: 'y', disponivel: true, valor: 3 }, { id: 'z', disponivel: true, valor: 9 }] };
    expect(p.divergencias(a, b)).toEqual([{ id: 'y', resumos: 2, aoVivo: 3 }]);
  });
});

describe('frase de onde vêm os números', () => {
  const base: PainelCalculado = { periodo: 'tudo', desde: null, calculadoEm: '2026-12-30T12:00:00Z', doCache: false, indicadores: [] };
  it('outros períodos não têm frase; sem resumos, avisa que é ao vivo', () => {
    expect(textoDaFonte({ ...base, periodo: 'mes_atual' })).toBeNull();
    expect(textoDaFonte({ ...base, fonte: 'ao_vivo' })).toMatch(/ao vivo sobre todos os registros/);
  });
  it('com resumos, mostra até quando e o resultado da conferência', () => {
    const r = { ...base, fonte: 'resumos' as const, resumosAte: '2026-11-24' };
    expect(textoDaFonte(r)).toMatch(/Até 24\/11\/2026.*Ainda sem conferência/);
    expect(textoDaFonte({ ...r, conferencia: { em: '2026-12-29T03:20:00Z', divergencias: 0, falhou: false } })).toMatch(/sem diferença/);
    expect(textoDaFonte({ ...r, conferencia: { em: '2026-12-29T03:20:00Z', divergencias: 2, falhou: false } })).toMatch(/2 número\(s\) diferente\(s\): reconstrua/);
    expect(textoDaFonte({ ...r, conferencia: { em: '2026-12-29T03:20:00Z', divergencias: null, falhou: true } })).toMatch(/não terminou/);
  });
});
