// =========================================================
// NOME DO ARQUIVO: src/context/privacidadeContexto.ts
// Fase E4 (E4-2): contrato da exclusão de conta (LGPD). Não importa o
// Firebase; a implementação real é src/services/privacidadeService.ts.
// Regras do servidor: functions/lib/exclusao-conta.js.
// =========================================================

import { createContext, useContext } from 'react';

import type { PreferenciasAvisos } from '../lib/avisos';
import type { ContatoEmergencia } from '../lib/perfilPessoal';

/** UX-4c: foto pronta para mostrar (data URL) ou nenhuma. */
export type FotoPerfil = { dataUrl: string } | null;

export const FRASE_CONFIRMACAO = 'EXCLUIR';

export interface Impedimento {
  codigo: 'frete_em_andamento' | 'contrato_em_andamento' | 'unico_dono';
  quantidade: number;
  mensagem: string;
}

export type EstadoPedido = 'pendente' | 'cancelada' | 'recusada' | 'concluida';

export interface PedidoDeExclusao {
  status: EstadoPedido;
  motivoDecisao: string | null;
  impedimentos: Impedimento[];
  criadoEm: Date | null;
}

/** Pedido pendente como a Torre vê. */
export interface PedidoNaTorre {
  uid: string;
  nome: string | null;
  email: string | null;
  motivo: string | null;
  criadoEm: Date | null;
  impedimentos: Impedimento[];
  motoristaLegado: boolean;
}

export interface ServicosPrivacidade {
  lerMeuPedido: () => Promise<PedidoDeExclusao | null>;
  solicitar: (confirmacao: string, motivo: string) => Promise<Impedimento[]>;
  cancelar: () => Promise<void>;
  listarPedidos: () => Promise<PedidoNaTorre[]>;
  decidir: (uid: string, decisao: 'executar' | 'recusar', motivo: string | null) => Promise<void>;
  /** CONT-3: preferências de aviso da contratação por período (usuarios/{uid}). */
  lerPreferenciasAvisos: () => Promise<PreferenciasAvisos>;
  salvarPreferenciasAvisos: (p: PreferenciasAvisos) => Promise<void>;
  /** UX-4c: foto de perfil. Sem `uid`, a da própria pessoa; com `vagaId`, a de um candidato da vaga. */
  lerFoto?: (alvo?: { uid: string; vagaId?: string }) => Promise<FotoPerfil>;
  salvarFoto?: (foto: { contentType: string; conteudoBase64: string }) => Promise<void>;
  removerFoto?: () => Promise<void>;
  /** UX-4c: contato de emergência (só a própria pessoa e a Torre leem). */
  lerContatoEmergencia?: () => Promise<ContatoEmergencia | null>;
  salvarContatoEmergencia?: (c: ContatoEmergencia) => Promise<void>;
  removerContatoEmergencia?: () => Promise<void>;
  /**
   * UX-4c: pede a permissão de aviso do navegador e registra este aparelho
   * na conta (registrarDispositivo). Usado por quem não passa por /cliente
   * nem /motorista (ajudante, motorista sem veículo, empresa).
   */
  ativarAvisosNoAparelho?: () => Promise<'ativado' | 'negado' | 'falhou'>;
}

const indisponivel = async (): Promise<never> => {
  throw new Error('Serviço de privacidade indisponível.');
};

export const PrivacidadeContexto = createContext<ServicosPrivacidade>({
  lerMeuPedido: indisponivel,
  solicitar: indisponivel,
  cancelar: indisponivel,
  listarPedidos: indisponivel,
  decidir: indisponivel,
  lerPreferenciasAvisos: indisponivel,
  salvarPreferenciasAvisos: indisponivel,
});

export const useServicosPrivacidade = () => useContext(PrivacidadeContexto);
