// =========================================================
// NOME DO ARQUIVO: src/context/repassesContexto.ts
// E5-3a: operações do repasse manual (chave Pix, dias a receber, aprovação e
// contestação da empresa, fila da Torre). A implementação real é
// src/services/repassesService.ts (entregue pelo ContaLayout e pelo Admin);
// os testes injetam uma simulada pelo mesmo contexto. O app nunca faz Pix.
// =========================================================

import { createContext, useContext } from 'react';

import type { ItemRepasse, ResumoFila, TipoChavePix } from '../lib/repasses';

export interface DadosPagamentoEntrada {
  tipoChave: TipoChavePix;
  chave: string;
  nomeTitular: string;
  documentoTitular: string;
}
export interface DadosPagamentoLidos {
  versao: number;
  tipoChave: TipoChavePix;
  chaveMascarada?: string;
  chave: string;
  nomeTitular: string;
  documentoMascarado?: string;
  documentoTitular?: string;
  tipoDocumento?: string;
}
export interface PaginaRepasses {
  itens: ItemRepasse[];
  resumo: ResumoFila | null;
  proximoCursor: string | null;
}
export interface RegistroPixManual {
  valorCentavos: number;
  dataHora: string;
  idTransacao: string;
  provedor: string;
  comprovante: { contentType: string; conteudoBase64: string };
}

export interface ServicosRepasses {
  lerMeusDados: () => Promise<DadosPagamentoLidos | null>;
  salvarMeusDados: (dados: DadosPagamentoEntrada) => Promise<void>;
  /** filtro: { vagaId } para o profissional; { organizacaoId, vagaId } para a empresa; { todos: true } para a Torre. */
  listar: (filtro: { vagaId?: string; organizacaoId?: string; todos?: boolean; estado?: string; cursor?: string | null; limite?: number }) => Promise<PaginaRepasses>;
  decidirDia: (repasseId: string, acao: 'aprovar' | 'contestar' | 'liberar' | 'cancelar' | 'atualizar_beneficiario', motivo?: string) => Promise<string>;
  lerChaveDoRepasse: (repasseId: string, motivo: string) => Promise<DadosPagamentoLidos>;
  registrarPix: (repasseId: string, registro: RegistroPixManual) => Promise<void>;
  conferirPix: (repasseId: string, decisao: 'confirmar' | 'falha', motivo?: string) => Promise<void>;
  lerComprovante: (repasseId: string, tentativa?: number) => Promise<{ contentType: string; conteudoBase64: string }>;
  /** Só homologação: a Torre marca o pagamento da empresa como confirmado. */
  simularPagamentoEmpresa: (vagaId: string, uid: string) => Promise<{ totalCentavos: number; diasCriados: number }>;
}

const semProvedor = async (): Promise<never> => {
  throw new Error('Serviços de pagamento indisponíveis.');
};

export const RepassesContexto = createContext<ServicosRepasses>({
  lerMeusDados: semProvedor, salvarMeusDados: semProvedor, listar: semProvedor, decidirDia: semProvedor,
  lerChaveDoRepasse: semProvedor, registrarPix: semProvedor, conferirPix: semProvedor, lerComprovante: semProvedor,
  simularPagamentoEmpresa: semProvedor,
});

export const useServicosRepasses = () => useContext(RepassesContexto);
