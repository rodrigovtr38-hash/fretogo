// =========================================================
// NOME DO ARQUIVO: src/publico/disponibilidade.ts
// Etapa COM-7: situação real de cada funcionalidade, num lugar só.
//
// As páginas públicas tiram daqui o selo de cada recurso:
// - "Disponível": só o que está integrado na main, com as regras do Firestore
//   publicadas no ambiente oficial e homologado em produção (com evidência);
// - "Em homologação": desenvolvido (em branch ou já na main), mas sem regras
//   publicadas ou sem homologação no ambiente oficial;
// - "Em breve": ainda não desenvolvido.
// Enquanto REGRAS_OFICIAIS for 'bloqueio_total', nenhuma entrada pode estar
// em 'producao' (nem o fluxo original de Fretes: as regras publicadas hoje
// bloqueiam o app inteiro). tests/unit/com7.test.tsx impede a volta disso.
// Ao lançar cada grupo (docs/plano-lancamento-producao.md), troque o nível
// aqui, com a evidência da homologação; a matriz do plano acompanha.
// =========================================================

/** Do menos ao mais avançado. */
export type Nivel =
  | 'planejado'     // ainda não desenvolvido
  | 'branch'        // desenvolvido em branch, com PR aberto
  | 'main'          // integrado na main (publicado na Vercel), mas sem regras ou sem homologação
  | 'producao';     // integrado, regras publicadas e homologado no ambiente oficial

/**
 * Situação das regras do Firestore no projeto oficial (fretemax-4b257).
 * Mesma informação da seção 1 de docs/plano-lancamento-producao.md (o teste
 * compara). Só o responsável publica regras; mudar este valor exige P1.
 */
export type SituacaoRegras = 'bloqueio_total' | 'P1' | 'P2' | 'P3' | 'P4';
export const REGRAS_OFICIAIS: SituacaoRegras = 'bloqueio_total';

/** Evidência obrigatória para uma entrada em 'producao'. */
export interface Homologacao { data: string; regras: Exclude<SituacaoRegras, 'bloqueio_total'>; evidencia: string }

export type Mercado = 'fretes' | 'servicos' | 'comum';

export interface Funcionalidade {
  id: string;
  mercado: Mercado;
  titulo: string;
  nivel: Nivel;
  /** Em que etapa do plano de lançamento ela fica acessível ao público. */
  liberacao: string;
  /** Só em 'producao': quando e como foi homologada no ambiente oficial. */
  homologacao?: Homologacao;
}

