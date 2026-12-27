// =========================================================
// Etapa 1.2: regras puras da conta única (src/lib/conta.ts).
// Opções da área inicial por atividade, proteção de rotas e destino seguro.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import {
  CONTA_ANONIMA,
  decidirAcesso,
  destinoSeguro,
  opcoesDoInicio,
  resumirMotorista,
  resumirOrganizacao,
  resumirUsuario,
  type OrganizacaoResumo,
  type ResumoConta,
} from '../../src/lib/conta';
import { PERMISSOES_ORGANIZACAO } from '../../src/lib/permissoesOrganizacao';
import { capacidadesLegadas, capacidadesDaOrganizacao } from '../../src/lib/capacidades';
// Fase E2: empresa de teste sem `capacidades` é lida como as empresas antigas.
const comCapacidades = <T extends { papeis: any; modulos: any; capacidades?: any }>(o: T): T & { capacidades: ReturnType<typeof capacidadesLegadas> } =>
  ({ ...o, capacidades: o.capacidades ?? capacidadesLegadas(o.papeis, o.modulos) });


const require = createRequire(import.meta.url);
const regrasServidor = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

const conta = (extra: Partial<ResumoConta> = {}): ResumoConta => ({
  ...CONTA_ANONIMA,
  estado: 'pronto',
  uid: 'u1',
  email: 'u1@exemplo.test',
  nomeExibicao: 'Ana Souza',
  usuario: { nome: 'Ana Souza', telefone: '11988887777', prestador: null },
  ...extra,
});

const org = (extra: Partial<OrganizacaoResumo> = {}): OrganizacaoResumo => comCapacidades({
  id: 'org_a',
  nome: 'Empresa A',
  papel: 'dono',
  statusMembro: 'ativo',
  modulos: { fretes: true, servicos: true },
  papeis: { contratante: true, prestadora: false },
  verificacao: 'aprovada',
  ...extra,
});

const ids = (c: ResumoConta) => opcoesDoInicio(c).map(g => g.id);
const acoes = (c: ResumoConta) => opcoesDoInicio(c).flatMap(g => g.acoes);
const acao = (c: ResumoConta, id: string) => acoes(c).find(a => a.id === id);

describe('matriz de permissões do app', () => {
  it('é igual à do servidor', () => {
    expect(JSON.parse(JSON.stringify(PERMISSOES_ORGANIZACAO))).toEqual(JSON.parse(JSON.stringify(regrasServidor.PERMISSOES)));
  });
});

