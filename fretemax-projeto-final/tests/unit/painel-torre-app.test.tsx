// @vitest-environment jsdom
// =========================================================
// ADMIN-2: painel da Torre.
// - Regra pura do servidor (functions/lib/painel-torre.js): período no fuso de
//   São Paulo, centavos, "a repassar" derivado e nunca negativo, indicador que
//   falha não derruba os outros.
// - Cópia dos textos no app (src/lib/painelTorre.ts) igual à do servidor.
// - Telas PainelTorre e FinanceiroTorre com serviços simulados.
// O servidor de verdade: tests/integracao/painel-torre.test.ts.
// =========================================================

import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createRequire } from 'module';
import path from 'path';

import * as app from '../../src/lib/painelTorre';
import { PainelTorreContexto, type ServicosPainelTorre } from '../../src/context/painelTorreContexto';
import PainelTorre from '../../src/pages/torre/PainelTorre';
import FinanceiroTorre from '../../src/pages/torre/FinanceiroTorre';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/painel-torre.js'));

afterEach(cleanup);

describe('regra do painel (servidor)', () => {
  it('início do período no fuso de São Paulo', () => {
    // 1º de março, 01:30 em Brasília = 04:30 UTC.
    const agora = new Date('2026-03-01T04:30:00Z');
    expect(servidor.inicioDoPeriodo('hoje', agora).toISOString()).toBe('2026-03-01T03:00:00.000Z');
    expect(servidor.inicioDoPeriodo('mes_atual', agora).toISOString()).toBe('2026-03-01T03:00:00.000Z');
    // 28 de fevereiro, 23:30 em Brasília (já é 1º de março em UTC): ainda é fevereiro.
    const fimDeFevereiro = new Date('2026-03-01T02:30:00Z');
    expect(servidor.inicioDoPeriodo('mes_atual', fimDeFevereiro).toISOString()).toBe('2026-02-01T03:00:00.000Z');
    expect(servidor.inicioDoPeriodo('hoje', fimDeFevereiro).toISOString()).toBe('2026-02-28T03:00:00.000Z');
    expect(servidor.inicioDoPeriodo('30_dias', agora).getTime()).toBe(agora.getTime() - 30 * 86400000);
    expect(servidor.inicioDoPeriodo('tudo', agora)).toBeNull();
    expect(() => servidor.inicioDoPeriodo('ano', agora)).toThrow('periodo-invalido');
  });

  it('Fretes em reais viram centavos; a repassar = entregues − repassados, nunca negativo', () => {
    const p = servidor.montarPainel('tudo', { fretes_recebido: 1234.565, _fretes_motorista_entregues: 850, fretes_repassado: 425.5, empresas: 3 });
    const v = (id: string) => p.indicadores.find((i: any) => i.id === id);
    expect(v('fretes_recebido').valor).toBe(123457);
    expect(v('fretes_a_repassar').valor).toBe(42450);
    expect(v('empresas').valor).toBe(3);
    const negativo = servidor.montarPainel('tudo', { _fretes_motorista_entregues: 100, fretes_repassado: 300 });
    expect(negativo.indicadores.find((i: any) => i.id === 'fretes_a_repassar').valor).toBe(0);
    // O auxiliar nunca aparece na lista.
    expect(p.indicadores.some((i: any) => i.id.startsWith('_'))).toBe(false);
  });

  it('indicador que falha fica indisponível, sem derrubar os outros', () => {
    const p = servidor.montarPainel('hoje', { empresas: 2, _fretes_motorista_entregues: 10 }, ['fretes_repassado']);
    const v = (id: string) => p.indicadores.find((i: any) => i.id === id);
    expect(v('empresas')).toMatchObject({ valor: 2, disponivel: true });
    expect(v('fretes_repassado')).toMatchObject({ valor: null, disponivel: false });
    expect(v('fretes_a_repassar')).toMatchObject({ valor: null, disponivel: false });
    expect(v('ajudantes')).toMatchObject({ valor: null, disponivel: false });
  });

  it('nomes certos: nada se chama faturamento; taxa de Serviços marcada como proposta', () => {
    const textos = servidor.INDICADORES.map((i: any) => `${i.rotulo} ${i.explicacao}`).join(' ');
    // "faturamento" só aparece para dizer que o volume não é faturamento.
    expect(textos.replace(/Não é faturamento/g, '')).not.toMatch(/faturamento/i);
    expect(servidor.INDICADORES.find((i: any) => i.id === 'servicos_volume').explicacao).toMatch(/Não é faturamento/);
    expect(servidor.INDICADORES.find((i: any) => i.id === 'servicos_taxa_proposta').rotulo).toMatch(/proposta, não cobrada/);
    expect(new Set(servidor.IDS).size).toBe(servidor.IDS.length);
  });
});

