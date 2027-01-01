// =========================================================
// NOME DO ARQUIVO: src/lib/conta.ts
// Etapa 1.2: regras puras da conta única (sem Firebase).
// - Que opções a área inicial (/inicio) mostra para cada conta.
// - Quem pode entrar em cada rota protegida.
// - Destino seguro depois do login (sem redirecionamento para fora do app).
// Modelo de dados: docs/modelo-dados-1.1.md. Testes: tests/unit/conta.test.ts.
// =========================================================

import { temPermissaoOrganizacao } from './permissoesOrganizacao';
import { capacidadesDaOrganizacao, type Capacidades } from './capacidades';

/**
 * carregando   → ainda lendo o login ou os dados.
 * anonimo      → sem login.
 * sem_registro → logado, mas sem usuarios/{uid} (precisa completar o cadastro).
 * pronto       → logado e registrado.
 * indisponivel → logado, mas o cadastro novo não pôde ser lido (ex.: regras
 *                ou funções da etapa 1.1 ainda não publicadas). A área inicial
 *                mostra só os caminhos antigos, que continuam funcionando.
 */
export type EstadoConta = 'carregando' | 'anonimo' | 'sem_registro' | 'pronto' | 'indisponivel';

export interface MotoristaResumo {
  /** Status do cadastro legado (motoristas_cadastros), fonte da aprovação. */
  status: string;
  nome?: string | null;
  telefone?: string | null;
}

export interface OrganizacaoResumo {
  id: string;
  nome: string;
  papel: string;
  statusMembro: string;
  modulos: { fretes: boolean; servicos: boolean };
  papeis: { contratante: boolean; prestadora: boolean };
  /** Fase E2: o que a empresa faz (empresas antigas: lido de papeis × modulos). */
  capacidades: Capacidades;
  verificacao: string;
}

export interface UsuarioResumo {
  nome: string | null;
  telefone: string | null;
  prestador: { habilitada: boolean; status: string } | null;
  /** Fase E3 (T4): quantas empresas de frota convidaram ou vincularam a pessoa (usuarios.frotasIds). */
  frotas?: number;
  /** Fase E3 (T5): cadastro de motorista sem veículo (usuarios.atividades.motoristaSemVeiculo). */
  motoristaSemVeiculo?: { status: string };
  /** UX-4c: versão da foto de perfil (usuarios.foto.versao), quando há foto. */
  fotoVersao?: string;
  /** UX-4c: há contato de emergência guardado (o contato em si nunca vem para cá). */
  temContatoEmergencia?: boolean;
}

export interface ResumoConta {
  estado: EstadoConta;
  uid: string | null;
  email: string | null;
  nomeExibicao: string | null;
  usuario: UsuarioResumo | null;
  motorista: MotoristaResumo | null;
  organizacoes: OrganizacaoResumo[];
  isAdmin: boolean;
  /**
   * UX-4b: true enquanto as permissões (claims) ou as empresas ainda estão
   * chegando, mesmo com a conta 'pronto'. A entrada automática espera, para
   * não decidir com a lista de atividades incompleta. Ausente = completo.
   */
  carregandoDetalhes?: boolean;
}

export const CONTA_ANONIMA: ResumoConta = Object.freeze({
  estado: 'anonimo',
  uid: null,
  email: null,
  nomeExibicao: null,
  usuario: null,
  motorista: null,
  organizacoes: [],
  isAdmin: false,
}) as ResumoConta;

// ---------------------------------------------------------
// Conversão dos documentos do Firestore (dados não confiáveis do banco)
// ---------------------------------------------------------
const texto = (valor: unknown): string | null => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);

