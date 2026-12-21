// =========================================================
// NOME DO ARQUIVO: src/publico/consentimento/consentimentoContexto.ts
// Etapa COM-1: contexto do consentimento de cookies (separado do provedor
// para os testes poderem injetar um estado).
// =========================================================

import { createContext, useContext } from 'react';
import type { Consentimento, Escolha } from '../../lib/consentimento';

export interface ValorConsentimento {
  consentimento: Consentimento | null;
  escolher: (escolha: Escolha) => void;
  abrirPreferencias: () => void;
}

export const ConsentimentoContexto = createContext<ValorConsentimento | null>(null);

export function useConsentimento(): ValorConsentimento {
  const valor = useContext(ConsentimentoContexto);
  if (!valor) throw new Error('useConsentimento precisa do ConsentimentoProvider.');
  return valor;
}
