// =========================================================
// NOME DO ARQUIVO: src/pwa/registro.ts
// PWA-1: registro ÚNICO do service worker (/sw.js) e estado da atualização.
// Substitui o registro manual que existia no main.tsx e o registerSW.js
// automático do plugin (os dois registravam o mesmo arquivo).
// =========================================================

import { registerSW } from 'virtual:pwa-register';

type Ouvinte = (pendente: boolean) => void;

let atualizacaoPendente = false;
const ouvintes = new Set<Ouvinte>();

const avisar = () => ouvintes.forEach(ouvinte => ouvinte(atualizacaoPendente));

/** Inscreve-se para saber se há versão nova esperando. Devolve o cancelamento. */
export function ouvirAtualizacao(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte);
  ouvinte(atualizacaoPendente);
  return () => ouvintes.delete(ouvinte);
}

const ESPERA_TROCA_MS = 4000;

/**
 * Aplica a versão nova e recarrega a página (só por ação da pessoa).
 * Pede diretamente à versão em espera que assuma (SKIP_WAITING) e recarrega
 * quando ela passa a controlar a página. Se a troca já tiver acontecido, ou
 * não acontecer em poucos segundos, recarrega mesmo assim: o botão nunca
 * fica sem efeito.
 */
export async function aplicarAtualizacao(): Promise<void> {
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  const registro = sw ? await sw.getRegistration() : undefined;
  const emEspera = registro?.waiting;
  if (!sw || !emEspera) {
    window.location.reload();
    return;
  }
  let recarregou = false;
  const recarregar = () => {
    if (recarregou) return;
    recarregou = true;
    window.location.reload();
  };
  sw.addEventListener('controllerchange', recarregar, { once: true });
  setTimeout(recarregar, ESPERA_TROCA_MS);
  emEspera.postMessage({ type: 'SKIP_WAITING' });
}

const UMA_HORA = 60 * 60 * 1000;

export function registrarServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onNeedRefresh() {
      atualizacaoPendente = true;
      avisar();
    },
    onRegisteredSW(_url, registro) {
      // Procura versão nova a cada hora com o app aberto (sem aplicar).
      if (registro) setInterval(() => { void registro.update().catch(() => undefined); }, UMA_HORA);
    },
    onRegisterError(erro) {
      console.error('[PWA] Falha ao registrar o service worker:', erro);
    },
  });
}

/**
 * Registro do service worker para o Firebase Messaging (getToken).
 * Espera no máximo `limiteMs`; sem service worker, devolve null.
 */
export async function obterRegistroServiceWorker(limiteMs = 10000): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const limite = new Promise<null>(resolver => setTimeout(() => resolver(null), limiteMs));
  return Promise.race([navigator.serviceWorker.ready, limite]);
}
