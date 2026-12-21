// =========================================================
// Etapa 0.4: identificação de administradores (Torre) e QA.
// Garante que as quatro camadas usam as mesmas regras e as mesmas listas
// de transição, e que o claim é a fonte principal. Não acessa rede.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import path from 'path';
import * as app from '../../src/lib/autorizacao';
import * as api from '../../api/_lib/autorizacao.js';
import { planejarClaims, lerArgumentos, validarOpcoes, mascararUid, mascararEmail, resumirClaims } from '../../scripts/permissoes-admin.mjs';

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));
const fn = requireFn('./lib/autorizacao.js');
const raiz = path.resolve(__dirname, '../..');
const ler = (arquivo: string) => readFileSync(path.join(raiz, arquivo), 'utf8');

function listasDasRegras() {
  const regras = ler('firestore.rules');
  const blocoAdmin = regras.slice(regras.indexOf('function isAdmin()'), regras.indexOf('function isQATester()'));
  const blocoQA = regras.slice(regras.indexOf('function isQATester()'), regras.indexOf('function isApprovedDriver()'));
  return {
    uids: [...blocoAdmin.matchAll(/"([^"]+)"/g)].map(m => m[1]),
    emails: [...blocoQA.matchAll(/request\.auth\.token\.email == "([^"]+)"/g)].map(m => m[1].toLowerCase()),
  };
}

describe('listas de transição iguais em todas as camadas', () => {
  it('Functions, /api, app e regras têm o mesmo UID legado da Torre', () => {
    expect(fn.ADMIN_UIDS_LEGADOS).toHaveLength(1);
    expect([...api.ADMIN_UIDS_LEGADOS]).toEqual([...fn.ADMIN_UIDS_LEGADOS]);
    expect([...app.ADMIN_UIDS_LEGADOS]).toEqual([...fn.ADMIN_UIDS_LEGADOS]);
    expect(listasDasRegras().uids).toEqual([...fn.ADMIN_UIDS_LEGADOS]);
  });

  it('Functions, /api, app e regras têm os mesmos e-mails legados de QA', () => {
    expect([...api.QA_EMAILS_LEGADOS]).toEqual([...fn.QA_EMAILS_LEGADOS]);
    expect([...app.QA_EMAILS_LEGADOS]).toEqual([...fn.QA_EMAILS_LEGADOS]);
    expect(listasDasRegras().emails).toEqual([...fn.QA_EMAILS_LEGADOS]);
  });

  it('nenhum arquivo fora dos módulos de autorização repete o UID ou os e-mails', () => {
    const arquivos = [
      'api/pagamento.js', 'api/reembolso.js', 'api/webhook.js',
      'src/services/paymentService.ts', 'src/pages/Motorista.tsx', 'src/pages/Admin.tsx',
      'src/pages/Cliente.tsx', 'functions/index.js',
    ];
    for (const arquivo of arquivos) {
      const conteudo = ler(arquivo).toLowerCase();
      for (const valor of [...fn.ADMIN_UIDS_LEGADOS, ...fn.QA_EMAILS_LEGADOS]) {
        expect(conteudo.includes(valor.toLowerCase()), `${arquivo} ainda contém um identificador fixo`).toBe(false);
      }
    }
  });
});

