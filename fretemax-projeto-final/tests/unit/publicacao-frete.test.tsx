// @vitest-environment jsdom
// =========================================================
// Etapa 1.5: publicação de frete em nome da empresa e "Minhas oportunidades".
// - A cópia da regra "quem pode publicar" é igual à do servidor.
// - "Publicar como" no /cliente (componente e hook, sem Firebase).
// - /empresa/:orgId/fretes pelas rotas reais, com serviços simulados.
// O servidor de verdade é testado em tests/functions/empresa-fretes.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import type { DadosOrganizacao } from '../../src/lib/empresa';
import { PAPEIS_ORGANIZACAO } from '../../src/lib/permissoesOrganizacao';
import {
  empresaInicial,
  empresasQuePublicam,
  lerFreteDaEmpresa,
  ordenarFretes,
  podePublicarFrete,
  situacaoDoFrete,
  type EmpresaDaPublicacao as Empresa,
} from '../../src/lib/publicacaoFrete';
import EmpresaDaPublicacao from '../../src/components/client/EmpresaDaPublicacao';
import { lerEmpresaDoLink, useEmpresaDaPublicacao } from '../../src/hooks/useEmpresaDaPublicacao';

const require = createRequire(import.meta.url);
const regrasServidor = require(path.resolve(__dirname, '../../functions/lib/fretes-organizacao.js'));

const estado = vi.hoisted(() => ({
  conta: null as any,
  servicos: {
    lerOrganizacao: vi.fn(),
    criarOrganizacao: vi.fn(),
    atualizarOrganizacao: vi.fn(),
    listarMembros: vi.fn(),
    adicionarMembro: vi.fn(),
    alterarMembro: vi.fn(),
    listarFretes: vi.fn(),
  },
}));

