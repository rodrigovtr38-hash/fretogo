// @vitest-environment jsdom
// =========================================================
// Etapa 1.3: área da empresa.
// - Regras puras (src/lib/empresa.ts e a cópia de podeGerirMembro).
// - Telas reais pelas rotas reais (AppRoutes), com conta simulada e serviços
//   da empresa simulados no contexto. Nenhum acesso ao Firebase: o servidor de
//   verdade é testado em tests/integracao/cadastro.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type OrganizacaoResumo, type ResumoConta } from '../../src/lib/conta';
import {
  acoesSobreMembro,
  cartoesDoPainel,
  lerDadosOrganizacao,
  mensagemDeErro,
  oQuePodeFazer,
  papeisAtribuiveis,
  type DadosOrganizacao,
  type MembroOrganizacao,
} from '../../src/lib/empresa';
import { PAPEIS_ORGANIZACAO, podeGerirMembroOrganizacao } from '../../src/lib/permissoesOrganizacao';

const require = createRequire(import.meta.url);
const regrasServidor = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

const estado = vi.hoisted(() => ({
  conta: null as any,
  recarregarOrganizacoes: vi.fn(),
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

function marcador(nome: string) {
  return function Marcador() {
    const location = useLocation();
    return <div data-testid="pagina">{`${nome}${location.search}`}</div>;
  };
}

vi.mock('../../src/pages/Home', () => ({ default: marcador('home') }));
vi.mock('../../src/pages/Cliente', () => ({ default: marcador('cliente') }));
vi.mock('../../src/pages/Motorista', () => ({ default: marcador('motorista') }));
vi.mock('../../src/pages/Admin', () => ({ default: marcador('admin') }));
vi.mock('../../src/context/ContaLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  const { ContaContexto } = await import('../../src/context/contaContexto');
  const { EmpresaContexto } = await import('../../src/context/empresaContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: estado.recarregarOrganizacoes }}>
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


let caminhoAtual = '';
function EspiaoDeRota() {
  caminhoAtual = useLocation().pathname;
  return null;
}

const abrir = (caminho: string) => render(
  <MemoryRouter initialEntries={[caminho]}>
    <AppRoutes />
    <EspiaoDeRota />
  </MemoryRouter>,
);

const resumo = (extra: Partial<OrganizacaoResumo> = {}): OrganizacaoResumo => comCapacidades({
  id: 'org_a', nome: 'Transportes A', papel: 'dono', statusMembro: 'ativo',
  modulos: { fretes: true, servicos: true }, papeis: { contratante: true, prestadora: false }, verificacao: 'pendente', ...extra,
});

const contaPronta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA,
  estado: 'pronto',
  uid: 'u_dono',
  email: 'dono@exemplo.test',
  nomeExibicao: 'Ana Souza',
  usuario: { nome: 'Ana Souza', telefone: '11988887777', prestador: null },
  organizacoes: [resumo()],
  ...extra,
});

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
  modulos: { fretes: true, servicos: true },
  verificacao: { status: 'pendente', motivo: null },
  meuPapel: 'dono',
  meuStatus: 'ativo',
  ...extra,
});

const membros: MembroOrganizacao[] = [
  { uid: 'u_dono', nome: 'Ana Souza', email: 'dono@exemplo.test', papel: 'dono', status: 'ativo' },
  { uid: 'u_gestor', nome: 'Bruno Lima', email: 'gestor@exemplo.test', papel: 'gestor', status: 'ativo' },
  { uid: 'u_operador', nome: 'Carla Dias', email: 'operador@exemplo.test', papel: 'operador', status: 'ativo' },
];

const erroDoServidor = (code: string, message: string) => Object.assign(new Error(message), { code: `functions/${code}` });

beforeEach(() => {
  estado.conta = contaPronta();
  estado.recarregarOrganizacoes.mockReset();
  for (const fn of Object.values(estado.servicos)) fn.mockReset();
  estado.servicos.lerOrganizacao.mockResolvedValue(dados());
  estado.servicos.listarMembros.mockResolvedValue(membros);
  estado.servicos.adicionarMembro.mockResolvedValue(undefined);
  estado.servicos.alterarMembro.mockResolvedValue(undefined);
  estado.servicos.atualizarOrganizacao.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  caminhoAtual = '';
});

// ---------------------------------------------------------
// Regras puras
// ---------------------------------------------------------
describe('regras da área da empresa', () => {
  it('a cópia de podeGerirMembro é igual à do servidor em todas as combinações', () => {
    const opcoes = [null, ...PAPEIS_ORGANIZACAO, 'intruso'];
    for (const ator of [...PAPEIS_ORGANIZACAO, 'intruso']) {
      for (const alvo of opcoes) {
        for (const novo of opcoes) {
          expect(podeGerirMembroOrganizacao(ator, alvo, novo), `${ator}/${alvo}/${novo}`).toBe(regrasServidor.podeGerirMembro(ator, alvo, novo));
        }
      }
    }
  });

  it('painel do dono: todos os atalhos, com o que não existe ainda sem destino', () => {
    const cartoes = cartoesDoPainel(dados({ papeis: { contratante: true, prestadora: true } }));
    expect(cartoes.map(c => [c.id, c.destino])).toEqual([
      ['publicar_oportunidade', '/empresa/org_a/publicar'],
      ['publicar_frete', '/cliente?org=org_a'],
      ['solicitar_ajudantes', '/empresa/org_a/ajudantes'],
      ['oportunidades', '/empresa/org_a/fretes'],
      ['contratos', '/empresa/org_a/contratos'],
      ['prestar_servicos', null],
      ['equipe', '/empresa/org_a/equipe'],
      ['financeiro', '/empresa/org_a/financeiro'],
      ['minha_empresa', '/empresa/org_a/dados'],
      ['configuracoes', '/empresa/org_a/configuracoes'],
    ]);
  });

  it('painel por papel: operador publica, financeiro só acompanha', () => {
    const ids = (papel: string) => cartoesDoPainel(dados({ meuPapel: papel })).map(c => c.id);
    expect(ids('operador')).toEqual(['publicar_oportunidade', 'publicar_frete', 'solicitar_ajudantes', 'oportunidades', 'contratos', 'minha_empresa']);
    // Etapa 1.5: o financeiro também consulta os fretes da empresa (só leitura).
    expect(ids('financeiro')).toEqual(['oportunidades', 'contratos', 'financeiro', 'minha_empresa']);
    expect(ids('gestor')).toEqual(['publicar_oportunidade', 'publicar_frete', 'solicitar_ajudantes', 'oportunidades', 'contratos', 'equipe', 'minha_empresa', 'configuracoes']);
  });

  it('painel respeita módulos, atuação e vínculo suspenso', () => {
    const ids = (extra: Partial<DadosOrganizacao>) => cartoesDoPainel(dados(extra)).map(c => c.id);
    expect(ids({ modulos: { fretes: true, servicos: false } })).not.toContain('solicitar_ajudantes');
    expect(ids({ modulos: { fretes: false, servicos: true } })).not.toContain('publicar_frete');
    expect(ids({ modulos: { fretes: false, servicos: true }, meuPapel: 'financeiro' })).not.toContain('oportunidades');
    // Empresa antiga só prestadora, mas com Fretes ativo: o servidor sempre a deixou publicar
    // (critério era modulos.fretes); desde a E2 o painel mostra o mesmo que o servidor aceita.
    expect(ids({ papeis: { contratante: false, prestadora: true } })).toEqual(['publicar_oportunidade', 'publicar_frete', 'oportunidades', 'prestar_servicos', 'equipe', 'financeiro', 'minha_empresa', 'configuracoes']);
    expect(ids({ papeis: { contratante: false, prestadora: true }, modulos: { fretes: false, servicos: true } })).toEqual(['prestar_servicos', 'equipe', 'financeiro', 'minha_empresa', 'configuracoes']);
    expect(ids({ meuStatus: 'suspenso' })).toEqual([]);
  });

  it('o que cada papel pode fazer, em português simples', () => {
    expect(oQuePodeFazer('dono')).toContain('Gerenciar toda a equipe, inclusive donos e gestores');
    expect(oQuePodeFazer('gestor')).toContain('Gerenciar operadores e financeiro');
    expect(oQuePodeFazer('operador')).toEqual(['Ver os dados da empresa', 'Publicar fretes e solicitações']);
    expect(oQuePodeFazer('financeiro')).toEqual(['Ver os dados da empresa', 'Acompanhar o financeiro']);
  });

  it('ações sobre membros: ninguém mexe em si; gestor não mexe na liderança', () => {
    const [dono, gestor, operador] = membros;
    expect(acoesSobreMembro('dono', 'u_dono', dono)).toMatchObject({ papeis: [], remover: false });
    expect(acoesSobreMembro('gestor', 'u_gestor', dono)).toMatchObject({ papeis: [], remover: false });
    expect(acoesSobreMembro('gestor', 'u_gestor', operador)).toEqual({ papeis: ['financeiro'], suspender: true, reativar: false, remover: true });
    expect(acoesSobreMembro('dono', 'u_dono', gestor)).toEqual({ papeis: ['dono', 'operador', 'financeiro'], suspender: true, reativar: false, remover: true });
    expect(acoesSobreMembro('dono', 'u_dono', { ...operador, status: 'suspenso' })).toMatchObject({ suspender: false, reativar: true });
    expect(acoesSobreMembro('operador', 'u_operador', gestor)).toMatchObject({ papeis: [], remover: false });
    expect(papeisAtribuiveis('dono')).toEqual(['dono', 'gestor', 'operador', 'financeiro']);
    expect(papeisAtribuiveis('gestor')).toEqual(['operador', 'financeiro']);
    expect(papeisAtribuiveis('financeiro')).toEqual([]);
  });

  it('documento do banco vira dados seguros para a tela', () => {
    expect(lerDadosOrganizacao('x', null, { papel: 'dono' })).toBeNull();
    const org = lerDadosOrganizacao('x', { razaoSocial: ' A ', modulos: { fretes: 'sim' }, verificacao: {} }, { papel: 'operador', status: 'ativo' })!;
    expect(org).toMatchObject({ razaoSocial: 'A', modulos: { fretes: false, servicos: false }, verificacao: { status: 'pendente' }, meuPapel: 'operador' });
  });

  it('mensagens de erro: a do servidor quando é para a pessoa, genérica nos outros casos', () => {
    expect(mensagemDeErro(erroDoServidor('already-exists', 'Este documento já tem uma organização.'))).toBe('Este documento já tem uma organização.');
    expect(mensagemDeErro(erroDoServidor('internal', 'stack interno'), 'Falhou.')).toBe('Falhou.');
    expect(mensagemDeErro(erroDoServidor('unavailable', 'x'))).toMatch(/Sem conexão/);
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
describe('acesso à área da empresa', () => {
  it('do início, "Área da empresa" abre o painel', async () => {
    // UX-4b: com ?escolher=1 o início mostra a escolha mesmo para quem tem uma atividade só.
    abrir('/inicio?escolher=1');
    fireEvent.click(await screen.findByRole('link', { name: 'Área da empresa' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Transportes A' })).toBeTruthy();
    expect(caminhoAtual).toBe('/empresa/org_a');
  });

  it('UX-4b: quem só tem a empresa abre o app e entra direto na área da empresa', async () => {
    sessionStorage.clear();
    abrir('/inicio');
    expect(await screen.findByRole('heading', { level: 1, name: 'Transportes A' })).toBeTruthy();
    expect(caminhoAtual).toBe('/empresa/org_a');
  });

  it('sem login vai para /entrar; sem cadastro completo volta ao /inicio', async () => {
    estado.conta = CONTA_ANONIMA;
    abrir('/empresa/org_a');
    await waitFor(() => expect(caminhoAtual).toBe('/entrar'));
    cleanup();
    estado.conta = contaPronta({ estado: 'sem_registro', usuario: null, organizacoes: [] });
    abrir('/empresa');
    expect(await screen.findByRole('heading', { name: 'Complete seu cadastro' })).toBeTruthy();
  });

  it('cadastro novo indisponível: explica, sem falar em falta de permissão', async () => {
    estado.conta = contaPronta({ estado: 'indisponivel', usuario: null, organizacoes: [] });
    abrir('/empresa');
    expect(await screen.findByRole('heading', { name: 'Área ainda não disponível' })).toBeTruthy();
  });

  it('empresa sem vínculo ativo: "não encontrada", sem revelar se existe', async () => {
    estado.servicos.lerOrganizacao.mockResolvedValue(null);
    abrir('/empresa/org_x');
    expect(await screen.findByRole('heading', { name: 'Empresa não encontrada' })).toBeTruthy();
  });

  it('lista vazia oferece o cadastro; com empresas, mostra papel e módulos', async () => {
    estado.conta = contaPronta({ organizacoes: [] });
    abrir('/empresa');
    expect((await screen.findByRole('link', { name: 'Cadastrar minha empresa' })).getAttribute('href')).toBe('/empresa/nova');
    cleanup();
    estado.conta = contaPronta();
    abrir('/empresa');
    const cartao = await screen.findByRole('link', { name: /Transportes A/ });
    expect(cartao.textContent).toMatch(/Dono.*Contrata fretes.*Contrata ajudantes.*Em análise/);
  });
});

describe('painel', () => {
  it('dono: Publicar frete leva ao fluxo atual já com a empresa; o que ainda não existe aparece como em breve e não é link', async () => {
    abrir('/empresa/org_a');
    await screen.findByRole('heading', { level: 1, name: 'Transportes A' });
    expect(screen.getByText(/A publicação de fretes continua funcionando normalmente/)).toBeTruthy();
    // E5-2: o Financeiro (último cartão "em breve" desta empresa) leva ao livro da
    // empresa; a seção "Chegando em breve", se existir, nunca tem link.
    expect(screen.getByRole('link', { name: /Financeiro/ }).getAttribute('href')).toBe('/empresa/org_a/financeiro');
    const breve = screen.queryByRole('region', { name: 'Chegando em breve' });
    if (breve) {
      expect(within(breve).queryByText('Financeiro')).toBeNull();
      expect(within(breve).queryAllByRole('link')).toHaveLength(0);
      expect(within(breve).queryByText('Solicitar ajudantes')).toBeNull();
    }
    expect(screen.getByRole('link', { name: /Solicitar ajudantes/ }).getAttribute('href')).toBe('/empresa/org_a/ajudantes');
    expect(screen.getByRole('link', { name: /Publicar oportunidade/ }).getAttribute('href')).toBe('/empresa/org_a/publicar');
    expect(screen.getByRole('link', { name: /Minha equipe/ }).getAttribute('href')).toBe('/empresa/org_a/equipe');
    expect(screen.getByRole('link', { name: /Minhas oportunidades/ }).getAttribute('href')).toBe('/empresa/org_a/fretes');
    fireEvent.click(screen.getByRole('link', { name: /Publicar frete/ }));
    expect((await screen.findByTestId('pagina')).textContent).toBe('cliente?org=org_a');
  });

  it('operador: publica, mas não vê equipe nem configurações', async () => {
    estado.servicos.lerOrganizacao.mockResolvedValue(dados({ meuPapel: 'operador' }));
    abrir('/empresa/org_a');
    await screen.findByRole('heading', { level: 1, name: 'Transportes A' });
    expect(screen.getByRole('link', { name: /Publicar frete/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Minha equipe/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Configurações/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Seu papel: Operador' })).toBeTruthy();
  });
});

describe('cadastrar empresa', () => {
  // CAD-1: quatro passos (empresa, contato, atividades, revisar).
  const continuar = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  const preencher = () => {
    fireEvent.change(screen.getByLabelText('CNPJ'), { target: { value: '11.222.333/0001-81' } });
    fireEvent.change(screen.getByLabelText('Razão social'), { target: { value: 'Transportes A Ltda' } });
    continuar();
    fireEvent.change(screen.getByLabelText('Telefone com DDD'), { target: { value: '(11) 3333-4444' } });
    continuar();
    fireEvent.click(screen.getByLabelText(/Ajudantes e equipes/));
    continuar();
  };

  it('envia ao servidor e abre o painel da empresa criada', async () => {
    estado.servicos.criarOrganizacao.mockResolvedValue('org_a');
    abrir('/empresa/nova');
    await screen.findByRole('heading', { name: 'Cadastrar minha empresa' });
    expect(screen.getByText('Etapa 1 de 4: Empresa')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement).disabled).toBe(true);
    preencher();
    expect(screen.getByText('Etapa 4 de 4: Revisar')).toBeTruthy();
    expect(screen.getByText('Transportes A Ltda')).toBeTruthy();
    expect(estado.servicos.criarOrganizacao).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar empresa' }));
    await waitFor(() => expect(caminhoAtual).toBe('/empresa/org_a'));
    expect(estado.servicos.criarOrganizacao).toHaveBeenCalledTimes(1);
    expect(estado.servicos.criarOrganizacao).toHaveBeenCalledWith({
      razaoSocial: 'Transportes A Ltda',
      nomeFantasia: null,
      telefone: '1133334444',
      email: null,
      capacidades: { contrataFrete: true, contrataMotorista: false, contrataAjudante: true, prestaFrete: false, prestaServico: false },
      tipoDocumento: 'CNPJ',
      documento: '11222333000181',
    });
  });

  it('mostra o erro do servidor (documento já cadastrado) e continua na tela', async () => {
    estado.servicos.criarOrganizacao.mockRejectedValue(erroDoServidor('already-exists', 'Este documento já tem uma organização na plataforma.'));
    abrir('/empresa/nova');
    await screen.findByRole('heading', { name: 'Cadastrar minha empresa' });
    preencher();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar empresa' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Este documento já tem uma organização na plataforma.');
    expect(caminhoAtual).toBe('/empresa/nova');
  });
});

describe('cadastro da empresa em passos (CAD-1)', () => {
  const continuar = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

  it('voltar não perde o que foi digitado; cada passo só libera com o que é dele', async () => {
    abrir('/empresa/nova');
    await screen.findByRole('heading', { name: 'Cadastrar minha empresa' });
    fireEvent.change(screen.getByLabelText('CNPJ'), { target: { value: '11222333000181' } });
    expect(screen.getByText(/Para continuar, preencha: razão social/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Razão social'), { target: { value: 'Transportes A Ltda' } });
    continuar();
    expect(screen.getByText('Etapa 2 de 4: Contato')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect((screen.getByLabelText('Razão social') as HTMLInputElement).value).toBe('Transportes A Ltda');
    expect((screen.getByLabelText('CNPJ') as HTMLInputElement).value).toBe('11222333000181');
  });

  it('o rascunho não vai para o aparelho', async () => {
    localStorage.clear();
    sessionStorage.clear();
    abrir('/empresa/nova');
    await screen.findByRole('heading', { name: 'Cadastrar minha empresa' });
    fireEvent.change(screen.getByLabelText('CNPJ'), { target: { value: '11222333000181' } });
    fireEvent.change(screen.getByLabelText('Razão social'), { target: { value: 'Transportes A Ltda' } });
    continuar();
    const guardado = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(guardado).not.toContain('11222333000181');
  });

  it('link de empresa prestadora já marca "Minha equipe presta serviços"', async () => {
    abrir('/empresa/nova?atividade=prestaServico,invalida');
    await screen.findByRole('heading', { name: 'Cadastrar minha empresa' });
    fireEvent.change(screen.getByLabelText('CNPJ'), { target: { value: '11222333000181' } });
    fireEvent.change(screen.getByLabelText('Razão social'), { target: { value: 'Equipe B' } });
    continuar();
    fireEvent.change(screen.getByLabelText('Telefone com DDD'), { target: { value: '11999998888' } });
    continuar();
    expect((screen.getByLabelText(/Minha equipe presta serviços/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/Fretes com transportador/) as HTMLInputElement).checked).toBe(false);
  });
});

describe('minha equipe', () => {
  it('dono vê a equipe e adiciona pessoa pelo e-mail', async () => {
    abrir('/empresa/org_a/equipe');
    const lista = await screen.findByRole('region', { name: 'Pessoas na equipe' });
    await within(lista).findByText('Bruno Lima');
    expect(within(lista).getByText('Ana Souza (você)')).toBeTruthy();
    // A própria linha não tem ações.
    expect(within(screen.getByRole('listitem', { name: 'Ana Souza' })).queryAllByRole('button')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('E-mail da pessoa'), { target: { value: 'nova@exemplo.test' } });
    fireEvent.change(screen.getByLabelText('Papel'), { target: { value: 'financeiro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar à equipe' }));
    await waitFor(() => expect(estado.servicos.adicionarMembro).toHaveBeenCalledWith('org_a', 'nova@exemplo.test', 'financeiro'));
    expect((await screen.findByText(/agora faz parte da equipe como financeiro/)).textContent).toBeTruthy();
    expect(estado.servicos.listarMembros).toHaveBeenCalledTimes(2);
  });

  it('remover pede confirmação; suspender e mudar papel chamam o servidor', async () => {
    abrir('/empresa/org_a/equipe');
    const linha = await screen.findByRole('listitem', { name: 'Carla Dias' });
    fireEvent.click(within(linha).getByRole('button', { name: 'Remover da empresa' }));
    expect(estado.servicos.alterarMembro).not.toHaveBeenCalled();
    fireEvent.click(within(linha).getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => expect(estado.servicos.alterarMembro).toHaveBeenCalledWith('org_a', 'u_operador', 'remover', undefined));

    fireEvent.click(within(await screen.findByRole('listitem', { name: 'Bruno Lima' })).getByRole('button', { name: 'Suspender acesso' }));
    await waitFor(() => expect(estado.servicos.alterarMembro).toHaveBeenCalledWith('org_a', 'u_gestor', 'suspender', undefined));

    fireEvent.change(within(await screen.findByRole('listitem', { name: 'Bruno Lima' })).getByLabelText('Mudar papel'), { target: { value: 'operador' } });
    await waitFor(() => expect(estado.servicos.alterarMembro).toHaveBeenCalledWith('org_a', 'u_gestor', 'alterar_papel', 'operador'));
  });

  it('erro do servidor (último dono) aparece para a pessoa', async () => {
    estado.servicos.alterarMembro.mockRejectedValue(erroDoServidor('failed-precondition', 'A organização precisa ter ao menos um dono ativo.'));
    abrir('/empresa/org_a/equipe');
    const linha = await screen.findByRole('listitem', { name: 'Bruno Lima' });
    fireEvent.click(within(linha).getByRole('button', { name: 'Suspender acesso' }));
    expect((await screen.findByRole('alert')).textContent).toBe('A organização precisa ter ao menos um dono ativo.');
  });

  it('gestor não vê ações sobre o dono e só atribui operador e financeiro', async () => {
    estado.conta = contaPronta({ uid: 'u_gestor' });
    estado.servicos.lerOrganizacao.mockResolvedValue(dados({ meuPapel: 'gestor' }));
    abrir('/empresa/org_a/equipe');
    const dono = await screen.findByRole('listitem', { name: 'Ana Souza' });
    expect(within(dono).queryAllByRole('button')).toHaveLength(0);
    const opcoes = Array.from((screen.getByLabelText('Papel') as HTMLSelectElement).options).map(o => o.value);
    expect(opcoes).toEqual(['operador', 'financeiro']);
  });

  it('operador não vê a equipe', async () => {
    estado.servicos.lerOrganizacao.mockResolvedValue(dados({ meuPapel: 'operador' }));
    abrir('/empresa/org_a/equipe');
    expect(await screen.findByText(/não permite ver a equipe/)).toBeTruthy();
    expect(estado.servicos.listarMembros).not.toHaveBeenCalled();
  });
});

describe('dados e configurações', () => {
  it('Minha empresa mostra os dados e a situação', async () => {
    abrir('/empresa/org_a/dados');
    expect(await screen.findByText('11.222.333/0001-81')).toBeTruthy();
    expect(screen.getByText('(11) 3333-4444')).toBeTruthy();
    expect(screen.getByText('Fretes com transportador: ativo')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Editar dados' }).getAttribute('href')).toBe('/empresa/org_a/configuracoes');
  });

  it('dono salva alterações e a lista de empresas é relida', async () => {
    abrir('/empresa/org_a/configuracoes');
    const campo = await screen.findByLabelText('Nome fantasia (opcional)');
    fireEvent.change(campo, { target: { value: 'Transportes A Express' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(estado.servicos.atualizarOrganizacao).toHaveBeenCalledTimes(1));
    const [orgId, enviado] = estado.servicos.atualizarOrganizacao.mock.calls[0];
    expect(orgId).toBe('org_a');
    expect(enviado).toMatchObject({ nomeFantasia: 'Transportes A Express', endereco: null });
    expect(enviado).not.toHaveProperty('documento');
    expect(await screen.findByText('Alterações salvas.')).toBeTruthy();
    expect(estado.recarregarOrganizacoes).toHaveBeenCalledTimes(1);
  });

  it('financeiro consulta, mas não edita', async () => {
    estado.servicos.lerOrganizacao.mockResolvedValue(dados({ meuPapel: 'financeiro' }));
    abrir('/empresa/org_a/configuracoes');
    expect(await screen.findByText(/não permite editar os dados/)).toBeTruthy();
    cleanup();
    abrir('/empresa/org_a/dados');
    await screen.findByText('11.222.333/0001-81');
    expect(screen.queryByRole('link', { name: 'Editar dados' })).toBeNull();
  });
});
