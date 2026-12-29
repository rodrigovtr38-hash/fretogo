// @vitest-environment jsdom
// =========================================================
// E5-2: livro financeiro no app.
// - Os textos dos estados do app são cópia dos do servidor (os dois livros).
// - A tela /empresa/:orgId/financeiro pela rota real: abas separadas por
//   mercado, valores em reais, taxa marcada como proposta, pendências,
//   paginação e erro com nova tentativa.
// O servidor de verdade: tests/integracao/livro-financeiro.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import * as app from '../../src/lib/livroFinanceiro';
import type { DadosOrganizacao } from '../../src/lib/empresa';

const require = createRequire(import.meta.url);
const servicos = require(path.resolve(__dirname, '../../functions/lib/livro-servicos.js'));
const fretes = require(path.resolve(__dirname, '../../functions/lib/livro-fretes.js'));

describe('cópia servidor × app', () => {
  it('estados, pendências e tipos de lançamento iguais', () => {
    expect(app.ESTADOS_COBRANCA_SERVICOS).toEqual(servicos.ESTADOS_COBRANCA);
    expect(app.ESTADOS_REPASSE_SERVICOS).toEqual(servicos.ESTADOS_REPASSE);
    expect(app.ESTADOS_FISCAL_SERVICOS).toEqual(servicos.ESTADOS_FISCAL);
    expect(app.PENDENCIAS_SERVICOS).toEqual(servicos.PENDENCIAS);
    expect(app.TIPOS_LANCAMENTO_SERVICOS).toEqual(servicos.TIPOS_LANCAMENTO);
    expect(app.ESTADOS_COBRANCA_FRETES).toEqual(fretes.ESTADOS_COBRANCA);
    expect(app.ESTADOS_REPASSE_FRETES).toEqual(fretes.ESTADOS_REPASSE);
  });

  it('abas só dos mercados em que a empresa contrata; reais em pt-BR; totais da página', () => {
    expect(app.mercadosDaEmpresa({ contrataAjudante: true })).toEqual(['servicos']);
    expect(app.mercadosDaEmpresa({ contrataFrete: true })).toEqual(['fretes']);
    expect(app.mercadosDaEmpresa({ contrataFrete: true, contrataMotorista: true })).toEqual(['servicos', 'fretes']);
    expect(app.mercadosDaEmpresa({})).toEqual([]);
    expect(app.reais(120750).replace(/\s/g, ' ')).toBe('R$ 1.207,50');
    expect(app.reais(null)).toBe('—');
    const t = app.totaisServicos([ITEM(), ITEM({ candidaturaId: 'b', pendencias: ['documento_fiscal'] })]);
    expect(t).toEqual({ profissionalCentavos: 210000, taxaCentavos: 31500, totalCentavos: 241500, pendencias: 1 });
  });
});

const ITEM = (extra: Partial<app.ItemServicos> = {}): app.ItemServicos => ({
  candidaturaId: 'v1_u1', vagaId: 'v1', profissionalUid: 'u1', profissionalNome: 'Caio', tipoVaga: 'ajudante', tituloVaga: 'Descarga no CD',
  status: 'confirmada', politicaVersao: 'servicos-v1', politicaStatus: 'proposta', versaoContrato: 1, taxaBp: 1500, semDiaria: false,
  diariaCentavos: 15000, diasPrevistos: 7, diasCompletos: 0, devido: { profissionalCentavos: 105000, taxaCentavos: 15750, totalCentavos: 120750 },
  cobranca: 'sem_cobranca', repasse: 'fora_da_plataforma', fiscal: 'nao_exigido_ainda', pendencias: [], ...extra,
});
const FRETE = (extra: Partial<app.ItemFretes> = {}): app.ItemFretes => ({
  freteId: 'f1', teste: false, origem: 'Campinas - SP', destino: 'Santos - SP', categoria: 'truck', status: 'entregue',
  brutoCentavos: 100000, pedagioCentavos: 5000, cobranca: 'recebida', repasse: 'a_repassar', ...extra,
});

// ---------------------------------------------------------
// Tela pela rota real
// ---------------------------------------------------------
const estado = vi.hoisted(() => ({
  conta: null as any,
  empresa: { lerOrganizacao: vi.fn() } as Record<string, any>,
  financeiro: { listar: vi.fn() } as Record<string, any>,
}));

