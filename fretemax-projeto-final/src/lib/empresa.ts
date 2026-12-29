// =========================================================
// NOME DO ARQUIVO: src/lib/empresa.ts
// Etapa 1.3: regras puras da área da empresa (sem Firebase).
// - O que o painel mostra para cada papel e módulo.
// - O que cada papel pode fazer, em português simples.
// - Que ações sobre membros a pessoa pode ver.
// Só decide o que MOSTRAR: quem protege os dados são as Cloud Functions
// (functions/modulos/cadastro.js) e as regras do Firestore.
// Testes: tests/unit/empresa.test.tsx.
// =========================================================

import {
  PAPEIS_ORGANIZACAO,
  podeGerirMembroOrganizacao,
  temPermissaoOrganizacao,
  type PapelOrganizacao,
} from './permissoesOrganizacao';
import { INFO_CAPACIDADE, capacidadesDaOrganizacao, type Capacidade, type Capacidades } from './capacidades';

export interface EnderecoOrganizacao {
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
}

/** organizacoes/{id} + o vínculo de quem está vendo. */
export interface DadosOrganizacao {
  id: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  tipoDocumento: 'CNPJ' | 'CPF' | string;
  documento: string;
  telefone: string | null;
  email: string | null;
  endereco: EnderecoOrganizacao | null;
  papeis: { contratante: boolean; prestadora: boolean };
  modulos: { fretes: boolean; servicos: boolean };
  /** Fase E2: o que a empresa faz (empresas antigas: lido de papeis × modulos). */
  capacidades: Capacidades;
  /** emAnalise: há pedido de verificação aguardando a Torre (etapa 1.4). */
  verificacao: { status: string; motivo: string | null; emAnalise?: boolean };
  meuPapel: string;
  meuStatus: string;
}

export interface MembroOrganizacao {
  uid: string;
  nome: string | null;
  email: string | null;
  papel: string;
  status: string;
}

/** Campos que a empresa preenche (criação inclui o documento). */
export interface EntradaOrganizacao {
  razaoSocial: string;
  nomeFantasia?: string | null;
  telefone: string;
  email?: string | null;
  endereco?: Partial<EnderecoOrganizacao> | null;
  /** Fase E2: o servidor deriva papeis e modulos a partir daqui. */
  capacidades: Capacidades;
  tipoDocumento?: 'CNPJ' | 'CPF';
  documento?: string;
}

export type AcaoMembro = 'alterar_papel' | 'suspender' | 'reativar' | 'remover';

// ---------------------------------------------------------
// Conversão do documento do Firestore (dados não confiáveis)
// ---------------------------------------------------------
const texto = (valor: unknown): string | null => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);

export function lerDadosOrganizacao(
  id: string,
  org: Record<string, any> | null | undefined,
  membro: Record<string, any> | null | undefined,
): DadosOrganizacao | null {
  if (!org || !membro) return null;
  const end = org.endereco && typeof org.endereco === 'object' ? org.endereco : null;
  return {
    id,
    razaoSocial: texto(org.razaoSocial) || 'Empresa',
    nomeFantasia: texto(org.nomeFantasia),
    tipoDocumento: texto(org.tipoDocumento) || 'CNPJ',
    documento: texto(org.documento) || '',
    telefone: texto(org.telefone),
    email: texto(org.email),
    endereco: end
      ? {
        cep: texto(end.cep), logradouro: texto(end.logradouro), numero: texto(end.numero),
        bairro: texto(end.bairro), cidade: texto(end.cidade), uf: texto(end.uf),
      }
      : null,
    papeis: { contratante: org.papeis?.contratante === true, prestadora: org.papeis?.prestadora === true },
    modulos: { fretes: org.modulos?.fretes === true, servicos: org.modulos?.servicos === true },
    capacidades: capacidadesDaOrganizacao(org),
    verificacao: {
      status: texto(org.verificacao?.status) || 'pendente',
      motivo: texto(org.verificacao?.motivo),
      emAnalise: Boolean(org.verificacao?.pedidoEm),
    },
    meuPapel: texto(membro.papel) || '',
    meuStatus: texto(membro.status) || '',
  };
}

export const nomeDaEmpresa = (org: Pick<DadosOrganizacao, 'nomeFantasia' | 'razaoSocial'>) => org.nomeFantasia || org.razaoSocial;

// ---------------------------------------------------------
// Textos
// ---------------------------------------------------------
export const NOME_PAPEL: Readonly<Record<PapelOrganizacao, string>> = Object.freeze({
  dono: 'Dono',
  gestor: 'Gestor',
  operador: 'Operador',
  financeiro: 'Financeiro',
});

