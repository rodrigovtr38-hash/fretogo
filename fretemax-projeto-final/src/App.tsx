// =========================================================
// NOME DO ARQUIVO: src/App.tsx
// CTO-Log: Sprint 1 - Injeção do DriverProvider corrigida na topologia de Rotas.
// O Motorista agora está corretamente envelopado pelo seu Contexto nativo.
// =========================================================

import { BrowserRouter, useLocation } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';

import ErrorBoundary from './components/ErrorBoundary';
import AppShell from './layouts/AppShell';

import AppRoutes from './routes/AppRoutes';
import AvisosPWA from './components/AvisosPWA';
import { aplicarAtualizacao, ouvirAtualizacao } from './pwa/registro';

// =========================================================
// INJEÇÃO DA INTELIGÊNCIA ARTIFICIAL (FTI)
// =========================================================
import FTIWidget from './core/ai/components/FTIWidget';
import { mostrarSeloFTI } from './lib/navegacaoConta';

/* =========================================================
   RUNTIME TYPES
========================================================= */
type AppRuntimeStatus = 'booting' | 'ready' | 'error';

/* =========================================================
   APP COMPONENT
========================================================= */
// Etapa UX-3: o selo "FTI Online" não abre nada; fica só nas telas antigas
// (/cliente, /motorista, /admin), onde já estava. Regra em src/lib/navegacaoConta.ts.
function SeloFTI() {
  const { pathname } = useLocation();
  return mostrarSeloFTI(pathname) ? <FTIWidget /> : null;
}

export default function App() {
  const [runtimeStatus, setRuntimeStatus] = useState<AppRuntimeStatus>('booting');

  /* =====================================================
     BOOTSTRAP GATE (Proteção de Inicialização)
  ===================================================== */
  useEffect(() => {
    let mounted = true;

    async function initializeCore() {
      try {
        // Aguarda a estabilização do DOM antes de carregar ouvintes pesados do Firebase
        await Promise.resolve();

        if (!mounted) return;
        
        setRuntimeStatus('ready');
        console.log('✅ CORE runtime da FretoGo Network estabilizado.');
      } catch (error) {
        console.error('❌ Erro no CORE runtime:', error);
        if (mounted) setRuntimeStatus('error');
      }
    }

    void initializeCore();

    return () => {
      mounted = false;
    };
  }, []);

  const isReady = useMemo(() => runtimeStatus === 'ready', [runtimeStatus]);

  /* =====================================================
     FALLBACKS (Telas de Carregamento/Erro Crítico)
  ===================================================== */
  if (runtimeStatus === 'booting') {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 rounded-full border-4 border-slate-700 border-t-blue-500 animate-spin" />
          <p className="text-sm font-bold tracking-widest uppercase text-slate-400">
            Inicializando FretoGo Network...
          </p>
        </div>
      </div>
    );
  }

  if (runtimeStatus === 'error') {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-slate-900 text-red-500 p-6 text-center">
        <div>
          <h1 className="text-2xl font-black mb-4 uppercase tracking-wider">Erro de Inicialização</h1>
          <p className="text-slate-400 font-medium">Ocorreu uma falha crítica no bootstrap do sistema.</p>
        </div>
      </div>
    );
  }

  if (!isReady) return null;

  /* =====================================================
     APP ROUTER (Topologia da FretoGo Network)
  ===================================================== */
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AppShell>
          {/* Rotas: src/routes/AppRoutes.tsx (etapa 1.2) */}
          <AppRoutes />

          {/* PWA-1: aviso de falta de internet e de versão nova */}
          <AvisosPWA ouvirAtualizacao={ouvirAtualizacao} aplicarAtualizacao={aplicarAtualizacao} />

          {/* ======================================================
              MOTOR NEURAL (FTI) - ASSISTENTE FLUTUANTE GLOBAL
              Renderizado acima de todas as telas
          ====================================================== */}
          <SeloFTI />

        </AppShell>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