function marcador(nome: string) {
  return function Marcador() { return <div data-testid="pagina">{nome}</div>; };
}
vi.mock('../../src/pages/Home', () => ({ default: marcador('home') }));
vi.mock('../../src/pages/Cliente', () => ({ default: marcador('cliente') }));
vi.mock('../../src/pages/Motorista', () => ({ default: marcador('motorista') }));
vi.mock('../../src/pages/Admin', () => ({ default: marcador('admin') }));
vi.mock('../../src/context/ContaLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  const { ContaContexto } = await import('../../src/context/contaContexto');
  const { EmpresaContexto } = await import('../../src/context/empresaContexto');
  const { FinanceiroContexto } = await import('../../src/context/financeiroContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <EmpresaContexto.Provider value={estado.empresa as any}>
            <FinanceiroContexto.Provider value={estado.financeiro as any}>
              <Outlet />
            </FinanceiroContexto.Provider>
          </EmpresaContexto.Provider>
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes from '../../src/routes/AppRoutes';

const abrir = () => render(<MemoryRouter initialEntries={['/empresa/org_a/financeiro']}><AppRoutes /></MemoryRouter>);
const organizacao = (capacidades: Record<string, boolean>, meuPapel = 'financeiro') => ({
  id: 'org_a', razaoSocial: 'Logística A Ltda', nomeFantasia: 'Logística A', tipoDocumento: 'CNPJ', documento: '11222333000181',
  telefone: null, email: null, endereco: null, papeis: { contratante: true, prestadora: false }, modulos: { fretes: true, servicos: true },
  capacidades: { contrataFrete: false, contrataMotorista: false, contrataAjudante: false, prestaFrete: false, prestaServico: false, ...capacidades },
  verificacao: { status: 'aprovada', motivo: null }, meuPapel, meuStatus: 'ativo',
} as DadosOrganizacao);

beforeEach(() => {
  estado.conta = { ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_fin', email: 'fin@exemplo.test', nomeExibicao: 'Fin', usuario: { nome: 'Fin', telefone: '11988887777' } } as ResumoConta;
  estado.empresa.lerOrganizacao.mockReset();
  estado.financeiro.listar.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('tela do financeiro da empresa', () => {
  it('Serviços: valores, taxa como proposta, situação e aviso de que nada é cobrado', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(organizacao({ contrataAjudante: true }));
    estado.financeiro.listar.mockResolvedValue({ itens: [ITEM()], proximoCursor: null });
    abrir();
    const cartao = await screen.findByRole('listitem', { name: 'Financeiro Caio' });
    expect(estado.financeiro.listar).toHaveBeenCalledWith('servicos', 'org_a');
    expect(screen.queryByRole('tablist')).toBeNull(); // um mercado só: sem abas
    expect(screen.getByText(/Nada é cobrado nem pago pelo FRETOGO nesta fase/)).toBeTruthy();
    const t = cartao.textContent!.replace(/\s/g, ' ');
    expect(t).toContain('R$ 1.050,00');
    expect(t).toMatch(/Taxa FRETOGO \(15%, proposta\)R\$ 157,50/);
    expect(t).toContain('R$ 1.207,50');
    expect(t).toContain('Combinado direto entre a empresa e o profissional');
    expect(t).toContain('Dias comprovados: 0 de 7');
    expect(screen.getByRole('region', { name: 'Resumo de Serviços' }).textContent!.replace(/\s/g, ' ')).toContain('R$ 1.207,50');
  });

  it('pendências aparecem em lista própria', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(organizacao({ contrataMotorista: true }));
    estado.financeiro.listar.mockResolvedValue({ itens: [ITEM({ status: 'concluida', diasCompletos: 6, fiscal: 'pendente', pendencias: ['dias_divergentes', 'documento_fiscal'] })], proximoCursor: null });
    abrir();
    const pend = await screen.findByRole('list', { name: 'Pendências' });
    expect(within(pend).getAllByRole('listitem')).toHaveLength(2);
    expect(pend.textContent).toMatch(/a Torre confirma o valor devido/);
    expect(pend.textContent).toMatch(/decisão contábil C1/);
  });

  it('dois mercados: abas separadas, Fretes sem comissão nem valor do motorista', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(organizacao({ contrataAjudante: true, contrataFrete: true }));
    estado.financeiro.listar.mockImplementation(async (m: string) => (m === 'servicos' ? { itens: [ITEM()], proximoCursor: null } : { itens: [FRETE()], proximoCursor: null }));
    abrir();
    await screen.findByRole('listitem', { name: 'Financeiro Caio' });
    fireEvent.click(screen.getByRole('tab', { name: /Fretes/ }));
    const frete = await screen.findByRole('listitem', { name: /Frete Campinas/ });
    expect(estado.financeiro.listar).toHaveBeenCalledWith('fretes', 'org_a');
    const t = frete.textContent!.replace(/\s/g, ' ');
    expect(t).toContain('R$ 1.000,00');
    expect(t).toContain('Recebido pelo Mercado Pago');
    expect(t).toContain('A repassar ao motorista');
    expect(t).not.toMatch(/Taxa|comissão/i);
    expect(screen.queryByRole('listitem', { name: 'Financeiro Caio' })).toBeNull(); // Serviços não aparece junto
  });

  it('paginação: "Carregar mais" pede a próxima página com o cursor', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(organizacao({ contrataAjudante: true }));
    estado.financeiro.listar
      .mockResolvedValueOnce({ itens: [ITEM()], proximoCursor: 'v1_u1' })
      .mockResolvedValueOnce({ itens: [ITEM({ candidaturaId: 'v2_u2', profissionalNome: 'Bia' })], proximoCursor: null });
    abrir();
    await screen.findByRole('listitem', { name: 'Financeiro Caio' });
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await screen.findByRole('listitem', { name: 'Financeiro Bia' });
    expect(estado.financeiro.listar).toHaveBeenLastCalledWith('servicos', 'org_a', 'v1_u1');
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });

  it('erro do servidor: mensagem e nova tentativa; lista vazia explica quando começa', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(organizacao({ contrataAjudante: true }));
    estado.financeiro.listar.mockRejectedValueOnce(Object.assign(new Error('Seu papel nesta empresa não permite ver valores.'), { code: 'functions/permission-denied' }))
      .mockResolvedValueOnce({ itens: [], proximoCursor: null });
    abrir();
    expect(await screen.findByText(/não permite ver valores/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(/O registro começa quando o profissional assina o contrato/)).toBeTruthy();
  });
});
