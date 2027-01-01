// Regras do script que separa o Preview da Vercel para a homologação.
import { describe, it, expect } from 'vitest';
// @ts-expect-error script .mjs sem tipos
import { configuracaoPreview, geraisDePreview, planoDaBranch, conferir, BLOQUEIO, BRANCH_HOMOLOGACAO } from '../../scripts/vercel-homologacao.mjs';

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
    expect(configuracaoPreview({}).problemas).toHaveLength(3);
    expect(configuracaoPreview({}).valores.VITE_FB_STORAGE_BUCKET).toBe('fretogo-homologacao.firebasestorage.app');
    expect(configuracaoPreview({ ...OK, HML_VITE_FB_APP_ID: '1:999:web:abc' }).problemas.join()).toMatch(/APP_ID/);
    expect(configuracaoPreview({ ...OK, HML_VITE_FB_STORAGE_BUCKET: 'fretemax-4b257.appspot.com' }).problemas.length).toBeGreaterThan(0);
    expect(configuracaoPreview({ ...OK, HML_VITE_FB_API_KEY: 'chave' }).problemas.join()).toMatch(/API_KEY/);
  });

  it('nunca altera variável existente: só cria na branch de homologação', () => {
    const envs = [
      { id: '1', key: 'VITE_FB_API_KEY', target: ['preview', 'production'] },
      { id: '2', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['production', 'preview'] },
      { id: '3', key: 'VITE_GOOGLE_MAPS_KEY', target: ['production'] },
      { id: '4', key: 'MP_ACCESS_TOKEN', target: ['preview', 'production'] },
    ];
    const { valores } = configuracaoPreview(OK);
    const { criar } = planoDaBranch(envs, valores);
    expect(criar.filter((c: { origem: string }) => c.origem === 'config')).toHaveLength(8);
    const bloqueios = criar.filter((c: { origem: string }) => c.origem === 'bloqueio');
    expect(bloqueios.map((c: { key: string }) => c.key).sort()).toEqual(['FIREBASE_ADMIN_CREDENTIAL', 'MP_ACCESS_TOKEN']);
    expect(bloqueios.every((c: { value: string }) => c.value === BLOQUEIO)).toBe(true);
    expect(geraisDePreview(envs).map((e: { key: string }) => e.key)).not.toContain('VITE_GOOGLE_MAPS_KEY');
  });

  it('não recria o que a branch já tem (ex.: credencial trocada pelo responsável)', () => {
    const envs = [
      { id: '2', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['production', 'preview'] },
      { id: '9', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['preview'], gitBranch: BRANCH_HOMOLOGACAO },
    ];
    expect(planoDaBranch(envs, {}).criar).toEqual([]);
  });

  it('a conferência acusa variável existente alterada e segredo de produção herdado', () => {
    const antes = [{ id: '2', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['production', 'preview'], updatedAt: 1 }];
    expect(conferir(antes, antes).join()).toMatch(/sem versão na branch/);
    const ok = [...antes, { id: '9', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['preview'], gitBranch: BRANCH_HOMOLOGACAO }];
    expect(conferir(antes, ok)).toEqual([]);
    expect(conferir(antes, [{ ...antes[0], target: ['production'] }, ok[1]]).join()).toMatch(/foi alterada/);
    expect(conferir(antes, [ok[1]]).join()).toMatch(/sumiu/);
  });

  it('no modo só bloqueio, a conferência olha só as chaves bloqueadas', () => {
    const antes = [
      { id: '1', key: 'VITE_FB_API_KEY', target: ['preview', 'production'] },
      { id: '2', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['production', 'preview'] },
    ];
    const depois = [...antes, { id: '9', key: 'FIREBASE_ADMIN_CREDENTIAL', target: ['preview'], gitBranch: BRANCH_HOMOLOGACAO }];
    expect(conferir(antes, depois, BRANCH_HOMOLOGACAO, ['FIREBASE_ADMIN_CREDENTIAL'])).toEqual([]);
    expect(conferir(antes, depois).join()).toMatch(/VITE_FB_API_KEY sem versão/);
  });

  it('chave do Maps do navegador: modo próprio, formato conferido, só na branch', async () => {
    const m = await import('../../scripts/vercel-homologacao.mjs');
    expect(m.configuracaoMaps({}).problemas).toHaveLength(1);
    expect(m.configuracaoMaps({ HML_VITE_GOOGLE_MAPS_KEY: 'x' }).problemas).toHaveLength(1);
    const ok = m.configuracaoMaps({ HML_VITE_GOOGLE_MAPS_KEY: 'AIza' + 'C'.repeat(35) });
    expect(ok.problemas).toEqual([]);
    const plano = m.planoDaBranch([{ id: '1', key: 'VITE_GOOGLE_MAPS_KEY', target: ['production'] }], ok.valores);
    expect(plano.criar.filter((c: { origem: string }) => c.origem === 'config').map((c: { key: string }) => c.key)).toEqual(['VITE_GOOGLE_MAPS_KEY', 'VITE_MAPS_NOVO']);
  });
});