describe('cópia servidor × app', () => {
  it('períodos, grupos e indicadores iguais', () => {
    expect(app.PERIODOS).toEqual(servidor.PERIODOS);
    expect(app.GRUPOS).toEqual(servidor.GRUPOS);
    expect(app.INDICADORES).toEqual(servidor.INDICADORES.map((i: any) => ({ ...i })));
  });

  it('formatação em pt-BR e indisponível', () => {
    expect(app.formatarIndicador('centavos', 123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56');
    expect(app.formatarIndicador('contagem', 1520)).toBe('1.520');
    expect(app.formatarIndicador('contagem', null)).toBe('Indisponível');
  });
});

function painelSimulado(periodo: app.Periodo, valores: Record<string, number | null>): app.PainelCalculado {
  return {
    periodo,
    desde: null,
    calculadoEm: '2026-12-29T15:00:00.000Z',
    doCache: false,
    indicadores: app.INDICADORES.map(d => {
      const v = valores[d.id];
      return { id: d.id, grupo: d.grupo, tipo: d.tipo, valor: v === undefined ? 0 : v, disponivel: v !== null };
    }),
  };
}

function montar(servicos: Partial<ServicosPainelTorre>, Tela: () => JSX.Element) {
  const valor: ServicosPainelTorre = {
    painel: vi.fn(async (p: app.Periodo) => painelSimulado(p, {})),
    listarFinanceiro: vi.fn(async () => ({ itens: [], proximoCursor: null })),
    ...servicos,
  };
  render(<PainelTorreContexto.Provider value={valor}><Tela /></PainelTorreContexto.Provider>);
  return valor;
}

describe('tela PainelTorre', () => {
  it('blocos separados por mercado, valores do servidor e indicador indisponível', async () => {
    montar({ painel: vi.fn(async (p: app.Periodo) => painelSimulado(p, { servicos_volume: 575000, fretes_recebido: 5355200, fretes_comissao: null })) }, PainelTorre);
    const servicos = await screen.findByRole('region', { name: app.GRUPOS.servicos });
    const fretes = screen.getByRole('region', { name: app.GRUPOS.fretes });
    expect(within(servicos).getByText('Volume contratado').nextSibling?.textContent?.replace(/\s/g, ' ')).toBe('R$ 5.750,00');
    expect(within(servicos).getByText(/não é cobrada nem é receita/)).toBeTruthy();
    expect(within(fretes).getByText('Recebido (Mercado Pago)').nextSibling?.textContent?.replace(/\s/g, ' ')).toBe('R$ 53.552,00');
    expect(within(fretes).getByText('Comissão FRETOGO dos fretes pagos').nextSibling?.textContent).toBe('Indisponível');
    // Fretes não aparece dentro de Serviços (nunca se somam).
    expect(within(servicos).queryByText('Recebido (Mercado Pago)')).toBeNull();
    expect(screen.getByRole('region', { name: app.GRUPOS.cadastros })).toBeTruthy();
  });

  it('trocar o período pede ao servidor; "Atualizar números" força o recálculo', async () => {
    const servicos = montar({}, PainelTorre);
    await screen.findByRole('region', { name: app.GRUPOS.fretes });
    expect(servicos.painel).toHaveBeenLastCalledWith('mes_atual', false);
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    await waitFor(() => expect(servicos.painel).toHaveBeenLastCalledWith('hoje', false));
    expect(screen.getByRole('button', { name: 'Hoje' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar números' }));
    // Enquanto recalcula, os números antigos ficam com o aviso.
    expect(screen.getByText('Recalculando…')).toBeTruthy();
    await waitFor(() => expect(servicos.painel).toHaveBeenLastCalledWith('hoje', true));
    await waitFor(() => expect(screen.queryByText('Recalculando…')).toBeNull());
  });

  it('erro do servidor mostra aviso', async () => {
    montar({ painel: vi.fn(async () => { throw new Error('falhou'); }) }, PainelTorre);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Não foi possível calcular/);
  });
});

describe('tela FinanceiroTorre', () => {
  it('um mercado por vez; a Torre vê comissão e valor do motorista; carregar mais', async () => {
    const listar = vi.fn(async (mercado: string, cursor?: string | null) => {
      if (mercado === 'servicos') {
        return {
          itens: [{ candidaturaId: 'c1', tituloVaga: 'Descarga no CD', profissionalNome: 'Diego', tipoVaga: 'ajudante', status: 'concluida', devido: { profissionalCentavos: 100000, taxaCentavos: 15000, totalCentavos: 115000 }, diasCompletos: 4, diasPrevistos: 5, cobranca: 'sem_cobranca', repasse: 'fora_da_plataforma', fiscal: 'pendente', pendencias: ['dias_divergentes'] },
            { candidaturaId: 'c2', tituloVaga: 'Motorista no CD', profissionalNome: 'Carla', tipoVaga: 'motorista', status: 'confirmada', semDiaria: true, devido: { profissionalCentavos: 0, taxaCentavos: 0, totalCentavos: 0 }, diasCompletos: 0, diasPrevistos: 3, cobranca: 'sem_cobranca', repasse: 'fora_da_plataforma', fiscal: 'nao_exigido_ainda', pendencias: [] }],
          proximoCursor: null,
        };
      }
      return cursor
        ? { itens: [{ freteId: 'f2', origem: 'Santos', destino: 'Campinas', status: 'entregue', brutoCentavos: 50000, taxaCentavos: 7500, motoristaCentavos: 42500, taxaPercentual: 15, cobranca: 'recebida', repasse: 'pago' }], proximoCursor: null }
        : { itens: [{ freteId: 'f1', origem: 'Campinas', destino: 'Santos', status: 'entregue', brutoCentavos: 150000, taxaCentavos: 21600, motoristaCentavos: 128400, taxaPercentual: 15, cobranca: 'recebida', repasse: 'a_repassar' }], proximoCursor: 'f1' };
    });
    montar({ listarFinanceiro: listar }, FinanceiroTorre);
    const servico = await screen.findByRole('listitem', { name: /Serviço Descarga no CD/ });
    expect(within(servico).getByText('Taxa (proposta, não cobrada)')).toBeTruthy();
    expect(within(servico).getByText('4 de 5')).toBeTruthy();
    expect(within(servico).getByRole('list', { name: 'Pendências' })).toBeTruthy();
    // Vaga sem diária: não mostra R$ 0,00 como se fosse o valor combinado.
    const semDiaria = screen.getByRole('listitem', { name: /Serviço Motorista no CD/ });
    expect(within(semDiaria).getByText(/Sem diária na vaga/)).toBeTruthy();
    expect(within(semDiaria).queryByText('Total combinado')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Fretes' }));
    const frete = await screen.findByRole('listitem', { name: /Frete Campinas Santos/ });
    expect(within(frete).getByText('Comissão FRETOGO (15%)')).toBeTruthy();
    expect(within(frete).getByText('Valor do motorista').nextSibling?.textContent?.replace(/\s/g, ' ')).toBe('R$ 1.284,00');
    expect(screen.queryByRole('listitem', { name: /Serviço/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await screen.findByRole('listitem', { name: /Frete Santos Campinas/ });
    expect(listar).toHaveBeenLastCalledWith('fretes', 'f1');
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });
});
