// @vitest-environment jsdom
// =========================================================
// Fase E3 (T4): frota da empresa e motoristas vinculados.
// - CNH exigida (functions/lib/habilitacao.js) e validação do veículo
//   (functions/lib/frota.js), e a cópia do app (src/lib/frota.ts).
// - Telas reais pelas rotas reais (AppRoutes), com conta e serviços
//   simulados. O servidor de verdade é testado em tests/integracao/frota.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, opcoesDoInicio, resumirUsuario, type ResumoConta } from '../../src/lib/conta';
import type { DadosOrganizacao } from '../../src/lib/empresa';
import * as app from '../../src/lib/frota';

const require = createRequire(import.meta.url);
const habilitacao = require(path.resolve(__dirname, '../../functions/lib/habilitacao.js'));
const frotaServidor = require(path.resolve(__dirname, '../../functions/lib/frota.js'));
const regrasServidor = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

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
  capacidades: CAP, verificacao: { status: 'pendente', motivo: null }, meuPapel: 'dono', meuStatus: 'ativo', ...extra,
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
});
afterEach(cleanup);

// ---------------------------------------------------------
// Regras: CNH e veículo
// ---------------------------------------------------------
describe('CNH exigida (servidor)', () => {
  const cnh = (v: Record<string, unknown>) => habilitacao.cnhExigida(v);
  it('segue o PBT e a composição, nunca o nome da categoria', () => {
    expect(cnh({ composicao: 'motocicleta' })).toBe('A');
    expect(cnh({ composicao: 'automovel', pbtKg: 1800 })).toBe('B');
    expect(cnh({ composicao: 'rigido', pbtKg: 3500 })).toBe('B');
    expect(cnh({ composicao: 'rigido', pbtKg: 3501 })).toBe('C');
    expect(cnh({ composicao: 'cavalo_semirreboque', pbtKg: 45000 })).toBe('E');
    expect(cnh({ composicao: 'cavalo_semirreboque', pbtKg: 9000, pbtAcopladoKg: 5000 })).toBe('C');
    expect(cnh({ composicao: 'caminhao_reboque', pbtKg: 20000, pbtAcopladoKg: 6000 })).toBe('E');
    expect(cnh({ composicao: 'bitrem', pbtKg: 57000 })).toBe('E');
  });

  it('quem atende quem (D não atende C enquanto o jurídico não confirmar)', () => {
    expect(habilitacao.cnhAtende('E', 'C')).toBe(true);
    expect(habilitacao.cnhAtende('C', 'E')).toBe(false);
    expect(habilitacao.cnhAtende('D', 'C')).toBe(false);
    expect(habilitacao.cnhAtende('AB', 'A')).toBe(true);
    expect(habilitacao.cnhAtende('B', 'A')).toBe(false);
    expect(habilitacao.cnhAtende('a/e', 'B')).toBe(true);
    expect(habilitacao.cnhAtende('', 'B')).toBe(false);
    expect(habilitacao.exigeToxicologico('C')).toBe(true);
    expect(habilitacao.exigeToxicologico('B')).toBe(false);
  });
});

