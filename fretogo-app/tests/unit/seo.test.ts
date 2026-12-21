// Publicação: robots.txt e sitemap.xml coerentes com as páginas públicas.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOMINIO_OFICIAL, PAGINAS_PUBLICAS } from '../../src/publico/seo';

const publico = (arq: string) => readFileSync(resolve(__dirname, '../../public', arq), 'utf8');

describe('robots.txt e sitemap.xml', () => {
  it('o sitemap lista exatamente as páginas públicas, no domínio oficial', () => {
    const locs = [...publico('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    expect(locs).toEqual(PAGINAS_PUBLICAS.map(p => `${DOMINIO_OFICIAL}${p}`));
  });

  it('robots.txt aponta o sitemap e bloqueia as áreas logadas', () => {
    const robots = publico('robots.txt');
    expect(robots).toContain(`Sitemap: ${DOMINIO_OFICIAL}/sitemap.xml`);
    for (const area of ['/cliente', '/motorista', '/admin', '/inicio', '/entrar', '/empresa', '/perfil', '/api/']) {
      expect(robots).toContain(`Disallow: ${area}`);
    }
    for (const pagina of PAGINAS_PUBLICAS.filter(p => p !== '/')) {
      expect(robots).not.toMatch(new RegExp(`Disallow: ${pagina}\\b`));
    }
  });
});
