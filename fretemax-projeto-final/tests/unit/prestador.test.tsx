// @vitest-environment jsdom
// =========================================================
// Etapa 1.4: perfil do prestador, envio de documentos e fila da Torre.
// - Regras puras (src/lib/prestador.ts) e a cópia das listas do servidor.
// - Telas reais pelas rotas reais (AppRoutes), com conta e serviços simulados
//   nos contextos. A fila da Torre é testada direto, com serviços simulados.
// Nenhum acesso ao Firebase: o servidor de verdade é testado em
// tests/integracao/cadastro.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, opcoesDoInicio, type OrganizacaoResumo, type ResumoConta } from '../../src/lib/conta';
import * as prestador from '../../src/lib/prestador';
import type { DadosOrganizacao } from '../../src/lib/empresa';
import { TorreContexto, type ServicosTorre } from '../../src/context/torreContexto';
import FilaCadastros from '../../src/pages/torre/FilaCadastros';

const require = createRequire(import.meta.url);
const regrasServidor = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

const estado = vi.hoisted(() => ({
  conta: null as any,
  empresa: {
    lerOrganizacao: vi.fn(),
    criarOrganizacao: vi.fn(),
    atualizarOrganizacao: vi.fn(),
    listarMembros: vi.fn(),
    adicionarMembro: vi.fn(),
    alterarMembro: vi.fn(),
    listarFretes: vi.fn(),
  },
  cadastro: {
    lerPerfilPrestador: vi.fn(),
    salvarPerfilPrestador: vi.fn(),
    enviarDocumento: vi.fn(),
    solicitarVerificacao: vi.fn(),
    localizarAparelho: vi.fn(),
    localizarCidade: vi.fn(),
  },
}));

vi.mock('../../src/pages/Home', () => ({ default: () => <div>home</div> }));
vi.mock('../../src/pages/Cliente', () => ({ default: () => <div>cliente</div> }));
vi.mock('../../src/pages/Motorista', () => ({ default: () => <div>motorista</div> }));
vi.mock('../../src/pages/Admin', () => ({ default: () => <div>admin</div> }));
vi.mock('../../src/context/ContaLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  const { ContaContexto } = await import('../../src/context/contaContexto');
  const { EmpresaContexto } = await import('../../src/context/empresaContexto');
  const { CadastroContexto } = await import('../../src/context/cadastroContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada }}>
          <EmpresaContexto.Provider value={estado.empresa}>
            <CadastroContexto.Provider value={estado.cadastro}>
              <Outlet />
            </CadastroContexto.Provider>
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
  const local = useLocation();
  caminhoAtual = `${local.pathname}${local.search}`;
  return null;
}

const abrir = (caminho: string) => render(
  <MemoryRouter initialEntries={[caminho]}>
    <AppRoutes />
    <EspiaoDeRota />
  </MemoryRouter>,
);

const prestadora = (extra: Partial<OrganizacaoResumo> = {}): OrganizacaoResumo => comCapacidades({
  id: 'org_rr', nome: 'RR Operações', papel: 'operador', statusMembro: 'ativo',
  modulos: { fretes: false, servicos: true }, papeis: { contratante: false, prestadora: true }, verificacao: 'aprovada', ...extra,
});

const contaPronta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA,
  estado: 'pronto',
  uid: 'u_prest',
  email: 'prest@exemplo.test',
  nomeExibicao: 'Carla Dias',
  usuario: { nome: 'Carla Dias', telefone: '11988887777', prestador: null },
  organizacoes: [],
  ...extra,
});

const perfilSalvo = (extra: Record<string, unknown> = {}) => ({
  uid: 'u_prest',
  funcoes: ['carga_descarga'],
  regiao: { cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06 },
  raioKm: 25,
  disponibilidade: { seg: [{ inicio: '08:00', fim: '17:00' }] },
  preferencias: { transporte: 'publico', alimentacao: 'indiferente' },
  vinculo: { tipo: 'autonomo' },
  cpf: null,
  verificacao: { status: 'pendente', motivo: null },
  ...extra,
});

const arquivo = (nome: string, tipo: string, tamanho = 10) => new File([new Uint8Array(tamanho)], nome, { type: tipo });

