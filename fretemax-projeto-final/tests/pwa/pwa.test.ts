// =========================================================
// PWA-1: o app instalável num navegador de verdade (Chromium/Playwright).
//
// Gera dois builds (v1 e v2) com configuração FALSA do Firebase
// (demo-fretogo), serve num servidor local e bloqueia qualquer acesso fora
// de localhost. Nada de produção é tocado.
//
// O que NÃO dá para provar aqui (precisa de aparelho real, ver
// docs/homologacao-pwa.md): instalação pelo menu do Android/iPhone, token
// real do Firebase Messaging, recebimento de push, login Google, GPS, câmera
// e áreas seguras com entalhe.
// =========================================================

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { execFileSync } from 'child_process';
import { createServer, type Server } from 'http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import type { AddressInfo } from 'net';

const raiz = path.resolve(__dirname, '../..');
const temp = mkdtempSync(path.join(tmpdir(), 'fretogo-pwa-'));
const dirV1 = path.join(temp, 'v1');
const dirV2 = path.join(temp, 'v2');

const ENV_FALSO = {
  VITE_FB_API_KEY: 'chave-falsa-de-teste',
  VITE_FB_AUTH_DOMAIN: 'demo-fretogo.firebaseapp.com',
  VITE_FB_PROJECT_ID: 'demo-fretogo',
  VITE_FB_STORAGE_BUCKET: 'demo-fretogo.appspot.com',
  VITE_FB_MESSAGING_SENDER_ID: '000000000000',
  VITE_FIREBASE_VAPID_KEY: '',
  VITE_GOOGLE_MAPS_API_KEY: '',
  VITE_GOOGLE_MAPS_KEY: '',
  VITE_GEMINI_API_KEY: '',
};

function construir(destino: string, appId: string) {
  execFileSync('npx', ['vite', 'build', '--outDir', destino, '--emptyOutDir', '--logLevel', 'error'], {
    cwd: raiz,
    // O vitest define NODE_ENV=test; sem isto o build sai em modo de desenvolvimento.
    env: { ...process.env, ...ENV_FALSO, NODE_ENV: 'production', VITE_FB_APP_ID: appId },
    stdio: 'pipe',
  });
}

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.json': 'application/json',
};

// Servidor estático com a mesma reescrita da Vercel (tudo → index.html).
let pastaServida = dirV1;
let servidor: Server;
let base = '';

function servir(): Promise<void> {
  servidor = createServer((req, res) => {
    const caminho = decodeURIComponent((req.url || '/').split('?')[0]);
    if (caminho.startsWith('/api/')) {
      res.writeHead(503, { 'content-type': 'application/json' });
      res.end('{"erro":"api fora do teste"}');
      return;
    }
    let arquivo = path.join(pastaServida, caminho);
    if (!arquivo.startsWith(pastaServida) || !existsSync(arquivo) || statSync(arquivo).isDirectory()) {
      arquivo = path.join(pastaServida, 'index.html');
    }
    res.writeHead(200, {
      'content-type': TIPOS[path.extname(arquivo)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(readFileSync(arquivo));
  });
  return new Promise(resolver => servidor.listen(0, '127.0.0.1', () => {
    base = `http://localhost:${(servidor.address() as AddressInfo).port}`;
    resolver();
  }));
}

let navegador: Browser;

async function novoContexto(opcoes: Parameters<Browser['newContext']>[0] = {}): Promise<BrowserContext> {
  const contexto = await navegador.newContext({ serviceWorkers: 'allow', ...opcoes });
  // Nenhuma requisição sai da máquina (Firebase, Maps, fontes, etc.).
  await contexto.route(url => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url.href), rota => rota.abort());
  return contexto;
}

/** Abre a página e espera o service worker controlá-la. */
async function abrirControlada(contexto: BrowserContext, rota: string): Promise<Page> {
  const pagina = await contexto.newPage();
  await pagina.goto(base + rota);
  await pagina.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 30000 });
  return pagina;
}

const scriptDeEntrada = (pagina: Page) =>
  pagina.evaluate(() => document.querySelector('script[type="module"][src]')?.getAttribute('src') ?? '');

