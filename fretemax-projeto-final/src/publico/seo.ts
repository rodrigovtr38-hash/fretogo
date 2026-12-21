// =========================================================
// NOME DO ARQUIVO: src/publico/seo.ts
// Título, descrição e endereço canônico das páginas públicas.
// O canônico sempre aponta para o domínio oficial, para que os endereços
// de preview e o domínio sem "www" não concorram com ele nas buscas.
// =========================================================

import { useEffect } from 'react';

export const DOMINIO_OFICIAL = 'https://www.fretogo.com.br';

/** Páginas públicas indexáveis. Devem estar no public/sitemap.xml (tests/unit/seo.test.ts). */
export const PAGINAS_PUBLICAS: ReadonlyArray<string> = Object.freeze(['/', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/empresas', '/ajuda', '/cookies']);

function garantirMeta(seletor: string, criar: () => HTMLElement): HTMLElement {
  return document.head.querySelector<HTMLElement>(seletor) ?? document.head.appendChild(criar());
}

export function usePaginaPublica({ titulo, descricao, caminho }: { titulo: string; descricao: string; caminho: string }) {
  useEffect(() => {
    document.title = titulo;
    garantirMeta('meta[name="description"]', () => Object.assign(document.createElement('meta'), { name: 'description' }))
      .setAttribute('content', descricao);
    garantirMeta('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' }))
      .setAttribute('href', `${DOMINIO_OFICIAL}${caminho}`);
  }, [titulo, descricao, caminho]);
}
