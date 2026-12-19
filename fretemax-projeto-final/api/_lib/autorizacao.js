// =========================================================
// NOME DO ARQUIVO: api/_lib/autorizacao.js
// (pasta com "_": a Vercel não publica este arquivo como rota)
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
// =========================================================

export const ADMIN_UIDS_LEGADOS = Object.freeze(['uV1yeZoGfhZTRWDVL1CnMW6b6NY2']);
export const QA_EMAILS_LEGADOS = Object.freeze([
  'contato@fretogo.com.br',
  'rodrigovtr38@gmail.com',
]);

/** decodedToken: resultado de auth.verifyIdToken (claims no nível raiz). */
export function isAdminToken(decodedToken) {
  if (!decodedToken || !decodedToken.uid) return false;
  return decodedToken.admin === true || ADMIN_UIDS_LEGADOS.includes(decodedToken.uid);
}

export function isQAToken(decodedToken) {
  if (!decodedToken || !decodedToken.uid) return false;
  if (decodedToken.isQA === true) return true;
  const email = String(decodedToken.email || '').trim().toLowerCase();
  return decodedToken.email_verified === true && QA_EMAILS_LEGADOS.includes(email);
}
