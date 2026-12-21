// =========================================================
// NOME DO ARQUIVO: functions/lib/autorizacao.js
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

const ADMIN_UIDS_LEGADOS = Object.freeze(['uV1yeZoGfhZTRWDVL1CnMW6b6NY2']);
const QA_EMAILS_LEGADOS = Object.freeze([
  'contato@fretogo.com.br',
  'rodrigovtr38@gmail.com',
]);

function emailNormalizado(token) {
  return String(token?.email || '').trim().toLowerCase();
}

/** Torre: claim admin, ou UID legado durante a transição. */
function isAdminAuth(auth) {
  if (!auth || !auth.uid) return false;
  return auth.token?.admin === true || ADMIN_UIDS_LEGADOS.includes(auth.uid);
}

/** QA: claim isQA, ou e-mail legado verificado durante a transição. */
function isQAAuth(auth) {
  if (!auth || !auth.uid) return false;
  const token = auth.token || {};
  if (token.isQA === true) return true;
  return token.email_verified === true && QA_EMAILS_LEGADOS.includes(emailNormalizado(token));
}

module.exports = { ADMIN_UIDS_LEGADOS, QA_EMAILS_LEGADOS, isAdminAuth, isQAAuth };
