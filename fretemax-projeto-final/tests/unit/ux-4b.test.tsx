// @vitest-environment jsdom
// Etapa UX-4b: entrada automática depois do login. Conta com uma só
// atividade vai direto para o ambiente dela; com várias, escolhe. Só na
// primeira abertura da sessão; /inicio?escolher=1 sempre mostra a escolha.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Inicio from '../../src/pages/Inicio';
import { ContaContexto } from '../../src/context/contaContexto';
import {
  CHAVE_ENTRADA_AUTOMATICA,
  CONTA_ANONIMA,
  deveEntrarAutomaticamente,
  entradaAutomatica,
  marcarEntradaFeita,
  type OrganizacaoResumo,
  type ResumoConta,
} from '../../src/lib/conta';
import { capacidadesLegadas } from '../../src/lib/capacidades';

const conta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA,
  estado: 'pronto',
  uid: 'u1',
  email: 'u1@exemplo.test',
  nomeExibicao: 'Ana Souza',
  usuario: { nome: 'Ana Souza', telefone: '11988887777', prestador: null },
  ...extra,
});
const usuario = (extra: Partial<NonNullable<ResumoConta['usuario']>>) => ({ nome: 'Ana', telefone: '11988887777', prestador: null, ...extra });
const org = (extra: Partial<OrganizacaoResumo> = {}): OrganizacaoResumo => {
  const base = {
    id: 'org_a', nome: 'Empresa A', papel: 'dono', statusMembro: 'ativo', verificacao: 'aprovada',
    modulos: { fretes: true, servicos: true }, papeis: { contratante: true, prestadora: false },
    ...extra,
  } as OrganizacaoResumo;
  return { ...base, capacidades: base.capacidades ?? capacidadesLegadas(base.papeis, base.modulos) };
};

describe('regra da entrada automática', () => {
  it('uma atividade só: vai direto para o ambiente dela', () => {
    expect(entradaAutomatica(conta({ motorista: { status: 'aprovado' } }))).toBe('/motorista');
    expect(entradaAutomatica(conta({ motorista: { status: 'pendente' } }))).toBe('/motorista');
    expect(entradaAutomatica(conta({ usuario: usuario({ prestador: { habilitada: true, status: 'pendente' } }) }))).toBe('/vagas/ajudante');
    expect(entradaAutomatica(conta({ usuario: usuario({ motoristaSemVeiculo: { status: 'aprovado' } }) }))).toBe('/vagas/motorista');
    expect(entradaAutomatica(conta({ usuario: usuario({ frotas: 2 }) }))).toBe('/perfil/frotas');
    expect(entradaAutomatica(conta({ isAdmin: true }))).toBe('/admin');
  });

  it('empresa vai para a área da empresa, não direto para publicar frete', () => {
    expect(entradaAutomatica(conta({ organizacoes: [org()] }))).toBe('/empresa/org_a');
    // Papel que só consulta também entra pela área da empresa.
    expect(entradaAutomatica(conta({ organizacoes: [org({ papel: 'financeiro' })] }))).toBe('/empresa/org_a');
  });

  it('várias atividades, nenhuma ou conta sem cadastro: mostra a escolha', () => {
    expect(entradaAutomatica(conta())).toBeNull();
    expect(entradaAutomatica(conta({ motorista: { status: 'aprovado' }, usuario: usuario({ prestador: { habilitada: true, status: 'aprovado' } }) }))).toBeNull();
    expect(entradaAutomatica(conta({ organizacoes: [org(), org({ id: 'org_b', nome: 'B' })] }))).toBeNull();
    expect(entradaAutomatica(conta({ organizacoes: [org()], isAdmin: true }))).toBeNull();
    // Vínculo suspenso não é atividade.
    expect(entradaAutomatica(conta({ organizacoes: [org({ statusMembro: 'suspenso' })] }))).toBeNull();
    expect(entradaAutomatica(conta({ estado: 'indisponivel', usuario: null, motorista: { status: 'aprovado' } }))).toBeNull();
    expect(entradaAutomatica(CONTA_ANONIMA)).toBeNull();
  });

  it('não decide enquanto as permissões ou as empresas ainda estão chegando', () => {
    // Torre com o claim ainda sendo lido e pessoa com empresa ainda carregando.
    expect(entradaAutomatica(conta({ isAdmin: true, carregandoDetalhes: true }))).toBeNull();
    expect(entradaAutomatica(conta({ usuario: usuario({ prestador: { habilitada: true, status: 'aprovado' } }), carregandoDetalhes: true }))).toBeNull();
    expect(entradaAutomatica(conta({ isAdmin: true, carregandoDetalhes: false }))).toBe('/admin');
  });

  it('só na primeira abertura da sessão; "escolher" sempre mostra a escolha', () => {
    const mem = new Map<string, string>();
    const armazenamento = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    expect(deveEntrarAutomaticamente(armazenamento, false)).toBe(true);
    expect(deveEntrarAutomaticamente(armazenamento, true)).toBe(false);
    marcarEntradaFeita(armazenamento);
    expect(mem.get(CHAVE_ENTRADA_AUTOMATICA)).toBe('1');
    expect(deveEntrarAutomaticamente(armazenamento, false)).toBe(false);
    // Sem armazenamento (navegação privada bloqueada): mostra a escolha, sem erro.
    const quebrado = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('bloqueado'); } };
    expect(deveEntrarAutomaticamente(quebrado, false)).toBe(false);
    expect(() => marcarEntradaFeita(quebrado)).not.toThrow();
    expect(deveEntrarAutomaticamente(null, false)).toBe(false);
  });
});