beforeEach(() => {
  estado.conta = contaPronta();
  for (const fn of [...Object.values(estado.empresa), ...Object.values(estado.cadastro)]) fn.mockReset();
  estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(null));
  estado.cadastro.salvarPerfilPrestador.mockResolvedValue(undefined);
  estado.cadastro.enviarDocumento.mockImplementation(async (tipo: string, f: File) => ({ tipo, caminho: `verificacoes/u_prest/${tipo}_1.jpg`, nomeArquivo: f.name }));
  estado.cadastro.solicitarVerificacao.mockResolvedValue(undefined);
  estado.cadastro.localizarCidade.mockResolvedValue({ lat: -22.9, lng: -47.06 });
  estado.cadastro.localizarAparelho.mockResolvedValue({ lat: -23.5, lng: -46.6 });
});

afterEach(() => cleanup());

// ---------------------------------------------------------
// Regras puras
// ---------------------------------------------------------
describe('regras do perfil do prestador', () => {
  it('FEED-2: preferências antigas (sem turno, duração e feriados) seguem válidas; valor estranho é recusado', () => {
    const base = { funcoes: ['carga_descarga'], regiao: { cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06 }, raioKm: 20, disponibilidade: { seg: [{ inicio: '08:00', fim: '17:00' }] } };
    expect(regrasServidor.validarPerfilPrestador({ ...base, preferencias: { transporte: 'publico', alimentacao: 'propria' } }).preferencias)
      .toEqual({ transporte: 'publico', alimentacao: 'propria', turno: 'indiferente', duracao: 'indiferente', feriados: false });
    expect(() => regrasServidor.validarPerfilPrestador({ ...base, preferencias: { transporte: 'publico', alimentacao: 'propria', turno: 'madrugada' } })).toThrow(/turno/);
    expect(() => regrasServidor.validarPerfilPrestador({ ...base, preferencias: { transporte: 'publico', alimentacao: 'propria', taxa: 1 } })).toThrow(/não permitido/);
    expect(prestador.lerPerfilPrestador({ ...base, preferencias: { transporte: 'publico', alimentacao: 'propria' } }).perfil.preferencias)
      .toEqual({ transporte: 'publico', locomocao: ['transporte_publico'], alimentacao: 'propria', turno: 'indiferente', duracao: 'indiferente', feriados: false });
  });

  it('FEED-2: completude do perfil lista o que falta, sem mudar quem pode se candidatar', () => {
    const { perfil, situacao } = prestador.lerPerfilPrestador(perfilSalvo());
    const itens = prestador.completudeDoPerfil(perfil, situacao, { documentoEnviado: false, telefone: true });
    expect(itens.map(i => [i.id, i.feito])).toEqual([
      ['atividades', true], ['regiao', true], ['dias', true], ['preferencias', false], ['telefone', true], ['foto', false], ['emergencia', false], ['documento', false], ['aprovacao', false],
    ]);
    const aprovado = prestador.lerPerfilPrestador(perfilSalvo({ verificacao: { status: 'aprovada' }, preferencias: { transporte: 'publico', alimentacao: 'propria', turno: 'noturno' } }));
    expect(prestador.completudeDoPerfil(aprovado.perfil, aprovado.situacao, { documentoEnviado: false, telefone: true, foto: true, contatoEmergencia: true }).every(i => i.feito)).toBe(true);
  });

  it('as listas do app são iguais às do servidor', () => {
    expect([...prestador.FUNCOES_PRESTADOR]).toEqual([...regrasServidor.FUNCOES_PRESTADOR]);
    expect([...prestador.TRANSPORTE_PRESTADOR]).toEqual([...regrasServidor.TRANSPORTE_PRESTADOR]);
    expect([...prestador.LOCOMOCAO_PRESTADOR]).toEqual([...regrasServidor.LOCOMOCAO_PRESTADOR]);
    expect([...prestador.ALIMENTACAO_PRESTADOR]).toEqual([...regrasServidor.ALIMENTACAO_PRESTADOR]);
    expect([...prestador.TURNO_PREFERIDO]).toEqual([...regrasServidor.TURNO_PREFERIDO]);
    expect([...prestador.DURACAO_PREFERIDA]).toEqual([...regrasServidor.DURACAO_PREFERIDA]);
    expect([...prestador.DIAS_SEMANA]).toEqual([...regrasServidor.DIAS_SEMANA]);
    expect([...prestador.UFS]).toEqual([...regrasServidor.UFS]);
    expect([...prestador.TIPOS_DOCUMENTO_VERIFICACAO]).toEqual([...regrasServidor.TIPOS_DOCUMENTO_VERIFICACAO]);
    expect([...prestador.TIPOS_ARQUIVO_DOCUMENTO]).toEqual(Object.keys(regrasServidor.TIPOS_ARQUIVO_DOCUMENTO));
    expect(prestador.TAMANHO_MAXIMO_DOCUMENTO).toBe(regrasServidor.TAMANHO_MAXIMO_DOCUMENTO);
  });

  it('o perfil montado pela tela passa na validação do servidor', () => {
    const { perfil } = prestador.lerPerfilPrestador(perfilSalvo({ cpf: '52998224725' }));
    expect(prestador.problemasDoPerfil(perfil)).toEqual([]);
    expect(() => regrasServidor.validarPerfilPrestador(prestador.paraEnvio(perfil))).not.toThrow();
    const semCpf = prestador.paraEnvio({ ...perfil, cpf: '' });
    expect(semCpf).not.toHaveProperty('cpf');
    expect(() => regrasServidor.validarPerfilPrestador(semCpf)).not.toThrow();
  });

  it('aponta o que falta em linguagem simples', () => {
    const problemas = prestador.problemasDoPerfil(prestador.PERFIL_VAZIO);
    expect(problemas).toEqual(expect.arrayContaining([
      'Escolha ao menos uma função.', 'Informe a cidade e o estado.', 'Marque ao menos um dia disponível.',
      'Diga como você vai até o local.', 'Diga sua preferência de alimentação.',
    ]));
    const { perfil } = prestador.lerPerfilPrestador(perfilSalvo());
    expect(prestador.problemasDoPerfil({ ...perfil, regiao: { ...perfil.regiao, lat: null } })).toEqual(['Confirme a localização da sua região.']);
    expect(prestador.problemasDoPerfil({ ...perfil, disponibilidade: { seg: [{ inicio: '18:00', fim: '08:00' }] } }))
      .toEqual(['Confira os horários: o início deve ser antes do fim.']);
  });

  it('dados estranhos do banco não quebram a leitura', () => {
    const r = prestador.lerPerfilPrestador({ funcoes: ['hacker', 'conferente'], raioKm: 'x', vinculo: { tipo: 'organizacao' }, verificacao: { status: 'aprovadissima' } });
    expect(r.perfil.funcoes).toEqual(['conferente']);
    expect(r.perfil.raioKm).toBe(20);
    expect(r.perfil.vinculo).toEqual({ tipo: 'autonomo' });
    expect(r.situacao).toEqual({ status: 'pendente', motivo: null, emAnalise: false });
  });

  it('arquivos: só JPG, PNG e PDF; PDF até 4 MB (fotos são reduzidas antes do envio)', () => {
    expect(prestador.problemaDoArquivo({ type: 'image/jpeg', size: 10 * 1024 * 1024 })).toBeNull();
    expect(prestador.problemaDoArquivo({ type: 'application/pdf', size: 5 * 1024 * 1024 })).toMatch(/4 MB/);
    expect(prestador.problemaDoArquivo({ type: 'image/svg+xml', size: 10 })).toMatch(/JPG ou PNG/);
    expect(prestador.problemaDoArquivo({ type: 'image/png', size: 0 })).toMatch(/vazio/);
  });

  it('área inicial: habilitar serviços e abrir o perfil levam a /perfil/prestador', () => {
    const acoes = (c: ResumoConta) => opcoesDoInicio(c).flatMap(g => g.acoes);
    expect(acoes(contaPronta()).find(a => a.id === 'quero_servicos')).toMatchObject({ destino: '/perfil/prestador', situacao: 'disponivel' });
    const habilitado = contaPronta({ usuario: { nome: 'Carla', telefone: null, prestador: { habilitada: true, status: 'pendente' } } });
    expect(acoes(habilitado).find(a => a.id === 'perfil_prestador')).toMatchObject({ destino: '/perfil/prestador' });
    // Fase E3 (T9): o feed de serviços para ajudante já existe.
    expect(acoes(habilitado).find(a => a.id === 'encontrar_servicos')).toMatchObject({ destino: '/vagas/ajudante', situacao: 'disponivel' });
  });
});

