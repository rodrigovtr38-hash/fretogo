// =========================================================
// NOME DO ARQUIVO: src/components/AvisosPWA.tsx
// PWA-1: avisos globais do app instalável.
// - Sem internet: deixa claro que o que está na tela pode estar desatualizado
//   e que pagamento e contratação só se confirmam com conexão.
// - Versão nova: oferece "Atualizar agora" só fora das telas de operação
//   (src/pwa/politicaAtualizacao.ts). Nunca recarrega sozinho.
// =========================================================

import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { podeOferecerAtualizacao } from '../pwa/politicaAtualizacao';

export interface AvisosPWAProps {
  /** Injetáveis para teste; no app vêm de src/pwa/registro.ts. */
  ouvirAtualizacao?: (ouvinte: (pendente: boolean) => void) => () => void;
  aplicarAtualizacao?: () => Promise<void>;
}

function useConectado() {
  const [conectado, setConectado] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setConectado(true);
    const off = () => setConectado(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return conectado;
}

export default function AvisosPWA({ ouvirAtualizacao, aplicarAtualizacao }: AvisosPWAProps) {
  const conectado = useConectado();
  const { pathname } = useLocation();
  const [pendente, setPendente] = useState(false);
  const [adiado, setAdiado] = useState(false);
  const [aplicando, setAplicando] = useState(false);

  useEffect(() => (ouvirAtualizacao ? ouvirAtualizacao(setPendente) : undefined), [ouvirAtualizacao]);

  const mostrarAtualizacao = pendente && !adiado && podeOferecerAtualizacao(pathname);

  return (
    <>
      {!conectado && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-[1000] bg-amber-500 px-4 py-2 text-center text-sm font-semibold text-slate-950 shadow-lg"
        >
          Sem internet. O que aparece na tela pode estar desatualizado. Pagamentos e contratações só são confirmados com conexão.
        </div>
      )}

      {mostrarAtualizacao && (
        <div
          role="dialog"
          aria-label="Nova versão disponível"
          className="fixed inset-x-3 bottom-3 z-[1000] mx-auto max-w-md rounded-2xl border border-white/10 bg-slate-900 p-4 text-slate-100 shadow-2xl"
        >
          <p className="text-sm font-bold">Nova versão disponível</p>
          <p className="mt-1 text-sm text-slate-300">Atualize quando não estiver no meio de uma operação.</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={aplicando}
              onClick={() => {
                setAplicando(true);
                void aplicarAtualizacao?.();
              }}
              className="min-h-11 flex-1 rounded-xl bg-cyan-600 px-4 text-sm font-bold text-white hover:bg-cyan-500 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              {aplicando ? 'Atualizando...' : 'Atualizar agora'}
            </button>
            <button
              type="button"
              onClick={() => setAdiado(true)}
              className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-semibold text-slate-200 hover:bg-white/5"
            >
              Depois
            </button>
          </div>
        </div>
      )}
    </>
  );
}
