// Regras do script que separa o Preview da Vercel para a homologação.
import { describe, it, expect } from 'vitest';
// @ts-expect-error script .mjs sem tipos
import { configuracaoPreview, compartilhadas } from '../../scripts/vercel-homologacao.mjs';

const OK = {
  HML_VITE_FB_API_KEY: `AIza${'a'.repeat(35)}`,
  HML_VITE_FB_APP_ID: '1:1019790136177:web:0123abcd',
  HML_VITE_FB_STORAGE_BUCKET: 'fretogo-homologacao.firebasestorage.app',
  HML_VITE_FIREBASE_VAPID_KEY: 'B'.repeat(87),
};

describe('vercel-homologacao: configuração do Preview', () => {
  it('monta os 8 valores do projeto de homologação, nunca o de produção', () => {
    const { valores, problemas } = configuracaoPreview(OK);
    expect(problemas).toEqual([]);
    expect(valores.VITE_FB_PROJECT_ID).toBe('fretogo-homologacao');
    expect(valores.VITE_FB_AUTH_DOMAIN).toBe('fretogo-homologacao.firebaseapp.com');
    expect(valores.VITE_FB_MESSAGING_SENDER_ID).toBe('1019790136177');
    expect(Object.keys(valores)).toHaveLength(8);
    expect(JSON.stringify(valores)).not.toContain('fretemax-4b257');
  });

  it('recusa valores de outro projeto ou fora do formato', () => {
    expect(configuracaoPreview({}).problemas).toHaveLength(4);
    expect(configuracaoPreview({ ...OK, HML_VITE_FB_APP_ID: '1:999:web:abc' }).problemas.join()).toMatch(/APP_ID/);
    expect(configuracaoPreview({ ...OK, HML_VITE_FB_STORAGE_BUCKET: 'fretemax-4b257.appspot.com' }).problemas.length).toBeGreaterThan(0);
    expect(configuracaoPreview({ ...OK, HML_VITE_FB_API_KEY: 'chave' }).problemas.join()).toMatch(/API_KEY/);
  });

  it('só separa variável que vale para Preview e Production juntas, sem branch', () => {
    const envs = [
      { key: 'A', target: ['preview', 'production'] },
      { key: 'B', target: ['production'] },
      { key: 'C', target: ['preview'] },
      { key: 'D', target: ['preview', 'production'], gitBranch: 'x' },
    ];
    expect(compartilhadas(envs).map((e: { key: string }) => e.key)).toEqual(['A']);
  });
});
