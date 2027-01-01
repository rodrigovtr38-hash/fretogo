// @vitest-environment jsdom
// =========================================================
// Fase E4 (E4-2): histórico dos contratos e exclusão de conta (LGPD).
// - Regras puras do histórico (src/lib/contrato.ts) e da exclusão
//   (functions/lib/exclusao-conta.js).
// - Telas reais pelas rotas reais: histórico do ajudante e do motorista
//   (cada um só a sua modalidade), contratos da empresa (filtro, consulta sem
//   gestão para quem não publica), "Minha conta" (pedido, impedimentos,
//   cancelamento, recusa) e a fila da Torre.
// O servidor de verdade: tests/integracao/exclusao-conta.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import * as lib from '../../src/lib/contrato';
import { cartoesDoPainel, type DadosOrganizacao } from '../../src/lib/empresa';
import { FRASE_CONFIRMACAO } from '../../src/context/privacidadeContexto';

const require = createRequire(import.meta.url);
const exclusao = require(path.resolve(__dirname, '../../functions/lib/exclusao-conta.js'));

const SEM = { presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null };
const item = (extra: Partial<lib.ItemContrato> = {}): lib.ItemContrato => ({
  vagaId: 'v1', tipo: 'ajudante', profissionalUid: 'u_aj', profissionalNome: 'Caio', organizacaoId: 'org_a', organizacaoNome: 'Logística A',
  titulo: 'Descarga no CD', cidade: 'Campinas', uf: 'SP', inicio: '2027-03-08', fim: '2027-03-12', status: 'confirmada', canceladoPor: null, contrato: SEM, termos: null, ...extra,
});

