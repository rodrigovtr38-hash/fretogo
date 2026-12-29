// =========================================================
// NOME DO ARQUIVO: src/publico/disponibilidade.ts
// Etapa COM-7: situação real de cada funcionalidade, num lugar só.
//
// As páginas públicas tiram daqui o selo de cada recurso. Só o que está
// homologado em produção aparece como "Disponível". O que já foi feito mas
// ainda não chegou à produção aparece "Em homologação". O que não existe
// aparece "Em breve".
// Ao lançar cada grupo (docs/plano-lancamento-producao.md), troque o nível
// aqui; as páginas e a matriz do plano acompanham (tests/unit/com7.test.tsx).
// =========================================================

/** Do menos ao mais avançado. */
export type Nivel =
  | 'planejado'     // ainda não desenvolvido
  | 'branch'        // desenvolvido em branch, com PR aberto
  | 'main'          // integrado na main (publicado na Vercel), mas sem regras ou sem homologação
  | 'producao';     // homologado em produção

export type Mercado = 'fretes' | 'servicos' | 'comum';

export interface Funcionalidade {
  id: string;
  mercado: Mercado;
  titulo: string;
  nivel: Nivel;
  /** Em que etapa do plano de lançamento ela fica acessível ao público. */
  liberacao: string;
}

export const FUNCIONALIDADES: ReadonlyArray<Funcionalidade> = Object.freeze([
  // Fretes por viagem (fluxo original, operação acompanhada)
  { id: 'frete-publicar', mercado: 'fretes', titulo: 'Publicar frete com preço na hora e pagamento pelo Mercado Pago', nivel: 'producao', liberacao: 'Já em produção (fluxo original); volta a responder com as regras P1' },
  { id: 'frete-motorista', mercado: 'fretes', titulo: 'Transportador com veículo recebe fretes da sua categoria', nivel: 'producao', liberacao: 'Já em produção (fluxo original); volta a responder com as regras P1' },
  { id: 'frete-acompanhar', mercado: 'fretes', titulo: 'Coleta e entrega com PIN, foto e mapa', nivel: 'producao', liberacao: 'Já em produção (fluxo original); volta a responder com as regras P1' },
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
  { id: 'servico-fiscal', mercado: 'servicos', titulo: 'Envio e conferência do documento fiscal', nivel: 'planejado', liberacao: 'CONT-4' },
  { id: 'servico-pagamento', mercado: 'servicos', titulo: 'Pagamento da empresa e repasse ao profissional', nivel: 'planejado', liberacao: 'E5' },
  // Comum aos dois mercados
  { id: 'comum-conta', mercado: 'comum', titulo: 'Conta única com várias atividades', nivel: 'main', liberacao: 'Regras P1' },
  { id: 'comum-app', mercado: 'comum', titulo: 'App instalável no Android e no iPhone', nivel: 'main', liberacao: 'Homologação em aparelho real' },
  { id: 'comum-suporte', mercado: 'comum', titulo: 'Assistente automático com passagem para atendimento humano', nivel: 'planejado', liberacao: 'FTI e E6' },
]);

export type SeloPublico = 'Disponível' | 'Em homologação' | 'Em breve';

export function seloDoNivel(nivel: Nivel): SeloPublico {
  if (nivel === 'producao') return 'Disponível';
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
  'Disponível': 'Já funciona no FRETOGO.',
  'Em homologação': 'Já desenvolvido e em testes. Abre ao público quando a homologação terminar.',
  'Em breve': 'Ainda em desenvolvimento.',
});