export function resumirUsuario(dados: Record<string, any> | null | undefined): UsuarioResumo | null {
  if (!dados) return null;
  const prestador = dados.atividades?.prestador;
  const semVeiculo = dados.atividades?.motoristaSemVeiculo;
  const frotas = Array.isArray(dados.frotasIds) ? dados.frotasIds.filter((id: unknown) => typeof id === 'string').length : 0;
  return {
    nome: texto(dados.nome),
    telefone: texto(dados.telefone),
    prestador: prestador?.habilitada === true ? { habilitada: true, status: texto(prestador.status) || 'pendente' } : null,
    // Só aparece quando há frota, para não mudar o resumo de quem não tem.
    ...(frotas > 0 ? { frotas } : {}),
    ...(semVeiculo?.habilitada === true ? { motoristaSemVeiculo: { status: texto(semVeiculo.status) || 'pendente' } } : {}),
    // UX-4c: só aparecem quando existem (o resumo de quem não tem não muda).
    ...(dados.foto && typeof dados.foto.versao === 'string' ? { fotoVersao: dados.foto.versao } : {}),
    ...(dados.temContatoEmergencia === true ? { temContatoEmergencia: true } : {}),
  };
}

export function resumirMotorista(dados: Record<string, any> | null | undefined): MotoristaResumo | null {
  if (!dados) return null;
  return {
    status: texto(dados.status) || 'pendente',
    nome: texto(dados.nome),
    telefone: texto(dados.telefone) || texto(dados.whatsapp),
  };
}

export function resumirOrganizacao(
  id: string,
  org: Record<string, any> | null | undefined,
  membro: Record<string, any> | null | undefined,
): OrganizacaoResumo | null {
  if (!org || !membro) return null;
  return {
    id,
    nome: texto(org.nomeFantasia) || texto(org.razaoSocial) || 'Empresa',
    papel: texto(membro.papel) || '',
    statusMembro: texto(membro.status) || '',
    modulos: { fretes: org.modulos?.fretes === true, servicos: org.modulos?.servicos === true },
    papeis: { contratante: org.papeis?.contratante === true, prestadora: org.papeis?.prestadora === true },
    capacidades: capacidadesDaOrganizacao(org),
    verificacao: texto(org.verificacao?.status) || 'pendente',
  };
}

// ---------------------------------------------------------
// Área inicial
// ---------------------------------------------------------
export type SituacaoOpcao = 'disponivel' | 'em_analise' | 'recusado' | 'em_breve';

export interface AcaoInicio {
  id: string;
  rotulo: string;
  /** Rota interna; null quando a ação ainda não existe (situação em_breve). */
  destino: string | null;
  situacao: SituacaoOpcao;
}

export interface GrupoInicio {
  id: string;
  titulo: string;
  descricao: string;
  /** Aviso curto sobre a situação do cadastro, quando houver. */
  aviso: string | null;
  acoes: AcaoInicio[];
}

const AVISO_ANALISE = 'Seu cadastro está em análise. Avisaremos quando for aprovado.';
const AVISO_RECUSADO = 'Seu cadastro não foi aprovado. Fale com o suporte para revisar.';
const AVISO_SUSPENSO = 'Seu cadastro está suspenso. Fale com o suporte.';

function situacaoDoStatus(status: string): { situacao: SituacaoOpcao; aviso: string | null } {
  if (status === 'aprovado' || status === 'aprovada') return { situacao: 'disponivel', aviso: null };
  // 'rejeitado' é o status do cadastro legado do motorista (motoristas_cadastros).
  if (status === 'recusado' || status === 'recusada' || status === 'rejeitado') return { situacao: 'recusado', aviso: AVISO_RECUSADO };
  if (status === 'suspenso' || status === 'suspensa') return { situacao: 'recusado', aviso: AVISO_SUSPENSO };
  return { situacao: 'em_analise', aviso: AVISO_ANALISE };
}

/** Caminhos que já existiam antes do cadastro único: sempre disponíveis. */
function gruposLegados(): GrupoInicio[] {
  return [
    {
      id: 'fretes_motorista',
      titulo: 'Encontrar fretes',
      descricao: 'Para motoristas: veja fretes compatíveis com o seu veículo.',
      aviso: null,
      acoes: [{ id: 'encontrar_fretes', rotulo: 'Encontrar fretes', destino: '/motorista', situacao: 'disponivel' }],
    },
    {
      id: 'contratar_frete',
      titulo: 'Contratar frete',
      descricao: 'Para quem precisa transportar uma carga.',
      aviso: null,
      acoes: [{ id: 'publicar_frete', rotulo: 'Publicar frete', destino: '/cliente', situacao: 'disponivel' }],
    },
  ];
}