beforeAll(async () => {
  construir(dirV1, 'app-falso-v1');
  construir(dirV2, 'app-falso-v2');
  await servir();
  // channel 'chromium': o modo sem tela novo, o único que concede notificações.
  navegador = await chromium.launch({ channel: 'chromium' });
}, 300000);

afterAll(async () => {
  await navegador?.close();
  await new Promise(resolver => servidor?.close(resolver));
  rmSync(temp, { recursive: true, force: true });
});

describe('build', () => {
  it('um só manifesto, um só service worker e nenhum registro duplicado', () => {
    const html = readFileSync(path.join(dirV1, 'index.html'), 'utf8');
    expect(html.match(/rel="manifest"/g)).toHaveLength(1);
    expect(html).not.toMatch(/registerSW\.js/);
    expect(existsSync(path.join(dirV1, 'registerSW.js'))).toBe(false);
    expect(existsSync(path.join(dirV1, 'firebase-messaging-sw.js'))).toBe(false);
    const manifesto = JSON.parse(readFileSync(path.join(dirV1, 'manifest.webmanifest'), 'utf8'));
    expect(manifesto).toMatchObject({ id: 'fretogo-app-v2', start_url: '/inicio', scope: '/' });
  });

  it('o service worker leva o Firebase Messaging com a configuração do build', () => {
    const sw = readFileSync(path.join(dirV1, 'sw.js'), 'utf8');
    expect(sw).toContain('demo-fretogo');
    expect(sw).toContain('app-falso-v1');
    expect(readFileSync(path.join(dirV2, 'sw.js'), 'utf8')).not.toEqual(sw);
  });
});