describe('área inicial: opções por atividade', () => {
  it('conta nova sem atividades: contratar frete e habilitar atividades', () => {
    expect(ids(conta())).toEqual(['contratar_frete', 'habilitar']);
    expect(acao(conta(), 'publicar_frete')).toMatchObject({ destino: '/cliente', situacao: 'disponivel' });
    expect(acao(conta(), 'quero_fretes')).toMatchObject({ destino: '/motorista' });
    // Etapa 1.4: habilitar serviços leva ao perfil do prestador.
    expect(acao(conta(), 'quero_servicos')).toMatchObject({ destino: '/perfil/prestador', situacao: 'disponivel' });
  });

  it('motorista antigo aprovado: Encontrar fretes leva ao /motorista atual', () => {
    const c = conta({ motorista: { status: 'aprovado' } });
    const g = opcoesDoInicio(c).find(x => x.id === 'fretes_motorista');
    expect(g?.aviso).toBeNull();
    expect(acao(c, 'encontrar_fretes')).toEqual({ id: 'encontrar_fretes', rotulo: 'Encontrar fretes', destino: '/motorista', situacao: 'disponivel' });
    expect(acao(c, 'quero_fretes')).toBeUndefined();
  });

  it('motorista pendente ou recusado vê o aviso e continua indo ao /motorista', () => {
    const pendente = conta({ motorista: { status: 'pendente' } });
    expect(opcoesDoInicio(pendente).find(g => g.id === 'fretes_motorista')?.aviso).toMatch(/em análise/);
    expect(acao(pendente, 'encontrar_fretes')).toMatchObject({ destino: '/motorista', situacao: 'em_analise', rotulo: 'Ver meu cadastro de motorista' });
    const recusado = conta({ motorista: { status: 'recusado' } });
    expect(acao(recusado, 'encontrar_fretes')).toMatchObject({ destino: '/motorista', situacao: 'recusado' });
    // 'rejeitado' é o status que o cadastro legado e a Torre gravam (etapa 1.4).
    const rejeitado = conta({ motorista: { status: 'rejeitado' } });
    expect(acao(rejeitado, 'encontrar_fretes')).toMatchObject({ destino: '/motorista', situacao: 'recusado' });
    expect(opcoesDoInicio(rejeitado).find(g => g.id === 'fretes_motorista')?.aviso).toMatch(/não foi aprovado/);
  });

  it('prestador habilitado: Encontrar serviços leva ao feed de ajudante (T9)', () => {
    const c = conta({ usuario: { nome: 'Ana', telefone: '11988887777', prestador: { habilitada: true, status: 'pendente' } } });
    expect(ids(c)).toContain('servicos_prestador');
    expect(acao(c, 'encontrar_servicos')).toMatchObject({ destino: '/vagas/ajudante', situacao: 'disponivel' });
    expect(acao(c, 'perfil_prestador')).toMatchObject({ destino: '/perfil/prestador', situacao: 'disponivel' });
    expect(acao(c, 'quero_servicos')).toBeUndefined();
  });

  it('empresa com Fretes e Serviços: dono publica frete, solicita ajudantes e abre a área da empresa', () => {
    const c = conta({ organizacoes: [org()] });
    expect(ids(c)).toContain('empresa:org_a');
    expect(ids(c)).not.toContain('contratar_frete');
    // Etapa 1.5: o link já leva a empresa escolhida no formulário do /cliente.
    expect(acao(c, 'publicar_frete:org_a')).toMatchObject({ destino: '/cliente?org=org_a', situacao: 'disponivel' });
    expect(acao(c, 'solicitar_servicos:org_a')).toMatchObject({ destino: '/empresa/org_a/ajudantes', situacao: 'disponivel' });
    expect(acao(c, 'area_empresa:org_a')).toMatchObject({ destino: '/empresa/org_a', situacao: 'disponivel' });
  });

  it('quem não tem empresa pode cadastrar uma (etapa 1.3)', () => {
    expect(acao(conta(), 'cadastrar_empresa')).toMatchObject({ destino: '/empresa/nova', situacao: 'disponivel' });
  });

  it('respeita o papel e os módulos da empresa', () => {
    expect(acao(conta({ organizacoes: [org({ papel: 'operador' })] }), 'publicar_frete:org_a')).toBeDefined();
    expect(acao(conta({ organizacoes: [org({ papel: 'financeiro' })] }), 'publicar_frete:org_a')).toBeUndefined();
    expect(acao(conta({ organizacoes: [org({ modulos: { fretes: false, servicos: true } })] }), 'publicar_frete:org_a')).toBeUndefined();
    expect(acao(conta({ organizacoes: [org({ modulos: { fretes: true, servicos: false } })] }), 'solicitar_servicos:org_a')).toBeUndefined();
  });

  it('vínculo suspenso não aparece e a pessoa volta a ver Contratar frete', () => {
    const c = conta({ organizacoes: [org({ statusMembro: 'suspenso' })] });
    expect(ids(c)).not.toContain('empresa:org_a');
    expect(ids(c)).toContain('contratar_frete');
  });

  it('empresa ainda não verificada mostra o aviso de análise', () => {
    const g = opcoesDoInicio(conta({ organizacoes: [org({ verificacao: 'pendente' })] })).find(x => x.id === 'empresa:org_a');
    expect(g?.aviso).toMatch(/em análise/);
  });

  it('várias atividades na mesma conta: todas as opções autorizadas aparecem', () => {
    const c = conta({
      motorista: { status: 'aprovado' },
      usuario: { nome: 'Ana', telefone: '11988887777', prestador: { habilitada: true, status: 'aprovado' } },
      organizacoes: [org(), org({ id: 'org_b', nome: 'Empresa B', papel: 'operador', modulos: { fretes: true, servicos: false } })],
      isAdmin: true,
    });
    // CAD-2: "Trabalhar com o FRETOGO" continua oferecendo a atividade que falta (motorista sem veículo; disponível desde a T5).
    expect(ids(c)).toEqual(['fretes_motorista', 'servicos_prestador', 'empresa:org_a', 'empresa:org_b', 'habilitar', 'torre']);
    expect(opcoesDoInicio(c).find(g => g.id === 'habilitar')!.acoes.map(a => [a.id, a.situacao])).toEqual([['quero_dirigir', 'disponivel']]);
  });

  it('T5: com o cadastro de motorista sem veículo, aparecem as vagas e some a opção de ativar', () => {
    const c = conta({ usuario: { nome: 'Ana', telefone: '11988887777', prestador: null, motoristaSemVeiculo: { status: 'pendente' } } });
    const g = opcoesDoInicio(c).find(x => x.id === 'motorista_sem_veiculo')!;
    expect(g.aviso).toMatch(/em análise/);
    expect(g.acoes.map(a => [a.id, a.destino, a.situacao])).toEqual([
      ['vagas_motorista', '/vagas/motorista', 'disponivel'],
      ['perfil_motorista_sem_veiculo', '/perfil/motorista-sem-veiculo', 'disponivel'],
    ]);
    expect(opcoesDoInicio(c).find(x => x.id === 'habilitar')!.acoes.map(a => a.id)).not.toContain('quero_dirigir');
    const aprovado = conta({ usuario: { nome: 'Ana', telefone: '11988887777', prestador: null, motoristaSemVeiculo: { status: 'aprovado' } } });
    expect(opcoesDoInicio(aprovado).find(x => x.id === 'motorista_sem_veiculo')!.aviso).toBeNull();
  });

  it('T5: o resumo só ganha motoristaSemVeiculo quando a atividade existe', () => {
    expect(resumirUsuario({ nome: 'Ana', atividades: { motoristaSemVeiculo: { habilitada: true, status: 'aprovado' } } })).toMatchObject({ motoristaSemVeiculo: { status: 'aprovado' } });
    expect(resumirUsuario({ nome: 'Ana' })).not.toHaveProperty('motoristaSemVeiculo');
  });

  it('CAD-2: as três atividades profissionais aparecem separadas, sem link para o que não existe', () => {
    const habilitar = opcoesDoInicio(conta()).find(g => g.id === 'habilitar')!;
    expect(habilitar.acoes.map(a => [a.rotulo, a.destino, a.situacao])).toEqual([
      ['Transportador com veículo próprio', '/motorista', 'disponivel'],
      ['Motorista para dirigir veículo de empresa', '/perfil/motorista-sem-veiculo', 'disponivel'],
      ['Ajudante em serviços operacionais', '/perfil/prestador', 'disponivel'],
    ]);
    // Transportador antigo continua indo para o cadastro de /motorista, sem refazer nada.
    const motorista = opcoesDoInicio(conta({ motorista: { status: 'aprovado' } }));
    expect(motorista.find(g => g.id === 'fretes_motorista')).toMatchObject({ titulo: 'Fretes com meu veículo' });
    expect(acao(conta({ motorista: { status: 'aprovado' } }), 'encontrar_fretes')).toMatchObject({ destino: '/motorista', situacao: 'disponivel' });
  });

  it('só a Torre vê a Torre de Controle', () => {
    expect(ids(conta())).not.toContain('torre');
    expect(acao(conta({ isAdmin: true }), 'torre')).toMatchObject({ destino: '/admin' });
  });

  it('cadastro novo indisponível: só os caminhos antigos, que continuam funcionando', () => {
    const c = conta({ estado: 'indisponivel', usuario: null });
    expect(acoes(c).map(a => [a.id, a.destino])).toEqual([['encontrar_fretes', '/motorista'], ['publicar_frete', '/cliente']]);
  });

  it('sem login, carregando ou sem cadastro: nenhuma opção', () => {
    expect(opcoesDoInicio(CONTA_ANONIMA)).toEqual([]);
    expect(opcoesDoInicio(conta({ estado: 'carregando' }))).toEqual([]);
    expect(opcoesDoInicio(conta({ estado: 'sem_registro', usuario: null }))).toEqual([]);
  });
});

