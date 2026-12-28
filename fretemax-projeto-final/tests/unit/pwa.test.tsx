// @vitest-environment jsdom
// =========================================================
// PWA-1: manifesto único, index.html, política de atualização, avisos de
// falta de internet e de versão nova, e sons locais. Sem rede e sem build.
// O comportamento real no navegador fica em tests/pwa/pwa.test.ts.
// =========================================================

import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { existsSync, readFileSync, readdirSync } from 'fs';
import path from 'path';

import { ID_INSTALACAO, MANIFESTO } from '../../src/pwa/manifesto';
import { podeOferecerAtualizacao } from '../../src/pwa/politicaAtualizacao';
import AvisosPWA from '../../src/components/AvisosPWA';
import { SONS } from '../../src/lib/sons';

const raiz = path.resolve(__dirname, '../..');
const ler = (arquivo: string) => readFileSync(path.join(raiz, arquivo), 'utf8');

afterEach(cleanup);

describe('manifesto único', () => {
  it('mantém o id das instalações existentes e abre em /inicio', () => {
    expect(ID_INSTALACAO).toBe('fretogo-app-v2');
    expect(MANIFESTO).toMatchObject({ id: 'fretogo-app-v2', start_url: '/inicio', scope: '/', display: 'standalone', lang: 'pt-BR' });
  });

  it('ícones: uso normal e adaptável separados, e todos existem', () => {
    const finalidades = MANIFESTO.icons.map(i => i.purpose);
    expect(finalidades).not.toContain('any maskable');
    expect(finalidades.filter(f => f === 'maskable')).toHaveLength(2);
    for (const icone of MANIFESTO.icons) expect(existsSync(path.join(raiz, 'public', icone.src))).toBe(true);
  });

  it('atalhos apontam para rotas que existem no app', () => {
    const rotas = [...ler('src/routes/AppRoutes.tsx').matchAll(/path="([^"]+)"/g)].map(m => m[1]);
    for (const atalho of MANIFESTO.shortcuts) expect(rotas).toContain(atalho.url);
  });

  it('não existe outro manifesto nem outro service worker no projeto', () => {
    expect(existsSync(path.join(raiz, 'public/manifest.webmanifest'))).toBe(false);
    expect(existsSync(path.join(raiz, 'public/sw.js'))).toBe(false);
    expect(existsSync(path.join(raiz, 'public/firebase-messaging-sw.js'))).toBe(false);
    expect(ler('src/main.tsx')).not.toMatch(/serviceWorker\.register\(/);
    const config = ler('vite.config.ts');
    expect(config).toMatch(/injectRegister: false/);
    expect(config).toMatch(/registerType: 'prompt'/);
  });
});

describe('index.html', () => {
  const html = ler('index.html');
  it('permite zoom', () => {
    expect(html).not.toMatch(/user-scalable\s*=\s*no/);
    expect(html).not.toMatch(/maximum-scale/);
  });
  it('sem link de manifesto manual (o build injeta um só) e sem AdSense', () => {
    expect(html).not.toMatch(/rel="manifest"/);
    expect(html).not.toMatch(/adsbygoogle\.js/);
  });
  it('iOS: barra opaca, ícone de 180 px e sem startup-image inválida', () => {
    expect(html).toMatch(/apple-mobile-web-app-status-bar-style" content="black"/);
    expect(html).toMatch(/apple-touch-icon" href="\/apple-touch-icon.png"/);
    expect(html).not.toMatch(/apple-touch-startup-image/);
    expect(existsSync(path.join(raiz, 'public/apple-touch-icon.png'))).toBe(true);
    expect(existsSync(path.join(raiz, 'public/favicon.ico'))).toBe(true);
  });
});

describe('sons locais', () => {
  it('arquivos existem e o código não usa áudio de site externo', () => {
    for (const som of Object.values(SONS)) expect(existsSync(path.join(raiz, 'public', som))).toBe(true);
    // Todo o código do app, não só alguns arquivos (LEGACY-2: a checagem antiga lia um componente sem uso).
    const arquivos: string[] = [];
    const varrer = (pasta: string) => {
      for (const nome of readdirSync(path.join(raiz, pasta), { withFileTypes: true })) {
        const rel = `${pasta}/${nome.name}`;
        if (nome.isDirectory()) varrer(rel);
        else if (/\.(tsx?|jsx?)$/.test(nome.name)) arquivos.push(rel);
      }
    };
    varrer('src');
    expect(arquivos).toContain('src/services/notificationService.ts');
    for (const arquivo of arquivos) expect(ler(arquivo), arquivo).not.toMatch(/https?:\/\/[^'"]*\.(mp3|wav|ogg)/);
  });
});

describe('política de atualização', () => {
  it('nunca oferece nas telas de operação', () => {
    for (const rota of ['/motorista', '/motorista/x', '/cliente', '/cliente?order=1'.split('?')[0], '/admin', '/MOTORISTA']) {
      expect(podeOferecerAtualizacao(rota)).toBe(false);
    }
  });
  it('oferece nas demais telas', () => {
    for (const rota of ['/', '/inicio', '/entrar', '/motoristas-x']) expect(podeOferecerAtualizacao(rota)).toBe(true);
  });
});

describe('avisos do app', () => {
  const montar = (rota: string, pendente: boolean, aplicar = vi.fn().mockResolvedValue(undefined)) => {
    const ouvir = (ouvinte: (p: boolean) => void) => {
      ouvinte(pendente);
      return () => undefined;
    };
    render(
      <MemoryRouter initialEntries={[rota]}>
        <AvisosPWA ouvirAtualizacao={ouvir} aplicarAtualizacao={aplicar} />
      </MemoryRouter>,
    );
    return aplicar;
  };

  it('versão nova em /inicio: oferece e só aplica quando a pessoa toca', () => {
    const aplicar = montar('/inicio', true);
    expect(screen.getByRole('dialog', { name: 'Nova versão disponível' })).toBeTruthy();
    expect(aplicar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar agora' }));
    expect(aplicar).toHaveBeenCalledTimes(1);
  });

  it('"Depois" esconde o aviso sem aplicar', () => {
    const aplicar = montar('/', true);
    fireEvent.click(screen.getByRole('button', { name: 'Depois' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(aplicar).not.toHaveBeenCalled();
  });

  it('em viagem (/motorista) e no pagamento (/cliente) não aparece', () => {
    montar('/motorista', true);
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    montar('/cliente?order=frete_1', true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sem internet: avisa que dados podem estar desatualizados e que pagamento não se confirma', () => {
    montar('/cliente', false);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByRole('status').textContent).toMatch(/Pagamentos e contratações só são confirmados com conexão/);
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
