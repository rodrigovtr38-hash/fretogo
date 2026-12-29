// @vitest-environment jsdom
// =========================================================
// Etapa 1.2: navegação do app (src/routes/AppRoutes.tsx) no jsdom.
// As páginas antigas (Home, Cliente, Motorista, Admin) são substituídas por
// marcadores: o teste verifica que cada rota continua chegando à página certa,
// com a query preservada (retorno do Mercado Pago). Entrar, Início e a
// proteção de rotas são as telas reais, com uma conta simulada no contexto.
// Nenhum acesso ao Firebase.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';

const estado = vi.hoisted(() => ({
  conta: null as unknown as ResumoConta,
  entrar: vi.fn(),
  sair: vi.fn(),
  registrar: vi.fn(),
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
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: estado.entrar, sair: estado.sair, registrar: estado.registrar }}>
          <Outlet />
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes, { REDIRECIONAMENTOS_LEGADOS } from '../../src/routes/AppRoutes';
import { capacidadesLegadas, capacidadesDaOrganizacao } from '../../src/lib/capacidades';
// Fase E2: empresa de teste sem `capacidades` é lida como as empresas antigas.
const comCapacidades = <T extends { papeis: any; modulos: any; capacidades?: any }>(o: T): T & { capacidades: ReturnType<typeof capacidadesLegadas> } =>
  ({ ...o, capacidades: o.capacidades ?? capacidadesLegadas(o.papeis, o.modulos) });


let caminhoAtual = '';
function EspiaoDeRota() {
  const location = useLocation();
  caminhoAtual = `${location.pathname}${location.search}`;
  return null;
}

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <AppRoutes />
      <EspiaoDeRota />
    </MemoryRouter>,
  );
}

const contaPronta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA,
  estado: 'pronto',
  uid: 'u1',
  email: 'u1@exemplo.test',
  nomeExibicao: 'Ana Souza',
  usuario: { nome: 'Ana Souza', telefone: '11988887777', prestador: null },
  ...extra,
});

beforeEach(() => {
  estado.conta = CONTA_ANONIMA;
  estado.entrar.mockReset().mockResolvedValue(undefined);
  estado.sair.mockReset().mockResolvedValue(undefined);
  estado.registrar.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  caminhoAtual = '';
});

describe('rotas antigas preservadas', () => {
  it('/cliente com o retorno do Mercado Pago chega ao Cliente com o ?order intacto', async () => {
    abrir('/cliente?order=frete_123');
    expect((await screen.findByTestId('pagina')).textContent).toBe('cliente?order=frete_123');
    expect(caminhoAtual).toBe('/cliente?order=frete_123');
  });

  it('/motorista (start_url dos apps instalados) chega ao Motorista sem exigir o cadastro novo', async () => {
    abrir('/motorista');
    expect((await screen.findByTestId('pagina')).textContent).toBe('motorista');
  });

  it('/admin e / continuam nas páginas atuais', async () => {
    abrir('/admin');
    expect((await screen.findByTestId('pagina')).textContent).toBe('admin');
    cleanup();
    abrir('/');
    expect((await screen.findByTestId('pagina')).textContent).toBe('home');
  });

  it('links antigos redirecionam como antes', async () => {
    expect(REDIRECIONAMENTOS_LEGADOS).toHaveLength(7);
    for (const [de, para] of REDIRECIONAMENTOS_LEGADOS) {
      abrir(de);
      expect((await screen.findByTestId('pagina')).textContent).toBe(para.slice(1));
      cleanup();
    }
  });

  it('páginas comerciais de Fretes (COM-3) abrem; /motoristas continua levando a /motorista', async () => {
    abrir('/fretes');
    expect(await screen.findByRole('heading', { level: 1, name: /Envie a sua carga/ })).toBeTruthy();
    cleanup();
    abrir('/fretes/motoristas');
    expect(await screen.findByRole('heading', { level: 1, name: /Fretes do tamanho do seu veículo/ })).toBeTruthy();
    cleanup();
    abrir('/motoristas');
    expect((await screen.findByTestId('pagina')).textContent).toBe('motorista');
  });

  it('/empresas e /ajuda (COM-5) abrem', async () => {
    abrir('/empresas');
    expect(await screen.findByRole('heading', { level: 1, name: /Uma conta da empresa/ })).toBeTruthy();
    cleanup();
    abrir('/ajuda');
    expect(await screen.findByRole('heading', { level: 1, name: /Como podemos ajudar/ })).toBeTruthy();
  });

  it('páginas comerciais de Serviços (COM-4) abrem', async () => {
    abrir('/servicos');
    expect(await screen.findByRole('heading', { level: 1, name: /Ajudantes e motoristas/ })).toBeTruthy();
    cleanup();
    abrir('/servicos/prestadores');
    expect(await screen.findByRole('heading', { level: 1, name: /Trabalho por diária/ })).toBeTruthy();
  });

  it('endereço desconhecido volta para a Home', async () => {
    abrir('/nao-existe');
    expect((await screen.findByTestId('pagina')).textContent).toBe('home');
  });
});