export const FUNCIONALIDADES: ReadonlyArray<Funcionalidade> = Object.freeze([
  // Fretes por viagem (fluxo original, operação acompanhada). O código está na
  // main, mas as regras publicadas bloqueiam o app: fica em homologação até P1.
  { id: 'frete-publicar', mercado: 'fretes', titulo: 'Publicar frete com preço na hora e pagamento pelo Mercado Pago', nivel: 'main', liberacao: 'Grupo 2 + regras P1 + homologação em produção' },
  { id: 'frete-motorista', mercado: 'fretes', titulo: 'Transportador com veículo recebe fretes da sua categoria', nivel: 'main', liberacao: 'Grupo 2 + regras P1 + homologação em produção' },
  { id: 'frete-acompanhar', mercado: 'fretes', titulo: 'Coleta e entrega com PIN, foto e mapa', nivel: 'main', liberacao: 'Grupo 2 + regras P1 + homologação em produção' },
  { id: 'frete-empresa', mercado: 'fretes', titulo: 'Publicar frete em nome da empresa, com a equipe', nivel: 'branch', liberacao: 'Grupo 2 + regras P1' },
  { id: 'frete-frota', mercado: 'fretes', titulo: 'Transportadora com frota: veículos, motoristas vinculados e fretes para a frota', nivel: 'branch', liberacao: 'Grupo 7 + regras P2' },
  { id: 'frete-mural', mercado: 'fretes', titulo: 'Mural de cargas com propostas e negociação (FRETOGO Conecta)', nivel: 'planejado', liberacao: 'UX-4' },
  // Serviços por período (ajudantes e motoristas sem veículo)
  { id: 'servico-cadastro-empresa', mercado: 'servicos', titulo: 'Cadastro da empresa contratante ou prestadora, com equipe e papéis', nivel: 'branch', liberacao: 'Grupo 2 + regras P1' },
  { id: 'servico-perfil-ajudante', mercado: 'servicos', titulo: 'Perfil do ajudante com funções, região, distância e dias, analisado pela Torre', nivel: 'branch', liberacao: 'Grupo 2 + regras P1' },
  { id: 'servico-perfil-motorista', mercado: 'servicos', titulo: 'Perfil do motorista sem veículo com CNH analisada pela Torre', nivel: 'branch', liberacao: 'Grupo 7 + regras P2' },
  { id: 'servico-publicar', mercado: 'servicos', titulo: 'Empresa publica vaga de ajudante ou de motorista sem veículo', nivel: 'branch', liberacao: 'Grupo 7 + regras P2' },
  { id: 'servico-candidatura', mercado: 'servicos', titulo: 'Feed de vagas compatíveis e candidatura', nivel: 'branch', liberacao: 'Grupo 7 + regras P2' },
  { id: 'servico-contrato', mercado: 'servicos', titulo: 'Seleção e contrato digital assinado pelas duas partes', nivel: 'branch', liberacao: 'Grupo 9 + regras P4' },
  { id: 'servico-presenca', mercado: 'servicos', titulo: 'Registro de chegada e saída com foto, GPS e PIN', nivel: 'branch', liberacao: 'Grupo 9 + regras P4' },
  { id: 'servico-agenda', mercado: 'servicos', titulo: 'Agenda sem choque de horário e lembretes', nivel: 'branch', liberacao: 'Grupo 9 + regras P4' },
  { id: 'servico-avaliacao', mercado: 'servicos', titulo: 'Conclusão e avaliação das duas partes', nivel: 'branch', liberacao: 'Grupo 8 + regras P3' },
  { id: 'servico-fiscal', mercado: 'servicos', titulo: 'Envio e conferência do documento fiscal', nivel: 'branch', liberacao: 'CONT-4 + homologação em produção' },
  { id: 'servico-pagamento', mercado: 'servicos', titulo: 'Pagamento da empresa e repasse ao profissional', nivel: 'planejado', liberacao: 'E5' },
  // Comum aos dois mercados
  { id: 'comum-conta', mercado: 'comum', titulo: 'Conta única com várias atividades', nivel: 'main', liberacao: 'Regras P1' },
  { id: 'comum-app', mercado: 'comum', titulo: 'App instalável no Android e no iPhone', nivel: 'main', liberacao: 'Homologação em aparelho real' },
  { id: 'comum-suporte', mercado: 'comum', titulo: 'Assistente automático com passagem para atendimento humano', nivel: 'planejado', liberacao: 'FTI e E6' },
]);

export type SeloPublico = 'Disponível' | 'Em homologação' | 'Em breve';

export function seloDoNivel(nivel: Nivel): SeloPublico {
  // Trava extra: com o Firestore oficial bloqueado, nada é "Disponível".
  if (nivel === 'producao') return REGRAS_OFICIAIS === 'bloqueio_total' ? 'Em homologação' : 'Disponível';
  if (nivel === 'planejado') return 'Em breve';
  return 'Em homologação';
}

export function funcionalidade(id: string): Funcionalidade {
  const f = FUNCIONALIDADES.find(x => x.id === id);
  if (!f) throw new Error(`Funcionalidade desconhecida: ${id}`);
  return f;
}

export function seloDe(id: string): SeloPublico {
  return seloDoNivel(funcionalidade(id).nivel);
}

/** Texto de apoio de cada selo, mostrado nas páginas. */
export const EXPLICACAO_SELO: Readonly<Record<SeloPublico, string>> = Object.freeze({
  'Disponível': 'Funciona hoje no FRETOGO, homologado em produção.',
  'Em homologação': 'Já desenvolvido e em testes. Abre ao público quando a homologação no ambiente oficial terminar.',
  'Em breve': 'Ainda em desenvolvimento.',
});
