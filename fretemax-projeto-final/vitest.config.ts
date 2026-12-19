// =========================================================
// NOME DO ARQUIVO: vitest.config.ts
// Configuração de testes isolada do build (não carrega o plugin PWA).
// - tests/unit  → testes rápidos, sem emulador
// - tests/rules → regras do Firestore, exigem o emulador (npm run test:rules)
// =========================================================

import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 30000,
    // Os testes de regras compartilham o mesmo emulador: executar em série.
    fileParallelism: false,
  },
});