describe('entrada e proteção', () => {
  it('/inicio sem login manda para /entrar guardando o destino', async () => {
    abrir('/inicio');
    await screen.findByRole('button', { name: 'Entrar com Google' });
    expect(caminhoAtual).toBe('/entrar?voltar=%2Finicio');
  });

  it('o botão Entrar com Google chama o login', async () => {
    abrir('/entrar');
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));
    await waitFor(() => expect(estado.entrar).toHaveBeenCalledTimes(1));
  });

  it('janela de login fechada não mostra erro; pop-up bloqueado explica o que fazer', async () => {
    estado.entrar.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });
    abrir('/entrar');
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));
    await waitFor(() => expect(estado.entrar).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
    estado.entrar.mockRejectedValueOnce({ code: 'auth/popup-blocked' });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/bloqueou/);
  });

  it('domínio não autorizado no Firebase: explica a causa e mostra o código do erro', async () => {
    const consoleErro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    estado.entrar.mockRejectedValueOnce({ code: 'auth/unauthorized-domain' });
    abrir('/entrar?voltar=%2Fempresa%2Fnova');
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/não está autorizado/);
    expect(alerta.textContent).toContain('Código: auth/unauthorized-domain');
    expect(consoleErro).toHaveBeenCalled();
    consoleErro.mockRestore();
  });

  it('erro desconhecido continua com a mensagem geral, mas com o código', async () => {
    const consoleErro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    estado.entrar.mockRejectedValueOnce({ code: 'auth/algo-novo' });
    abrir('/entrar');
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/Não foi possível entrar agora/);
    expect(alerta.textContent).toContain('Código: auth/algo-novo');
    consoleErro.mockRestore();
  });

  it('já logado, /entrar segue para o destino interno pedido', async () => {
    estado.conta = contaPronta();
    abrir('/entrar?voltar=%2Fcliente%3Forder%3Dfrete_9');
    expect((await screen.findByTestId('pagina')).textContent).toBe('cliente?order=frete_9');
  });

  it('destino externo depois do login é trocado por /inicio', async () => {
    estado.conta = contaPronta();
    abrir('/entrar?voltar=%2F%2Fexemplo.test');
    await screen.findByText('O que você quer fazer agora?');
    expect(caminhoAtual).toBe('/inicio');
  });

  it('enquanto a conta carrega, nada é decidido', async () => {
    estado.conta = { ...CONTA_ANONIMA, estado: 'carregando' };
    abrir('/inicio');
    expect((await screen.findByRole('status')).textContent).toMatch(/Carregando/);
    expect(caminhoAtual).toBe('/inicio');
  });
});

