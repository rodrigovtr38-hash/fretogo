// =========================================================
// NOME DO ARQUIVO: src/pwa/manifesto.ts
// PWA-1: manifesto ÚNICO do app (o vite-plugin-pwa gera
// /manifest.webmanifest a partir daqui). Não existe outro manifesto.
//
// - id: NÃO MUDAR. É o identificador das instalações já existentes
//   ("fretogo-app-v2", o que está em produção). Mudar cria outro app.
// - start_url: /inicio (conta única). /motorista e /cliente continuam
//   funcionando e estão nos atalhos.
// Testes: tests/unit/pwa.test.ts e tests/pwa/pwa.test.ts.
// =========================================================

export const ID_INSTALACAO = 'fretogo-app-v2';
export const COR_FUNDO = '#0f172a';
/** COM-7: cor da barra do app instalado = azul-marinho da marca (o fundo das telas antigas continua escuro). */
export const COR_MARCA = '#08294F';

export const MANIFESTO = {
  id: ID_INSTALACAO,
  name: 'FRETOGO',
  short_name: 'FRETOGO',
  description: 'Fretes, motoristas sem veículo e ajudantes operacionais em um só app.',
  lang: 'pt-BR',
  dir: 'ltr',
  start_url: '/inicio',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  theme_color: COR_MARCA,
  background_color: COR_FUNDO,
  categories: ['business', 'productivity', 'navigation'],
  prefer_related_applications: false,
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: 'Encontrar fretes', short_name: 'Fretes', url: '/motorista', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    { name: 'Publicar frete', short_name: 'Publicar', url: '/cliente', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
    { name: 'Início', short_name: 'Início', url: '/inicio', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] },
  ],
} as const;