// ---------------------------------------------------------
// Tela /perfil/prestador
// ---------------------------------------------------------
describe('perfil do prestador (/perfil/prestador)', () => {
  it('sem login não abre: vai para /entrar', async () => {
    estado.conta = { ...CONTA_ANONIMA };
    abrir('/perfil/prestador');
    await waitFor(() => expect(caminhoAtual).toBe('/entrar?voltar=%2Fperfil%2Fprestador'));
    expect(estado.cadastro.lerPerfilPrestador).not.toHaveBeenCalled();
  });

  it('formulário vazio mostra o que falta e não envia', async () => {
    abrir('/perfil/prestador');
    fireEvent.click(await screen.findByRole('button', { name: 'Criar perfil' }));
    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getByText('Escolha ao menos uma função.')).toBeTruthy();
    expect(estado.cadastro.salvarPerfilPrestador).not.toHaveBeenCalled();
    // Sem perfil ainda não há envio de documentos.
    expect(screen.queryByText('Documentos para análise')).toBeNull();
  });

  it('cria o perfil autônomo com região, distância, dias, transporte e alimentação', async () => {
    abrir('/perfil/prestador');
    fireEvent.click(await screen.findByLabelText('Carga e descarga'));
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'SP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Localizar pela cidade' }));
    expect(await screen.findByText('Localização confirmada.')).toBeTruthy();
    expect(estado.cadastro.localizarCidade).toHaveBeenCalledWith('Campinas', 'SP');
    fireEvent.change(screen.getByLabelText('Distância máxima (km)'), { target: { value: '30' } });
    fireEvent.click(screen.getByLabelText('Sábado'));
    fireEvent.change(screen.getByLabelText('Fim (Sábado)'), { target: { value: '12:00' } });
    // UX-4c: locomoção com várias opções; "Só se a empresa levar" é exclusiva.
    fireEvent.click(screen.getByLabelText('Só se a empresa levar'));
    fireEvent.click(screen.getByLabelText('Moto própria'));
    expect((screen.getByLabelText('Só se a empresa levar') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByLabelText('Ônibus, metrô ou trem'));
    fireEvent.change(screen.getByLabelText('Alimentação'), { target: { value: 'propria' } });
    fireEvent.change(screen.getByLabelText('Turno'), { target: { value: 'diurno' } });
    fireEvent.change(screen.getByLabelText('Duração do serviço'), { target: { value: 'curto' } });
    fireEvent.click(screen.getByLabelText('Aceito trabalhar em feriados'));
    fireEvent.click(screen.getByRole('button', { name: 'Criar perfil' }));

    await waitFor(() => expect(estado.cadastro.salvarPerfilPrestador).toHaveBeenCalledTimes(1));
    const enviado = estado.cadastro.salvarPerfilPrestador.mock.calls[0][0];
    expect(enviado).toEqual({
      funcoes: ['carga_descarga'],
      regiao: { cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06 },
      raioKm: 30,
      disponibilidade: { sab: [{ inicio: '08:00', fim: '12:00' }] },
      preferencias: { transporte: 'proprio', locomocao: ['moto_propria', 'transporte_publico'], alimentacao: 'propria', turno: 'diurno', duracao: 'curto', feriados: true },
      vinculo: { tipo: 'autonomo' },
    });
    expect(regrasServidor.validarPerfilPrestador(enviado).preferencias).toEqual({ transporte: 'proprio', locomocao: ['moto_propria', 'transporte_publico'], alimentacao: 'propria', turno: 'diurno', duracao: 'curto', feriados: true });
    expect(await screen.findByText('Perfil salvo.')).toBeTruthy();
  });

  it('trocar a cidade pede nova confirmação da localização', async () => {
    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo()));
    abrir('/perfil/prestador');
    expect(await screen.findByText('Localização confirmada.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Sumaré' } });
    expect(screen.getByText(/Confirme a localização/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Usar minha localização' }));
    expect(await screen.findByText('Localização confirmada.')).toBeTruthy();
  });

  it('atuar por empresa prestadora: só aparecem empresas prestadoras com vínculo ativo', async () => {
    estado.conta = contaPronta({
      organizacoes: [
        prestadora(),
        prestadora({ id: 'org_contratante', nome: 'Só Contrata', papeis: { contratante: true, prestadora: false } }),
        prestadora({ id: 'org_suspensa', nome: 'Suspensa', statusMembro: 'suspenso' }),
      ],
    });
    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo()));
    abrir('/perfil/prestador');
    const atuacao = await screen.findByLabelText('Atuação');
    const opcoes = within(atuacao).getAllByRole('option').map(o => o.textContent);
    expect(opcoes).toEqual(['Por conta própria (autônomo)', 'Pela empresa RR Operações']);
    fireEvent.change(atuacao, { target: { value: 'org_rr' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil' }));
    await waitFor(() => expect(estado.cadastro.salvarPerfilPrestador).toHaveBeenCalled());
    expect(estado.cadastro.salvarPerfilPrestador.mock.calls[0][0].vinculo).toEqual({ tipo: 'organizacao', organizacaoId: 'org_rr' });
  });

  it('envia documentos (caminho interno, sem URL) e pede a análise; enviar não aprova', async () => {
    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo()));
    abrir('/perfil/prestador');
    expect(await screen.findByText('Falta enviar documentos')).toBeTruthy();
    const pedir = screen.getByRole('button', { name: 'Enviar para análise' });
    expect((pedir as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [arquivo('rg.jpg', 'image/jpeg')] } });
    const lista = await screen.findByRole('list', { name: 'Documentos prontos para análise' });
    expect(within(lista).getByText('rg.jpg')).toBeTruthy();
    expect(estado.cadastro.enviarDocumento).toHaveBeenCalledWith('documento_identidade', expect.any(File));

    fireEvent.click(screen.getByRole('button', { name: 'Enviar para análise' }));
    await waitFor(() => expect(estado.cadastro.solicitarVerificacao).toHaveBeenCalledTimes(1));
    expect(estado.cadastro.solicitarVerificacao).toHaveBeenCalledWith(
      { tipo: 'prestador', id: 'u_prest' },
      [{ tipo: 'documento_identidade', caminho: 'verificacoes/u_prest/documento_identidade_1.jpg' }],
    );
    expect(await screen.findByText(/Documentos enviados para análise/)).toBeTruthy();
    expect(screen.queryByText('Cadastro aprovado')).toBeNull();
  });

  it('arquivo de formato errado não é enviado', async () => {
    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo()));
    abrir('/perfil/prestador');
    fireEvent.change(await screen.findByLabelText('Arquivo'), { target: { files: [arquivo('pagina.html', 'text/html')] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/JPG ou PNG/);
    expect(estado.cadastro.enviarDocumento).not.toHaveBeenCalled();
  });

  it('em análise não oferece novo envio; recusado mostra o motivo e permite reenviar', async () => {
    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo({ verificacao: { status: 'pendente', motivo: null, pedidoEm: { seconds: 1 } } })));
    abrir('/perfil/prestador');
    expect(await screen.findByText('Seus documentos foram enviados. A Torre está analisando.')).toBeTruthy();
    expect(screen.queryByText('Documentos para análise')).toBeNull();
    cleanup();

    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo({ verificacao: { status: 'recusada', motivo: 'Foto do RG ilegível' } })));
    abrir('/perfil/prestador');
    expect(await screen.findByText('Motivo: Foto do RG ilegível')).toBeTruthy();
    expect(screen.getByText('Documentos para análise')).toBeTruthy();
  });

  it('aprovado: sem envio de documentos', async () => {
    estado.cadastro.lerPerfilPrestador.mockResolvedValue(prestador.lerPerfilPrestador(perfilSalvo({ verificacao: { status: 'aprovada', motivo: null } })));
    abrir('/perfil/prestador');
    expect(await screen.findByText('Cadastro aprovado')).toBeTruthy();
    expect(screen.queryByText('Documentos para análise')).toBeNull();
  });
});