describe('cópia servidor × app', () => {
  it('listas iguais', () => {
    expect(JSON.parse(JSON.stringify(app.CATEGORIAS_VEICULO))).toEqual(JSON.parse(JSON.stringify(frotaServidor.CATEGORIAS_VEICULO)));
    expect({ ...app.PLACAS_POR_COMPOSICAO }).toEqual({ ...frotaServidor.PLACAS_POR_COMPOSICAO });
    expect([...app.CARROCERIAS]).toEqual([...frotaServidor.CARROCERIAS]);
    expect([...app.DOCUMENTOS_VEICULO]).toEqual([...frotaServidor.DOCUMENTOS_VEICULO]);
    expect([...app.COMPOSICOES_ARTICULADAS]).toEqual([...habilitacao.COMPOSICOES_ARTICULADAS]);
    expect(JSON.parse(JSON.stringify(app.CNH_ATENDE))).toEqual(JSON.parse(JSON.stringify(habilitacao.CNH_ATENDE)));
    for (const tipo of app.DOCUMENTOS_VEICULO) expect(regrasServidor.TIPOS_DOCUMENTO_VERIFICACAO).toContain(tipo);
    for (const c of app.ORDEM_CATEGORIAS) expect(app.NOME_CATEGORIA[c]).toBeTruthy();
  });

  it('a prévia da CNH no app é igual à do servidor em todas as composições e pesos', () => {
    for (const composicao of Object.keys(app.PLACAS_POR_COMPOSICAO)) {
      for (const pbtKg of [null, 1000, 3500, 3501, 20000]) {
        for (const pbtAcopladoKg of [null, 0, 5999, 6000]) {
          const v = { composicao, pbtKg, pbtAcopladoKg } as any;
          expect(app.cnhExigida(v), JSON.stringify(v)).toBe(habilitacao.cnhExigida(v));
        }
      }
    }
    for (const cnhMotorista of ['A', 'B', 'C', 'D', 'E', 'AE', 'AD', '', 'X']) {
      for (const exigida of ['A', 'B', 'C', 'D', 'E', 'Z']) {
        expect(app.cnhAtende(cnhMotorista, exigida)).toBe(habilitacao.cnhAtende(cnhMotorista, exigida));
      }
    }
  });

  it('o formulário do app avisa o mesmo que o servidor recusa', () => {
    const base: app.FormularioVeiculo = { ...app.FORMULARIO_VAZIO, categoria: 'truck', composicao: 'rigido', eixos: '3', carroceria: 'bau', pbtKg: '23000', capacidadeKg: '14000', placas: ['abc-1d23'] };
    const casos: Partial<app.FormularioVeiculo>[] = [
      {}, { eixos: '2' }, { eixos: '7' }, { capacidadeKg: '23000' }, { pbtKg: '' }, { placas: ['ABC'] }, { carroceria: '' },
      { composicao: 'caminhao_reboque', placas: ['ABC1D23', 'ABC1D23'] }, { composicao: 'caminhao_reboque', placas: ['ABC1D23', 'XYZ9A87'] },
      { rntrc: '12' }, { rntrc: '123456789' }, { volumeM3: '0' }, { volumeM3: '45,5' },
    ];
    for (const caso of casos) {
      const f = { ...base, ...caso };
      const appOk = Object.keys(app.problemasDoVeiculo(f)).length === 0;
      let servidorOk = true;
      try { frotaServidor.validarVeiculo(app.dadosDoFormulario(f)); } catch { servidorOk = false; }
      expect(appOk, JSON.stringify(caso)).toBe(servidorOk);
    }
  });

  it('o servidor ignora CNH e status mandados pelo navegador', () => {
    const v = frotaServidor.validarVeiculo({ categoria: 'utilitarios', composicao: 'rigido', eixos: 2, carroceria: 'bau', pbtKg: 3500, capacidadeKg: 1500, placas: ['JKL4G56'], cnhExigida: 'E', status: 'aprovado' });
    expect(v.cnhExigida).toBe('B');
    expect(v).not.toHaveProperty('status');
  });

  it('trocar a categoria sugere composição, eixos e número de placas', () => {
    const f = app.aplicarCategoria(app.FORMULARIO_VAZIO, 'bitrem');
    expect(f).toMatchObject({ categoria: 'bitrem', composicao: 'bitrem' });
    expect(f.placas).toHaveLength(3);
    expect(app.aplicarCategoria(f, 'toco')).toMatchObject({ composicao: 'rigido', eixos: '2', placas: [''] });
  });

  it('quais veículos o motorista pode dirigir', () => {
    const m: app.MotoristaDaFrota = { uid: 'm', nome: 'M', email: null, status: 'ativo', cnh: { categoria: 'C', validade: '2031-01-01', conferida: false } };
    const lista = [veiculo(), veiculo({ id: 'v2', cnhExigida: 'E', identificacao: 'Carreta' }), veiculo({ id: 'v3', status: 'pendente' }), veiculo({ id: 'v4', ativo: false })];
    expect(app.veiculosQueConduz(m, lista).map(v => v.id)).toEqual(['v1']);
    expect(app.veiculosQueConduz({ ...m, status: 'suspenso' }, lista)).toEqual([]);
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
describe('/empresa/:orgId/frota', () => {
  it('dono cadastra um veículo: valida, envia o CRLV e manda só os dados (sem CNH nem status)', async () => {
    estado.cadastro.enviarDocumento.mockResolvedValue({ tipo: 'crlv', caminho: 'verificacoes/u_dono/crlv_1.jpg', nomeArquivo: 'crlv.jpg' });
    estado.frota.salvarVeiculo.mockResolvedValue({ veiculoId: 'v9', status: 'pendente', cnhExigida: 'C' });
    abrir('/empresa/org_a/frota');
    expect(await screen.findByText(/Nenhum veículo cadastrado/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar veículo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar para análise' }));
    expect(screen.getByText('Escolha a categoria.')).toBeTruthy();
    expect(estado.frota.salvarVeiculo).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'truck' } });
    fireEvent.change(screen.getByLabelText(/^Eixos/), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Carroceria'), { target: { value: 'bau' } });
    fireEvent.change(screen.getByLabelText('Placa'), { target: { value: 'abc1d23' } });
    fireEvent.change(screen.getByLabelText(/Peso bruto total/), { target: { value: '23000' } });
    fireEvent.change(screen.getByLabelText('Capacidade de carga (kg)'), { target: { value: '14000' } });
    expect(screen.getByText(/CNH exigida para dirigir/).textContent).toContain('C');

    fireEvent.click(screen.getByRole('button', { name: 'Enviar para análise' }));
    expect(await screen.findByText('Envie o CRLV do veículo.')).toBeTruthy();

    const arquivo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'crlv.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [arquivo] } });
    await screen.findByText('crlv.jpg');
    expect(estado.cadastro.enviarDocumento).toHaveBeenCalledWith('crlv', arquivo);

    fireEvent.click(screen.getByRole('button', { name: 'Enviar para análise' }));
    expect(await screen.findByText(/Veículo enviado para análise. CNH exigida: C/)).toBeTruthy();
    const [orgId, veiculoId, dados, documentos] = estado.frota.salvarVeiculo.mock.calls[0];
    expect([orgId, veiculoId]).toEqual(['org_a', null]);
    expect(dados).toMatchObject({ categoria: 'truck', composicao: 'rigido', eixos: 3, placas: ['ABC1D23'], pbtKg: 23000, capacidadeKg: 14000 });
    expect(dados).not.toHaveProperty('cnhExigida');
    expect(dados).not.toHaveProperty('status');
    expect(documentos).toEqual([{ tipo: 'crlv', caminho: 'verificacoes/u_dono/crlv_1.jpg' }]);
  });

  it('mostra status, CNH e recusa; tirar de uso pede confirmação', async () => {
    estado.frota.listarVeiculos.mockResolvedValue([veiculo(), veiculo({ id: 'v2', identificacao: 'Carreta 02', status: 'recusado', motivoRecusa: 'CRLV ilegível', cnhExigida: 'E' })]);
    estado.frota.alterarVeiculo.mockResolvedValue(undefined);
    abrir('/empresa/org_a/frota');
    const truck = await screen.findByRole('listitem', { name: 'Truck 01' });
    expect(within(truck).getByText('Aprovado')).toBeTruthy();
    expect(within(truck).getByText('CNH C')).toBeTruthy();
    expect(screen.getByText(/Motivo da recusa: CRLV ilegível/)).toBeTruthy();

    fireEvent.click(within(truck).getByRole('button', { name: 'Tirar de uso' }));
    expect(estado.frota.alterarVeiculo).not.toHaveBeenCalled();
    fireEvent.click(within(truck).getByRole('button', { name: 'Confirmar: tirar de uso' }));
    await waitFor(() => expect(estado.frota.alterarVeiculo).toHaveBeenCalledWith('org_a', 'v1', 'inativar'));
    expect(await screen.findByText('Truck 01 saiu de uso.')).toBeTruthy();
  });

  it('operador consulta, mas não cadastra nem altera', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ meuPapel: 'operador' }));
    estado.frota.listarVeiculos.mockResolvedValue([veiculo()]);
    abrir('/empresa/org_a/frota');
    await screen.findByRole('listitem', { name: 'Truck 01' });
    expect(screen.queryByRole('button', { name: 'Cadastrar veículo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tirar de uso' })).toBeNull();
  });

  it('empresa sem frota vê como ativar, sem lista; erro de leitura tem "Tentar de novo"', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ capacidades: { ...CAP, prestaFrete: false, contrataFrete: true } }));
    abrir('/empresa/org_a/frota');
    expect((await screen.findByRole('link', { name: 'Ativar "Minha frota faz fretes"' })).getAttribute('href')).toBe('/empresa/org_a/configuracoes');
    expect(estado.frota.listarVeiculos).not.toHaveBeenCalled();
    cleanup();

    estado.empresa.lerOrganizacao.mockResolvedValue(org());
    estado.frota.listarVeiculos.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'unavailable' })).mockResolvedValueOnce([veiculo()]);
    abrir('/empresa/org_a/frota');
    expect(await screen.findByText('Sem conexão com o servidor. Tente de novo em instantes.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('listitem', { name: 'Truck 01' })).toBeTruthy();
  });
});