describe('tela /inicio', () => {
  const nada = async () => {};
  function abrir(c: ResumoConta, caminho = '/inicio') {
    return render(
      <MemoryRouter initialEntries={[caminho]}>
        <ContaContexto.Provider value={{ conta: c, entrar: nada, sair: nada, registrar: nada }}>
          <Routes>
            <Route path="/inicio" element={<Inicio />} />
            <Route path="/vagas/ajudante" element={<p>feed de ajudante</p>} />
            <Route path="/empresa/:orgId" element={<p>área da empresa</p>} />
          </Routes>
        </ContaContexto.Provider>
      </MemoryRouter>,
    );
  }
  const ajudante = conta({ usuario: usuario({ prestador: { habilitada: true, status: 'aprovado' } }) });

  beforeEach(() => sessionStorage.clear());
  afterEach(cleanup);

  it('ajudante abre o app e cai direto no feed dele', () => {
    abrir(ajudante);
    expect(screen.getByText('feed de ajudante')).toBeTruthy();
    expect(sessionStorage.getItem(CHAVE_ENTRADA_AUTOMATICA)).toBe('1');
  });

  it('depois, na mesma sessão, o "Início" mostra a escolha', () => {
    abrir(ajudante);
    cleanup();
    abrir(ajudante);
    expect(screen.getByRole('heading', { name: 'Serviços de ajudante' })).toBeTruthy();
  });

  it('/inicio?escolher=1 mostra a escolha mesmo na primeira abertura', () => {
    abrir(ajudante, '/inicio?escolher=1');
    expect(screen.getByRole('heading', { name: 'Serviços de ajudante' })).toBeTruthy();
  });

  it('com os detalhes ainda chegando, espera e não gasta a entrada automática da sessão', () => {
    abrir({ ...ajudante, carregandoDetalhes: true });
    expect(screen.queryByText('feed de ajudante')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Serviços de ajudante' })).toBeNull();
    expect(sessionStorage.getItem(CHAVE_ENTRADA_AUTOMATICA)).toBeNull();
  });

  it('empresa entra pela área da empresa', () => {
    abrir(conta({ organizacoes: [org()] }));
    expect(screen.getByText('área da empresa')).toBeTruthy();
  });

  it('conta com duas atividades escolhe onde entrar', () => {
    abrir(conta({ organizacoes: [org()], usuario: usuario({ prestador: { habilitada: true, status: 'aprovado' } }) }));
    expect(screen.getByRole('heading', { name: 'Serviços de ajudante' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Empresa A' })).toBeTruthy();
  });
});
