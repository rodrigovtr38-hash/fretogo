// =========================================================
// NOME DO ARQUIVO: src/lib/autorizacao.ts
// Etapa 0.4: identificação única de administradores (Torre) e contas de QA.
//
// Fonte principal: custom claims do Firebase Auth
//   - admin: true  → Torre de Controle
//   - isQA:  true  → conta de homologação
// Os claims são atribuídos pelo script scripts/permissoes-admin.mjs.
//
// TRANSIÇÃO: o UID e os e-mails abaixo são os que já estavam fixos no código
// antes desta etapa. Continuam aceitos para não bloquear a Torre enquanto os
// claims não forem confirmados em produção. Remover depois dessa confirmação.
// As mesmas listas existem em functions/lib/autorizacao.js, api/_lib/autorizacao.js,
// src/lib/autorizacao.ts e firestore.rules; o teste
// tests/unit/autorizacao.test.ts falha se elas divergirem.
//
// No app esta checagem só decide o que mostrar. Quem protege os dados são as
// regras do Firestore, as Cloud Functions e o /api.
// =========================================================

import type { User } from 'firebase/auth';

export const ADMIN_UIDS_LEGADOS: readonly string[] = Object.freeze(['uV1yeZoGfhZTRWDVL1CnMW6b6NY2']);
export const QA_EMAILS_LEGADOS: readonly string[] = Object.freeze([
  'contato@fretogo.com.br',
  'rodrigovtr38@gmail.com',
]);

type Claims = Record<string, unknown> | null | undefined;
type UsuarioBasico = Pick<User, 'uid' | 'email' | 'emailVerified'> | null | undefined;

export const isAdminUsuario = (user: UsuarioBasico, claims?: Claims): boolean => {
  if (!user?.uid) return false;
  return claims?.admin === true || ADMIN_UIDS_LEGADOS.includes(user.uid);
};

export const isQAUsuario = (user: UsuarioBasico, claims?: Claims): boolean => {
  if (!user?.uid) return false;
  if (claims?.isQA === true) return true;
  const email = String(user.email || '').trim().toLowerCase();
  return user.emailVerified === true && QA_EMAILS_LEGADOS.includes(email);
};

/** Lê os claims atuais do usuário (força renovação do token se pedido). */
export const lerClaims = async (user: User | null | undefined, renovar = false): Promise<Record<string, unknown>> => {
  if (!user) return {};
  try {
    const resultado = await user.getIdTokenResult(renovar);
    return (resultado?.claims || {}) as Record<string, unknown>;
  } catch {
    return {};
  }
};
