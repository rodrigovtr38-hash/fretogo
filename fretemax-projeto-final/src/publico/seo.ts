// =========================================================
// NOME DO ARQUIVO: src/publico/seo.ts
// Título, descrição e endereço canônico das páginas públicas.
// O canônico sempre aponta para o domínio oficial, para que os endereços
// de preview e o domínio sem "www" não concorram com ele nas buscas.
// =========================================================

import { useEffect } from 'react';

export const DOMINIO_OFICIAL = 'https://www.fretogo.com.br';

/** Páginas públicas indexáveis. Devem estar no public/sitemap.xml (tests/unit/seo.test.ts). */
export const PAGINAS_PUBLICAS: ReadonlyArray<string> = Object.freeze(['/', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/servicos/ajudantes', '/servicos/motoristas', '/empresas', '/ajuda', '/sobre', '/cookies']);

function garantirMeta(seletor: string, criar: () => HTMLElement): HTMLElement {
  return document.head.querySelector<HTMLElement>(seletor) ?? document.head.appendChild(criar());
}

/** Imagem de compartilhamento própria (public/og-fretogo.png, 1200x630). */
export const IMAGEM_COMPARTILHAMENTO = `${DOMINIO_OFICIAL}/og-fretogo.png`;

/**
 * Áreas logadas que os buscadores não devem indexar (public/robots.txt).
 * O robots.txt compara pelo começo do endereço: "/empresa" bloqueava também a
 * página pública /empresas (corrigido na UX-4a com "/empresa$" e "/empresa/";
 * o "$" marca o fim do endereço). tests/unit/ux-4a.test.tsx confere que
 * nenhuma página pública cai num destes prefixos.
 */
export const AREAS_LOGADAS: ReadonlyArray<string> = Object.freeze(['/cliente', '/motorista', '/admin', '/inicio', '/entrar', '/empresa$', '/empresa/', '/perfil', '/vagas', '/conta', '/api/']);

function meta(atributo: 'name' | 'property', chave: string, valor: string) {
  garantirMeta(`meta[${atributo}="${chave}"]`, () => {
    const m = document.createElement('meta');
    m.setAttribute(atributo, chave);
    return m;
  }).setAttribute('content', valor);
}

export function usePaginaPublica({ titulo, descricao, caminho }: { titulo: string; descricao: string; caminho: string }) {
  useEffect(() => {
    const endereco = `${DOMINIO_OFICIAL}${caminho}`;
    document.title = titulo;
    meta('name', 'description', descricao);
    garantirMeta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }))
      .setAttribute('href', endereco);
    // COM-7: compartilhamento acompanha a página (para quem executa JavaScript).
    meta('property', 'og:title', titulo);
    meta('property', 'og:description', descricao);
    meta('property', 'og:url', endereco);
    meta('property', 'og:image', IMAGEM_COMPARTILHAMENTO);
    meta('name', 'twitter:title', titulo);
    meta('name', 'twitter:description', descricao);
  }, [titulo, descricao, caminho]);
}
