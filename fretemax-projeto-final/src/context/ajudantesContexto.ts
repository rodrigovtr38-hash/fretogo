// =========================================================
// NOME DO ARQUIVO: src/context/ajudantesContexto.ts
// Fase E3 (T9): contrato das operações das vagas de ajudante (mercado de
// Serviços). Separado de vagasContexto (motorista sem veículo): as modalidades
// não se misturam. Não importa o Firebase; a implementação real é
// src/services/ajudantesService.ts, entregue pelo ContaLayout.
// =========================================================

import { createContext, useContext } from 'react';
import type { CandidaturaAjudante, PerfilAjudante, VagaAjudante } from '../lib/vagasAjudante';
import type { DecisaoCandidatura, RespostaCandidatura } from './vagasContexto';

export interface ServicosAjudantes {
  /** prestadores/{uid} da própria pessoa (null se ainda não fez o cadastro). */
  meuPerfilAjudante: () => Promise<PerfilAjudante | null>;
  /** Vagas abertas de ajudante (feed: as regras exigem a atividade prestador). */
  feedVagasAjudante: () => Promise<VagaAjudante[]>;
  /** Candidaturas da própria pessoa a vagas de ajudante. */
  minhasCandidaturasAjudante: () => Promise<CandidaturaAjudante[]>;
  /** Endereço e contato: só a empresa e o selecionado (regras). */
  lerLocalDaVagaAjudante: (vagaId: string) => Promise<{ endereco: string; contato: string | null } | null>;
  candidatar: (vagaId: string) => Promise<void>;
  responderCandidatura: (vagaId: string, resposta: RespostaCandidatura) => Promise<void>;
  /** Empresa: vagas de ajudante da organização. */
  listarVagasAjudanteDaEmpresa: (organizacaoId: string) => Promise<VagaAjudante[]>;
  publicarVaga: (organizacaoId: string, vaga: Record<string, unknown>) => Promise<{ vagaId: string; dias: number }>;
  cancelarVaga: (vagaId: string) => Promise<void>;
  listarCandidaturasDaVaga: (organizacaoId: string, vagaId: string) => Promise<CandidaturaAjudante[]>;
  decidirCandidatura: (vagaId: string, uid: string, decisao: DecisaoCandidatura) => Promise<void>;
}

const indisponivel = () => Promise.reject(new Error('Serviços de ajudantes indisponíveis.'));

export const AjudantesContexto = createContext<ServicosAjudantes>({
  meuPerfilAjudante: indisponivel,
  feedVagasAjudante: indisponivel,
  minhasCandidaturasAjudante: indisponivel,
  lerLocalDaVagaAjudante: indisponivel,
  candidatar: indisponivel,
  responderCandidatura: indisponivel,
  listarVagasAjudanteDaEmpresa: indisponivel,
  publicarVaga: indisponivel,
  cancelarVaga: indisponivel,
  listarCandidaturasDaVaga: indisponivel,
  decidirCandidatura: indisponivel,
});

export const useServicosAjudantes = () => useContext(AjudantesContexto);