export const nomePapel = (papel: string) => NOME_PAPEL[papel as PapelOrganizacao] || 'Membro';

/** O que cada papel pode fazer, em frases curtas (deriva da matriz de permissões). */
export function oQuePodeFazer(papel: string): string[] {
  const pode = (p: Parameters<typeof temPermissaoOrganizacao>[1]) => temPermissaoOrganizacao(papel, p);
  const itens: string[] = [];
  if (pode('org.ver')) itens.push('Ver os dados da empresa');
  if (pode('org.editar')) itens.push('Editar os dados e os módulos da empresa');
  if (pode('operacoes.publicar')) itens.push('Publicar fretes e solicitações');
  if (pode('membros.gerir_lideranca')) itens.push('Gerenciar toda a equipe, inclusive donos e gestores');
  else if (pode('membros.gerir_equipe')) itens.push('Gerenciar operadores e financeiro');
  if (pode('financeiro.ver')) itens.push('Acompanhar o financeiro');
  return itens;
}

export function situacaoVerificacao(status: string): { rotulo: string; texto: string; tom: 'ok' | 'atencao' | 'erro' } {
  switch (status) {
    case 'aprovada':
      return { rotulo: 'Verificada', texto: 'Empresa verificada pela equipe FRETOGO.', tom: 'ok' };
    case 'recusada':
      return { rotulo: 'Não aprovada', texto: 'A verificação não foi aprovada. Fale com o suporte para revisar.', tom: 'erro' };
    case 'suspensa':
      return { rotulo: 'Suspensa', texto: 'A empresa está suspensa. Fale com o suporte.', tom: 'erro' };
    default:
      return {
        rotulo: 'Em análise',
        texto: 'Os dados da empresa ainda não foram verificados. A publicação de fretes continua funcionando normalmente.',
        tom: 'atencao',
      };
  }
}

