// =========================================================
// NOME DO ARQUIVO: src/lib/permissoesOrganizacao.ts
// Etapa 1.2: matriz de permissões por papel na organização, para o app
// decidir o que MOSTRAR. Quem protege os dados são as regras do Firestore e
// as Cloud Functions (functions/lib/cadastro-regras.js).
//
// Esta matriz é cópia da matriz do servidor. O teste
// tests/unit/conta.test.ts falha se as duas divergirem.
// =========================================================

export const PAPEIS_ORGANIZACAO = ['dono', 'gestor', 'operador', 'financeiro'] as const;
export type PapelOrganizacao = (typeof PAPEIS_ORGANIZACAO)[number];

export type PermissaoOrganizacao =
  | 'org.ver'
  | 'org.editar'
  | 'membros.ver'
  | 'membros.gerir_equipe'
  | 'membros.gerir_lideranca'
  | 'operacoes.publicar'
  | 'financeiro.ver'
  | 'verificacao.solicitar';

export const PERMISSOES_ORGANIZACAO: Readonly<Record<PapelOrganizacao, readonly PermissaoOrganizacao[]>> = Object.freeze({
  dono: Object.freeze(['org.ver', 'org.editar', 'membros.ver', 'membros.gerir_equipe', 'membros.gerir_lideranca', 'operacoes.publicar', 'financeiro.ver', 'verificacao.solicitar'] as const),
  gestor: Object.freeze(['org.ver', 'org.editar', 'membros.ver', 'membros.gerir_equipe', 'operacoes.publicar', 'verificacao.solicitar'] as const),
  operador: Object.freeze(['org.ver', 'operacoes.publicar'] as const),
  financeiro: Object.freeze(['org.ver', 'financeiro.ver'] as const),
});

export const temPermissaoOrganizacao = (papel: unknown, permissao: PermissaoOrganizacao): boolean =>
  typeof papel === 'string'
  && (PAPEIS_ORGANIZACAO as readonly string[]).includes(papel)
  && PERMISSOES_ORGANIZACAO[papel as PapelOrganizacao].includes(permissao);