describe('no navegador', () => {
  it('registra o service worker em /sw.js e controla a página', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    const pagina = await abrirControlada(contexto, '/');
    const registros = await pagina.evaluate(async () =>
      (await navigator.serviceWorker.getRegistrations()).map(r => new URL(r.active!.scriptURL).pathname),
    );
    expect(registros).toEqual(['/sw.js']);
    await contexto.close();
  }, 60000);

  it('rotas antigas e /inicio continuam funcionando', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    const pagina = await contexto.newPage();
    await pagina.goto(base + '/radar');
    await pagina.waitForURL(/\/motorista$/, { timeout: 20000 });
    await pagina.goto(base + '/inicio');
    await pagina.waitForURL(/\/entrar/, { timeout: 20000 });
    await contexto.close();
  }, 60000);

  it('cabe em telas de 320 e 360 px sem rolagem lateral', async () => {
    pastaServida = dirV1;
    for (const largura of [320, 360]) {
      const contexto = await novoContexto({ viewport: { width: largura, height: 640 }, isMobile: true, hasTouch: true });
      const pagina = await contexto.newPage();
      for (const rota of ['/', '/entrar', '/cookies', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/empresas', '/ajuda']) {
        await pagina.goto(base + rota);
        await pagina.waitForLoadState('networkidle');
        const sobra = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(sobra, `${rota} em ${largura}px`).toBeLessThanOrEqual(0);
      }
      await contexto.close();
    }
  }, 90000);

  it('cookies (COM-1): nenhuma requisição ao AdSense antes da escolha; só depois de permitir publicidade', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    const adsense: string[] = [];
    contexto.on('request', req => { if (req.url().includes('googlesyndication.com')) adsense.push(req.url()); });
    const pagina = await contexto.newPage();
    await pagina.goto(base + '/');
    await pagina.getByRole('region', { name: 'Cookies neste site' }).waitFor({ timeout: 20000 });
    await pagina.waitForLoadState('networkidle');
    expect(adsense).toEqual([]);

    // Recusar: continua sem AdSense, inclusive depois de recarregar.
    await pagina.getByRole('button', { name: 'Recusar opcionais' }).click();
    await pagina.reload();
    await pagina.waitForLoadState('networkidle');
    expect(await pagina.getByRole('region', { name: 'Cookies neste site' }).count()).toBe(0);
    expect(adsense).toEqual([]);

    // Mudar para permitir publicidade pelo rodapé: agora o AdSense é pedido.
    await pagina.getByRole('button', { name: 'Preferências de cookies' }).click();
    await pagina.getByRole('checkbox', { name: /Publicidade/ }).check();
    await pagina.getByRole('button', { name: 'Salvar preferências' }).click();
    await expect.poll(() => adsense.length, { timeout: 10000 }).toBeGreaterThan(0);

    // Áreas logadas nunca mostram o aviso nem carregam o AdSense.
    const outra = await contexto.newPage();
    const antes = adsense.length;
    await outra.goto(base + '/entrar');
    await outra.waitForLoadState('networkidle');
    expect(await outra.getByRole('region', { name: 'Cookies neste site' }).count()).toBe(0);
    expect(adsense.length).toBe(antes);
    await contexto.close();
  }, 90000);

  it('sem internet: abre o app pelo cache e avisa que os dados podem estar desatualizados', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    const pagina = await abrirControlada(contexto, '/');
    await contexto.setOffline(true);
    await pagina.goto(base + '/motorista');
    await expect.poll(() => pagina.getByRole('status').textContent(), { timeout: 15000 })
      .toMatch(/Pagamentos e contratações só são confirmados com conexão/);
    await contexto.setOffline(false);
    await contexto.close();
  }, 60000);

  it('o cache guarda só arquivos do próprio app (nada de /api nem de outros sites)', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    const pagina = await abrirControlada(contexto, '/');
    const urls = await pagina.evaluate(async () => {
      const lista: string[] = [];
      for (const nome of await caches.keys()) {
        for (const pedido of await (await caches.open(nome)).keys()) lista.push(pedido.url);
      }
      return lista;
    });
    expect(urls.length).toBeGreaterThan(10);
    for (const url of urls) {
      expect(url.startsWith(base + '/')).toBe(true);
      expect(new URL(url).pathname.startsWith('/api')).toBe(false);
    }
    expect(urls.some(u => u.includes('/sons/nova-carga.wav'))).toBe(true);
    await contexto.close();
  }, 60000);

  it('/api nunca é respondido pelo service worker', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    const pagina = await abrirControlada(contexto, '/');
    const resposta = await pagina.evaluate(async () => {
      const r = await fetch('/api/pagamento');
      return { status: r.status, corpo: await r.text() };
    });
    expect(resposta.status).toBe(503);
    expect(resposta.corpo).toContain('api fora do teste');
    await contexto.close();
  }, 60000);

  it('permissão de notificação: concedida, o push fica disponível no service worker único', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    await contexto.grantPermissions(['notifications'], { origin: base });
    const pagina = await abrirControlada(contexto, '/');
    const estado = await pagina.evaluate(async () => ({
      permissao: Notification.permission,
      push: 'pushManager' in (await navigator.serviceWorker.ready),
    }));
    expect(estado).toEqual({ permissao: 'granted', push: true });
    await contexto.close();
  }, 60000);

  it('versão nova: não interrompe a viagem e só aplica quando a pessoa toca em "Atualizar agora"', async () => {
    pastaServida = dirV1;
    const contexto = await novoContexto();
    const pagina = await abrirControlada(contexto, '/motorista');
    const entradaV1 = await scriptDeEntrada(pagina);

    pastaServida = dirV2;
    await pagina.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
    await pagina.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting, null, { timeout: 30000 });

    // Em /motorista nada aparece e a página não recarrega.
    await pagina.waitForTimeout(1500);
    expect(await pagina.getByRole('dialog', { name: 'Nova versão disponível' }).count()).toBe(0);
    expect(await scriptDeEntrada(pagina)).toBe(entradaV1);

    // Fora da operação, a versão nova é oferecida; o app ainda é a v1.
    await pagina.goto(base + '/entrar');
    const aviso = pagina.getByRole('dialog', { name: 'Nova versão disponível' });
    await aviso.waitFor({ timeout: 20000 });
    expect(await scriptDeEntrada(pagina)).toBe(entradaV1);

    await Promise.all([
      pagina.waitForEvent('load', { timeout: 30000 }),
      pagina.getByRole('button', { name: 'Atualizar agora' }).click(),
    ]);
    await expect.poll(() => scriptDeEntrada(pagina), { timeout: 20000 }).not.toBe(entradaV1);
    await contexto.close();
  }, 120000);
});
