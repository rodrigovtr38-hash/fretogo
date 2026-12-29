// =========================================================
// NOME DO ARQUIVO: src/context/painelTorreContexto.ts
// Fase ADMIN-2: serviços do painel e do financeiro da Torre. O Admin.tsx entrega
// a implementação real (src/services/painelTorreService.ts); os testes injetam
// uma simulada pelo mesmo contexto.
// =========================================================

import { createContext, useContext } from 'react';

import type { PainelCalculado, Periodo } from '../lib/painelTorre';
import type { Mercado, PaginaFinanceiro } from '../lib/livroFinanceiro';

/** Item do financeiro visto pela Torre (resumo completo do servidor). */
export type ItemFinanceiroTorre = Record<string, unknown> & { candidaturaId?: string; freteId?: string };

export interface ServicosPainelTorre {
  painel: (periodo: Periodo, atualizar: boolean) => Promise<PainelCalculado>;
  /** Lista de todos os registros do mercado, paginada (a Torre não informa empresa). */
  listarFinanceiro: (mercado: Mercado, cursor?: string | null) => Promise<PaginaFinanceiro<ItemFinanceiroTorre>>;
}

const semProvedor = async (): Promise<never> => {
  throw new Error('Serviços do painel da Torre indisponíveis.');
};

export const PainelTorreContexto = createContext<ServicosPainelTorre>({ painel: semProvedor, listarFinanceiro: semProvedor });

export const useServicosPainelTorre = () => useContext(PainelTorreContexto);