export function opcoesDoInicio(conta: ResumoConta): GrupoInicio[] {
  if (conta.estado === 'indisponivel') return gruposLegados();
  if (conta.estado !== 'pronto') return [];

  const grupos: GrupoInicio[] = [];

  // CAD-2: três atividades profissionais, cada uma com o seu cadastro e o seu feed:
  //   transportador com veículo próprio (motoristas_cadastros, o cadastro atual de /motorista),
  //   motorista sem veículo (dirige o veículo da empresa; cadastro na fase E3/E4),
  //   ajudante (prestadores/{uid}, perfil de /perfil/prestador).
  // Transportador: a aprovação continua vindo de motoristas_cadastros.
  if (conta.motorista) {
    const { situacao, aviso } = situacaoDoStatus(conta.motorista.status);
    grupos.push({
      id: 'fretes_motorista',
      titulo: 'Fretes com meu veículo',
      descricao: 'Transportador: fretes compatíveis com o seu veículo.',
      aviso,
      acoes: [{
        id: 'encontrar_fretes',
        rotulo: situacao === 'disponivel' ? 'Encontrar fretes' : 'Ver meu cadastro de motorista',
        destino: '/motorista',
        situacao,
      }],
    });
  }

  // Prestador de serviços operacionais. Fase E3 (T9): feed em /vagas/ajudante.
  if (conta.usuario?.prestador) {
    const { aviso } = situacaoDoStatus(conta.usuario.prestador.status);
    grupos.push({
      id: 'servicos_prestador',
      titulo: 'Serviços de ajudante',
      descricao: 'Carga, descarga e outras operações perto de você, conforme sua região, função e disponibilidade.',
      aviso,
      acoes: [
        { id: 'encontrar_servicos', rotulo: 'Encontrar serviços', destino: '/vagas/ajudante', situacao: 'disponivel' },
        // Etapa 1.4: perfil e documentos do prestador.
        { id: 'perfil_prestador', rotulo: 'Meu perfil de prestador', destino: '/perfil/prestador', situacao: 'disponivel' },
      ],
    });
  }

  // Fase E3 (T5): motorista sem veículo (dirige o veículo da empresa).
  if (conta.usuario?.motoristaSemVeiculo) {
    const st = conta.usuario.motoristaSemVeiculo.status;
    grupos.push({
      id: 'motorista_sem_veiculo',
      titulo: 'Motorista sem veículo',
      descricao: 'Vagas para dirigir o veículo de empresas, por dia, viagem ou período.',
      aviso: st === 'aprovado' ? null : st === 'recusado' ? 'Seu cadastro foi recusado. Veja o motivo e envie de novo.' : 'Seu cadastro está em análise. Você já pode ver as vagas.',
      acoes: [
        { id: 'vagas_motorista', rotulo: 'Vagas de motorista', destino: '/vagas/motorista', situacao: 'disponivel' },
        { id: 'perfil_motorista_sem_veiculo', rotulo: 'Meu cadastro de motorista', destino: '/perfil/motorista-sem-veiculo', situacao: 'disponivel' },
      ],
    });
  }

  // Fase E3 (T4): motorista vinculado à frota de uma ou mais empresas.
  if ((conta.usuario?.frotas || 0) > 0) {
    grupos.push({
      id: 'frotas_motorista',
      titulo: 'Motorista de frota',
      descricao: 'Convites e empresas para as quais você dirige, na mesma conta.',
      aviso: null,
      acoes: [{ id: 'minhas_frotas', rotulo: 'Frotas em que dirijo', destino: '/perfil/frotas', situacao: 'disponivel' }],
    });
  }

    // Empresas em que a pessoa é membro ativo.
  for (const org of conta.organizacoes) {
    if (org.statusMembro !== 'ativo') continue;
    const podePublicar = temPermissaoOrganizacao(org.papel, 'operacoes.publicar');
    const acoes: AcaoInicio[] = [];
    const c = org.capacidades;
    if (c.contrataFrete && podePublicar) {
      // Etapa 1.5: o link já leva a empresa escolhida no formulário.
      acoes.push({ id: `publicar_frete:${org.id}`, rotulo: 'Publicar frete', destino: `/cliente?org=${org.id}`, situacao: 'disponivel' });
    }
    if (c.contrataMotorista && podePublicar) {
      acoes.push({ id: `contratar_motorista:${org.id}`, rotulo: 'Contratar motorista', destino: `/empresa/${org.id}/vagas`, situacao: 'disponivel' });
    }
    if (c.contrataAjudante && podePublicar) {
      acoes.push({ id: `solicitar_servicos:${org.id}`, rotulo: 'Solicitar ajudantes', destino: `/empresa/${org.id}/ajudantes`, situacao: 'disponivel' });
    }
    if (c.prestaFrete) {
      acoes.push({ id: `fretes_frota:${org.id}`, rotulo: 'Fretes para minha frota', destino: `/empresa/${org.id}/fretes-frota`, situacao: 'disponivel' });
    }
    acoes.push({ id: `area_empresa:${org.id}`, rotulo: 'Área da empresa', destino: `/empresa/${org.id}`, situacao: 'disponivel' });
    grupos.push({
      id: `empresa:${org.id}`,
      titulo: org.nome,
      descricao: `Você participa como ${rotuloPapel(org.papel)}.`,
      aviso: org.verificacao === 'aprovada' ? null : situacaoDoStatus(org.verificacao).aviso,
      acoes,
    });
  }

  // Quem ainda não tem empresa continua publicando pelo fluxo atual.
  if (!conta.organizacoes.some(org => org.statusMembro === 'ativo')) {
    grupos.push({
      id: 'contratar_frete',
      titulo: 'Contratar frete',
      descricao: 'Para quem precisa transportar uma carga.',
      aviso: null,
      acoes: [
        { id: 'publicar_frete', rotulo: 'Publicar frete', destino: '/cliente', situacao: 'disponivel' },
        { id: 'cadastrar_empresa', rotulo: 'Cadastrar minha empresa', destino: '/empresa/nova', situacao: 'disponivel' },
      ],
    });
  }

  // Atividades que a pessoa ainda pode ativar (cada uma tem cadastro próprio).
  const habilitar: AcaoInicio[] = [];
  if (!conta.motorista) habilitar.push({ id: 'quero_fretes', rotulo: 'Transportador com veículo próprio', destino: '/motorista', situacao: 'disponivel' });
  // Fase E3 (T5): cadastro de CNH e experiência do motorista sem veículo.
  if (!conta.usuario?.motoristaSemVeiculo) habilitar.push({ id: 'quero_dirigir', rotulo: 'Motorista para dirigir veículo de empresa', destino: '/perfil/motorista-sem-veiculo', situacao: 'disponivel' });
  if (!conta.usuario?.prestador) habilitar.push({ id: 'quero_servicos', rotulo: 'Ajudante em serviços operacionais', destino: '/perfil/prestador', situacao: 'disponivel' });
  grupos.push({
    id: 'habilitar',
    titulo: 'Trabalhar com o FRETOGO',
    descricao: 'Ative quantas atividades quiser na mesma conta. Cada uma tem cadastro e oportunidades próprios.',
    aviso: null,
    acoes: habilitar,
  });

  if (conta.isAdmin) {
    grupos.push({
      id: 'torre',
      titulo: 'Torre de Controle',
      descricao: 'Acompanhamento das operações.',
      aviso: null,
      acoes: [{ id: 'torre', rotulo: 'Abrir Torre de Controle', destino: '/admin', situacao: 'disponivel' }],
    });
  }

  return grupos;
}

