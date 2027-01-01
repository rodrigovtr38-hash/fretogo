// =========================================================
// NOME DO ARQUIVO: src/main.tsx
// CTO-Log: Auditoria Concluída (Bloco 13).
// Status: Padronização documental inserida. Boot e Registro de PWA (SW) preservados.
// =========================================================

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registrarServiceWorker } from './pwa/registro';
import { capturarPedidoDeInstalacao } from './pwa/instalacao';

// UX-4c: guarda o pedido de instalação do navegador (dispara cedo, uma vez).
capturarPedidoDeInstalacao();

/* =========================================================
   GLOBAL RUNTIME FLAGS
========================================================= */

declare global {
  interface Window {
    __FRETOGO_ROOT__?: boolean;
    __FRETOGO_BOOTSTRAP__?: boolean;
  }
}

/* =========================================================
   ROOT ELEMENT VALIDATION
========================================================= */

const rootElement =
  document.getElementById('root');

if (!rootElement) {
  throw new Error(
    '❌ Root element não encontrado.',
  );
}

/* =========================================================
   BOOTSTRAP GUARD
========================================================= */

if (window.__FRETOGO_ROOT__) {
  console.warn(
    '⚠️ React root já inicializado.',
  );
} else {
  window.__FRETOGO_ROOT__ = true;
}

/* =========================================================
   MOBILE / DESKTOP NORMALIZATION
========================================================= */

function setupRuntimeEnvironment() {
  try {
    document.documentElement.style.setProperty(
      '--vh',
      `${window.innerHeight * 0.01}px`,
    );

    window.addEventListener(
      'resize',
      () => {
        document.documentElement.style.setProperty(
          '--vh',
          `${window.innerHeight * 0.01}px`,
        );
      },
      {
        passive: true,
      },
    );

    console.log(
      '✅ Runtime environment inicializado.',
    );
  } catch (error) {
    console.error(
      '❌ Erro ao preparar runtime:',
      error,
    );
  }
}

/* =========================================================
   SERVICE WORKER
   PWA-1: registro único em src/pwa/registro.ts (vite-plugin-pwa).
   O registro manual de /sw.js que ficava aqui foi removido: ele
   duplicava o registro automático do plugin.
========================================================= */

/* =========================================================
   APP STARTUP
========================================================= */

async function bootstrapApplication() {
  if (
    window.__FRETOGO_BOOTSTRAP__
  ) {
    console.warn(
      '⚠️ Bootstrap já executado.',
    );

    return;
  }

  window.__FRETOGO_BOOTSTRAP__ =
    true;

  try {
    setupRuntimeEnvironment();

    window.addEventListener(
      'load',
      () => {
        if (import.meta.env.PROD) registrarServiceWorker();
      },
      {
        once: true,
      },
    );

    const root =
      ReactDOM.createRoot(
        rootElement,
      );

    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    console.log(
      '✅ FRETOGO bootstrap inicializado.',
    );
  } catch (error) {
    console.error(
      '❌ Falha crítica no bootstrap:',
      error,
    );
  }
}

/* =========================================================
   START
========================================================= */

void bootstrapApplication();
