// =========================================================
// NOME DO ARQUIVO: src/context/contratosContexto.ts
// Fase E4 (E4-1): operações do "Meu contrato" (os dois tipos de vaga).
// Não importa o Firebase; a implementação real é
// src/services/contratosService.ts, entregue pelo ContaLayout. Nos testes,
// injetam-se serviços simulados pelo mesmo contexto.
// =========================================================

import { createContext, useContext } from 'react';
import type { ItemContrato, PresencaDoDia, ResumoContrato, TipoPresenca, VagaDoContrato } from '../lib/contrato';

export type TipoVagaContrato = 'ajudante' | 'motorista';

/** Média de 1 a 5 (uma casa) e quantas avaliações. Sem comentários nem autores. */
export interface ResumoReputacao {
  media: number;
  quantidade: number;
}

/** Tudo o que a tela "Meu contrato" do profissional precisa. */
export interface DetalheContrato {
  vagaId: string;
  tipo: TipoVagaContrato;
  status: string;
  titulo: string;
  organizacaoNome: string;
  cidade: string;
  uf: string;
  vaga: VagaDoContrato;
  /** Só para quem foi escolhido (regras). */
  local: { endereco: string; contato: string | null } | null;
  contrato: ResumoContrato;
  presencas: PresencaDoDia[];
}

export interface EvidenciasPresenca {
  posicao?: { lat: number; lng: number; precisao: number | null };
  foto?: { contentType: 'image/jpeg' | 'image/png'; conteudoBase64: string };
}

export interface ServicosContratos {
  /** Contrato da própria pessoa (null se não existe ou não é dela). */
  lerMeuContrato: (vagaId: string) => Promise<DetalheContrato | null>;
  registrarPresenca: (vagaId: string, tipo: TipoPresenca, evidencias: EvidenciasPresenca) => Promise<{ hora: string; distanciaMetros: number | null }>;
  /** Presenças de um contratado (a própria pessoa ou a empresa da vaga). */
  listarPresencas: (vagaId: string, uid: string) => Promise<PresencaDoDia[]>;
  /** Foto de um registro, pronta para <img src>. */
  lerFotoPresenca: (vagaId: string, uid: string, data: string, tipo: TipoPresenca) => Promise<string>;
  concluir: (vagaId: string, uid: string) => Promise<void>;
  /** Sem `uid`: o profissional avalia a empresa. Com `uid`: a empresa avalia o profissional. */
  avaliar: (vagaId: string, avaliacao: { nota: number; comentario: string }, uid?: string) => Promise<void>;
  /** E4-2: contratos da própria pessoa (as duas modalidades). */
  listarMeusContratos: () => Promise<ItemContrato[]>;
  /** E4-2: contratos da empresa (membro ativo consulta). */
  listarContratosDaEmpresa: (organizacaoId: string) => Promise<ItemContrato[]>;
  /** FEED-2: nota média das empresas (qualquer pessoa logada). */
  reputacaoDasEmpresas: (organizacaoIds: string[]) => Promise<Record<string, ResumoReputacao | null>>;
  /** FEED-2: nota média dos candidatos de uma vaga (só a empresa da vaga). */
  reputacaoDosCandidatos: (vagaId: string, uids: string[]) => Promise<Record<string, ResumoReputacao | null>>;
}

const indisponivel = () => Promise.reject(new Error('Contratos indisponíveis.'));

export const ContratosContexto = createContext<ServicosContratos>({
  lerMeuContrato: indisponivel,
  registrarPresenca: indisponivel,
  listarPresencas: indisponivel,
  lerFotoPresenca: indisponivel,
  concluir: indisponivel,
  avaliar: indisponivel,
  listarMeusContratos: indisponivel,
  listarContratosDaEmpresa: indisponivel,
  // A nota é complemento: sem o serviço, a tela segue sem ela.
  reputacaoDasEmpresas: () => Promise.resolve({}),
  reputacaoDosCandidatos: () => Promise.resolve({}),
});

export const useServicosContratos = () => useContext(ContratosContexto);
