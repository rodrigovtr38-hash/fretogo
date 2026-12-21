// =========================================================
// NOME DO ARQUIVO: src/context/cadastroContexto.ts
// Etapa 1.4: contrato das operações do perfil do prestador e do envio de
// documentos. Não importa o Firebase: telas e testes dependem só daqui.
// A implementação real fica em src/services/cadastroService.ts e é entregue
// pelo ContaLayout.
// =========================================================

import { createContext, useContext } from 'react';
import type { PerfilPrestador, SituacaoVerificacao, TipoDocumento } from '../lib/prestador';

export interface AlvoVerificacao { tipo: 'prestador' | 'organizacao'; id: string }
export interface DocumentoEnviado { tipo: TipoDocumento; caminho: string; nomeArquivo: string }
export interface Localizacao { lat: number; lng: number; cidade?: string; uf?: string }

export interface ServicosCadastro {
  /** prestadores/{uid} da própria pessoa; perfil vazio quando ainda não existe. */
  lerPerfilPrestador: () => Promise<{ perfil: PerfilPrestador; situacao: SituacaoVerificacao }>;
  salvarPerfilPrestador: (dados: Record<string, unknown>) => Promise<void>;
  /** Envia o arquivo ao servidor (fotos são reduzidas antes). Devolve o caminho interno, nunca uma URL. */
  enviarDocumento: (tipo: TipoDocumento, arquivo: File) => Promise<DocumentoEnviado>;
  solicitarVerificacao: (alvo: AlvoVerificacao, documentos: { tipo: TipoDocumento; caminho: string }[]) => Promise<void>;
  /** Posição do aparelho (permissão do navegador). */
  localizarAparelho: () => Promise<Localizacao>;
  /** Coordenadas aproximadas de uma cidade (Google Maps). */
  localizarCidade: (cidade: string, uf: string) => Promise<Localizacao>;
}

const semProvedor = async (): Promise<never> => {
  throw new Error('Serviços do cadastro indisponíveis.');
};

export const CadastroContexto = createContext<ServicosCadastro>({
  lerPerfilPrestador: semProvedor,
  salvarPerfilPrestador: semProvedor,
  enviarDocumento: semProvedor,
  solicitarVerificacao: semProvedor,
  localizarAparelho: semProvedor,
  localizarCidade: semProvedor,
});

export const useServicosCadastro = () => useContext(CadastroContexto);