describe('proteção de rotas', () => {
  const casos: Array<[ResumoConta['estado'], boolean, string, string, string]> = [
    // estado, admin, login, registro, admin
    ['carregando', false, 'carregando', 'carregando', 'carregando'],
    ['anonimo', false, 'entrar', 'entrar', 'entrar'],
    ['sem_registro', false, 'ok', 'completar', 'negado'],
    ['indisponivel', false, 'ok', 'negado', 'negado'],
    ['pronto', false, 'ok', 'ok', 'negado'],
    ['pronto', true, 'ok', 'ok', 'ok'],
  ];
  for (const [estado, isAdmin, login, registro, admin] of casos) {
    it(`${estado}${isAdmin ? ' (Torre)' : ''}`, () => {
      expect(decidirAcesso({ estado, isAdmin }, 'login')).toBe(login);
      expect(decidirAcesso({ estado, isAdmin }, 'registro')).toBe(registro);
      expect(decidirAcesso({ estado, isAdmin }, 'admin')).toBe(admin);
    });
  }
});

describe('destino depois do login', () => {
  it('aceita caminhos internos, inclusive o retorno do pagamento', () => {
    expect(destinoSeguro('/inicio')).toBe('/inicio');
    expect(destinoSeguro('/cliente?order=abc123')).toBe('/cliente?order=abc123');
  });

  it('nunca leva para fora do app nem volta ao /entrar', () => {
    for (const v of ['https://exemplo.test', '//exemplo.test', '/\\exemplo.test', 'javascript:alert(1)', '', null, undefined, 42, '/entrar', '/entrar?voltar=/inicio', '/a\nb']) {
      expect(destinoSeguro(v)).toBe('/inicio');
    }
  });
});

