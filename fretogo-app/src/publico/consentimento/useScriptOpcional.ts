// =========================================================
// NOME DO ARQUIVO: src/publico/consentimento/useScriptOpcional.ts
// Etapa COM-1: carrega um script opcional (ex.: AdSense) só depois que a
// categoria dele foi permitida. Se a pessoa retirar a permissão depois que o
// script já rodou, a página é recarregada para que ele deixe de rodar.
// =========================================================

import { useEffect } from 'react';
import { podeCarregar, SCRIPTS_OPCIONAIS } from '../../lib/consentimento';
import { useConsentimento } from './consentimentoContexto';

export function useScriptOpcional(nome: keyof typeof SCRIPTS_OPCIONAIS) {
  const { consentimento } = useConsentimento();
  const { categoria, src } = SCRIPTS_OPCIONAIS[nome];
  const permitido = podeCarregar(consentimento, categoria);

  useEffect(() => {
    const existente = document.querySelector(`script[src="${src}"]`);
    if (!permitido) {
      if (existente) window.location.reload();
      return;
    }
    if (existente) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    script.crossOrigin = 'anonymous';
    script.dataset.categoria = categoria;
    document.head.appendChild(script);
  }, [permitido, src, categoria]);
}
