// @vitest-environment jsdom
// Etapa COM-1: consentimento de cookies. Nada opcional carrega antes da
// escolha; cada botão grava a escolha certa; a escolha pode ser mudada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  CHAVE_CONSENTIMENTO, SCRIPTS_OPCIONAIS, VERSAO_CONSENTIMENTO,
  criarConsentimento, gravarConsentimento, lerConsentimento, podeCarregar,
} from '../../src/lib/consentimento';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import { useScriptOpcional } from '../../src/publico/consentimento/useScriptOpcional';
import { useConsentimento } from '../../src/publico/consentimento/consentimentoContexto';

function memoria(inicial: Record<string, string> = {}) {
  const dados = { ...inicial };
  return {
    getItem: (k: string) => (k in dados ? dados[k] : null),
    setItem: (k: string, v: string) => { dados[k] = v; },
    dados,
  };
}

describe('regras do consentimento', () => {
  const agora = new Date('2026-12-20T12:00:00Z');

  it('recusar opcionais e aceitar essenciais não liberam nada opcional', () => {
    for (const tipo of ['recusar_opcionais', 'aceitar_essenciais'] as const) {
      const c = criarConsentimento({ tipo }, agora);
      expect(c.categorias).toEqual({ analise: false, publicidade: false });
      expect(podeCarregar(c, 'publicidade')).toBe(false);
    }
  });

  it('aceitar todos libera as duas categorias', () => {
    const c = criarConsentimento({ tipo: 'aceitar_todos' }, agora);
    expect(c).toEqual({ versao: VERSAO_CONSENTIMENTO, categorias: { analise: true, publicidade: true }, data: agora.toISOString() });
  });

  it('personalizar respeita cada categoria e ignora valores não booleanos', () => {
    const c = criarConsentimento({ tipo: 'personalizar', categorias: { publicidade: true } }, agora);
    expect(c.categorias).toEqual({ analise: false, publicidade: true });
  });

  it('sem escolha, nada opcional pode carregar', () => {
    expect(podeCarregar(null, 'publicidade')).toBe(false);
    expect(podeCarregar(null, 'analise')).toBe(false);
  });

  it('grava e lê a escolha', () => {
    const m = memoria();
    const c = criarConsentimento({ tipo: 'aceitar_todos' }, agora);
    expect(gravarConsentimento(m, c)).toBe(true);
    expect(lerConsentimento(m)).toEqual(c);
  });

  it('escolha ilegível, de outra versão ou sem data vale como ausente', () => {
    expect(lerConsentimento(memoria({ [CHAVE_CONSENTIMENTO]: '{quebrado' }))).toBeNull();
    expect(lerConsentimento(memoria({ [CHAVE_CONSENTIMENTO]: JSON.stringify({ versao: 0, categorias: { publicidade: true }, data: 'x' }) }))).toBeNull();
    expect(lerConsentimento(memoria({ [CHAVE_CONSENTIMENTO]: JSON.stringify({ versao: VERSAO_CONSENTIMENTO, categorias: { publicidade: true } }) }))).toBeNull();
    expect(lerConsentimento(null)).toBeNull();
  });

  it('valores não booleanos guardados não liberam categoria', () => {
    const m = memoria({ [CHAVE_CONSENTIMENTO]: JSON.stringify({ versao: VERSAO_CONSENTIMENTO, categorias: { publicidade: 'sim' }, data: 'x' }) });
    expect(podeCarregar(lerConsentimento(m), 'publicidade')).toBe(false);
  });

  it('armazenamento bloqueado não quebra a leitura nem a gravação', () => {
    const bloqueado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(lerConsentimento(bloqueado)).toBeNull();
    expect(gravarConsentimento(bloqueado, criarConsentimento({ tipo: 'aceitar_todos' }))).toBe(false);
  });

  it('o AdSense pertence à categoria publicidade', () => {
    expect(SCRIPTS_OPCIONAIS.adsense.categoria).toBe('publicidade');
    expect(SCRIPTS_OPCIONAIS.adsense.src).toMatch(/^https:\/\/pagead2\.googlesyndication\.com\//);
  });
});

function PaginaDeTeste() {
  useScriptOpcional('adsense');
  const { abrirPreferencias } = useConsentimento();
  return <button type="button" onClick={abrirPreferencias}>Preferências de cookies</button>;
}

function montar() {
  return render(
    <MemoryRouter>
      <ConsentimentoProvider><PaginaDeTeste /></ConsentimentoProvider>
    </MemoryRouter>,
  );
}

const scriptAdsense = () => document.head.querySelector(`script[src="${SCRIPTS_OPCIONAIS.adsense.src}"]`);

describe('aviso de cookies na tela', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.querySelectorAll('script').forEach(s => s.remove());
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('mostra o aviso com as quatro opções e não carrega o AdSense antes da escolha', () => {
    montar();
    expect(screen.getByRole('region', { name: 'Cookies neste site' })).toBeTruthy();
    for (const nome of ['Recusar opcionais', 'Aceitar essenciais', 'Aceitar todos', 'Preferências']) {
      expect(screen.getByRole('button', { name: nome })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Saiba o que usamos' }).getAttribute('href')).toBe('/cookies');
    expect(scriptAdsense()).toBeNull();
  });

  it('"Recusar opcionais" grava a escolha, some com o aviso e não carrega o AdSense', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Recusar opcionais' }));
    expect(screen.queryByRole('region', { name: 'Cookies neste site' })).toBeNull();
    expect(JSON.parse(localStorage.getItem(CHAVE_CONSENTIMENTO)!).categorias).toEqual({ analise: false, publicidade: false });
    expect(scriptAdsense()).toBeNull();
  });

  it('"Aceitar essenciais" não carrega o AdSense', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar essenciais' }));
    expect(scriptAdsense()).toBeNull();
  });

  it('"Aceitar todos" carrega o AdSense uma única vez', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Aceitar todos' }));
    expect(document.head.querySelectorAll(`script[src="${SCRIPTS_OPCIONAIS.adsense.src}"]`).length).toBe(1);
  });

  it('escolha já registrada: sem aviso, e o AdSense segue a escolha', () => {
    gravarConsentimento(localStorage, criarConsentimento({ tipo: 'aceitar_todos' }));
    montar();
    expect(screen.queryByRole('region', { name: 'Cookies neste site' })).toBeNull();
    expect(scriptAdsense()).not.toBeNull();
  });

  it('preferências: essenciais travados; publicidade marcada e salva carrega o AdSense', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Preferências' }));
    const dialogo = screen.getByRole('dialog', { name: 'Preferências de cookies' });
    expect(dialogo).toBeTruthy();
    const essenciais = screen.getByRole('checkbox', { name: /Essenciais/ }) as HTMLInputElement;
    expect(essenciais.checked).toBe(true);
    expect(essenciais.disabled).toBe(true);
    expect((screen.getByRole('checkbox', { name: /Publicidade/ }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('checkbox', { name: /Publicidade/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar preferências' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(CHAVE_CONSENTIMENTO)!).categorias).toEqual({ analise: false, publicidade: true });
    expect(scriptAdsense()).not.toBeNull();
  });

  it('cancelar as preferências sem escolha registrada volta a mostrar o aviso', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Preferências' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('region', { name: 'Cookies neste site' })).toBeTruthy();
    expect(localStorage.getItem(CHAVE_CONSENTIMENTO)).toBeNull();
  });

  it('retirar a publicidade depois de aceitar recarrega a página para o script parar', () => {
    const recarregar = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload: recarregar } as Location);
    gravarConsentimento(localStorage, criarConsentimento({ tipo: 'aceitar_todos' }));
    montar();
    expect(scriptAdsense()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Preferências de cookies' }));
    const publicidade = screen.getByRole('checkbox', { name: /Publicidade/ }) as HTMLInputElement;
    expect(publicidade.checked).toBe(true);
    act(() => { fireEvent.click(publicidade); });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar preferências' }));
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});