describe('leitura dos documentos', () => {
  it('motorista legado: status e telefone (whatsapp) do cadastro atual', () => {
    expect(resumirMotorista({ status: 'aprovado', nome: 'João', whatsapp: '11977776666' })).toEqual({ status: 'aprovado', nome: 'João', telefone: '11977776666' });
    expect(resumirMotorista({})).toEqual({ status: 'pendente', nome: null, telefone: null });
    expect(resumirMotorista(null)).toBeNull();
  });

  it('usuário: prestador só conta se estiver habilitado', () => {
    expect(resumirUsuario({ nome: 'Ana', atividades: { prestador: { habilitada: false, status: 'aprovado' } } })?.prestador).toBeNull();
    expect(resumirUsuario({ atividades: { prestador: { habilitada: true } } })?.prestador).toEqual({ habilitada: true, status: 'pendente' });
  });

  it('organização exige o documento e o vínculo', () => {
    expect(resumirOrganizacao('o1', { razaoSocial: 'Razão' }, null)).toBeNull();
    expect(resumirOrganizacao('o1', null, { papel: 'dono' })).toBeNull();
    expect(resumirOrganizacao('o1', { razaoSocial: 'Razão', nomeFantasia: 'Marca', modulos: { fretes: true } }, { papel: 'gestor', status: 'ativo' }))
      .toMatchObject({ id: 'o1', nome: 'Marca', papel: 'gestor', statusMembro: 'ativo', modulos: { fretes: true, servicos: false }, verificacao: 'pendente' });
  });
});