vi.mock('../../src/pages/Home', () => ({ default: () => <div data-testid="pagina">home</div> }));
vi.mock('../../src/pages/Cliente', async () => {
  const { useLocation } = await import('react-router-dom');
  return { default: () => <div data-testid="pagina">{`cliente${useLocation().search}`}</div> };
});
vi.mock('../../src/pages/Motorista', () => ({ default: () => <div data-testid="pagina">motorista</div> }));
vi.mock('../../src/pages/Admin', () => ({ default: () => <div data-testid="pagina">admin</div> }));
vi.mock('../../src/context/ContaLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  const { ContaContexto } = await import('../../src/context/contaContexto');
  const { EmpresaContexto } = await import('../../src/context/empresaContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <EmpresaContexto.Provider value={estado.servicos}>
            <Outlet />
          </EmpresaContexto.Provider>
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes from '../../src/routes/AppRoutes';
import { capacidadesLegadas, capacidadesDaOrganizacao } from '../../src/lib/capacidades';
// Fase E2: empresa de teste sem `capacidades` é lida como as empresas antigas.
const comCapacidades = <T extends { papeis: any; modulos: any; capacidades?: any }>(o: T): T & { capacidades: ReturnType<typeof capacidadesLegadas> } =>
  ({ ...o, capacidades: o.capacidades ?? capacidadesLegadas(o.papeis, o.modulos) });


const dados = (extra: Partial<DadosOrganizacao> = {}): DadosOrganizacao => comCapacidades({
  id: 'org_a',
  razaoSocial: 'Transportes A Ltda',
  nomeFantasia: 'Transportes A',
  tipoDocumento: 'CNPJ',
  documento: '11222333000181',
  telefone: '1133334444',
  email: null,
  endereco: null,
  papeis: { contratante: true, prestadora: false },
  modulos: { fretes: true, servicos: false },
  verificacao: { status: 'pendente', motivo: null },
  meuPapel: 'dono',
  meuStatus: 'ativo',
  ...extra,
});

const contaPronta = (): ResumoConta => ({
  ...CONTA_ANONIMA,
  estado: 'pronto',
  uid: 'u_dono',
  email: 'dono@exemplo.test',
  nomeExibicao: 'Ana Souza',
  usuario: { nome: 'Ana Souza', telefone: '11988887777', prestador: null },
  organizacoes: [],
});

const empresaA: Empresa = { id: 'org_a', nome: 'Transportes A', documento: '11.222.333/0001-81', telefone: '(11) 3333-4444' };
const empresaB: Empresa = { id: 'org_b', nome: 'Armazém B', documento: '99.888.777/0001-61', telefone: null };

beforeEach(() => {
  estado.conta = contaPronta();
  for (const fn of Object.values(estado.servicos)) fn.mockReset();
  estado.servicos.lerOrganizacao.mockResolvedValue(dados());
  estado.servicos.listarFretes.mockResolvedValue([]);
});

afterEach(() => cleanup());

describe('regra de quem publica (cópia do servidor)', () => {
  it('é igual a motivoParaNaoPublicar em todas as combinações', () => {
    const papeis = [...PAPEIS_ORGANIZACAO, 'intruso', ''];
    const status = ['ativo', 'suspenso', 'removido'];
    const modulos = [true, false];
    const verificacoes = ['pendente', 'aprovada', 'recusada', 'suspensa'];
    // Empresas antigas (só papeis × modulos) e novas (com capacidades).
    const formatos = [
      ...modulos.map(fretes => ({ modulos: { fretes, servicos: false }, papeis: { contratante: true, prestadora: false } })),
      ...modulos.flatMap(contrataFrete => modulos.map(prestaFrete => ({
        modulos: { fretes: true, servicos: true },
        capacidades: { contrataFrete, contrataMotorista: true, contrataAjudante: false, prestaFrete, prestaServico: false },
      }))),
    ];
    for (const papel of papeis) for (const st of status) for (const formato of formatos) for (const v of verificacoes) {
      const org = { ...formato, verificacao: { status: v } };
      const servidor = regrasServidor.motivoParaNaoPublicar(org, { papel, status: st }) === null;
      const app = podePublicarFrete({ meuPapel: papel, meuStatus: st, capacidades: capacidadesDaOrganizacao(org), verificacao: { status: v, motivo: null } });
      expect(app, `${papel}/${st}/${JSON.stringify(formato)}/${v}`).toBe(servidor);
    }
  });

  it('filtra e ordena as empresas que podem publicar', () => {
    const lista = empresasQuePublicam([
      dados(),
      dados({ id: 'org_b', nomeFantasia: 'Armazém B' }),
      dados({ id: 'org_c', meuPapel: 'financeiro' }),
      dados({ id: 'org_d', modulos: { fretes: false, servicos: true } }),
      null,
    ]);
    expect(lista.map(e => e.id)).toEqual(['org_b', 'org_a']);
    expect(lista[1]).toEqual(empresaA);
  });

  it('empresa inicial: a do link, a única, ou nenhuma quando há várias', () => {
    expect(empresaInicial([empresaA], null)).toBe('org_a');
    expect(empresaInicial([empresaA, empresaB], null)).toBeNull();
    expect(empresaInicial([empresaA, empresaB], 'org_b')).toBe('org_b');
    expect(empresaInicial([empresaA, empresaB], 'org_x')).toBeNull();
    expect(empresaInicial([], 'org_a')).toBeNull();
  });

  it('link: só aceita identificador simples', () => {
    expect(lerEmpresaDoLink('?org=org_a')).toBe('org_a');
    expect(lerEmpresaDoLink('?order=abc')).toBeNull();
    expect(lerEmpresaDoLink('?org=a/b')).toBeNull();
    expect(lerEmpresaDoLink('?org=')).toBeNull();
  });
});

describe('"Publicar como" no /cliente', () => {
  it('sem empresa, não aparece (fluxo antigo)', () => {
    const { container } = render(<EmpresaDaPublicacao empresas={[]} escolhida={null} aoEscolher={() => undefined} />);
    expect(container.innerHTML).toBe('');
  });

  it('uma empresa: já escolhida, com opção de publicar sem empresa', () => {
    const aoEscolher = vi.fn();
    render(<EmpresaDaPublicacao empresas={[empresaA]} escolhida={empresaA} aoEscolher={aoEscolher} />);
    const campo = screen.getByLabelText('Publicar como') as HTMLSelectElement;
    expect(campo.value).toBe('org_a');
    expect(screen.getByText(/vêm do cadastro da empresa/)).toBeTruthy();
    fireEvent.change(campo, { target: { value: '__sem_empresa__' } });
    expect(aoEscolher).toHaveBeenCalledWith(null);
  });

  it('várias empresas: pede a escolha', () => {
    const aoEscolher = vi.fn();
    render(<EmpresaDaPublicacao empresas={[empresaB, empresaA]} escolhida={null} aoEscolher={aoEscolher} />);
    expect(screen.getByRole('option', { name: /Escolha a empresa/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Publicar como'), { target: { value: 'org_b' } });
    expect(aoEscolher).toHaveBeenCalledWith('org_b');
  });

  it('hook: escolhe sozinho com uma empresa e segue o fluxo antigo se a leitura falhar', async () => {
    const um = renderHook(() => useEmpresaDaPublicacao('u1', async () => [empresaA], null));
    await waitFor(() => expect(um.result.current.estado).toBe('pronto'));
    expect(um.result.current.escolhida?.id).toBe('org_a');

    const falha = renderHook(() => useEmpresaDaPublicacao('u1', async () => { throw new Error('offline'); }, 'org_a'));
    await waitFor(() => expect(falha.result.current.estado).toBe('pronto'));
    expect(falha.result.current.escolhida).toBeNull();
    expect(falha.result.current.empresas).toEqual([]);
  });

  it('hook: só deixa escolher empresa da lista', async () => {
    const listar = async () => [empresaA, empresaB];
    const { result } = renderHook(() => useEmpresaDaPublicacao('u1', listar, null));
    await waitFor(() => expect(result.current.estado).toBe('pronto'));
    expect(result.current.escolhida).toBeNull();
    act(() => result.current.escolher('org_b'));
    expect(result.current.escolhida?.id).toBe('org_b');
    act(() => result.current.escolher('org_forjada'));
    expect(result.current.escolhida).toBeNull();
  });
});

describe('lista de fretes da empresa', () => {
  it('lê só o necessário e ordena do mais novo', () => {
    const f = lerFreteDaEmpresa('f1', {
      status: 'em_transporte', categoria: 'toco', cidadeOrigem: 'Campinas', cidadeDestino: 'Santos',
      valorTotal: 1234.5, criadoEm: { toMillis: () => 2000 }, publicadoPor: 'u1',
      motoristaZap: '11999990000', pinColeta: '1234', clienteDocumento: '123',
    });
    expect(f).toEqual({ id: 'f1', status: 'em_transporte', categoria: 'toco', origem: 'Campinas', destino: 'Santos', valorTotal: 1234.5, criadoEmMs: 2000, publicadoPor: 'u1' });
    const antigo = lerFreteDaEmpresa('f0', { status: 'cancelado', createdAt: { seconds: 1 } });
    expect(ordenarFretes([antigo, f]).map(x => x.id)).toEqual(['f1', 'f0']);
    expect(situacaoDoFrete('aguardando_pagamento').rotulo).toBe('Aguardando pagamento');
    expect(situacaoDoFrete('status_novo').rotulo).toBe('Em andamento');
  });

  it('/empresa/:orgId/fretes mostra os fretes e o atalho para publicar já com a empresa', async () => {
    estado.servicos.listarFretes.mockResolvedValue([
      { id: 'f1', status: 'aguardando_pagamento', categoria: 'carro', origem: 'Campinas', destino: 'Santos', valorTotal: 150, criadoEmMs: Date.UTC(2026, 0, 10), publicadoPor: 'u_dono' },
    ]);
    render(<MemoryRouter initialEntries={['/empresa/org_a/fretes']}><AppRoutes /></MemoryRouter>);
    expect(await screen.findByRole('heading', { level: 1, name: 'Minhas oportunidades' })).toBeTruthy();
    expect(await screen.findByText('Aguardando pagamento')).toBeTruthy();
    expect(screen.getByText(/publicado por você/)).toBeTruthy();
    expect(estado.servicos.listarFretes).toHaveBeenCalledWith('org_a');
    fireEvent.click(screen.getByRole('link', { name: 'Publicar frete' }));
    expect((await screen.findByTestId('pagina')).textContent).toBe('cliente?org=org_a');
  });

  it('financeiro consulta, mas não vê o atalho para publicar', async () => {
    estado.servicos.lerOrganizacao.mockResolvedValue(dados({ meuPapel: 'financeiro' }));
    render(<MemoryRouter initialEntries={['/empresa/org_a/fretes']}><AppRoutes /></MemoryRouter>);
    expect(await screen.findByText('Nenhum frete publicado em nome desta empresa ainda.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Publicar frete' })).toBeNull();
  });

  it('sem vínculo ativo: "não encontrada" e nenhuma leitura de fretes', async () => {
    estado.servicos.lerOrganizacao.mockResolvedValue(null);
    render(<MemoryRouter initialEntries={['/empresa/org_b/fretes']}><AppRoutes /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Empresa não encontrada' })).toBeTruthy();
    expect(estado.servicos.listarFretes).not.toHaveBeenCalled();
  });

  it('erro ao carregar: mensagem e tentar de novo', async () => {
    estado.servicos.listarFretes.mockRejectedValueOnce(new Error('falha')).mockResolvedValueOnce([]);
    render(<MemoryRouter initialEntries={['/empresa/org_a/fretes']}><AppRoutes /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Nenhum frete publicado em nome desta empresa ainda.')).toBeTruthy();
  });
});