describe('regras de decisão', () => {
  const uidLegado = fn.ADMIN_UIDS_LEGADOS[0];
  const emailQA = fn.QA_EMAILS_LEGADOS[0];

  it('Torre: claim admin === true ou UID legado; nada mais', () => {
    expect(fn.isAdminAuth({ uid: 'u1', token: { admin: true } })).toBe(true);
    expect(fn.isAdminAuth({ uid: uidLegado, token: {} })).toBe(true);
    for (const token of [{}, { admin: false }, { admin: 'true' }, { role: 'admin' }, { isQA: true }]) {
      expect(fn.isAdminAuth({ uid: 'u1', token })).toBe(false);
    }
    expect(fn.isAdminAuth(null)).toBe(false);

    expect(api.isAdminToken({ uid: 'u1', admin: true })).toBe(true);
    expect(api.isAdminToken({ uid: uidLegado })).toBe(true);
    expect(api.isAdminToken({ uid: 'u1', admin: 'true' })).toBe(false);

    expect(app.isAdminUsuario({ uid: 'u1', email: null, emailVerified: false }, { admin: true })).toBe(true);
    expect(app.isAdminUsuario({ uid: uidLegado, email: null, emailVerified: false }, {})).toBe(true);
    expect(app.isAdminUsuario({ uid: 'u1', email: null, emailVerified: false }, { admin: 1 })).toBe(false);
    expect(app.isAdminUsuario(null, { admin: true })).toBe(false);
  });

  it('QA: claim isQA === true ou e-mail legado verificado', () => {
    expect(fn.isQAAuth({ uid: 'u1', token: { isQA: true } })).toBe(true);
    expect(fn.isQAAuth({ uid: 'u1', token: { email: emailQA.toUpperCase(), email_verified: true } })).toBe(true);
    expect(fn.isQAAuth({ uid: 'u1', token: { email: emailQA, email_verified: false } })).toBe(false);
    expect(fn.isQAAuth({ uid: 'u1', token: { isQA: 'true' } })).toBe(false);

    expect(api.isQAToken({ uid: 'u1', isQA: true })).toBe(true);
    expect(api.isQAToken({ uid: 'u1', email: emailQA, email_verified: true })).toBe(true);
    expect(api.isQAToken({ uid: 'u1', email: emailQA })).toBe(false);

    expect(app.isQAUsuario({ uid: 'u1', email: emailQA, emailVerified: true }, {})).toBe(true);
    expect(app.isQAUsuario({ uid: 'u1', email: emailQA, emailVerified: false }, {})).toBe(false);
  });
});

describe('scripts/permissoes-admin.mjs (sem acesso ao Firebase)', () => {
  it('conceder e revogar preservam os outros claims', () => {
    expect(planejarClaims({ isQA: true }, 'conceder', 'admin'))
      .toEqual({ antes: { isQA: true }, depois: { isQA: true, admin: true }, mudou: true });
    expect(planejarClaims({ isQA: true, admin: true }, 'revogar', 'admin'))
      .toEqual({ antes: { isQA: true, admin: true }, depois: { isQA: true }, mudou: true });
    expect(planejarClaims({ admin: true }, 'conceder', 'admin').mudou).toBe(false);
  });

  it('valida ação, papel, projeto, alvo e operador', () => {
    const base = ['--projeto', 'demo-fretogo', '--uid', 'u1'];
    expect(() => validarOpcoes(lerArgumentos(['apagar', ...base]))).toThrow(/Ação inválida/);
    expect(() => validarOpcoes(lerArgumentos(['conceder', ...base, '--papel', 'root']))).toThrow(/--papel/);
    expect(() => validarOpcoes(lerArgumentos(['consultar', '--uid', 'u1']))).toThrow(/--projeto/);
    expect(() => validarOpcoes(lerArgumentos(['consultar', '--projeto', 'demo-fretogo']))).toThrow(/--uid ou --email/);
    expect(() => validarOpcoes(lerArgumentos(['consultar', '--projeto', 'outro-projeto', '--uid', 'u1']))).toThrow(/Projeto desconhecido/);
    expect(validarOpcoes(lerArgumentos(['consultar', '--projeto', 'fretemax-4b257', '--uid', 'u1'])).projeto).toBe('fretemax-4b257');
    expect(() => validarOpcoes(lerArgumentos(['conceder', ...base, '--papel', 'admin', '--confirmar']))).toThrow(/--operador/);
    expect(validarOpcoes(lerArgumentos(['conceder', ...base, '--papel', 'admin'])).confirmar).toBe(false);
  });

  it('a saída não mostra UID, e-mail nem claims fora da plataforma', () => {
    const uid = 'AbCdEfGhIjKlMnOpQrStUvWxYz12';
    expect(mascararUid(uid)).toBe('AbCd…(28 caracteres)');
    expect(mascararUid(uid)).not.toContain('EfGh');
    expect(mascararEmail('fulano.silva@exemplo.com')).toBe('f***@exemplo.com');
    expect(mascararEmail(null)).toBe('(sem e-mail)');
    const resumo = resumirClaims({ admin: true, cpf: '12345678900' });
    expect(resumo).toBe('admin (Torre): SIM | isQA: não | outros claims: 1');
    expect(resumo).not.toContain('12345678900');
    expect(resumirClaims(undefined)).toBe('admin (Torre): não | isQA: não | outros claims: 0');
  });
});