export function formatarDocumento(tipo: string, documento: string): string {
  const d = (documento || '').replace(/\D/g, '');
  if (tipo === 'CNPJ' && d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (tipo === 'CPF' && d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return d;
}

export function formatarTelefone(telefone: string | null): string {
  const d = (telefone || '').replace(/\D/g, '');
  if (d.length === 11) return d.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  if (d.length === 10) return d.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  return d;
}

// ---------------------------------------------------------
// Publicar oportunidade (fase E3, T9)
// ---------------------------------------------------------
export interface OpcaoDePublicacao {
  id: 'frete' | 'motorista' | 'ajudantes';
  titulo: string;
  descricao: string;
  /** Quem recebe a oportunidade (cada modalidade vai para um feed só). */
  publico: string;
  /** Rota do formulário; null quando a pessoa não pode usar a opção. */
  destino: string | null;
  /** Por que não pode (null quando pode). */
  motivo: string | null;
  /** Quem pode editar a empresa ativa a opção nos dados. */
  podeAtivar: boolean;
}

/**
 * As três modalidades de contratação, cada uma com o formulário próprio:
 * frete (fluxo atual do /cliente, pagamento pelo Mercado Pago), motorista sem
 * veículo (vagas da T5) e ajudantes (vagas da T9).
 */
export function opcoesDePublicacao(org: Pick<DadosOrganizacao, 'id' | 'capacidades' | 'meuPapel' | 'meuStatus'>): OpcaoDePublicacao[] {
  const ativo = org.meuStatus === 'ativo';
  const publica = ativo && temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar');
  const podeAtivar = ativo && temPermissaoOrganizacao(org.meuPapel, 'org.editar');
  const c = org.capacidades;
  const opcao = (
    id: OpcaoDePublicacao['id'], titulo: string, descricao: string, publico: string, chave: Capacidade, destino: string,
  ): OpcaoDePublicacao => {
    const capacidade = c[chave] === true;
    const nomeCapacidade = INFO_CAPACIDADE[chave].titulo;
    const motivo = !ativo
      ? 'Seu acesso a esta empresa não está ativo.'
      : !capacidade
        ? `A empresa não tem ativada a opção "${nomeCapacidade}".`
        : !publica
          ? 'Seu papel nesta empresa não permite publicar.'
          : null;
    return { id, titulo, descricao, publico, destino: motivo ? null : destino, motivo, podeAtivar: !capacidade && podeAtivar };
  };
  return [
    opcao('frete', 'Publicar frete', 'Transportar uma carga de um lugar a outro. Preço por viagem e pagamento pelo Mercado Pago, como hoje.',
      'Transportadores com veículo próprio e empresas com frota.', 'contrataFrete', `/cliente?org=${org.id}`),
    opcao('motorista', 'Contratar motorista sem veículo', 'Motorista com a CNH certa para dirigir o veículo da empresa, por dia ou período.',
      'Motoristas sem veículo com a CNH aprovada pela Torre.', 'contrataMotorista', `/empresa/${org.id}/vagas`),
    opcao('ajudantes', 'Solicitar ajudantes', 'Equipe para carga, descarga, conferência e separação, por diária, com datas e turno.',
      'Ajudantes com cadastro aprovado, na região e livres no turno.', 'contrataAjudante', `/empresa/${org.id}/ajudantes`),
  ];
}

// ---------------------------------------------------------
// Painel
// ---------------------------------------------------------
export interface CartaoPainel {
  id: 'publicar_oportunidade' | 'publicar_frete' | 'contratar_motorista' | 'solicitar_ajudantes' | 'oportunidades' | 'minha_frota' | 'motoristas_frota' | 'fretes_frota' | 'prestar_servicos' | 'contratos' | 'equipe' | 'financeiro' | 'minha_empresa' | 'configuracoes';
  titulo: string;
  descricao: string;
  /** Rota interna; null quando ainda não existe (em breve). */
  destino: string | null;
}

/**
 * Cartões do painel conforme as capacidades da empresa e o papel da pessoa.
 * Nada que a pessoa não possa usar aparece; o que ainda não existe vem com
 * destino null e a tela mostra "Em breve". Empresa sem frota não vê "Minha frota".
 */
export function cartoesDoPainel(org: Pick<DadosOrganizacao, 'id' | 'capacidades' | 'meuPapel' | 'meuStatus'>): CartaoPainel[] {
  if (org.meuStatus !== 'ativo') return [];
  const papel = org.meuPapel;
  const pode = (p: Parameters<typeof temPermissaoOrganizacao>[1]) => temPermissaoOrganizacao(papel, p);
  const publica = pode('operacoes.publicar');
  const c = org.capacidades;
  const cartoes: CartaoPainel[] = [];

  // Fase E3 (T9): entrada única para as três modalidades de contratação.
  if (publica && (c.contrataFrete || c.contrataMotorista || c.contrataAjudante)) {
    cartoes.push({
      id: 'publicar_oportunidade',
      titulo: 'Publicar oportunidade',
      descricao: 'Escolha o que a empresa precisa: frete, motorista para o seu veículo ou ajudantes.',
      destino: `/empresa/${org.id}/publicar`,
    });
  }
  if (publica && c.contrataFrete) {
    cartoes.push({
      id: 'publicar_frete',
      titulo: 'Publicar frete',
      descricao: 'Abre a publicação de frete que você já usa, em nome desta empresa, com pagamento pelo Mercado Pago.',
      destino: `/cliente?org=${org.id}`,
    });
  }
  if (publica && c.contrataMotorista) {
    cartoes.push({
      id: 'contratar_motorista',
      titulo: 'Contratar motorista',
      descricao: 'Motorista com a CNH certa para dirigir o veículo da empresa, por dia, viagem ou período.',
      destino: `/empresa/${org.id}/vagas`,
    });
  }
  if (publica && c.contrataAjudante) {
    cartoes.push({
      id: 'solicitar_ajudantes',
      titulo: 'Solicitar ajudantes',
      descricao: 'Ajudantes e equipes para carga, descarga e conferência, por diária.',
      destino: `/empresa/${org.id}/ajudantes`,
    });
  }
  // Etapa 1.5: os fretes da empresa contratante têm lista própria; qualquer
  // membro ativo consulta (as regras liberam a leitura para membro ativo).
  if (c.contrataFrete) {
    cartoes.push({
      id: 'oportunidades',
      titulo: 'Minhas oportunidades',
      descricao: 'Fretes publicados em nome da empresa por toda a equipe. Vagas de motorista e de ajudantes entram aqui quando abrirem.',
      destino: `/empresa/${org.id}/fretes`,
    });
  } else if (publica && (c.contrataMotorista || c.contrataAjudante)) {
    cartoes.push({
      id: 'oportunidades',
      titulo: 'Minhas oportunidades',
      descricao: 'Vagas de motorista e de ajudantes da equipe em um só lugar.',
      destino: null,
    });
  }
  // Fase E4 (E4-2): histórico dos contratos de motoristas e ajudantes (consulta
  // para todo membro ativo; concluir e avaliar continuam com quem publica).
  if (c.contrataMotorista || c.contrataAjudante) {
    cartoes.push({
      id: 'contratos',
      titulo: 'Contratos',
      descricao: 'Motoristas e ajudantes contratados: presença de cada dia, conclusão e avaliações.',
      destino: `/empresa/${org.id}/contratos`,
    });
  }
  if (c.prestaFrete) {
    // Fase E3 (T4): frota e motoristas vinculados (consulta para todo membro ativo;
    // cadastro só para dono e gestor, conferido no servidor).
    cartoes.push({ id: 'minha_frota', titulo: 'Minha frota', descricao: 'Veículos da empresa, com a CNH exigida e a análise da Torre.', destino: `/empresa/${org.id}/frota` });
    cartoes.push({ id: 'motoristas_frota', titulo: 'Motoristas da frota', descricao: 'Convide motoristas e veja quais veículos cada um pode dirigir.', destino: `/empresa/${org.id}/motoristas` });
    cartoes.push({ id: 'fretes_frota', titulo: 'Fretes para minha frota', descricao: 'Fretes pagos compatíveis com os seus veículos aprovados.', destino: `/empresa/${org.id}/fretes-frota` });
  }
  if (c.prestaServico) {
    cartoes.push({
      id: 'prestar_servicos',
      titulo: 'Prestar serviços',
      descricao: 'Oportunidades para a sua equipe atender outras empresas.',
      destino: null,
    });
  }
  if (pode('membros.ver')) {
    cartoes.push({ id: 'equipe', titulo: 'Minha equipe', descricao: 'Quem faz parte da empresa e o que cada um pode fazer.', destino: `/empresa/${org.id}/equipe` });
  }
  if (pode('financeiro.ver')) {
    cartoes.push({ id: 'financeiro', titulo: 'Financeiro', descricao: 'Valores combinados de Serviços e de Fretes, cada mercado separado.', destino: `/empresa/${org.id}/financeiro` });
  }
  if (pode('org.ver')) {
    cartoes.push({ id: 'minha_empresa', titulo: 'Minha empresa', descricao: 'Dados de cadastro e situação da verificação.', destino: `/empresa/${org.id}/dados` });
  }
  if (pode('org.editar')) {
    cartoes.push({ id: 'configuracoes', titulo: 'Configurações', descricao: 'Editar dados e o que a empresa faz na plataforma.', destino: `/empresa/${org.id}/configuracoes` });
  }
  return cartoes;
}

// ---------------------------------------------------------
// Equipe
// ---------------------------------------------------------
/** Papéis que a pessoa pode dar a alguém novo. */
export function papeisAtribuiveis(papelAtor: string): PapelOrganizacao[] {
  return PAPEIS_ORGANIZACAO.filter(p => podeGerirMembroOrganizacao(papelAtor, null, p));
}

export interface AcoesSobreMembro {
  /** Papéis para os quais pode mudar este membro (sem o atual). */
  papeis: PapelOrganizacao[];
  suspender: boolean;
  reativar: boolean;
  remover: boolean;
}

export const SEM_ACOES: AcoesSobreMembro = Object.freeze({ papeis: [], suspender: false, reativar: false, remover: false }) as AcoesSobreMembro;

/**
 * O que quem tem `papelAtor` pode fazer com `alvo`. Ninguém altera o próprio
 * vínculo. A regra de "pelo menos um dono ativo" é conferida pelo servidor.
 */
export function acoesSobreMembro(papelAtor: string, uidAtor: string | null, alvo: MembroOrganizacao): AcoesSobreMembro {
  if (!uidAtor || alvo.uid === uidAtor) return SEM_ACOES;
  if (!podeGerirMembroOrganizacao(papelAtor, alvo.papel, null)) return SEM_ACOES;
  return {
    papeis: PAPEIS_ORGANIZACAO.filter(p => p !== alvo.papel && podeGerirMembroOrganizacao(papelAtor, alvo.papel, p)),
    suspender: alvo.status === 'ativo',
    reativar: alvo.status === 'suspenso',
    remover: true,
  };
}

// ---------------------------------------------------------
// Erros das Cloud Functions
// ---------------------------------------------------------
const CODIGOS_COM_MENSAGEM = ['invalid-argument', 'failed-precondition', 'already-exists', 'permission-denied', 'not-found', 'resource-exhausted'];

/** Mensagem para a pessoa: a do servidor (já em português) ou uma genérica. */
export function mensagemDeErro(erro: unknown, padrao = 'Não foi possível concluir agora. Tente de novo em instantes.'): string {
  const e = erro as { code?: string; message?: string };
  const codigo = String(e?.code || '').replace(/^functions\//, '');
  if (CODIGOS_COM_MENSAGEM.includes(codigo) && e?.message) return e.message;
  if (codigo === 'unavailable' || codigo === 'deadline-exceeded') return 'Sem conexão com o servidor. Tente de novo em instantes.';
  return padrao;
}