describe('/empresa/:orgId/motoristas', () => {
  it('convida pelo e-mail, mostra o que cada um pode dirigir e desvincula com confirmação', async () => {
    estado.frota.listarVeiculos.mockResolvedValue([veiculo(), veiculo({ id: 'v2', identificacao: 'Carreta 02', cnhExigida: 'E' })]);
    estado.frota.listarMotoristas.mockResolvedValue([
      { uid: 'm1', nome: 'Carlos', email: 'carlos@exemplo.test', status: 'ativo', cnh: { categoria: 'C', validade: '2031-05-20', conferida: false } },
      { uid: 'm2', nome: 'Dani', email: 'dani@exemplo.test', status: 'convidado', cnh: null },
      { uid: 'm3', nome: 'Antigo', email: null, status: 'removido', cnh: null },
    ]);
    estado.frota.vincularMotorista.mockResolvedValue(undefined);
    estado.frota.alterarVinculo.mockResolvedValue(undefined);
    abrir('/empresa/org_a/motoristas');

    const carlos = await screen.findByRole('listitem', { name: 'Carlos' });
    expect(within(carlos).getByText('Pode dirigir: Truck 01.')).toBeTruthy();
    expect(within(carlos).getByText(/ainda não conferida/)).toBeTruthy();
    expect(screen.getByRole('listitem', { name: 'Dani' }).textContent).toContain('Aguardando o motorista aceitar');
    expect(screen.queryByRole('listitem', { name: 'Antigo' })).toBeNull();

    fireEvent.change(screen.getByLabelText('E-mail do motorista'), { target: { value: 'novo@exemplo.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(await screen.findByText('Convite enviado para novo@exemplo.test.')).toBeTruthy();
    expect(estado.frota.vincularMotorista).toHaveBeenCalledWith('org_a', 'novo@exemplo.test');

    fireEvent.click(within(screen.getByRole('listitem', { name: 'Carlos' })).getByRole('button', { name: 'Desvincular' }));
    expect(estado.frota.alterarVinculo).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Carlos' })).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(estado.frota.alterarVinculo).toHaveBeenCalledWith('org_a', 'm1', 'remover'));
  });

  it('erro do servidor aparece com a mensagem dele', async () => {
    estado.frota.vincularMotorista.mockRejectedValue(Object.assign(new Error('Nenhuma conta com este e-mail. O motorista precisa entrar no FRETOGO primeiro.'), { code: 'functions/not-found' }));
    abrir('/empresa/org_a/motoristas');
    fireEvent.change(await screen.findByLabelText('E-mail do motorista'), { target: { value: 'ninguem@exemplo.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(await screen.findByText(/O motorista precisa entrar no FRETOGO primeiro/)).toBeTruthy();
  });
});

describe('/perfil/frotas (o próprio motorista)', () => {
  it('aceitar pede a CNH; recusar e sair também funcionam', async () => {
    estado.frota.minhasFrotas.mockResolvedValue([
      { organizacaoId: 'org_a', organizacaoNome: 'Transportes A', status: 'convidado', cnh: null },
      { organizacaoId: 'org_b', organizacaoNome: 'Transportes B', status: 'ativo', cnh: { categoria: 'E', validade: '2031-01-01' } },
    ]);
    estado.frota.responderVinculo.mockResolvedValue(undefined);
    abrir('/perfil/frotas');
    const a = await screen.findByRole('region', { name: 'Transportes A' });
    fireEvent.click(within(a).getByRole('button', { name: 'Aceitar convite' }));
    fireEvent.click(within(a).getByRole('button', { name: 'Confirmar e entrar na frota' }));
    expect(within(a).getByText(/Informe a categoria/)).toBeTruthy();
    expect(estado.frota.responderVinculo).not.toHaveBeenCalled();

    fireEvent.change(within(a).getByLabelText('Categoria da CNH'), { target: { value: 'e' } });
    fireEvent.change(within(a).getByLabelText('Validade da CNH'), { target: { value: '2031-05-20' } });
    fireEvent.click(within(a).getByRole('button', { name: 'Confirmar e entrar na frota' }));
    await waitFor(() => expect(estado.frota.responderVinculo).toHaveBeenCalledWith('org_a', 'aceitar', { categoria: 'E', validade: '2031-05-20' }));
    expect(await screen.findByText('Você agora faz parte da frota de Transportes A.')).toBeTruthy();

    const b = screen.getByRole('region', { name: 'Transportes B' });
    fireEvent.click(within(b).getByRole('button', { name: 'Sair da frota' }));
    fireEvent.click(within(b).getByRole('button', { name: 'Confirmar: sair da frota' }));
    await waitFor(() => expect(estado.frota.responderVinculo).toHaveBeenCalledWith('org_b', 'sair', undefined));
  });

  it('sem convite: explica como chega', async () => {
    abrir('/perfil/frotas');
    expect(await screen.findByText(/Nenhum convite no momento/)).toBeTruthy();
  });
});

describe('/inicio: motorista de frota', () => {
  it('aparece só para quem tem frota, com link para /perfil/frotas', () => {
    expect(resumirUsuario({ nome: 'M', frotasIds: ['org_a', 'org_b', 7] })?.frotas).toBe(2);
    const sem = opcoesDoInicio(conta());
    expect(sem.map(g => g.id)).not.toContain('frotas_motorista');
    const com = opcoesDoInicio(conta({ usuario: { nome: 'M', telefone: null, prestador: null, frotas: 1 } }));
    const grupo = com.find(g => g.id === 'frotas_motorista');
    expect(grupo?.acoes).toEqual([{ id: 'minhas_frotas', rotulo: 'Frotas em que dirijo', destino: '/perfil/frotas', situacao: 'disponivel' }]);
  });
});
