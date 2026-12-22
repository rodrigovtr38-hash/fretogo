// =========================================================
// NOME DO ARQUIVO: src/context/torreContexto.ts
// Etapa 1.4: contrato da fila de cadastros da Torre de Controle (aba Frota).
// Não importa o Firebase: a tela e os testes dependem só daqui. A
// implementação real fica em src/services/torreService.ts.
// =========================================================

import { createContext, useContext } from 'react';

export type TipoCadastro = 'motorista' | 'prestador' | 'organizacao' | 'veiculo' | 'motoristaSemVeiculo';

export interface DocumentoNaFila { tipo: string; indice: number }

/** Pedido de verificação de prestador, empresa ou veículo da frota (fase E3) aguardando a Torre. */
export interface VerificacaoNaFila {
  id: string;
  alvo: { tipo: 'prestador' | 'organizacao' | 'veiculo' | 'motoristaSemVeiculo'; id: string; organizacaoId?: string };
  nome: string;
  /** Linhas de detalhe já prontas para mostrar (documento, região, funções…). */
  detalhes: { rotulo: string; valor: string }[];
  documentos: DocumentoNaFila[];
  criadoEm: Date | null;
}

export interface DecisaoNoHistorico {
  chave: string;
  tipo: TipoCadastro;
  nome: string;
  decisao: 'aprovado' | 'recusado';
  motivo: string | null;
  decididoPor: string;
  decididoEm: Date | null;
}

export interface ServicosTorre {
  listarVerificacoesPendentes: () => Promise<VerificacaoNaFila[]>;
  listarHistorico: () => Promise<DecisaoNoHistorico[]>;
  decidirMotorista: (uid: string, decisao: 'aprovado' | 'rejeitado', motivo: string | null) => Promise<void>;
  decidirVerificacao: (verificacaoId: string, decisao: 'aprovada' | 'recusada', motivo: string | null) => Promise<void>;
  /** Conteúdo do documento, lido pelo servidor (a consulta fica auditada). */
  abrirDocumento: (verificacaoId: string, indice: number) => Promise<Blob>;
}

const semProvedor = async (): Promise<never> => {
  throw new Error('Serviços da Torre indisponíveis.');
};

export const TorreContexto = createContext<ServicosTorre>({
  listarVerificacoesPendentes: semProvedor,
  listarHistorico: semProvedor,
  decidirMotorista: semProvedor,
  decidirVerificacao: semProvedor,
  abrirDocumento: semProvedor,
});

export const useServicosTorre = () => useContext(TorreContexto);
