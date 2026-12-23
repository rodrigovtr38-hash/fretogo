// @vitest-environment jsdom
// =========================================================
// Fase E3 (T6): "Fretes para minha frota".
// - Regras puras do servidor (functions/lib/fretes-frota.js) e a cópia do app
//   (motoristasParaVeiculo em src/lib/frota.ts).
// - Tela real pela rota real (AppRoutes), com conta e serviços simulados.
//   O servidor de verdade é testado em tests/integracao/fretes-frota.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import type { DadosOrganizacao } from '../../src/lib/empresa';
import * as app from '../../src/lib/frota';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/fretes-frota.js'));

const estado = vi.hoisted(() => ({
  conta: null as any,
  empresa: { lerOrganizacao: vi.fn() } as Record<string, any>,
  cadastro: { enviarDocumento: vi.fn() } as Record<string, any>,
  frota: {
    listarVeiculos: vi.fn(),
    salvarVeiculo: vi.fn(),
    alterarVeiculo: vi.fn(),
    listarMotoristas: vi.fn(),
    vincularMotorista: vi.fn(),
    alterarVinculo: vi.fn(),
    minhasFrotas: vi.fn(),
    responderVinculo: vi.fn(),
    listarFretesParaFrota: vi.fn(),
    atenderFreteComFrota: vi.fn(),
  },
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
  const { CadastroContexto } = await import('../../src/context/cadastroContexto');
  const { FrotaContexto } = await import('../../src/context/frotaContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <EmpresaContexto.Provider value={estado.empresa as any}>
            <CadastroContexto.Provider value={estado.cadastro as any}>
              <FrotaContexto.Provider value={estado.frota}>
                <Outlet />
              </FrotaContexto.Provider>
            </CadastroContexto.Provider>
          </EmpresaContexto.Provider>
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes from '../../src/routes/AppRoutes';

const abrir = (caminho: string) => render(<MemoryRouter initialEntries={[caminho]}><AppRoutes /></MemoryRouter>);

const conta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_dono', email: 'dono@exemplo.test', nomeExibicao: 'Ana',
  usuario: { nome: 'Ana', telefone: '11988887777', prestador: null }, ...extra,
});

const CAP = { contrataFrete: false, contrataMotorista: false, contrataAjudante: false, prestaFrete: true, prestaServico: false };
const org = (extra: Partial<DadosOrganizacao> = {}): DadosOrganizacao => ({
  id: 'org_a', razaoSocial: 'Transportes A Ltda', nomeFantasia: 'Transportes A', tipoDocumento: 'CNPJ', documento: '11222333000181',
  telefone: '1133334444', email: null, endereco: null, papeis: { contratante: false, prestadora: true }, modulos: { fretes: true, servicos: false },
  capacidades: CAP, verificacao: { status: 'aprovada', motivo: null }, meuPapel: 'dono', meuStatus: 'ativo', ...extra,
} as DadosOrganizacao);

const veiculo = (extra: Partial<app.VeiculoFrota> = {}): app.VeiculoFrota => ({
  id: 'v1', categoria: 'truck', composicao: 'rigido', eixos: 3, carroceria: 'bau', pbtKg: 23000, pbtAcopladoKg: null, capacidadeKg: 14000,
  volumeM3: null, placas: ['ABC1D23'], identificacao: 'Truck 01', modelo: null, rntrc: null, status: 'aprovado', ativo: true, cnhExigida: 'C',
  motivoRecusa: null, ...extra,
});

beforeEach(() => {
  estado.conta = conta();
  for (const grupo of [estado.empresa, estado.cadastro, estado.frota]) for (const fn of Object.values(grupo)) (fn as any).mockReset();
  estado.empresa.lerOrganizacao.mockResolvedValue(org());
  estado.frota.listarVeiculos.mockResolvedValue([]);
  estado.frota.listarMotoristas.mockResolvedValue([]);
  estado.frota.minhasFrotas.mockResolvedValue([]);
  estado.frota.listarFretesParaFrota.mockResolvedValue({ fretes: [], veiculosAprovados: 0 });
});
afterEach(cleanup);

const LIMITES = { moto: 30, carro: 250, utilitarios: 800, toco: 4000, truck: 12000, carreta: 30000, bitrem: 45000 };
const freteAberto = (extra: Record<string, unknown> = {}) => ({ status: 'disponivel', pagamentoStatus: 'aprovado', categoria: 'truck', pesoKg: 8000, motoristaId: null, ...extra });
const frete = (extra: Partial<app.FreteParaFrota> = {}): app.FreteParaFrota => ({
  id: 'f1', categoria: 'truck', pesoKg: 8000, tipoCarga: 'Carga seca', tipoMaterial: null, qtdVolumes: null, cidadeOrigem: 'Guarulhos',
  cidadeDestino: 'Curitiba', distanciaKm: 410, quantidadeEntregas: 1, valorTransportador: 3200, tipoFrete: 'imediato', agendadoPara: null,
  veiculosCompativeis: ['v1'], ...extra,
});
const motorista = (extra: Partial<app.MotoristaDaFrota> = {}): app.MotoristaDaFrota => ({
  uid: 'm1', nome: 'Carlos', email: 'carlos@exemplo.test', status: 'ativo', cnh: { categoria: 'C', validade: '2031-05-20', conferida: false }, ...extra,
});

describe('regras do servidor', () => {
  it('frete aberto: pago, disponível, sem reembolso, sem motorista, oferta válida', () => {
    expect(servidor.motivoFreteIndisponivel(freteAberto())).toBeNull();
    expect(servidor.motivoFreteIndisponivel(freteAberto({ status: 'buscando_motorista' }))).toBeNull();
    expect(servidor.motivoFreteIndisponivel(freteAberto({ status: 'aceito' }))).toMatch(/não está mais disponível/);
    expect(servidor.motivoFreteIndisponivel(freteAberto({ pagamentoStatus: 'pendente' }))).toMatch(/Pagamento/);
    expect(servidor.motivoFreteIndisponivel(freteAberto({ reembolsado: true }))).toMatch(/reembolso/);
    expect(servidor.motivoFreteIndisponivel(freteAberto({ motoristaId: 'x' }))).toMatch(/já foi aceito/);
    expect(servidor.motivoFreteIndisponivel(freteAberto({ ofertaExpiraEm: Date.now() - 1 }))).toMatch(/expirou/);
  });

  it('veículo: aprovado, em uso, categoria do aceite e capacidade cadastrada', () => {
    const v = { status: 'aprovado', ativo: true, categoria: 'truck', capacidadeKg: 10000 };
    expect(servidor.motivoVeiculoIncompativel(freteAberto(), v, LIMITES)).toBeNull();
    expect(servidor.motivoVeiculoIncompativel(freteAberto(), { ...v, status: 'pendente' }, LIMITES)).toMatch(/aprovado/);
    expect(servidor.motivoVeiculoIncompativel(freteAberto(), { ...v, ativo: false }, LIMITES)).toMatch(/fora de uso/);
    expect(servidor.motivoVeiculoIncompativel(freteAberto({ categoria: 'carreta' }), v, LIMITES)).not.toBeNull();
    expect(servidor.motivoVeiculoIncompativel(freteAberto({ pesoKg: 11000 }), v, LIMITES)).toMatch(/capacidade/);
  });

  it('a cópia do app escolhe os mesmos motoristas que o servidor aceita', () => {
    const hoje = '2027-01-10';
    const v = veiculo({ cnhExigida: 'C' });
    const casos = [
      motorista(),
      motorista({ uid: 'b', cnh: { categoria: 'B', validade: '2031-01-01', conferida: false } }),
      motorista({ uid: 'e', cnh: { categoria: 'E', validade: '2031-01-01', conferida: false } }),
      motorista({ uid: 'venc', cnh: { categoria: 'D', validade: '2027-01-09', conferida: false } }),
      motorista({ uid: 'susp', status: 'suspenso' }),
      motorista({ uid: 'sem', cnh: null }),
    ];
    const noApp = app.motoristasParaVeiculo(casos, v, hoje).map(m => m.uid);
    const noServidor = casos.filter(m => servidor.motivoMotoristaInapto(m, v, hoje) === null).map(m => m.uid);
    expect(noApp).toEqual(['m1', 'e']);
    expect(noApp).toEqual(noServidor);
  });

  it('o resumo para a frota não leva contato, documento nem PIN do cliente', () => {
    const r = servidor.resumoFreteParaFrota('f1', {
      ...freteAberto(), clienteId: 'c1', clienteZap: '11900000000', clienteNome: 'Cliente', empresaDocumento: '00000000000191',
      pinColeta: '1234', enderecoColetaTexto: 'Rua X, 10', valorMotorista: 3200, valorTotal: 3800, cidadeOrigem: 'Guarulhos',
    });
    const texto = JSON.stringify(r);
    for (const segredo of ['c1', '11900000000', 'Cliente', '00000000000191', '1234', 'Rua X', '3800']) expect(texto).not.toContain(segredo);
    expect(r).toMatchObject({ id: 'f1', valorTransportador: 3200, cidadeOrigem: 'Guarulhos', tipoFrete: 'imediato' });
  });
});

describe('/empresa/:orgId/fretes-frota', () => {
  it('lista o frete, escolhe veículo e motorista e aceita com confirmação', async () => {
    estado.frota.listarVeiculos.mockResolvedValue([veiculo(), veiculo({ id: 'v2', identificacao: 'Truck 02', placas: ['XYZ9Z99'] })]);
    estado.frota.listarMotoristas.mockResolvedValue([motorista(), motorista({ uid: 'm2', nome: 'Bia', cnh: { categoria: 'B', validade: '2031-01-01', conferida: false } })]);
    estado.frota.listarFretesParaFrota.mockResolvedValue({ fretes: [frete()], veiculosAprovados: 2 });
    estado.frota.atenderFreteComFrota.mockResolvedValue(undefined);
    abrir('/empresa/org_a/fretes-frota');

    const cartao = await screen.findByRole('listitem', { name: 'Guarulhos → Curitiba' });
    expect(cartao.textContent).toContain('R$');
    expect(cartao.textContent).toContain('Serve para: Truck 01.');
    fireEvent.click(within(cartao).getByRole('button', { name: 'Atender com minha frota' }));
    const motoristas = within(cartao).getByLabelText('Motorista') as HTMLSelectElement;
    // Só quem tem CNH C ou maior aparece (Bia tem B).
    expect(Array.from(motoristas.options).map(o => o.textContent)).toEqual(['Carlos (CNH C)']);

    fireEvent.click(within(cartao).getByRole('button', { name: 'Aceitar frete' }));
    expect(estado.frota.atenderFreteComFrota).not.toHaveBeenCalled();
    fireEvent.click(within(cartao).getByRole('button', { name: 'Confirmar aceite' }));
    await waitFor(() => expect(estado.frota.atenderFreteComFrota).toHaveBeenCalledWith('org_a', 'f1', 'v1', 'm1'));
    expect(await screen.findByText(/O motorista já recebeu a viagem/)).toBeTruthy();
  });

  it('sem motorista apto avisa e não deixa aceitar; erro do servidor aparece', async () => {
    estado.frota.listarVeiculos.mockResolvedValue([veiculo()]);
    estado.frota.listarMotoristas.mockResolvedValue([motorista({ cnh: { categoria: 'B', validade: '2031-01-01', conferida: false } })]);
    estado.frota.listarFretesParaFrota.mockResolvedValue({ fretes: [frete()], veiculosAprovados: 1 });
    abrir('/empresa/org_a/fretes-frota');
    const cartao = await screen.findByRole('listitem', { name: 'Guarulhos → Curitiba' });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Atender com minha frota' }));
    expect(within(cartao).getByText(/Nenhum motorista ativo da frota tem CNH C/)).toBeTruthy();
    expect((within(cartao).getByRole('button', { name: 'Aceitar frete' }) as HTMLButtonElement).disabled).toBe(true);

    cleanup();
    estado.frota.listarMotoristas.mockResolvedValue([motorista()]);
    estado.frota.atenderFreteComFrota.mockRejectedValue(Object.assign(new Error('Para fazer a viagem pelo app, o motorista precisa ter o cadastro de motorista aprovado.'), { code: 'functions/failed-precondition' }));
    abrir('/empresa/org_a/fretes-frota');
    const outro = await screen.findByRole('listitem', { name: 'Guarulhos → Curitiba' });
    fireEvent.click(within(outro).getByRole('button', { name: 'Atender com minha frota' }));
    fireEvent.click(within(outro).getByRole('button', { name: 'Aceitar frete' }));
    fireEvent.click(within(outro).getByRole('button', { name: 'Confirmar aceite' }));
    expect(await screen.findByText(/precisa ter o cadastro de motorista aprovado/)).toBeTruthy();
  });

  it('estados vazios e papéis: sem veículo aprovado, sem frete, financeiro só consulta, empresa sem frota', async () => {
    abrir('/empresa/org_a/fretes-frota');
    expect(await screen.findByText(/Ainda não há veículo aprovado/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir para Minha frota' }).getAttribute('href')).toBe('/empresa/org_a/frota');
    cleanup();

    estado.frota.listarFretesParaFrota.mockResolvedValue({ fretes: [], veiculosAprovados: 1 });
    abrir('/empresa/org_a/fretes-frota');
    expect(await screen.findByText(/Nenhum frete aberto serve/)).toBeTruthy();
    cleanup();

    estado.frota.listarVeiculos.mockResolvedValue([veiculo()]);
    estado.frota.listarFretesParaFrota.mockResolvedValue({ fretes: [frete()], veiculosAprovados: 1 });
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ meuPapel: 'financeiro' }));
    abrir('/empresa/org_a/fretes-frota');
    await screen.findByRole('listitem', { name: 'Guarulhos → Curitiba' });
    expect(screen.queryByRole('button', { name: 'Atender com minha frota' })).toBeNull();
    cleanup();

    estado.empresa.lerOrganizacao.mockResolvedValue(org({ verificacao: { status: 'pendente', motivo: null } }));
    abrir('/empresa/org_a/fretes-frota');
    expect(await screen.findByText(/precisa estar aprovada pela Torre/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Atender com minha frota' })).toBeNull();
    cleanup();

    estado.frota.listarFretesParaFrota.mockClear();
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ capacidades: { ...CAP, prestaFrete: false, contrataFrete: true } }));
    abrir('/empresa/org_a/fretes-frota');
    expect(await screen.findByText(/empresas com frota própria/)).toBeTruthy();
    expect(estado.frota.listarFretesParaFrota).not.toHaveBeenCalled();
  });
});
