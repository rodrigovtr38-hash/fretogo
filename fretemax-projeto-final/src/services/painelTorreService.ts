// =========================================================
// NOME DO ARQUIVO: src/services/painelTorreService.ts
// Fase ADMIN-2: implementação real dos serviços do painel da Torre. Só lê, pelas
// Cloud Functions painelTorre e listarFinanceiro (que conferem a Torre).
// =========================================================

import { getFunctions, httpsCallable } from 'firebase/functions';

import { app } from '../firebase';
import type { ServicosPainelTorre } from '../context/painelTorreContexto';
import type { PainelCalculado } from '../lib/painelTorre';

export const servicosPainelTorreFirebase: ServicosPainelTorre = {
  async painel(periodo, atualizar) {
    const r = await httpsCallable(getFunctions(app), 'painelTorre')({ periodo, ...(atualizar ? { atualizar: true } : {}) });
    return r.data as PainelCalculado;
  },
  async listarFinanceiro(mercado, cursor) {
    const r = await httpsCallable(getFunctions(app), 'listarFinanceiro')({ mercado, limite: 20, ...(cursor ? { cursor } : {}) });
    const dados = r.data as { itens?: unknown[]; proximoCursor?: string | null };
    return { itens: (dados.itens || []) as never[], proximoCursor: dados.proximoCursor || null };
  },
};