/**
 * Etapa UX-3: o /inicio mostra primeiro o que a pessoa já faz (atividades,
 * empresas, Torre). "Contratar frete" e "Trabalhar com o FRETOGO" vão para
 * "Outras opções", recolhidas, quando há alguma atividade. Conta nova (sem
 * atividade) vê tudo aberto. Grupo sem ação nenhuma não aparece.
 */
const GRUPOS_SECUNDARIOS = new Set(['contratar_frete', 'habilitar']);

export function separarGruposDoInicio(grupos: GrupoInicio[]): { principais: GrupoInicio[]; outros: GrupoInicio[] } {
  const comAcoes = grupos.filter(g => g.acoes.length > 0);
  const principais = comAcoes.filter(g => !GRUPOS_SECUNDARIOS.has(g.id));
  if (principais.length === 0) return { principais: comAcoes, outros: [] };
  return { principais, outros: comAcoes.filter(g => GRUPOS_SECUNDARIOS.has(g.id)) };
}

/**
 * Etapa UX-4b: entrada automática. Ao abrir o app (o /inicio, que também é o
 * start_url do PWA), a conta com UMA só atividade vai direto para o ambiente
 * dela; com várias, a pessoa escolhe. A atividade é cada grupo principal das
 * opções do /inicio (mesma regra, sem cópia): transportador, ajudante,
 * motorista sem veículo, motorista de frota, cada empresa e a Torre.
 * A empresa vai para a área da empresa (não direto para "Publicar frete").
 */