// ---------------------------------------------------------
// Documentos da empresa (/empresa/:orgId/dados)
// ---------------------------------------------------------
describe('documentos da empresa', () => {
  const org = (extra: Partial<DadosOrganizacao> = {}): DadosOrganizacao => comCapacidades({
    id: 'org_a', razaoSocial: 'Transportes A Ltda', nomeFantasia: 'Transportes A', tipoDocumento: 'CNPJ', documento: '11222333000181',
    telefone: '1133334444', email: null, endereco: null, papeis: { contratante: true, prestadora: false },
    modulos: { fretes: true, servicos: true }, verificacao: { status: 'pendente', motivo: null, emAnalise: false },
    meuPapel: 'dono', meuStatus: 'ativo', ...extra,
  });

  it('dono envia os documentos da empresa para análise', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org());
    estado.cadastro.enviarDocumento.mockImplementation(async (tipo: string, f: File) => ({ tipo, caminho: `verificacoes/u_prest/${tipo}_9.pdf`, nomeArquivo: f.name }));
    abrir('/empresa/org_a/dados');
    fireEvent.change(await screen.findByLabelText('Arquivo'), { target: { files: [arquivo('cnpj.pdf', 'application/pdf')] } });
    await screen.findByText('cnpj.pdf');
    expect(estado.cadastro.enviarDocumento).toHaveBeenCalledWith('cartao_cnpj', expect.any(File));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar para análise' }));
    await waitFor(() => expect(estado.cadastro.solicitarVerificacao).toHaveBeenCalledWith(
      { tipo: 'organizacao', id: 'org_a' },
      [{ tipo: 'cartao_cnpj', caminho: 'verificacoes/u_prest/cartao_cnpj_9.pdf' }],
    ));
  });

  it('operador não envia; em análise mostra a situação; verificada não pede nada', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ meuPapel: 'operador' }));
    abrir('/empresa/org_a/dados');
    expect(await screen.findByText('Um dono ou gestor pode enviar os documentos da empresa.')).toBeTruthy();
    expect(screen.queryByLabelText('Arquivo')).toBeNull();
    cleanup();

    estado.empresa.lerOrganizacao.mockResolvedValue(org({ verificacao: { status: 'pendente', motivo: null, emAnalise: true } }));
    abrir('/empresa/org_a/dados');
    expect(await screen.findByText('Documentos enviados. A Torre está analisando.')).toBeTruthy();
    cleanup();

    estado.empresa.lerOrganizacao.mockResolvedValue(org({ verificacao: { status: 'aprovada', motivo: null } }));
    abrir('/empresa/org_a/dados');
    expect(await screen.findByText('Verificada')).toBeTruthy();
    expect(screen.queryByLabelText('Arquivo')).toBeNull();
  });
});

