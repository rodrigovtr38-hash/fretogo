// @vitest-environment jsdom
// =========================================================
// Fase E3 (T9): vagas de ajudante e "Publicar oportunidade".
// - Cópia do app (src/lib/vagasAjudante.ts) × servidor
//   (functions/lib/vagas-ajudante.js): listas, dias de trabalho, remuneração,
//   elegibilidade e validação do formulário.
// - Telas reais pelas rotas reais (AppRoutes), com conta e serviços simulados.
//   O servidor de verdade é testado em tests/integracao/vagas-ajudante.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import { opcoesDePublicacao, type DadosOrganizacao } from '../../src/lib/empresa';
import * as app from '../../src/lib/vagasAjudante';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/vagas-ajudante.js'));

const estado = vi.hoisted(() => ({
  conta: null as any,
  empresa: { lerOrganizacao: vi.fn() } as Record<string, any>,
  cadastro: { localizarCidade: vi.fn() } as Record<string, any>,
  ajudantes: {
    meuPerfilAjudante: vi.fn(),
    feedVagasAjudante: vi.fn(),
    minhasCandidaturasAjudante: vi.fn(),
    lerLocalDaVagaAjudante: vi.fn(),
    candidatar: vi.fn(),
    responderCandidatura: vi.fn(),
    listarVagasAjudanteDaEmpresa: vi.fn(),
    publicarVaga: vi.fn(),
    cancelarVaga: vi.fn(),
    listarCandidaturasDaVaga: vi.fn(),
    decidirCandidatura: vi.fn(),
  },
  // FEED-2: só a reputação; as outras operações de contrato ficam como no padrão.
  reputacao: { reputacaoDasEmpresas: vi.fn(), reputacaoDosCandidatos: vi.fn(), listarMeusContratos: vi.fn() },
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
  const { AjudantesContexto } = await import('../../src/context/ajudantesContexto');
  const { ContratosContexto } = await import('../../src/context/contratosContexto');
  const React = await import('react');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <EmpresaContexto.Provider value={estado.empresa as any}>
            <CadastroContexto.Provider value={estado.cadastro as any}>
              <ContratosContexto.Provider value={{ ...React.useContext(ContratosContexto), ...estado.reputacao } as any}>
              <AjudantesContexto.Provider value={estado.ajudantes}>
                <Outlet />
              </AjudantesContexto.Provider>
              </ContratosContexto.Provider>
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
const TODOS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'] as const;

const conta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_aj', email: 'aj@exemplo.test', nomeExibicao: 'Caio',
  usuario: { nome: 'Caio', telefone: '11988887777', prestador: { habilitada: true, status: 'aprovado' } }, ...extra,
} as ResumoConta);

const perfil = (extra: Partial<app.PerfilAjudante> = {}): app.PerfilAjudante => ({
  funcoes: ['carga_descarga', 'conferente'],
  regiao: { cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06 },
  raioKm: 25,
  disponibilidade: Object.fromEntries(TODOS.map(d => [d, [{ inicio: '06:00', fim: '18:00' }]])),
  verificacao: { status: 'aprovada' },
  ...extra,
});

const vaga = (extra: Partial<app.VagaAjudante> = {}): app.VagaAjudante => ({
  id: 'vaga_1', organizacaoId: 'org_a', organizacaoNome: 'Logística A', titulo: 'Descarga no CD', descricao: 'Caixas de 20 kg.',
  funcoes: ['carga_descarga'], quantidade: 3, selecionados: 1, candidatos: 2, cidade: 'Campinas', uf: 'SP',
  localAproximado: { lat: -22.91, lng: -47.06 }, inicio: daquiA(3), fim: daquiA(9), diasDaSemana: [...TODOS], dias: 7,
  turno: { inicio: '07:00', fim: '16:00' }, alimentacao: 'fornecida', transporte: 'vale_transporte', epis: ['bota'], episFornecidos: true,
  requisitos: null, segmento: 'logistica', esforco: 'moderado',
  remuneracao: { forma: 'diaria', valorDiaria: 150, porProfissional: 1050, totalEstimado: 3150, cobranca: 'nenhuma' },
  status: 'aberta', ...extra,
});

const candidatura = (extra: Partial<app.CandidaturaAjudante> = {}): app.CandidaturaAjudante => ({
  id: 'vaga_1_u_aj', vagaId: 'vaga_1', organizacaoId: 'org_a', profissionalUid: 'u_aj', status: 'enviada',
  perfil: { nome: 'Caio', funcoes: ['carga_descarga'], cidade: 'Campinas', uf: 'SP', distanciaKm: 1, transporte: 'publico', alimentacao: null, porEmpresa: false },
  vaga: { titulo: 'Descarga no CD', organizacaoNome: 'Logística A', cidade: 'Campinas', uf: 'SP', inicio: daquiA(3), fim: daquiA(9), turno: { inicio: '07:00', fim: '16:00' }, diasDaSemana: [...TODOS], valorDiaria: 150 },
  contrato: { presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null },
  ...extra,
});

const CAP = { contrataFrete: true, contrataMotorista: true, contrataAjudante: true, prestaFrete: false, prestaServico: false };
const org = (extra: Partial<DadosOrganizacao> = {}): DadosOrganizacao => ({
  id: 'org_a', razaoSocial: 'Logística A Ltda', nomeFantasia: 'Logística A', tipoDocumento: 'CNPJ', documento: '11222333000181',
  telefone: null, email: null, endereco: null, papeis: { contratante: true, prestadora: false }, modulos: { fretes: true, servicos: true },
  capacidades: CAP, verificacao: { status: 'aprovada', motivo: null }, meuPapel: 'dono', meuStatus: 'ativo', ...extra,
} as DadosOrganizacao);

beforeEach(() => {
  estado.conta = conta();
  for (const grupo of [estado.empresa, estado.cadastro, estado.ajudantes]) for (const fn of Object.values(grupo)) (fn as any).mockReset();
  estado.empresa.lerOrganizacao.mockResolvedValue(org());
  estado.cadastro.localizarCidade.mockResolvedValue({ lat: -22.9071, lng: -47.0632 });
  estado.ajudantes.meuPerfilAjudante.mockResolvedValue(perfil());
  estado.ajudantes.feedVagasAjudante.mockResolvedValue([vaga()]);
  estado.ajudantes.minhasCandidaturasAjudante.mockResolvedValue([]);
  estado.ajudantes.lerLocalDaVagaAjudante.mockResolvedValue(null);
  estado.ajudantes.listarVagasAjudanteDaEmpresa.mockResolvedValue([]);
  estado.ajudantes.listarCandidaturasDaVaga.mockResolvedValue([]);
  estado.reputacao.reputacaoDasEmpresas.mockReset().mockResolvedValue({});
  estado.reputacao.reputacaoDosCandidatos.mockReset().mockResolvedValue({});
  estado.reputacao.listarMeusContratos.mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

// ---------------------------------------------------------
// Cópia servidor × app
// ---------------------------------------------------------
describe('servidor × app', () => {
  it('mesmas listas e limites', () => {
    expect([...app.ALIMENTACAO_VAGA]).toEqual([...servidor.ALIMENTACAO_VAGA]);
    expect([...app.TRANSPORTE_VAGA]).toEqual([...servidor.TRANSPORTE_VAGA]);
    expect([...app.EPIS]).toEqual([...servidor.EPIS]);
    expect([...app.SEGMENTOS]).toEqual([...servidor.SEGMENTOS]);
    expect([...app.ESFORCOS]).toEqual([...servidor.ESFORCOS]);
    for (const x of app.SEGMENTOS) expect(app.NOME_SEGMENTO[x]).toBeTruthy();
    for (const x of app.ESFORCOS) expect(app.NOME_ESFORCO[x] && app.DESCRICAO_ESFORCO[x]).toBeTruthy();
    expect([app.LIMITE_QUANTIDADE, app.DIARIA_MINIMA, app.DIARIA_MAXIMA]).toEqual([servidor.LIMITE_QUANTIDADE, servidor.DIARIA_MINIMA, servidor.DIARIA_MAXIMA]);
    for (const e of app.EPIS) expect(app.NOME_EPI[e]).toBeTruthy();
  });

  it('dias de trabalho, remuneração e distância iguais', () => {
    const casos: Array<[string, string, string[]]> = [
      ['2027-03-01', '2027-03-31', ['seg', 'qua', 'sex']],
      ['2027-03-06', '2027-03-07', ['sab', 'dom']],
      ['2027-03-01', '2027-03-01', ['ter']],
      ['2027-01-01', '2027-12-31', [...TODOS]],
    ];
    for (const [i, f, d] of casos) expect(app.diasDeTrabalho(i, f, d)).toEqual(servidor.diasDeTrabalho(i, f, d));
    for (const [diaria, dias, q] of [[150, 7, 3], [99.99, 13, 7], [30, 1, 1], [3000, 366, 50]]) {
      expect(app.remuneracaoDaVaga(diaria, dias, q)).toEqual(servidor.remuneracaoDaVaga(diaria, dias, q));
    }
    expect(app.remuneracaoDaVaga(150, 7, 3)).toEqual({ forma: 'diaria', valorDiaria: 150, porProfissional: 1050, totalEstimado: 3150, cobranca: 'nenhuma' });
    const a = { lat: -22.9, lng: -47.06 };
    for (const b of [{ lat: -23.55, lng: -46.63 }, { lat: -22.91, lng: -47.06 }, { lat: -3.1, lng: -60.0 }]) expect(app.distanciaKm(a, b)).toBe(servidor.distanciaKm(a, b));
  });

  it('elegibilidade: a mesma resposta em todas as combinações', () => {
    const perfis: Array<app.PerfilAjudante | null> = [
      null,
      perfil(),
      perfil({ verificacao: { status: 'pendente' } }),
      perfil({ verificacao: { status: 'recusada' } }),
      perfil({ verificacao: { status: 'suspensa' } }),
      perfil({ funcoes: ['empilhadeira'] }),
      perfil({ regiao: { cidade: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63 } }),
      perfil({ regiao: { cidade: 'X', uf: 'SP', lat: null, lng: null } }),
      perfil({ raioKm: 200, regiao: { cidade: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63 } }),
      perfil({ disponibilidade: { seg: [{ inicio: '08:00', fim: '17:00' }] } }),
      perfil({ disponibilidade: Object.fromEntries(TODOS.map(d => [d, [{ inicio: '05:00', fim: '09:00' }, { inicio: '07:00', fim: '16:00' }]])) }),
    ];
    const vagas = [
      vaga(),
      vaga({ funcoes: ['conferente', 'separador'] }),
      vaga({ diasDaSemana: ['seg'], turno: { inicio: '08:00', fim: '17:00' } }),
      vaga({ localAproximado: null }),
    ];
    let aptos = 0;
    for (const p of perfis) for (const v of vagas) {
      const r = app.motivoDeInelegibilidadeAjudante(p, v);
      expect(r, JSON.stringify([p, v.funcoes, v.diasDaSemana])).toBe(servidor.motivoDeInelegibilidadeAjudante(p, v));
      if (r === null) aptos += 1;
    }
    expect(aptos).toBeGreaterThan(3); // a matriz cobre casos aptos e inaptos
  });

  it('o formulário preenchido passa pelo servidor e chega com os mesmos dias e valores; sem campos de taxa', () => {
    const f: app.FormularioVagaAjudante = {
      ...app.VAGA_AJUDANTE_VAZIA, titulo: 'Descarga', descricao: 'Caixas', funcoes: ['conferente', 'carga_descarga'], quantidade: '3',
      cidade: 'Campinas', uf: 'SP', lat: -22.9071, lng: -47.0632, endereco: 'Rua A, 1', inicio: daquiA(3), fim: daquiA(9),
      diasDaSemana: [...TODOS], alimentacao: 'fornecida', transporte: 'nao_fornecido', epis: ['luva', 'bota'], valorDiaria: '150,50',
      segmento: 'industria', esforco: 'intenso',
    };
    expect(app.problemasDaVagaAjudante({ ...f, segmento: '', esforco: '' })).toEqual({
      segmento: 'Escolha o segmento da operação.', esforco: 'Diga qual é o esforço físico.',
    });
    expect(app.problemasDaVagaAjudante(f)).toEqual({});
    const enviada = app.vagaAjudanteDoFormulario(f);
    expect(enviada).toMatchObject({ funcoes: ['carga_descarga', 'conferente'], epis: ['bota', 'luva'], valorDiaria: 150.5, episFornecidos: true, segmento: 'industria', esforco: 'intenso' });
    expect(Object.keys(enviada).some(k => /taxa|comiss|total|status/i.test(k))).toBe(false);
    const validada = servidor.validarVagaAjudante(enviada);
    const previa = app.previaDaVaga(f)!;
    expect(validada.dias).toBe(previa.dias);
    expect(validada.remuneracao).toEqual(previa.remuneracao);
    expect(validada.privado).toMatchObject({ endereco: 'Rua A, 1', local: { lat: -22.9071, lng: -47.0632 } });
    expect(validada.localAproximado).toEqual({ lat: -22.91, lng: -47.06 });
  });

  it('o app aponta os mesmos problemas que o servidor recusaria', () => {
    const base: app.FormularioVagaAjudante = {
      ...app.VAGA_AJUDANTE_VAZIA, titulo: 'D', descricao: 'C', funcoes: ['carga_descarga'], cidade: 'Campinas', uf: 'SP', lat: -22.9, lng: -47.06,
      endereco: 'Rua', inicio: daquiA(3), fim: daquiA(4), alimentacao: 'fornecida', transporte: 'fornecido', valorDiaria: '120',
    };
    const casos: Array<[Partial<app.FormularioVagaAjudante>, keyof app.FormularioVagaAjudante]> = [
      [{ funcoes: [] }, 'funcoes'],
      [{ quantidade: '51' }, 'quantidade'],
      [{ lat: null, lng: null }, 'lat'],
      [{ inicio: daquiA(-1) }, 'inicio'],
      [{ fim: daquiA(1) }, 'fim'],
      [{ diasDaSemana: [] }, 'diasDaSemana'],
      [{ turnoInicio: '18:00', turnoFim: '06:00' }, 'turnoInicio'],
      [{ alimentacao: '' }, 'alimentacao'],
      [{ valorDiaria: '10' }, 'valorDiaria'],
    ];
    for (const [extra, campo] of casos) {
      const f = { ...base, ...extra };
      expect(app.problemasDaVagaAjudante(f)[campo], campo).toBeTruthy();
      expect(() => servidor.validarVagaAjudante(app.vagaAjudanteDoFormulario(f)), campo).toThrow();
    }
  });
});

// ---------------------------------------------------------
// Publicar oportunidade
// ---------------------------------------------------------
describe('publicar oportunidade', () => {
  it('as três modalidades, cada uma com o seu destino; sem a opção ou sem papel, o motivo e nenhum link', () => {
    expect(opcoesDePublicacao(org()).map(o => [o.id, o.destino])).toEqual([
      ['frete', '/cliente?org=org_a'],
      ['motorista', '/empresa/org_a/vagas'],
      ['ajudantes', '/empresa/org_a/ajudantes'],
    ]);
    const so = opcoesDePublicacao(org({ capacidades: { ...CAP, contrataMotorista: false } }));
    expect(so[1]).toMatchObject({ destino: null, podeAtivar: true, motivo: expect.stringMatching(/Motorista para o meu veículo/) });
    const financeiro = opcoesDePublicacao(org({ meuPapel: 'financeiro' }));
    expect(financeiro.every(o => o.destino === null && /não permite publicar/.test(o.motivo || ''))).toBe(true);
    const operador = opcoesDePublicacao(org({ meuPapel: 'operador', capacidades: { ...CAP, contrataAjudante: false } }));
    expect(operador[2]).toMatchObject({ destino: null, podeAtivar: false });
  });

  it('tela: três cartões; "Continuar" leva ao formulário de cada uma', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ capacidades: { ...CAP, contrataMotorista: false } }));
    abrir('/empresa/org_a/publicar');
    await screen.findByRole('heading', { level: 1, name: 'Publicar oportunidade' });
    const frete = screen.getByRole('listitem', { name: 'Publicar frete' });
    expect(within(frete).getByRole('link', { name: 'Continuar' }).getAttribute('href')).toBe('/cliente?org=org_a');
    const motorista = screen.getByRole('listitem', { name: 'Contratar motorista sem veículo' });
    expect(within(motorista).queryByRole('link', { name: 'Continuar' })).toBeNull();
    expect(within(motorista).getByRole('link', { name: 'Ativar nos dados da empresa' }).getAttribute('href')).toBe('/empresa/org_a/dados');
    const ajudantes = screen.getByRole('listitem', { name: 'Solicitar ajudantes' });
    fireEvent.click(within(ajudantes).getByRole('link', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Solicitar ajudantes' })).toBeTruthy();
  });
});

// ---------------------------------------------------------
// Feed do ajudante
// ---------------------------------------------------------
describe('feed de serviços para ajudante', () => {
  it('sem cadastro: leva ao perfil de prestador e não consulta o feed', async () => {
    estado.ajudantes.meuPerfilAjudante.mockResolvedValue(null);
    abrir('/vagas/ajudante');
    expect((await screen.findByRole('link', { name: 'Fazer meu cadastro' })).getAttribute('href')).toBe('/perfil/prestador');
    expect(estado.ajudantes.feedVagasAjudante).not.toHaveBeenCalled();
  });

  it('apto: o cartão resume diária, distância e vagas; o detalhe mostra tudo e "Tenho interesse" envia; inapto vê o motivo', async () => {
    estado.ajudantes.feedVagasAjudante.mockResolvedValue([vaga(), vaga({ id: 'vaga_2', titulo: 'Operar empilhadeira', funcoes: ['empilhadeira'] })]);
    estado.ajudantes.candidatar.mockResolvedValue(undefined);
    abrir('/vagas/ajudante');
    const cartao = await screen.findByRole('listitem', { name: 'Descarga no CD' });
    // Cartão (etapa UX-3): resumo, sem botão de candidatura.
    expect(within(cartao).getByText(/R\$\s?150,00/)).toBeTruthy();
    expect(within(cartao).getByText('por dia')).toBeTruthy();
    expect(within(cartao).getByText('a 1 km de você')).toBeTruthy();
    expect(within(cartao).getByText('2 de 3 vagas')).toBeTruthy();
    expect(within(cartao).getByText('Logística e armazém')).toBeTruthy();
    expect(within(cartao).getByText('Esforço moderado')).toBeTruthy();
    expect(within(cartao).getByText('Você pode se candidatar')).toBeTruthy();
    expect(within(cartao).queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
    const inapto = screen.getByRole('listitem', { name: 'Operar empilhadeira' });
    expect(within(inapto).getByText('Não disponível para você')).toBeTruthy();

    // Detalhe do inapto: o motivo no lugar do botão.
    fireEvent.click(within(inapto).getByRole('button'));
    let detalhe = await screen.findByRole('dialog', { name: 'Operar empilhadeira' });
    expect(within(detalhe).getByText(/Esta vaga pede: Operador de empilhadeira/)).toBeTruthy();
    expect(within(detalhe).queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
    fireEvent.click(within(detalhe).getByRole('button', { name: /Voltar aos serviços/ }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Detalhe do apto: quanto recebe, EPIs, local aproximado e o botão.
    fireEvent.click(within(cartao).getByRole('button'));
    detalhe = await screen.findByRole('dialog', { name: 'Descarga no CD' });
    expect(within(detalhe).getByText(/R\$\s?1\.050,00/)).toBeTruthy();
    expect(within(detalhe).getByText(/Bota de segurança \(a empresa fornece\)/)).toBeTruthy();
    expect(within(detalhe).getByText(/Esforço moderado\. Volumes de até cerca de 20 kg/)).toBeTruthy();
    expect(within(detalhe).getByText(/O endereço exato aparece depois que a empresa escolher você/)).toBeTruthy();
    fireEvent.click(within(detalhe).getByRole('button', { name: 'Tenho interesse' }));
    await waitFor(() => expect(estado.ajudantes.candidatar).toHaveBeenCalledWith('vaga_1'));
    expect(await screen.findByText(/Candidatura enviada para "Descarga no CD"/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('CONT-3: vaga que choca com contrato confirmado continua no feed com o aviso; outras datas seguem livres; o detalhe explica e não deixa candidatar', async () => {
    estado.ajudantes.feedVagasAjudante.mockResolvedValue([vaga(), vaga({ id: 'vaga_2', titulo: 'Inventário noturno', inicio: daquiA(10), fim: daquiA(12), dias: 3 })]);
    estado.reputacao.listarMeusContratos.mockResolvedValue([{
      vagaId: 'outra', tipo: 'motorista', profissionalUid: 'u', profissionalNome: 'Eu', organizacaoId: 'org_x', organizacaoNome: 'Outra',
      titulo: 'Rota da manhã', cidade: 'Campinas', uf: 'SP', inicio: daquiA(4), fim: daquiA(4), status: 'confirmada', canceladoPor: null,
      contrato: null, termos: { inicio: daquiA(4), fim: daquiA(4), diasDaSemana: null, horario: { inicio: '06:00', fim: '10:00' }, dias: 1 },
    }]);
    abrir('/vagas/ajudante');
    const cartao = await screen.findByRole('listitem', { name: 'Descarga no CD' });
    expect(await within(cartao).findByText('Choca com um contrato seu')).toBeTruthy();
    const livre = screen.getByRole('listitem', { name: 'Inventário noturno' });
    expect(within(livre).getByText('Você pode se candidatar')).toBeTruthy();
    fireEvent.click(within(cartao).getByRole('button'));
    const aviso = await screen.findByRole('region', { name: 'Conflito de agenda' });
    const dia = daquiA(4);
    expect(within(aviso).getByText(`Você já tem um contrato confirmado em ${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)} nesse horário ("Rota da manhã", 06:00 às 10:00). Este serviço é das 07:00 às 16:00.`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
  });

  it('CONT-3: com 10 contratos em andamento, aviso do limite; falha ao ler a agenda não quebra o feed', async () => {
    estado.reputacao.listarMeusContratos.mockResolvedValue(Array.from({ length: 10 }, (_, i) => ({
      vagaId: `c${i}`, tipo: 'ajudante', profissionalUid: 'u', profissionalNome: 'Eu', organizacaoId: 'o', organizacaoNome: 'O', titulo: `C${i}`, cidade: 'X', uf: 'SP',
      inicio: '2030-01-01', fim: '2030-01-01', status: 'confirmada', canceladoPor: null, contrato: null,
      termos: { inicio: '2030-01-01', fim: '2030-01-01', diasDaSemana: null, horario: { inicio: '07:00', fim: '08:00' }, dias: 1 },
    })));
    abrir('/vagas/ajudante');
    expect(await screen.findByText(/Você tem 10 contratos em andamento, o limite do FRETOGO/)).toBeTruthy();
    cleanup();
    estado.reputacao.listarMeusContratos.mockRejectedValue(new Error('falhou'));
    abrir('/vagas/ajudante');
    const cartao = await screen.findByRole('listitem', { name: 'Descarga no CD' });
    expect(within(cartao).getByText('Você pode se candidatar')).toBeTruthy();
  });

  it('Esc fecha o detalhe', async () => {
    abrir('/vagas/ajudante');
    fireEvent.click(within(await screen.findByRole('listitem', { name: 'Descarga no CD' })).getByRole('button'));
    await screen.findByRole('dialog', { name: 'Descarga no CD' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mais filtros (FEED-1): turno, duração, segmento e esforço; vaga antiga sem segmento continua aparecendo sem filtro', async () => {
    estado.ajudantes.feedVagasAjudante.mockResolvedValue([
      vaga(),
      vaga({ id: 'vaga_n', titulo: 'Inventário noturno', turno: { inicio: '19:00', fim: '23:00' }, dias: 1, segmento: 'varejo', esforco: 'leve' }),
      vaga({ id: 'vaga_a', titulo: 'Vaga antiga', segmento: null, esforco: null }),
    ]);
    abrir('/vagas/ajudante');
    await screen.findByRole('listitem', { name: 'Vaga antiga' });
    expect(within(screen.getByRole('listitem', { name: 'Vaga antiga' })).queryByText(/Esforço/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Começa à noite' }));
    expect(screen.getByRole('listitem', { name: 'Inventário noturno' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Descarga no CD' })).toBeNull();
    expect(screen.getByText('Mais filtros (1)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Qualquer horário' }));
    fireEvent.click(screen.getByRole('button', { name: '8 a 15 dias' }));
    expect(screen.queryByRole('listitem', { name: 'Inventário noturno' })).toBeNull();
    expect(screen.queryByRole('listitem', { name: 'Descarga no CD' })).toBeNull(); // 7 dias
    fireEvent.click(screen.getByRole('button', { name: '1 a 7 dias' }));
    expect(screen.getByRole('listitem', { name: 'Descarga no CD' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Qualquer duração' }));
    fireEvent.change(screen.getByLabelText('Segmento'), { target: { value: 'varejo' } });
    expect(screen.getAllByRole('listitem').filter(li => li.getAttribute('aria-label')).map(li => li.getAttribute('aria-label'))).toEqual(['Inventário noturno']);
    fireEvent.change(screen.getByLabelText('Segmento'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Esforço físico'), { target: { value: 'moderado' } });
    expect(screen.getByRole('listitem', { name: 'Descarga no CD' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Vaga antiga' })).toBeNull();
  });

  it('FEED-2: nota da empresa no cartão e no detalhe; sem nota, "Sem avaliações ainda"; falha da nota não quebra o feed', async () => {
    estado.ajudantes.feedVagasAjudante.mockResolvedValue([vaga(), vaga({ id: 'vaga_b', titulo: 'Outra empresa', organizacaoId: 'org_b' })]);
    estado.reputacao.reputacaoDasEmpresas.mockResolvedValue({ org_a: { media: 4.6, quantidade: 12 }, org_b: null });
    estado.ajudantes.meuPerfilAjudante.mockResolvedValue(perfil({ preferencias: { turno: 'diurno', duracao: 'curtinho' } }));
    abrir('/vagas/ajudante');
    const cartao = await screen.findByRole('listitem', { name: 'Descarga no CD' });
    expect(await within(cartao).findByText('★ 4,6 empresa')).toBeTruthy();
    expect(within(cartao).getByText('Combina com você')).toBeTruthy();
    expect(estado.reputacao.reputacaoDasEmpresas).toHaveBeenCalledWith(['org_a', 'org_b']);
    expect(within(screen.getByRole('listitem', { name: 'Outra empresa' })).queryByText(/★/)).toBeNull();
    fireEvent.click(within(cartao).getByRole('button'));
    const detalhe = await screen.findByRole('dialog', { name: 'Descarga no CD' });
    expect(within(detalhe).getByText('4,6 de 5 (12 avaliações)')).toBeTruthy();
    fireEvent.click(within(detalhe).getByRole('button', { name: /Voltar aos serviços/ }));
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Outra empresa' })).getByRole('button'));
    expect(within(await screen.findByRole('dialog', { name: 'Outra empresa' })).getByText('Sem avaliações ainda')).toBeTruthy();
    cleanup();

    estado.reputacao.reputacaoDasEmpresas.mockRejectedValue(new Error('fora do ar'));
    abrir('/vagas/ajudante');
    expect(await screen.findByRole('listitem', { name: 'Descarga no CD' })).toBeTruthy();
  });

  it('filtros: por atividade, só os que posso me candidatar e por data', async () => {
    estado.ajudantes.feedVagasAjudante.mockResolvedValue([vaga(), vaga({ id: 'vaga_2', titulo: 'Operar empilhadeira', funcoes: ['empilhadeira'] })]);
    abrir('/vagas/ajudante');
    await screen.findByRole('listitem', { name: 'Descarga no CD' });
    fireEvent.click(screen.getByLabelText('Só os que posso me candidatar'));
    expect(screen.queryByRole('listitem', { name: 'Operar empilhadeira' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Só os que posso me candidatar'));
    fireEvent.change(screen.getByLabelText('Atividade'), { target: { value: 'empilhadeira' } });
    expect(screen.queryByRole('listitem', { name: 'Descarga no CD' })).toBeNull();
    expect(screen.getByRole('listitem', { name: 'Operar empilhadeira' })).toBeTruthy();
    // As vagas de exemplo começam daqui a alguns dias: "Hoje" não mostra nenhuma.
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    expect(screen.getByText('Nenhum serviço aberto com esses filtros agora.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Qualquer data' }));
    expect(screen.getByRole('listitem', { name: 'Operar empilhadeira' })).toBeTruthy();
  });

  it('em análise: vê os serviços com o aviso, sem botão de candidatura', async () => {
    estado.ajudantes.meuPerfilAjudante.mockResolvedValue(perfil({ verificacao: { status: 'pendente' } }));
    abrir('/vagas/ajudante');
    const cartao = await screen.findByRole('listitem', { name: 'Descarga no CD' });
    expect(screen.getByText(/ainda está em análise pela Torre/)).toBeTruthy();
    fireEvent.click(within(cartao).getByRole('button'));
    const detalhe = await screen.findByRole('dialog', { name: 'Descarga no CD' });
    expect(within(detalhe).getByText(/ainda está em análise pela Torre/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tenho interesse' })).toBeNull();
  });

  it('selecionado: abre em "Minhas candidaturas", vê o endereço, confirma e pode desistir com confirmação', async () => {
    estado.ajudantes.minhasCandidaturasAjudante.mockResolvedValue([candidatura({ status: 'selecionada' })]);
    estado.ajudantes.lerLocalDaVagaAjudante.mockResolvedValue({ endereco: 'Rua do CD, 100', contato: 'Portaria' });
    estado.ajudantes.responderCandidatura.mockResolvedValue(undefined);
    abrir('/vagas/ajudante');
    const minha = await screen.findByRole('listitem', { name: 'Candidatura Descarga no CD' });
    expect(screen.getByRole('tab', { name: /Candidaturas/ }).getAttribute('aria-selected')).toBe('true');
    expect(await within(minha).findByText('Rua do CD, 100')).toBeTruthy();
    fireEvent.click(within(minha).getByRole('button', { name: 'Desistir' }));
    expect(estado.ajudantes.responderCandidatura).not.toHaveBeenCalled();
    fireEvent.click(within(minha).getByRole('button', { name: 'Voltar' }));
    // CONT-1: confirmar é assinar o contrato digital, em "Meu contrato".
    expect(within(minha).queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(within(minha).getByRole('link', { name: 'Ler e assinar o contrato' }).getAttribute('href')).toBe('/vagas/ajudante/contrato/vaga_1');
    // Na aba de serviços, a vaga aparece como já candidatada.
    fireEvent.click(screen.getByRole('tab', { name: /Serviços/ }));
    expect(within(screen.getByRole('listitem', { name: 'Descarga no CD' })).getByText('Você se candidatou')).toBeTruthy();
  });
});

// ---------------------------------------------------------
// Empresa
// ---------------------------------------------------------
describe('ajudantes da empresa', () => {
  it('publica: valida, confirma a localização, mostra a remuneração e a simulação da taxa proposta e envia só os campos do formulário', async () => {
    estado.ajudantes.publicarVaga.mockResolvedValue({ vagaId: 'v_n', dias: 7 });
    abrir('/empresa/org_a/ajudantes');
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar serviço para ajudantes' }));
    const form = screen.getByRole('form', { name: 'Publicar serviço para ajudantes' });
    fireEvent.click(within(form).getByRole('button', { name: 'Publicar serviço' }));
    expect(await screen.findByText('Dê um título ao serviço.')).toBeTruthy();
    expect(screen.getByText('Escolha ao menos uma atividade.')).toBeTruthy();
    expect(estado.ajudantes.publicarVaga).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Descarga no CD' } });
    fireEvent.change(screen.getByLabelText('O que a equipe vai fazer'), { target: { value: 'Caixas de 20 kg.' } });
    fireEvent.click(screen.getByLabelText(/Carga e descarga/));
    fireEvent.change(screen.getByLabelText('Quantos ajudantes'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'SP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar localização da cidade' }));
    expect(await screen.findByText(/Localização confirmada/)).toBeTruthy();
    expect(estado.cadastro.localizarCidade).toHaveBeenCalledWith('Campinas', 'SP');
    fireEvent.change(screen.getByLabelText('Endereço de apresentação'), { target: { value: 'Rua do CD, 100' } });
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: daquiA(3) } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: daquiA(9) } });
    for (const d of ['Sáb', 'Dom']) fireEvent.click(screen.getByRole('button', { name: d }));
    fireEvent.change(screen.getByLabelText('Alimentação'), { target: { value: 'fornecida' } });
    fireEvent.change(screen.getByLabelText('Transporte'), { target: { value: 'vale_transporte' } });
    fireEvent.change(screen.getByLabelText('Segmento da operação'), { target: { value: 'logistica' } });
    fireEvent.change(screen.getByLabelText('Esforço físico'), { target: { value: 'moderado' } });
    fireEvent.click(screen.getByLabelText(/Bota de segurança/));
    fireEvent.change(screen.getByLabelText('Diária por ajudante (R$)'), { target: { value: '150' } });
    const resumo = screen.getByLabelText('Resumo da remuneração');
    expect(within(resumo).getByText('7')).toBeTruthy();
    expect(within(resumo).getByText(/1\.050,00/)).toBeTruthy();
    expect(within(resumo).getByText(/3\.150,00/)).toBeTruthy();
    expect(screen.getByText(/A cobrança pelo FRETOGO entra em uma etapa futura/)).toBeTruthy();
    // E5-1: a empresa vê a simulação com a taxa proposta (não cobrada); o envio continua sem taxa.
    const simulacao = screen.getByLabelText('Simulação de valores');
    expect(within(simulacao).getByText('Taxa FRETOGO (15%, proposta)')).toBeTruthy();
    expect(within(simulacao).getByText(/3\.622,50/)).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Publicar serviço' }));

    await waitFor(() => expect(estado.ajudantes.publicarVaga).toHaveBeenCalledTimes(1));
    const [orgId, enviada] = estado.ajudantes.publicarVaga.mock.calls[0];
    expect(orgId).toBe('org_a');
    expect(enviada).toMatchObject({
      titulo: 'Descarga no CD', funcoes: ['carga_descarga'], quantidade: 3, local: { lat: -22.9071, lng: -47.0632 },
      diasDaSemana: [...TODOS], alimentacao: 'fornecida', transporte: 'vale_transporte', epis: ['bota'], episFornecidos: true, valorDiaria: 150,
      segmento: 'logistica', esforco: 'moderado',
    });
    expect(enviada).not.toHaveProperty('status');
    expect(enviada).not.toHaveProperty('remuneracao');
    expect(await screen.findByText(/Serviço publicado \(7 dias de trabalho\)/)).toBeTruthy();
  });

  it('candidatos: só o resumo; selecionar e não selecionar; cancelar com confirmação', async () => {
    estado.ajudantes.listarVagasAjudanteDaEmpresa.mockResolvedValue([vaga()]);
    estado.ajudantes.listarCandidaturasDaVaga.mockResolvedValue([
      candidatura(),
      candidatura({ id: 'vaga_1_u_2', profissionalUid: 'u_2', perfil: { ...candidatura().perfil, nome: 'Duda', porEmpresa: true } }),
    ]);
    estado.ajudantes.decidirCandidatura.mockResolvedValue(undefined);
    estado.ajudantes.cancelarVaga.mockResolvedValue(undefined);
    abrir('/empresa/org_a/ajudantes');
    const cartao = await screen.findByRole('listitem', { name: 'Descarga no CD' });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Ver candidatos' }));
    const caio = await within(cartao).findByRole('listitem', { name: 'Candidato Caio' });
    expect(within(caio).getByText(/Carga e descarga · Campinas\/SP · a 1 km · autônomo/)).toBeTruthy();
    expect(within(cartao).getByText(/por empresa prestadora/)).toBeTruthy();
    fireEvent.click(within(caio).getByRole('button', { name: 'Selecionar' }));
    await waitFor(() => expect(estado.ajudantes.decidirCandidatura).toHaveBeenCalledWith('vaga_1', 'u_aj', 'selecionar'));
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Candidato Duda' })).getByRole('button', { name: 'Não selecionar' }));
    await waitFor(() => expect(estado.ajudantes.decidirCandidatura).toHaveBeenCalledWith('vaga_1', 'u_2', 'recusar'));
    fireEvent.click(within(cartao).getByRole('button', { name: 'Cancelar serviço' }));
    expect(estado.ajudantes.cancelarVaga).not.toHaveBeenCalled();
    fireEvent.click(within(cartao).getByRole('button', { name: 'Confirmar cancelamento' }));
    await waitFor(() => expect(estado.ajudantes.cancelarVaga).toHaveBeenCalledWith('vaga_1'));
  });

  it('financeiro só consulta; empresa sem a opção vê como ativar', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ meuPapel: 'financeiro' }));
    abrir('/empresa/org_a/ajudantes');
    expect(await screen.findByText('Seu papel nesta empresa permite só consultar os serviços.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publicar serviço para ajudantes' })).toBeNull();
    cleanup();
    estado.ajudantes.listarVagasAjudanteDaEmpresa.mockClear();
    estado.empresa.lerOrganizacao.mockResolvedValue(org({ capacidades: { ...CAP, contrataAjudante: false } }));
    abrir('/empresa/org_a/ajudantes');
    expect((await screen.findByRole('link', { name: 'Ativar nos dados da empresa' })).getAttribute('href')).toBe('/empresa/org_a/dados');
    expect(estado.ajudantes.listarVagasAjudanteDaEmpresa).not.toHaveBeenCalled();
  });
});
