// =========================================================
// NOME DO ARQUIVO: src/pwa/sw.js
// PWA-1: service worker ÚNICO do app, publicado como /sw.js (mesmo endereço
// de antes, para as instalações existentes se atualizarem sozinhas).
// Gerado pelo vite-plugin-pwa (estratégia injectManifest).
//
// Cache: só os arquivos do próprio app gerados no build (JS, CSS, HTML,
// ícones, sons). Nada de /api, Firestore, Storage, documentos ou tokens.
// Atualização: a versão nova espera; só assume quando a pessoa toca em
// "Atualizar agora" (mensagem SKIP_WAITING) ou quando o app é fechado.
// Notificações: Firebase Cloud Messaging neste mesmo service worker.
// =========================================================

import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { clientsClaim } from 'workbox-core';
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Navegação sem rede: devolve o app (index.html) para as rotas do app.
// /api fica de fora: nunca responder pagamento com cópia guardada.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), {
  denylist: [/^\/api(\/|$)/, /^\/__/],
}));

self.addEventListener('message', evento => {
  if (evento.data && evento.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Na primeira instalação, passa a controlar a página sem recarregar.
clientsClaim();

// ---------------------------------------------------------
// Firebase Cloud Messaging (mesma configuração pública do app)
// ---------------------------------------------------------
const configuracaoFirebase = {
  apiKey: import.meta.env.VITE_FB_API_KEY,
  authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FB_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FB_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FB_APP_ID,
};

/** Só caminhos internos do app; qualquer outra coisa abre /inicio. */
function destinoInterno(valor) {
  return typeof valor === 'string' && valor.startsWith('/') && !valor.startsWith('//') ? valor : '/inicio';
}

if (configuracaoFirebase.apiKey && configuracaoFirebase.messagingSenderId && configuracaoFirebase.appId) {
  try {
    const messaging = getMessaging(initializeApp(configuracaoFirebase));
    // Mensagens com "notification" o Firebase exibe sozinho. Aqui ficam as
    // mensagens só com "data" (para não haver push sem aviso visível).
    onBackgroundMessage(messaging, payload => {
      if (payload.notification) return;
      const dados = payload.data || {};
      return self.registration.showNotification(dados.titulo || dados.title || 'FRETOGO', {
        body: dados.corpo || dados.body || 'Você tem uma nova notificação.',
        icon: '/icon-192.png',
        badge: '/icon-maskable-192.png',
        data: { destino: destinoInterno(dados.link || dados.destino) },
      });
    });
  } catch (erro) {
    console.warn('[SW] Firebase Messaging indisponível:', erro);
  }
}

// Toque numa notificação criada acima: abre (ou foca) o app no destino.
self.addEventListener('notificationclick', evento => {
  const destino = evento.notification?.data?.destino;
  if (!destino) return; // notificações do próprio Firebase seguem o tratamento dele
  evento.notification.close();
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const aberta = janelas.find(j => new URL(j.url).origin === self.location.origin);
    if (aberta) {
      await aberta.focus();
      if ('navigate' in aberta) await aberta.navigate(destino);
      return;
    }
    await self.clients.openWindow(destino);
  })());
});
