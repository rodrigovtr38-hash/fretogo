// =========================================================
// NOME DO ARQUIVO: src/services/financeiroService.ts
// Fase E5 (E5-2): implementação real de ServicosFinanceiro. Só lê, pelas
// Cloud Functions (financeiro_servicos é fechado ao app nas regras).
// =========================================================

import { getFunctions, httpsCallable } from 'firebase/functions';

import { app } from '../firebase';
import type { ServicosFinanceiro } from '../context/financeiroContexto';

export const servicosFinanceiroFirebase: ServicosFinanceiro = {
  async listar(mercado, organizacaoId, cursor) {
    const r = await httpsCallable(getFunctions(app), 'listarFinanceiro')({ mercado, organizacaoId, limite: 20, ...(cursor ? { cursor } : {}) });
    const dados = r.data as { itens?: unknown[]; proximoCursor?: string | null };
    return { itens: (dados.itens || []) as never[], proximoCursor: dados.proximoCursor || null };
  },
};
