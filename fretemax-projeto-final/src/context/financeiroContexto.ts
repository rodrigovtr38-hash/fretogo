// =========================================================
// NOME DO ARQUIVO: src/context/financeiroContexto.ts
// Fase E5 (E5-2): contrato do livro financeiro para as telas. Não importa o
// Firebase; a implementação real é src/services/financeiroService.ts
// (lerFinanceiro e listarFinanceiro, functions/modulos/livro-financeiro.js).
// =========================================================

import { createContext, useContext } from 'react';

import type { ItemFretes, ItemServicos, Mercado, PaginaFinanceiro } from '../lib/livroFinanceiro';

export interface ServicosFinanceiro {
  listar: <M extends Mercado>(mercado: M, organizacaoId: string, cursor?: string | null) =>
    Promise<PaginaFinanceiro<M extends 'servicos' ? ItemServicos : ItemFretes>>;
}

const indisponivel = async (): Promise<never> => {
  throw new Error('O financeiro não está disponível agora.');
};

export const FinanceiroContexto = createContext<ServicosFinanceiro>({ listar: indisponivel });

export const useServicosFinanceiro = () => useContext(FinanceiroContexto);