describe('histórico: regras puras', () => {
  it('só candidaturas confirmadas ou concluídas viram contrato', () => {
    const base = { vagaId: 'v1', tipo: 'ajudante', profissionalUid: 'u', organizacaoId: 'o', perfil: { nome: 'Ana' }, vaga: { titulo: 'T', organizacaoNome: 'Org', inicio: '2027-01-01', fim: '2027-01-02' } };
    expect(lib.lerItemContrato({ ...base, status: 'enviada' })).toBeNull();
    expect(lib.lerItemContrato({ ...base, status: 'selecionada' })).toBeNull();
    expect(lib.lerItemContrato({ ...base, status: 'cancelada' })).toBeNull();
    expect(lib.lerItemContrato({ ...base, status: 'confirmada' })).toMatchObject({ status: 'confirmada', profissionalNome: 'Ana', titulo: 'T' });
    // Conta excluída: a empresa vê o contrato, com o nome anônimo.
    expect(lib.lerItemContrato({ ...base, status: 'concluida', perfil: { nome: exclusao.NOME_ANONIMO } })?.profissionalNome).toBe('Conta excluída');
    expect(lib.lerItemContrato({ ...base, tipo: 'motorista', status: 'concluida', perfil: {} })?.profissionalNome).toBe('Motorista');
  });

  it('separa por modalidade e ordena: em andamento pelo início, concluídos do mais recente', () => {
    const itens = [
      item({ vagaId: 'a', inicio: '2027-03-10' }),
      item({ vagaId: 'b', inicio: '2027-03-01' }),
      item({ vagaId: 'm', tipo: 'motorista' }),
      item({ vagaId: 'c', status: 'concluida', fim: '2027-01-01' }),
      item({ vagaId: 'd', status: 'concluida', fim: '2027-02-01' }),
    ];
    const h = lib.separarContratos(itens, 'ajudante');
    expect(h.andamento.map(i => i.vagaId)).toEqual(['b', 'a']);
    expect(h.concluidos.map(i => i.vagaId)).toEqual(['d', 'c']);
    expect(lib.separarContratos(itens, 'motorista').andamento.map(i => i.vagaId)).toEqual(['m']);
    expect(lib.separarContratos(itens).andamento).toHaveLength(3);
  });

  it('situação em uma frase, do ponto de vista de cada lado', () => {
    expect(lib.situacaoDoContrato(item(), 'profissional')).toBe('Confirmado. Nenhum dia registrado ainda.');
    expect(lib.situacaoDoContrato(item({ contrato: { ...SEM, presenca: { dias: 3, completos: 2, ultimoDia: null } } }), 'empresa')).toBe('2 dia(s) completo(s), 1 sem saída.');
    const concluido = item({ status: 'concluida', contrato: { ...SEM, presenca: { dias: 2, completos: 2, ultimoDia: null }, avaliacaoDaEmpresa: { nota: 5, comentario: null } as any } });
    expect(lib.situacaoDoContrato(concluido, 'empresa')).toMatch(/Avaliação enviada/);
    expect(lib.situacaoDoContrato(concluido, 'profissional')).toMatch(/Falta a sua avaliação/);
  });

  it('cancelados: só o que já era contrato confirmado; diz quem encerrou e aparece em seção própria', () => {
    const base = { vagaId: 'v1', tipo: 'ajudante', profissionalUid: 'u', organizacaoId: 'o', perfil: { nome: 'Ana' }, vaga: { titulo: 'T', inicio: '2027-01-01', fim: '2027-01-02' } };
    // Cancelamento antigo (sem estado anterior) ou de candidatura não confirmada: não é contrato.
    expect(lib.lerItemContrato({ ...base, status: 'cancelada', statusAnterior: 'enviada' })).toBeNull();
    expect(lib.lerItemContrato({ ...base, status: 'desistiu', statusAnterior: 'selecionada' })).toBeNull();
    const pelaEmpresa = lib.lerItemContrato({ ...base, status: 'cancelada', statusAnterior: 'confirmada' })!;
    const desistencia = lib.lerItemContrato({ ...base, vagaId: 'v2', status: 'desistiu', statusAnterior: 'confirmada' })!;
    expect(pelaEmpresa).toMatchObject({ status: 'cancelado', canceladoPor: 'empresa' });
    expect(desistencia).toMatchObject({ status: 'cancelado', canceladoPor: 'profissional' });
    expect(lib.situacaoDoContrato(pelaEmpresa, 'profissional')).toBe('A empresa cancelou o serviço antes do início.');
    expect(lib.situacaoDoContrato(desistencia, 'profissional')).toBe('Você desistiu antes do início.');
    expect(lib.situacaoDoContrato(desistencia, 'empresa')).toBe('O profissional desistiu antes do início.');
    expect(lib.seloDoContrato(pelaEmpresa)).toEqual({ texto: 'Cancelado', tom: 'erro' });
    const h = lib.separarContratos([item(), pelaEmpresa, desistencia]);
    expect(h.cancelados).toHaveLength(2);
    expect(lib.secoesDoHistorico(h).map(x => x.id)).toEqual(['andamento', 'concluidos', 'cancelados']);
    expect(lib.secoesDoHistorico(lib.separarContratos([item()])).map(x => x.id)).toEqual(['andamento', 'concluidos']);
  });

  it('painel da empresa: cartão "Contratos" só para quem contrata motorista ou ajudante', () => {
    const org = (capacidades: Record<string, boolean>, papel = 'operador') => ({ id: 'o', meuPapel: papel, meuStatus: 'ativo', capacidades: { contrataFrete: false, contrataMotorista: false, contrataAjudante: false, prestaFrete: false, prestaServico: false, ...capacidades } }) as unknown as DadosOrganizacao;
    const tem = (o: DadosOrganizacao) => cartoesDoPainel(o).find(c => c.id === 'contratos')?.destino;
    expect(tem(org({ contrataAjudante: true }))).toBe('/empresa/o/contratos');
    expect(tem(org({ contrataMotorista: true }, 'financeiro'))).toBe('/empresa/o/contratos');
    expect(tem(org({ contrataFrete: true, prestaFrete: true }))).toBeUndefined();
  });
});