describe('cadastro incompleto', () => {
  it('pede nome, celular e aceite dos termos antes de registrar', async () => {
    estado.conta = { ...contaPronta(), estado: 'sem_registro', usuario: null, nomeExibicao: 'Ana Souza' };
    abrir('/inicio');
    await screen.findByText('Complete seu cadastro');
    const continuar = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;
    expect((screen.getByLabelText('Seu nome') as HTMLInputElement).value).toBe('Ana Souza');

    fireEvent.change(screen.getByLabelText('Celular com DDD'), { target: { value: '(11) 98888-7777' } });
    expect(continuar.disabled).toBe(true); // sem aceite
    fireEvent.click(screen.getByRole('checkbox'));
    expect(continuar.disabled).toBe(false);

    fireEvent.click(continuar);
    await waitFor(() => expect(estado.registrar).toHaveBeenCalledWith({ nome: 'Ana Souza', telefone: '11988887777', aceiteTermos: true }));
  });

  it('motorista antigo sem cadastro novo vê os dados do cadastro atual já preenchidos', async () => {
    estado.conta = { ...contaPronta(), estado: 'sem_registro', usuario: null, nomeExibicao: null, motorista: { status: 'aprovado', nome: 'João Lima', telefone: '11977776666' } };
    abrir('/inicio');
    await screen.findByText(/Encontramos seu cadastro de motorista/);
    expect((screen.getByLabelText('Seu nome') as HTMLInputElement).value).toBe('João Lima');
    expect((screen.getByLabelText('Celular com DDD') as HTMLInputElement).value).toBe('11977776666');
  });

  it('erro do servidor aparece em português e não registra nada', async () => {
    estado.registrar.mockRejectedValueOnce({ code: 'functions/invalid-argument', message: 'Telefone inválido: informe DDD e número.' });
    estado.conta = { ...contaPronta(), estado: 'sem_registro', usuario: null };
    abrir('/inicio');
    fireEvent.change(await screen.findByLabelText('Celular com DDD'), { target: { value: '11988887777' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Telefone inválido: informe DDD e número.');
  });
});

describe('área inicial', () => {
  it('motorista antigo aprovado: Encontrar fretes abre o /motorista atual', async () => {
    estado.conta = contaPronta({ motorista: { status: 'aprovado' } });
    abrir('/inicio');
    fireEvent.click(await screen.findByRole('link', { name: 'Encontrar fretes' }));
    expect((await screen.findByTestId('pagina')).textContent).toBe('motorista');
  });

  it('várias atividades: motorista, prestador, duas empresas e Torre na mesma tela', async () => {
    estado.conta = contaPronta({
      motorista: { status: 'aprovado' },
      usuario: { nome: 'Ana Souza', telefone: '11988887777', prestador: { habilitada: true, status: 'aprovado' } },
      organizacoes: [
        comCapacidades({ id: 'org_a', nome: 'Empresa A', papel: 'dono', statusMembro: 'ativo', modulos: { fretes: true, servicos: true }, papeis: { contratante: true, prestadora: false }, verificacao: 'aprovada' }),
        comCapacidades({ id: 'org_b', nome: 'RR Operações', papel: 'financeiro', statusMembro: 'ativo', modulos: { fretes: false, servicos: true }, papeis: { contratante: false, prestadora: true }, verificacao: 'aprovada' }),
      ],
      isAdmin: true,
    });
    abrir('/inicio');
    await screen.findByText('Olá, Ana');
    const titulos = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent);
    // Etapa UX-3: o que a pessoa já faz vem primeiro; ativar novas atividades fica em "Outras opções".
    expect(titulos).toEqual(['Fretes com meu veículo', 'Serviços de ajudante', 'Empresa A', 'RR Operações', 'Torre de Controle', 'Trabalhar com o FRETOGO']);
    expect(screen.getByRole('heading', { name: 'Trabalhar com o FRETOGO' }).closest('details')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Empresa A' }).closest('details')).toBeNull();
    // Só um "Publicar frete": o financeiro da RR Operações não publica.
    expect(screen.getAllByRole('link', { name: 'Publicar frete' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Abrir Torre de Controle' }).getAttribute('href')).toBe('/admin');
    // Fase E3 (T9): o feed de ajudante já existe.
    expect(screen.getByRole('link', { name: 'Encontrar serviços' }).getAttribute('href')).toBe('/vagas/ajudante');
  });

  it('Publicar frete abre o fluxo atual do /cliente', async () => {
    estado.conta = contaPronta();
    abrir('/inicio');
    fireEvent.click(await screen.findByRole('link', { name: 'Publicar frete' }));
    expect((await screen.findByTestId('pagina')).textContent).toBe('cliente');
  });

  it('cadastro novo indisponível: mostra os atalhos antigos e avisa', async () => {
    estado.conta = contaPronta({ estado: 'indisponivel', usuario: null });
    abrir('/inicio');
    expect((await screen.findByText(/ainda não está disponível/)).textContent).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Encontrar fretes' }).getAttribute('href')).toBe('/motorista');
    expect(screen.getByRole('link', { name: 'Publicar frete' }).getAttribute('href')).toBe('/cliente');
  });

  it('Sair encerra a sessão', async () => {
    estado.conta = contaPronta();
    abrir('/inicio');
    fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(estado.sair).toHaveBeenCalledTimes(1));
  });
});
