// @vitest-environment jsdom
// =========================================================
// Fase E3 (T5): motorista sem veículo e vagas de motorista.
// - Cópia do app (src/lib/vagasMotorista.ts) × servidor
//   (functions/lib/vagas-motorista.js): elegibilidade e validação.
// - Telas reais pelas rotas reais (AppRoutes), com conta e serviços
//   simulados. O servidor de verdade é testado em
//   tests/integracao/vagas-motorista.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import type { DadosOrganizacao } from '../../src/lib/empresa';
import * as app from '../../src/lib/vagasMotorista';
import { TIPOS_DOCUMENTO_VERIFICACAO } from '../../src/lib/prestador';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/vagas-motorista.js'));
const regrasServidor = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

const estado = vi.hoisted(() => ({
  conta: null as any,
  empresa: { lerOrganizacao: vi.fn() } as Record<string, any>,
  cadastro: { enviarDocumento: vi.fn() } as Record<string, any>,
  frota: { listarVeiculos: vi.fn() } as Record<string, any>,
  vagas: {
    meuPerfilMotorista: vi.fn(),
    salvarPerfilMotorista: vi.fn(),
    feedVagasMotorista: vi.fn(),
    minhasCandidaturas: vi.fn(),
    lerLocalDaVaga: vi.fn(),
    candidatar: vi.fn(),
    responderCandidatura: vi.fn(),
    listarVagasDaEmpresa: vi.fn(),
    publicarVaga: vi.fn(),
    cancelarVaga: vi.fn(),
    listarCandidaturasDaVaga: vi.fn(),
    decidirCandidatura: vi.fn(),
  },
  contratos: { listarMeusContratos: vi.fn() } as Record<string, any>,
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
  const { VagasContexto } = await import('../../src/context/vagasContexto');
  const { ContratosContexto } = await import('../../src/context/contratosContexto');
  const React = await import('react');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <EmpresaContexto.Provider value={estado.empresa as any}>
            <CadastroContexto.Provider value={estado.cadastro as any}>
              <FrotaContexto.Provider value={estado.frota as any}>
                <ContratosContexto.Provider value={{ ...React.useContext(ContratosContexto), ...estado.contratos } as any}>
                <VagasContexto.Provider value={estado.vagas}>
                  <Outlet />
                </VagasContexto.Provider>
                </ContratosContexto.Provider>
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
// Datas contadas a partir de hoje no Brasil (mesmo fuso do servidor).
const hojeSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daquiA = (dias: number) => new Date(Date.parse(`${hojeSP}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

const conta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_mot', email: 'mot@exemplo.test', nomeExibicao: 'Bia',
  usuario: { nome: 'Bia', telefone: '11988887777', prestador: null }, ...extra,
});

const perfil = (extra: Partial<app.PerfilMotoristaSemVeiculo> = {}): app.PerfilMotoristaSemVeiculo => ({
  cnh: { categoria: 'E', validade: daquiA(900), ear: true, conferida: true },
  experienciaAnos: 6, categoriasExperiencia: ['truck', 'carreta'], regiao: { cidade: 'Guarulhos', uf: 'SP' }, raioKm: 300,
  dias: ['seg', 'ter'], apresentacao: null, verificacao: { status: 'aprovada', motivo: null }, ...extra,
});

const vaga = (extra: Partial<app.VagaMotorista> = {}): app.VagaMotorista => ({
  id: 'vaga_1', organizacaoId: 'org_a', organizacaoNome: 'Logística A', titulo: 'Motorista de carreta SP-PR', descricao: null,
  cidade: 'Guarulhos', uf: 'SP', inicio: daquiA(5), fim: daquiA(9), dias: 5, horario: { inicio: '06:00', fim: '18:00' }, quantidade: 2,
  selecionados: 0, candidatos: 0, experienciaMinimaAnos: 2, exigeEar: true, requisitos: null,
  veiculo: { veiculoId: null, categoria: 'carreta', composicao: 'cavalo_semirreboque', carroceria: null, pbtKg: 45000 },
  cnhExigida: 'E', exigeToxicologico: true, status: 'aberta', ...extra,
});

const candidatura = (extra: Partial<app.CandidaturaMotorista> = {}): app.CandidaturaMotorista => ({
  id: 'vaga_1_u_mot', vagaId: 'vaga_1', organizacaoId: 'org_a', profissionalUid: 'u_mot', status: 'enviada',
  perfil: { nome: 'Bia', cnhCategoria: 'E', cnhValidade: daquiA(900), ear: true, experienciaAnos: 6, categoriasExperiencia: ['carreta'], cidade: 'Guarulhos', uf: 'SP', apresentacao: null },
  vaga: { titulo: 'Motorista de carreta SP-PR', organizacaoNome: 'Logística A', cidade: 'Guarulhos', uf: 'SP', inicio: daquiA(5), fim: daquiA(9), horario: { inicio: '06:00', fim: '18:00' }, cnhExigida: 'E' },
  contrato: { presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null },
  ...extra,
});

const CAP = { contrataFrete: false, contrataMotorista: true, contrataAjudante: false, prestaFrete: false, prestaServico: false };
const org = (extra: Partial<DadosOrganizacao> = {}): DadosOrganizacao => ({
  id: 'org_a', razaoSocial: 'Logística A Ltda', nomeFantasia: 'Logística A', tipoDocumento: 'CNPJ', documento: '11222333000181',
  telefone: null, email: null, endereco: null, papeis: { contratante: true, prestadora: false }, modulos: { fretes: true, servicos: false },
  capacidades: CAP, verificacao: { status: 'aprovada', motivo: null }, meuPapel: 'dono', meuStatus: 'ativo', ...extra,
} as DadosOrganizacao);

beforeEach(() => {
  estado.conta = conta();
  for (const grupo of [estado.empresa, estado.cadastro, estado.frota, estado.vagas]) for (const fn of Object.values(grupo)) (fn as any).mockReset();
  estado.empresa.lerOrganizacao.mockResolvedValue(org());
  estado.frota.listarVeiculos.mockResolvedValue([]);
  estado.vagas.meuPerfilMotorista.mockResolvedValue(perfil());
  estado.vagas.feedVagasMotorista.mockResolvedValue([vaga()]);
  estado.vagas.minhasCandidaturas.mockResolvedValue([]);
  estado.vagas.lerLocalDaVaga.mockResolvedValue(null);
  estado.vagas.listarVagasDaEmpresa.mockResolvedValue([]);
  estado.vagas.listarCandidaturasDaVaga.mockResolvedValue([]);
  estado.contratos.listarMeusContratos.mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

// ---------------------------------------------------------
// Cópia servidor × app
// ---------------------------------------------------------
describe('elegibilidade: servidor × app', () => {
  const perfis: Array<Record<string, any> | null> = [
    null,
    perfil(),
    perfil({ verificacao: { status: 'pendente', motivo: null } }),
    perfil({ verificacao: { status: 'recusada', motivo: 'x' } }),
    perfil({ cnh: { categoria: 'E', validade: daquiA(900), ear: true, conferida: false } }),
    perfil({ cnh: { categoria: 'C', validade: daquiA(900), ear: true, conferida: true } }),
    perfil({ cnh: { categoria: 'D', validade: daquiA(900), ear: true, conferida: true } }),
    perfil({ cnh: { categoria: 'AE', validade: daquiA(900), ear: false, conferida: true } }),
    perfil({ cnh: { categoria: 'E', validade: daquiA(6), ear: true, conferida: true } }),
    perfil({ experienciaAnos: 0 }),
  ];
  const vagas = [
    vaga(),
    vaga({ cnhExigida: 'C', exigeEar: false, experienciaMinimaAnos: 0 }),
    vaga({ cnhExigida: 'B', exigeEar: true, experienciaMinimaAnos: 10 }),
    vaga({ cnhExigida: 'D' }),
  ];

  it('dão a mesma resposta em todas as combinações', () => {
    let aptos = 0;
    for (const p of perfis) {
      for (const v of vagas) {
        const motivo = app.motivoDeInelegibilidade(p as any, v);
        expect(motivo, JSON.stringify([p, v])).toBe(servidor.motivoDeInelegibilidade(p, v));
        if (motivo === null) aptos += 1;
      }
    }
    expect(aptos).toBeGreaterThan(0);
  });

  it('a mesma vaga: mesmos limites, mesma CNH exigida e o tipo de documento cnh nas duas listas', () => {
    expect(app.LIMITE_DIAS_VAGA).toBe(servidor.LIMITE_DIAS_VAGA);
    expect(app.LIMITE_QUANTIDADE).toBe(servidor.LIMITE_QUANTIDADE);
    expect(regrasServidor.TIPOS_DOCUMENTO_VERIFICACAO).toContain('cnh');
    expect([...TIPOS_DOCUMENTO_VERIFICACAO]).toEqual(regrasServidor.TIPOS_DOCUMENTO_VERIFICACAO);
    const f: app.FormularioVaga = {
      ...app.VAGA_VAZIA, titulo: 'Vaga', categoria: 'truck', composicao: 'rigido', pbtKg: '23000', cidade: 'Guarulhos', uf: 'SP',
      endereco: 'Rua A, 1', inicio: daquiA(2), fim: daquiA(3), quantidade: '3', experienciaMinimaAnos: '1',
    };
    expect(app.problemasDaVaga(f)).toEqual({});
    const validada = servidor.validarVagaMotorista(app.vagaDoFormulario(f));
    expect(validada).toMatchObject({ titulo: 'Vaga', quantidade: 3, dias: 2, privado: { endereco: 'Rua A, 1' } });
    expect(app.previaCnhDaVaga(f, [])).toBe(servidor.exigenciasDoVeiculo(validada.veiculo).cnhExigida);
  });

  it('o perfil do formulário passa pelo servidor; CNH só com A não', () => {
    const f: app.FormularioPerfil = {
      ...app.PERFIL_VAZIO, cnhCategoria: 'a/e', cnhValidade: daquiA(500), ear: true, experienciaAnos: '4',
      categoriasExperiencia: ['truck'], cidade: 'Campinas', uf: 'SP', raioKm: '80', dias: ['ter', 'seg'],
    };
    expect(app.problemasDoPerfil(f)).toEqual({});
    expect(servidor.validarPerfilMotoristaSemVeiculo(app.perfilDoFormulario(f))).toMatchObject({ cnh: { categoria: 'AE' }, dias: ['seg', 'ter'] });
    expect(app.problemasDoPerfil({ ...f, cnhCategoria: 'A' }).cnhCategoria).toMatch(/B, C, D ou E/);
    expect(() => servidor.validarPerfilMotoristaSemVeiculo(app.perfilDoFormulario({ ...f, cnhCategoria: 'A' }))).toThrow();
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
describe('cadastro do motorista sem veículo', () => {
  it('cadastro novo: valida, exige a foto da CNH e envia', async () => {
    estado.vagas.meuPerfilMotorista.mockResolvedValue(null);
    estado.cadastro.enviarDocumento.mockResolvedValue({ tipo: 'cnh', caminho: 'verificacoes/u_mot/cnh_1.jpg', nomeArquivo: 'cnh.jpg' });
    estado.vagas.salvarPerfilMotorista.mockResolvedValue({ status: 'pendente' });
    abrir('/perfil/motorista-sem-veiculo');
    const form = await screen.findByRole('form', { name: 'Cadastro de motorista sem veículo' });
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar para análise' }));
    expect(await screen.findByText('Envie a foto da CNH.')).toBeTruthy();
    expect(estado.vagas.salvarPerfilMotorista).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Categoria da CNH'), { target: { value: 'E' } });
    fireEvent.change(screen.getByLabelText('Validade da CNH'), { target: { value: daquiA(700) } });
    fireEvent.change(screen.getByLabelText(/observação EAR/), { target: { value: 'sim' } });
    fireEvent.change(screen.getByLabelText(/Anos de experiência/), { target: { value: '5' } });
    fireEvent.click(screen.getByLabelText('Carreta'));
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Guarulhos' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'SP' } });
    fireEvent.click(screen.getByLabelText('Segunda'));
    const arquivo = new File(['x'], 'cnh.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText(/Foto da CNH/), { target: { files: [arquivo] } });
    expect(await screen.findByText('cnh.jpg')).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar para análise' }));

    await waitFor(() => expect(estado.vagas.salvarPerfilMotorista).toHaveBeenCalledTimes(1));
    const [enviado, docs] = estado.vagas.salvarPerfilMotorista.mock.calls[0];
    expect(enviado).toMatchObject({ cnh: { categoria: 'E', ear: true }, experienciaAnos: 5, categoriasExperiencia: ['carreta'], regiao: { cidade: 'Guarulhos', uf: 'SP' }, dias: ['seg'] });
    expect(docs).toEqual([{ tipo: 'cnh', caminho: 'verificacoes/u_mot/cnh_1.jpg' }]);
    expect(estado.cadastro.enviarDocumento).toHaveBeenCalledWith('cnh', arquivo);
    expect(await screen.findByText(/A Torre vai conferir sua CNH/)).toBeTruthy();
  });

  it('cadastro aprovado: mostra a situação e salva a região sem pedir foto nova', async () => {
    estado.vagas.salvarPerfilMotorista.mockResolvedValue({ status: 'aprovada' });
    abrir('/perfil/motorista-sem-veiculo');
    expect(await screen.findByText('CNH E conferida')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver vagas de motorista' }).getAttribute('href')).toBe('/vagas/motorista');
    expect(screen.queryByLabelText(/Foto da CNH/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    await waitFor(() => expect(estado.vagas.salvarPerfilMotorista).toHaveBeenCalledWith(expect.objectContaining({ regiao: { cidade: 'Campinas', uf: 'SP' } }), []));
    // Mudar a CNH pede foto nova.
    fireEvent.change(screen.getByLabelText('Categoria da CNH'), { target: { value: 'D' } });
    expect(screen.getByLabelText(/Foto da CNH/)).toBeTruthy();
  });

  it('recusado: mostra o motivo', async () => {
    estado.vagas.meuPerfilMotorista.mockResolvedValue(perfil({ verificacao: { status: 'recusada', motivo: 'Foto ilegível' }, cnh: { categoria: 'E', validade: daquiA(900), ear: true, conferida: false } }));
    abrir('/perfil/motorista-sem-veiculo');
    expect(await screen.findByText(/Motivo: Foto ilegível/)).toBeTruthy();
    expect(screen.getByLabelText(/Foto da CNH/)).toBeTruthy();
  });
});

describe('feed de vagas de motorista', () => {
  it('filtros (FEED-1): veículo pelas 7 categorias, turno e duração', async () => {
    estado.vagas.feedVagasMotorista.mockResolvedValue([
      vaga({ dias: 20 }),
      vaga({ id: 'vaga_t', titulo: 'Toco noturno', horario: { inicio: '20:00', fim: '23:59' }, dias: 1, cnhExigida: 'C', exigeEar: false,
        veiculo: { veiculoId: null, categoria: 'toco', composicao: 'rigido', carroceria: null, pbtKg: 16000 } }),
    ]);
    abrir('/vagas/motorista');
    await screen.findByRole('listitem', { name: 'Toco noturno' });
    const opcoes = Array.from((screen.getByLabelText('Veículo') as HTMLSelectElement).options).map(o => o.value);
    expect(opcoes).toEqual(['', 'moto', 'carro', 'utilitarios', 'toco', 'truck', 'carreta', 'bitrem']);
    fireEvent.change(screen.getByLabelText('Veículo'), { target: { value: 'toco' } });
    expect(screen.queryByRole('listitem', { name: 'Motorista de carreta SP-PR' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Veículo'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Começa de manhã' }));
    expect(screen.queryByRole('listitem', { name: 'Toco noturno' })).toBeNull();
    expect(screen.getByRole('listitem', { name: 'Motorista de carreta SP-PR' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Qualquer horário' }));
    fireEvent.click(screen.getByRole('button', { name: '1 a 7 dias' }));
    expect(screen.getByRole('listitem', { name: 'Toco noturno' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Motorista de carreta SP-PR' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '16 a 25 dias' }));
    expect(screen.queryByRole('listitem', { name: 'Toco noturno' })).toBeNull();
    expect(screen.getByRole('listitem', { name: 'Motorista de carreta SP-PR' })).toBeTruthy();
  });

  it('sem cadastro: leva ao cadastro e não consulta o feed', async () => {
    estado.vagas.meuPerfilMotorista.mockResolvedValue(null);
    abrir('/vagas/motorista');
    expect((await screen.findByRole('link', { name: 'Fazer meu cadastro' })).getAttribute('href')).toBe('/perfil/motorista-sem-veiculo');
    expect(estado.vagas.feedVagasMotorista).not.toHaveBeenCalled();
  });

  it('apto: cartão com CNH e veículo; no detalhe, "Tenho interesse" envia; inapto vê o motivo', async () => {
    estado.vagas.feedVagasMotorista.mockResolvedValue([vaga(), vaga({ id: 'vaga_2', titulo: 'Vaga com 10 anos', experienciaMinimaAnos: 10 })]);
    estado.vagas.candidatar.mockResolvedValue(undefined);
    abrir('/vagas/motorista');
    const apta = await screen.findByRole('listitem', { name: 'Motorista de carreta SP-PR' });
    const inapta = screen.getByRole('listitem', { name: 'Vaga com 10 anos' });
    expect(within(apta).getByText('Você pode se candidatar')).toBeTruthy();
    expect(within(inapta).getByText('Não disponível para você')).toBeTruthy();
    expect(within(apta).queryByRole('button', { name: 'Tenho interesse' })).toBeNull();

    fireEvent.click(within(inapta).getByRole('button'));
    let detalhe = await screen.findByRole('dialog', { name: 'Vaga com 10 anos' });
    expect(within(detalhe).getByText(/pede 10 ano/)).toBeTruthy();
    expect(within(detalhe).queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
    fireEvent.click(within(detalhe).getByRole('button', { name: /Voltar às vagas/ }));

    fireEvent.click(within(apta).getByRole('button'));
    detalhe = await screen.findByRole('dialog', { name: 'Motorista de carreta SP-PR' });
    expect(within(detalhe).getByText(/O endereço exato aparece depois que a empresa escolher você/)).toBeTruthy();
    fireEvent.click(within(detalhe).getByRole('button', { name: 'Tenho interesse' }));
    await waitFor(() => expect(estado.vagas.candidatar).toHaveBeenCalledWith('vaga_1'));
    expect(await screen.findByText(/Candidatura enviada/)).toBeTruthy();

    // Filtro "só as que posso".
    fireEvent.click(screen.getByLabelText('Só as que posso me candidatar'));
    expect(screen.queryByRole('listitem', { name: 'Vaga com 10 anos' })).toBeNull();
  });

  it('CONT-3: vaga que choca com um contrato de ajudante confirmado aparece com o aviso e sem candidatura', async () => {
    estado.contratos.listarMeusContratos.mockResolvedValue([{
      vagaId: 'aj', tipo: 'ajudante', profissionalUid: 'u', profissionalNome: 'Eu', organizacaoId: 'o', organizacaoNome: 'Outra', titulo: 'Inventário', cidade: 'X', uf: 'SP',
      inicio: daquiA(6), fim: daquiA(6), status: 'confirmada', canceladoPor: null, contrato: null,
      termos: { inicio: daquiA(6), fim: daquiA(6), diasDaSemana: null, horario: { inicio: '17:00', fim: '22:00' }, dias: 1 },
    }]);
    abrir('/vagas/motorista');
    const cartao = await screen.findByRole('listitem', { name: 'Motorista de carreta SP-PR' });
    expect(await within(cartao).findByText('Choca com um contrato seu')).toBeTruthy();
    fireEvent.click(within(cartao).getByRole('button'));
    const detalhe = await screen.findByRole('dialog', { name: 'Motorista de carreta SP-PR' });
    expect(within(detalhe).getByText('Esta vaga choca com a sua agenda')).toBeTruthy();
    expect(within(detalhe).getByText(/\("Inventário", 17:00 às 22:00\)\. Este serviço é das 06:00 às 18:00\./)).toBeTruthy();
    expect(within(detalhe).getByText('Candidatura indisponível: o horário choca com um contrato seu.')).toBeTruthy();
    expect(within(detalhe).queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
  });

  it('em análise: vê as vagas com o aviso, sem botão de candidatura', async () => {
    estado.vagas.meuPerfilMotorista.mockResolvedValue(perfil({ verificacao: { status: 'pendente', motivo: null }, cnh: { categoria: 'E', validade: daquiA(900), ear: true, conferida: false } }));
    abrir('/vagas/motorista');
    expect(await screen.findByText(/a candidatura libera depois da aprovação/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
  });

  it('selecionado: vê o endereço, confirma e pode desistir com confirmação', async () => {
    estado.vagas.minhasCandidaturas.mockResolvedValue([candidatura({ status: 'selecionada' })]);
    estado.vagas.lerLocalDaVaga.mockResolvedValue({ endereco: 'Rua do CD, 100', contato: 'Portaria' });
    estado.vagas.responderCandidatura.mockResolvedValue(undefined);
    abrir('/vagas/motorista');
    const item = await screen.findByRole('listitem', { name: 'Candidatura Motorista de carreta SP-PR' });
    expect(await within(item).findByText('Rua do CD, 100')).toBeTruthy();
    // CONT-1: confirmar é assinar o contrato digital, em "Meu contrato".
    expect(within(item).queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(within(item).getByRole('link', { name: 'Ler e assinar o contrato' }).getAttribute('href')).toBe('/vagas/motorista/contrato/vaga_1');

    const item2 = await screen.findByRole('listitem', { name: 'Candidatura Motorista de carreta SP-PR' });
    fireEvent.click(within(item2).getByRole('button', { name: 'Desistir' }));
    fireEvent.click(within(item2).getByRole('button', { name: 'Confirmar desistência' }));
    await waitFor(() => expect(estado.vagas.responderCandidatura).toHaveBeenCalledWith('vaga_1', 'desistir'));
    // Já candidatado: na aba de vagas, o cartão mostra a candidatura.
    fireEvent.click(screen.getByRole('tab', { name: /^Vagas/ }));
    expect(within(screen.getByRole('listitem', { name: 'Motorista de carreta SP-PR' })).getByText('Você se candidatou')).toBeTruthy();
  });
});

describe('vagas da empresa', () => {
  it('publica: valida, mostra a CNH exigida e envia só os campos do formulário', async () => {
    estado.vagas.publicarVaga.mockResolvedValue({ vagaId: 'v_n', cnhExigida: 'C' });
    abrir('/empresa/org_a/vagas');
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar vaga de motorista' }));
    const form = screen.getByRole('form', { name: 'Publicar vaga de motorista' });
    fireEvent.click(within(form).getByRole('button', { name: 'Publicar vaga' }));
    expect(await screen.findByText('Dê um título à vaga.')).toBeTruthy();
    expect(estado.vagas.publicarVaga).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Motorista de truck' } });
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'truck' } });
    fireEvent.change(screen.getByLabelText(/PBT do veículo/), { target: { value: '16000' } });
    expect(screen.getByText(/CNH exigida: C/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Guarulhos' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'SP' } });
    fireEvent.change(screen.getByLabelText('Endereço de apresentação'), { target: { value: 'Rua A, 1' } });
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: daquiA(3) } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: daquiA(4) } });
    fireEvent.click(within(form).getByRole('button', { name: 'Publicar vaga' }));

    await waitFor(() => expect(estado.vagas.publicarVaga).toHaveBeenCalledTimes(1));
    const [orgId, enviada] = estado.vagas.publicarVaga.mock.calls[0];
    expect(orgId).toBe('org_a');
    expect(enviada).toMatchObject({ titulo: 'Motorista de truck', veiculo: { categoria: 'truck', composicao: 'rigido', pbtKg: 16000 }, endereco: 'Rua A, 1', quantidade: 1, exigeEar: true });
    expect(enviada).not.toHaveProperty('cnhExigida');
    expect(enviada).not.toHaveProperty('status');
    expect(await screen.findByText(/Vaga publicada \(CNH C\)/)).toBeTruthy();
  });

  it('candidatos: só o resumo; selecionar e não selecionar; cancelar com confirmação', async () => {
    estado.vagas.listarVagasDaEmpresa.mockResolvedValue([vaga({ candidatos: 2 })]);
    estado.vagas.listarCandidaturasDaVaga.mockResolvedValue([candidatura(), candidatura({ id: 'vaga_1_u2', profissionalUid: 'u2', perfil: { ...candidatura().perfil, nome: 'Caio' } })]);
    estado.vagas.decidirCandidatura.mockResolvedValue(undefined);
    estado.vagas.cancelarVaga.mockResolvedValue(undefined);
    abrir('/empresa/org_a/vagas');
    const cartao = await screen.findByRole('listitem', { name: 'Motorista de carreta SP-PR' });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Ver candidatos' }));
    const bia = await within(cartao).findByRole('listitem', { name: 'Candidato Bia' });
    expect(within(bia).getByText(/CNH E com EAR · 6 ano/)).toBeTruthy();
    expect(cartao.textContent).not.toMatch(/verificacoes\/|cpf/i);
    fireEvent.click(within(bia).getByRole('button', { name: 'Selecionar' }));
    await waitFor(() => expect(estado.vagas.decidirCandidatura).toHaveBeenCalledWith('vaga_1', 'u_mot', 'selecionar'));
    const caio = await screen.findByRole('listitem', { name: 'Candidato Caio' });
    fireEvent.click(within(caio).getByRole('button', { name: 'Não selecionar' }));
    await waitFor(() => expect(estado.vagas.decidirCandidatura).toHaveBeenCalledWith('vaga_1', 'u2', 'recusar'));

    const cartao2 = screen.getByRole('listitem', { name: 'Motorista de carreta SP-PR' });
    fireEvent.click(within(cartao2).getByRole('button', { name: 'Cancelar vaga' }));
    expect(estado.vagas.cancelarVaga).not.toHaveBeenCalled();
    fireEvent.click(within(cartao2).getByRole('button', { name: 'Confirmar cancelamento' }));
    await waitFor(() => expect(estado.vagas.cancelarVaga).toHaveBeenCalledWith('vaga_1'));
  });

  it('financeiro só consulta; empresa sem a opção vê como ativar', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ meuPapel: 'financeiro' }));
    estado.vagas.listarVagasDaEmpresa.mockResolvedValue([vaga()]);
    abrir('/empresa/org_a/vagas');
    expect(await screen.findByText(/permite só consultar/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publicar vaga de motorista' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancelar vaga' })).toBeNull();
    cleanup();
    estado.vagas.listarVagasDaEmpresa.mockClear();

    estado.empresa.lerOrganizacao.mockResolvedValue(org({ capacidades: { ...CAP, contrataMotorista: false } }));
    abrir('/empresa/org_a/vagas');
    expect((await screen.findByRole('link', { name: 'Ativar nos dados da empresa' })).getAttribute('href')).toBe('/empresa/org_a/dados');
    expect(estado.vagas.listarVagasDaEmpresa).not.toHaveBeenCalled();
  });
});
