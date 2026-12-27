// =========================================================
// NOME DO ARQUIVO: vitest.config.ts
// Configuração de testes isolada do build (não carrega o plugin PWA).
// - tests/unit  → testes rápidos, sem emulador
// - tests/rules → regras do Firestore, exigem o emulador (npm run test:rules)
// - tests/functions → Cloud Functions contra o emulador (npm run test:functions)
// - tests/unit/*.test.tsx → telas e rotas no jsdom (// @vitest-environment jsdom)
// - tests/pwa → dois builds + Chromium (npm run test:pwa)
// =========================================================

import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 20000,
    hookTimeout: 30000,
    // Os testes de regras e de functions usam o emulador: executar em série.
    fileParallelism: false,
  },
});