// ---------------------------------------------------------
// Torre: aba Frota (FilaCadastros)
// ---------------------------------------------------------
describe('Torre: fila de cadastros (aba Frota)', () => {
  const servicosTorre = () => ({
    listarVerificacoesPendentes: vi.fn().mockResolvedValue([{
      id: 'v1', alvo: { tipo: 'prestador', id: 'u_prest' }, nome: 'Carla Dias',
      detalhes: [{ rotulo: 'Funções', valor: 'Carga e descarga' }], documentos: [{ tipo: 'documento_identidade', indice: 0 }], criadoEm: null,
    }]),
    listarHistorico: vi.fn().mockResolvedValue([{
      chave: 'm_x', tipo: 'motorista', nome: 'João Antigo', decisao: 'recusado', motivo: 'CNH vencida', decididoPor: 'Ana (Torre)', decididoEm: new Date(2026, 11, 1, 10, 30),
    }]),
    decidirMotorista: vi.fn().mockResolvedValue(undefined),
    decidirVerificacao: vi.fn().mockResolvedValue(undefined),
    abrirDocumento: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' })),
  }) satisfies Record<keyof ServicosTorre, unknown>;

  const motoristas = [{
    id: 'mot_1', nome: 'Pedro Motorista', categoria: 'truck', placa: 'ABC1D23', whatsapp: '11999990000', cpf: '52998224725',
    fotoCnh: 'https://firebasestorage.exemplo.test/cnh.jpg', fotoDocumento: 'javascript:alert(1)', fotoSelfie: undefined,
  }];

  const abrirFila = (servicos: ReturnType<typeof servicosTorre>) => render(
    <TorreContexto.Provider value={servicos as unknown as ServicosTorre}>
      <FilaCadastros motoristasPendentes={motoristas} contagemFrota={{ moto: 2, truck: 5 }} />
    </TorreContexto.Provider>,
  );

  it('mostra motoristas pendentes com os documentos legados, a frota e o histórico com autor e data', async () => {
    abrirFila(servicosTorre());
    const cartao = screen.getByRole('article', { name: 'Motorista Pedro Motorista' });
    expect(within(cartao).getByText('Truck')).toBeTruthy();
    expect((within(cartao).getByRole('link', { name: 'Ver CNH' }) as HTMLAnchorElement).href).toBe('https://firebasestorage.exemplo.test/cnh.jpg');
    // Endereço que não é https nunca vira link.
    expect(within(cartao).queryByRole('link', { name: 'Ver Documento do veículo' })).toBeNull();
    expect(within(cartao).getByText('Selfie: não enviado')).toBeTruthy();
    expect(screen.getAllByText('5')).toBeTruthy();
    expect(await screen.findByText(/por Ana \(Torre\)/)).toBeTruthy();
    expect(screen.getByText('Motivo: CNH vencida')).toBeTruthy();
  });

  it('aprovar motorista chama a função da Torre', async () => {
    const s = servicosTorre();
    abrirFila(s);
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar motorista' }));
    await waitFor(() => expect(s.decidirMotorista).toHaveBeenCalledWith('mot_1', 'aprovado', null));
  });

  it('recusar exige motivo', async () => {
    const s = servicosTorre();
    abrirFila(s);
    fireEvent.click(screen.getByRole('button', { name: 'Recusar motorista' }));
    const confirmar = screen.getByRole('button', { name: 'Confirmar recusa' });
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motivo da recusa \(motorista\)/), { target: { value: 'Foto da CNH cortada' } });
    fireEvent.click(confirmar);
    await waitFor(() => expect(s.decidirMotorista).toHaveBeenCalledWith('mot_1', 'rejeitado', 'Foto da CNH cortada'));
  });

  it('pedido de prestador: abre o documento pelo servidor e decide', async () => {
    const s = servicosTorre();
    const janela = { location: { href: '' }, close: vi.fn() };
    const abrirJanela = vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    (URL as any).createObjectURL = vi.fn(() => 'blob:documento');
    (URL as any).revokeObjectURL = vi.fn();
    abrirFila(s);
    const cartao = await screen.findByRole('article', { name: 'Prestador Carla Dias' });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Ver Documento com foto (RG ou CNH)' }));
    await waitFor(() => expect(s.abrirDocumento).toHaveBeenCalledWith('v1', 0));
    await waitFor(() => expect(janela.location.href).toBe('blob:documento'));
    fireEvent.click(within(cartao).getByRole('button', { name: 'Aprovar prestador' }));
    await waitFor(() => expect(s.decidirVerificacao).toHaveBeenCalledWith('v1', 'aprovada', null));
    abrirJanela.mockRestore();
  });

  it('fase E3: veículo da frota entra na mesma fila, com o CRLV e a decisão da Torre', async () => {
    const s = servicosTorre();
    s.listarVerificacoesPendentes.mockResolvedValue([{
      id: 'vv1', alvo: { tipo: 'veiculo', id: 'v1', organizacaoId: 'org_a' }, nome: 'Truck ABC1D23',
      detalhes: [{ rotulo: 'CNH exigida (servidor)', valor: 'C' }], documentos: [{ tipo: 'crlv', indice: 0 }], criadoEm: null,
    }]);
    abrirFila(s);
    const cartao = await screen.findByRole('article', { name: 'Veículo da frota Truck ABC1D23' });
    expect(within(cartao).getByRole('button', { name: 'Ver CRLV do veículo' })).toBeTruthy();
    fireEvent.click(within(cartao).getByRole('button', { name: 'Recusar veículo' }));
    fireEvent.change(within(cartao).getByLabelText(/Motivo da recusa \(veículo\)/), { target: { value: 'CRLV vencido' } });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(s.decidirVerificacao).toHaveBeenCalledWith('vv1', 'recusada', 'CRLV vencido'));
  });

  it('erro do servidor aparece na tela', async () => {
    const s = servicosTorre();
    s.decidirMotorista.mockRejectedValue(Object.assign(new Error('Este cadastro não está aguardando análise.'), { code: 'functions/failed-precondition' }));
    abrirFila(s);
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar motorista' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Este cadastro não está aguardando análise.');
  });
});