describe('exclusão de conta: regras puras do servidor', () => {
  it('frase de confirmação e impedimentos', () => {
    expect(exclusao.FRASE_CONFIRMACAO).toBe(FRASE_CONFIRMACAO);
    expect(exclusao.confirmacaoValida(' excluir ')).toBe(true);
    expect(exclusao.confirmacaoValida('sim')).toBe(false);
    expect(exclusao.confirmacaoValida(null)).toBe(false);
    expect(exclusao.impedimentosDaExclusao('u', {})).toEqual([]);
    const todos = exclusao.impedimentosDaExclusao('u', {
      fretes: [{ status: 'aceito' }, { status: 'entregue' }, { status: 'em_transporte' }, { status: 'cancelado' }],
      candidaturas: [{ status: 'confirmada' }, { status: 'concluida' }, { status: 'enviada' }],
      organizacoes: [{ id: 'a', donosAtivos: ['u'] }, { id: 'b', donosAtivos: ['u', 'x'] }],
    });
    expect(todos.map((i: any) => [i.codigo, i.quantidade])).toEqual([['frete_em_andamento', 2], ['contrato_em_andamento', 1], ['unico_dono', 1]]);
    for (const s of exclusao.STATUS_FRETE_ENCERRADO) expect(exclusao.freteEmAndamento({ status: s })).toBe(false);
    expect(exclusao.freteEmAndamento({ status: 'aguardando_pagamento' })).toBe(true);
  });

  it('anonimização tira nome, e-mail, telefone, atividades e vínculos', () => {
    const u = exclusao.usuarioAnonimizado('AGORA');
    expect(u).toEqual({ nome: 'Conta excluída', email: null, telefone: null, atividades: {}, organizacoesIds: [], frotasIds: [], preferenciasNotificacao: null, foto: null, temContatoEmergencia: false, excluido: true, excluidoEm: 'AGORA', atualizadoEm: 'AGORA' });
    expect(exclusao.motivoDecisaoRecusada(null, 'executar')).toMatch(/não encontrado/);
    expect(exclusao.motivoDecisaoRecusada({ status: 'concluida' }, 'executar')).toMatch(/já foi decidido/);
    expect(exclusao.motivoDecisaoRecusada({ status: 'pendente' }, 'apagar')).toMatch(/inválida/);
    expect(exclusao.motivoDecisaoRecusada({ status: 'pendente' }, 'recusar')).toBeNull();
    expect(exclusao.textoCurto('  a   b  ', 10)).toBe('a b');
    expect(exclusao.textoCurto('x'.repeat(400), 300)).toHaveLength(300);
    expect(exclusao.textoCurto(42, 10)).toBeNull();
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
const estado = vi.hoisted(() => ({
  conta: null as any,
  contratos: { listarMeusContratos: vi.fn(), listarContratosDaEmpresa: vi.fn(), listarPresencas: vi.fn(), concluir: vi.fn(), avaliar: vi.fn(), lerFotoPresenca: vi.fn() } as Record<string, any>,
  privacidade: { lerMeuPedido: vi.fn(), solicitar: vi.fn(), cancelar: vi.fn(), listarPedidos: vi.fn(), decidir: vi.fn(), lerPreferenciasAvisos: vi.fn(), salvarPreferenciasAvisos: vi.fn() } as Record<string, any>,
  empresa: { lerOrganizacao: vi.fn() } as Record<string, any>,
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
  const { ContratosContexto } = await import('../../src/context/contratosContexto');
  const { PrivacidadeContexto } = await import('../../src/context/privacidadeContexto');
  const { EmpresaContexto } = await import('../../src/context/empresaContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <EmpresaContexto.Provider value={estado.empresa as any}>
            <ContratosContexto.Provider value={estado.contratos as any}>
              <PrivacidadeContexto.Provider value={estado.privacidade as any}>
                <Outlet />
              </PrivacidadeContexto.Provider>
            </ContratosContexto.Provider>
          </EmpresaContexto.Provider>
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes from '../../src/routes/AppRoutes';
import FilaExclusoes from '../../src/pages/torre/FilaExclusoes';
import { PrivacidadeContexto } from '../../src/context/privacidadeContexto';

const abrir = (caminho: string) => render(<MemoryRouter initialEntries={[caminho]}><AppRoutes /></MemoryRouter>);
const CAP = { contrataFrete: true, contrataMotorista: true, contrataAjudante: true, prestaFrete: false, prestaServico: false };
const organizacao = (extra: Partial<DadosOrganizacao> = {}) => ({
  id: 'org_a', razaoSocial: 'Logística A Ltda', nomeFantasia: 'Logística A', tipoDocumento: 'CNPJ', documento: '11222333000181',
  telefone: null, email: null, endereco: null, papeis: { contratante: true, prestadora: false }, modulos: { fretes: true, servicos: true },
  capacidades: CAP, verificacao: { status: 'aprovada', motivo: null }, meuPapel: 'dono', meuStatus: 'ativo', ...extra,
} as DadosOrganizacao);

beforeEach(() => {
  estado.conta = {
    ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_aj', email: 'caio@exemplo.test', nomeExibicao: 'Caio',
    usuario: { nome: 'Caio Souza', telefone: '11988887777', prestador: { habilitada: true, status: 'aprovado' } },
  } as ResumoConta;
  for (const g of [estado.contratos, estado.privacidade, estado.empresa]) for (const f of Object.values(g)) f.mockReset();
  estado.empresa.lerOrganizacao.mockResolvedValue(organizacao());
  estado.contratos.listarPresencas.mockResolvedValue([]);
  estado.privacidade.lerPreferenciasAvisos.mockResolvedValue({ lembretes: true, assinaturas: true, pendencias: true, silencio: { ativo: false, inicio: '22:00', fim: '07:00' } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('histórico do profissional', () => {
  it('ajudante: só contratos de ajudante, separados, cada um abre "Meu contrato"', async () => {
    estado.contratos.listarMeusContratos.mockResolvedValue([
      item({ vagaId: 'v_and' }),
      item({ vagaId: 'v_fim', titulo: 'Inventário', status: 'concluida' }),
      item({ vagaId: 'v_mot', tipo: 'motorista', titulo: 'Motorista de truck' }),
    ]);
    abrir('/vagas/ajudante/contratos');
    const andamento = await screen.findByRole('region', { name: 'Em andamento (1)' });
    expect(within(andamento).getByRole('link', { name: /Descarga no CD/ }).getAttribute('href')).toBe('/vagas/ajudante/contrato/v_and');
    const concluidos = screen.getByRole('region', { name: 'Concluídos (1)' });
    expect(within(concluidos).getByText('Inventário')).toBeTruthy();
    expect(within(concluidos).getByText(/Falta a sua avaliação/)).toBeTruthy();
    expect(screen.queryByText('Motorista de truck')).toBeNull();
  });

  it('motorista sem veículo: vazio explica quando aparecem; erro tem "Tentar de novo"', async () => {
    estado.contratos.listarMeusContratos.mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce([item({ tipo: 'ajudante' })]);
    abrir('/vagas/motorista/contratos');
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText(/Você ainda não tem contratos/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Meus contratos' })).toBeTruthy();
  });
});

describe('contratos da empresa', () => {
  it('filtro por modalidade e painel do contrato com conclusão para quem publica', async () => {
    estado.contratos.listarContratosDaEmpresa.mockResolvedValue([
      item({ vagaId: 'v1', contrato: { ...SEM, presenca: { dias: 1, completos: 1, ultimoDia: '2027-03-08' } } }),
      item({ vagaId: 'v2', tipo: 'motorista', profissionalUid: 'u_mot', profissionalNome: 'Bruna', titulo: 'Truck' }),
    ]);
    abrir('/empresa/org_a/contratos');
    expect(await screen.findByRole('region', { name: 'Em andamento (2)' })).toBeTruthy();
    await waitFor(() => expect(estado.contratos.listarContratosDaEmpresa).toHaveBeenCalledWith('org_a'));
    fireEvent.click(screen.getByRole('button', { name: 'Motoristas' }));
    expect(screen.getByRole('region', { name: 'Em andamento (1)' })).toBeTruthy();
    expect(screen.queryByText('Caio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ajudantes' }));
    const linha = screen.getByRole('listitem', { name: 'Contrato Caio' });
    fireEvent.click(within(linha).getByRole('button', { name: 'Ver presença e avaliação' }));
    expect(await within(linha).findByRole('button', { name: 'Concluir serviço' })).toBeTruthy();
  });

  it('financeiro só consulta: sem concluir nem avaliar', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(organizacao({ meuPapel: 'financeiro' }));
    estado.contratos.listarContratosDaEmpresa.mockResolvedValue([item({ contrato: { ...SEM, presenca: { dias: 1, completos: 1, ultimoDia: '2027-03-08' } } })]);
    abrir('/empresa/org_a/contratos');
    expect(await screen.findByText(/Você consulta os contratos/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver presença e avaliação' }));
    await waitFor(() => expect(estado.contratos.listarPresencas).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Concluir serviço' })).toBeNull();
  });

  it('empresa de outra pessoa: sem acesso', async () => {
    estado.empresa.lerOrganizacao.mockResolvedValue(null);
    abrir('/empresa/org_x/contratos');
    expect(await screen.findByText(/Você não tem acesso a esta empresa/)).toBeTruthy();
    expect(estado.contratos.listarContratosDaEmpresa).not.toHaveBeenCalled();
  });
});

describe('CONT-3: avisos e próximos dias', () => {
  it('preferências: desliga uma categoria, liga o silêncio e salva; silêncio igual é recusado sem chamar o servidor', async () => {
    estado.privacidade.lerMeuPedido.mockResolvedValue(null);
    estado.privacidade.salvarPreferenciasAvisos.mockResolvedValue(undefined);
    abrir('/conta');
    const form = await screen.findByRole('form', { name: 'Preferências de aviso' });
    fireEvent.click(within(form).getByRole('checkbox', { name: /Pendências do dia/ }));
    fireEvent.click(within(form).getByRole('checkbox', { name: /Não enviar lembretes neste horário/ }));
    fireEvent.change(within(form).getByLabelText('Silêncio termina às'), { target: { value: '22:00' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar avisos' }));
    expect(await within(form).findByText('O silêncio precisa começar e terminar em horários diferentes.')).toBeTruthy();
    expect(estado.privacidade.salvarPreferenciasAvisos).not.toHaveBeenCalled();
    fireEvent.change(within(form).getByLabelText('Silêncio termina às'), { target: { value: '06:30' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar avisos' }));
    expect(await within(form).findByText('Preferências salvas.')).toBeTruthy();
    expect(estado.privacidade.salvarPreferenciasAvisos).toHaveBeenCalledWith({ lembretes: true, assinaturas: true, pendencias: false, silencio: { ativo: true, inicio: '22:00', fim: '06:30' } });
  });

  it('histórico do ajudante mostra os próximos dias das duas modalidades', async () => {
    const hoje = new Date();
    const iso = (d: number) => { const x = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    estado.contratos.listarMeusContratos.mockResolvedValue([
      item({ vagaId: 'a', inicio: iso(1), fim: iso(1), termos: { inicio: iso(1), fim: iso(1), diasDaSemana: null, horario: { inicio: '07:00', fim: '16:00' }, dias: 1 } }),
      item({ vagaId: 'm', tipo: 'motorista', titulo: 'Rota noturna', inicio: iso(2), fim: iso(2), termos: { inicio: iso(2), fim: iso(2), diasDaSemana: null, horario: { inicio: '22:00', fim: '06:00' }, dias: 1 } }),
    ]);
    abrir('/vagas/ajudante/contratos');
    const proximos = await screen.findByRole('region', { name: 'Próximos dias de trabalho' });
    expect(within(proximos).getByText('Descarga no CD')).toBeTruthy();
    expect(within(proximos).getByText('Rota noturna')).toBeTruthy();
    expect(within(proximos).getByText('22:00 às 06:00')).toBeTruthy();
  });
});

describe('minha conta e exclusão (LGPD)', () => {
  it('pede a exclusão só com a frase; mostra impedimentos e deixa cancelar', async () => {
    estado.privacidade.lerMeuPedido.mockResolvedValueOnce(null).mockResolvedValueOnce({
      status: 'pendente', motivoDecisao: null, criadoEm: null,
      impedimentos: [{ codigo: 'contrato_em_andamento', quantidade: 1, mensagem: 'Há contrato de serviço confirmado e não concluído.' }],
    }).mockResolvedValueOnce({ status: 'cancelada', motivoDecisao: null, impedimentos: [], criadoEm: null });
    estado.privacidade.solicitar.mockResolvedValueOnce([]);
    estado.privacidade.cancelar.mockResolvedValueOnce(undefined);
    abrir('/conta');

    expect(await screen.findByText('Caio Souza')).toBeTruthy();
    expect(screen.getByText('caio@exemplo.test')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Quero excluir minha conta' }));
    const form = screen.getByRole('form', { name: 'Pedido de exclusão de conta' });
    const enviar = within(form).getByRole('button', { name: 'Pedir exclusão da conta' }) as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText(/Para confirmar/), { target: { value: 'excluir' } });
    fireEvent.change(within(form).getByLabelText(/Motivo/), { target: { value: 'Não uso mais' } });
    expect(enviar.disabled).toBe(false);
    fireEvent.click(enviar);
    await waitFor(() => expect(estado.privacidade.solicitar).toHaveBeenCalledWith('excluir', 'Não uso mais'));

    expect(await screen.findByText('Em análise pela Torre')).toBeTruthy();
    expect(screen.getByText(/Há contrato de serviço confirmado/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quero excluir minha conta' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar pedido de exclusão' }));
    await waitFor(() => expect(estado.privacidade.cancelar).toHaveBeenCalled());
    expect(await screen.findByText('Cancelado por você')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quero excluir minha conta' })).toBeTruthy();
  });

  it('pedido recusado mostra o motivo; erro do servidor aparece', async () => {
    estado.privacidade.lerMeuPedido.mockResolvedValue({ status: 'recusada', motivoDecisao: 'Há cobrança em aberto.', impedimentos: [], criadoEm: null });
    estado.privacidade.solicitar.mockRejectedValueOnce(Object.assign(new Error('Já existe um pedido de exclusão em análise.'), { code: 'functions/already-exists' }));
    abrir('/conta');
    expect(await screen.findByText('Motivo: Há cobrança em aberto.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quero excluir minha conta' }));
    fireEvent.change(screen.getByLabelText(/Para confirmar/), { target: { value: 'EXCLUIR' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pedir exclusão da conta' }));
    expect(await screen.findByText(/Já existe um pedido/)).toBeTruthy();
  });

  it('Torre: impedido não exclui; recusa exige motivo; exclusão pede confirmação', async () => {
    estado.privacidade.listarPedidos.mockResolvedValue([
      { uid: 'u1', nome: 'Ana', email: 'ana@exemplo.test', motivo: 'Mudei de ramo', criadoEm: new Date('2027-03-01T12:00:00Z'), impedimentos: [], motoristaLegado: true },
      { uid: 'u2', nome: 'Beto', email: null, motivo: null, criadoEm: null, impedimentos: [{ codigo: 'frete_em_andamento', quantidade: 1, mensagem: 'Há frete em andamento nesta conta.' }], motoristaLegado: false },
    ]);
    estado.privacidade.decidir.mockResolvedValue(undefined);
    render(<PrivacidadeContexto.Provider value={estado.privacidade as any}><FilaExclusoes /></PrivacidadeContexto.Provider>);

    const beto = await screen.findByRole('article', { name: 'Pedido de exclusão de Beto' });
    expect((within(beto).getByRole('button', { name: 'Excluir conta' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(beto).getByText(/frete em andamento/)).toBeTruthy();

    const ana = screen.getByRole('article', { name: 'Pedido de exclusão de Ana' });
    expect(within(ana).getByText(/motoristas_cadastros/)).toBeTruthy();
    fireEvent.click(within(ana).getByRole('button', { name: 'Recusar' }));
    const recusar = within(ana).getByRole('button', { name: 'Recusar pedido' }) as HTMLButtonElement;
    expect(recusar.disabled).toBe(true);
    fireEvent.click(within(ana).getByRole('button', { name: 'Voltar' }));
    fireEvent.click(within(ana).getByRole('button', { name: 'Excluir conta' }));
    expect(within(ana).getByText(/Não dá para desfazer/)).toBeTruthy();
    fireEvent.click(within(ana).getByRole('button', { name: 'Confirmar exclusão' }));
    await waitFor(() => expect(estado.privacidade.decidir).toHaveBeenCalledWith('u1', 'executar', null));
    expect(estado.privacidade.listarPedidos).toHaveBeenCalledTimes(2);
  });
});
