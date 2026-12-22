// =========================================================
// NOME DO ARQUIVO: src/context/vagasContexto.ts
// Fase E3 (T5): contrato das operações de motorista sem veículo e vagas de
// motorista. Não importa o Firebase: telas e testes dependem só daqui.
// A implementação real fica em src/services/vagasService.ts e é entregue
// pelo ContaLayout.
// =========================================================

import { createContext, useContext } from 'react';
import type { CandidaturaMotorista, PerfilMotoristaSemVeiculo, VagaMotorista } from '../lib/vagasMotorista';
import type { TipoDocumento } from '../lib/prestador';

export type DecisaoCandidatura = 'selecionar' | 'recusar';
export type RespostaCandidatura = 'confirmar' | 'desistir';

export interface ServicosVagas {
  /** motoristas_sem_veiculo/{uid} da própria pessoa (null se ainda não fez). */
  meuPerfilMotorista: () => Promise<PerfilMotoristaSemVeiculo | null>;
  salvarPerfilMotorista: (perfil: Record<string, unknown>, documentos: Array<{ tipo: TipoDocumento; caminho: string }>) => Promise<{ status: string }>;
  /** Vagas abertas para motorista sem veículo (feed). */
  feedVagasMotorista: () => Promise<VagaMotorista[]>;
  /** Candidaturas da própria pessoa a vagas de motorista. */
  minhasCandidaturas: () => Promise<CandidaturaMotorista[]>;
  /** Endereço e contato: só para a empresa e o selecionado (regras). */
  lerLocalDaVaga: (vagaId: string) => Promise<{ endereco: string; contato: string | null } | null>;
  candidatar: (vagaId: string) => Promise<void>;
  responderCandidatura: (vagaId: string, resposta: RespostaCandidatura) => Promise<void>;
  /** Empresa: vagas de motorista da organização. */
  listarVagasDaEmpresa: (organizacaoId: string) => Promise<VagaMotorista[]>;
  publicarVaga: (organizacaoId: string, vaga: Record<string, unknown>) => Promise<{ vagaId: string; cnhExigida: string }>;
  cancelarVaga: (vagaId: string) => Promise<void>;
  listarCandidaturasDaVaga: (organizacaoId: string, vagaId: string) => Promise<CandidaturaMotorista[]>;
  decidirCandidatura: (vagaId: string, uid: string, decisao: DecisaoCandidatura) => Promise<void>;
}

const indisponivel = () => Promise.reject(new Error('Serviços de vagas indisponíveis.'));

export const VagasContexto = createContext<ServicosVagas>({
  meuPerfilMotorista: indisponivel,
  salvarPerfilMotorista: indisponivel,
  feedVagasMotorista: indisponivel,
  minhasCandidaturas: indisponivel,
  lerLocalDaVaga: indisponivel,
  candidatar: indisponivel,
  responderCandidatura: indisponivel,
  listarVagasDaEmpresa: indisponivel,
  publicarVaga: indisponivel,
  cancelarVaga: indisponivel,
  listarCandidaturasDaVaga: indisponivel,
  decidirCandidatura: indisponivel,
});

export const useServicosVagas = () => useContext(VagasContexto);