export function entradaAutomatica(conta: ResumoConta): string | null {
  if (conta.estado !== 'pronto' || conta.carregandoDetalhes) return null;
  const atividades = opcoesDoInicio(conta).filter(g => !GRUPOS_SECUNDARIOS.has(g.id) && g.acoes.length > 0);
  if (atividades.length !== 1) return null;
  const [grupo] = atividades;
  if (grupo.id.startsWith('empresa:')) return `/empresa/${grupo.id.slice('empresa:'.length)}`;
  // Cadastro em análise também entra: a tela da atividade mostra a situação.
  return grupo.acoes.find(a => a.destino)?.destino ?? null;
}

/**
 * A entrada automática acontece só na primeira abertura de cada sessão do
 * navegador: depois, o "Início" do menu mostra a escolha, para a pessoa não
 * ficar presa num ambiente. /inicio?escolher=1 sempre mostra a escolha.
 * Guarda só uma marca na sessionStorage (nenhum dado pessoal).
 */
export const CHAVE_ENTRADA_AUTOMATICA = 'fretogo_entrada_automatica';
type ArmazenamentoSimples = Pick<Storage, 'getItem' | 'setItem'>;

export function deveEntrarAutomaticamente(armazenamento: ArmazenamentoSimples | null, escolher: boolean): boolean {
  if (escolher || !armazenamento) return false;
  try { return armazenamento.getItem(CHAVE_ENTRADA_AUTOMATICA) !== '1'; } catch { return false; }
}

export function marcarEntradaFeita(armazenamento: ArmazenamentoSimples | null): void {
  try { armazenamento?.setItem(CHAVE_ENTRADA_AUTOMATICA, '1'); } catch { /* navegação privada: segue sem marca */ }
}

export function rotuloPapel(papel: string): string {
  return ({ dono: 'dono', gestor: 'gestor', operador: 'operador', financeiro: 'financeiro' } as Record<string, string>)[papel] || 'membro';
}

// ---------------------------------------------------------
// Proteção de rotas
// ---------------------------------------------------------
export type RequisitoRota = 'login' | 'registro' | 'admin';
export type DecisaoAcesso = 'carregando' | 'entrar' | 'completar' | 'negado' | 'ok';

export function decidirAcesso(conta: Pick<ResumoConta, 'estado' | 'isAdmin'>, requisito: RequisitoRota): DecisaoAcesso {
  if (conta.estado === 'carregando') return 'carregando';
  if (conta.estado === 'anonimo') return 'entrar';
  if (requisito === 'admin') return conta.isAdmin ? 'ok' : 'negado';
  if (requisito === 'registro' && conta.estado === 'sem_registro') return 'completar';
  if (requisito === 'registro' && conta.estado === 'indisponivel') return 'negado';
  return 'ok';
}

/** Só aceita caminho interno do app; qualquer outra coisa volta para /inicio. */
export function destinoSeguro(voltar: unknown): string {
  if (typeof voltar !== 'string') return '/inicio';
  if (!voltar.startsWith('/') || voltar.startsWith('//') || voltar.includes('\\') || /[\u0000-\u001F]/.test(voltar)) return '/inicio';
  if (voltar === '/entrar' || voltar.startsWith('/entrar?') || voltar.startsWith('/entrar/')) return '/inicio';
  return voltar;
}
