// =========================================================
// NOME DO ARQUIVO: src/context/contaContexto.ts
// Etapa 1.2: contrato do contexto da conta única. Não importa o Firebase,
// para que telas e testes dependam só deste contrato. A implementação que
// lê o Firebase fica em ContaProvider.tsx.
// =========================================================

import { createContext, useContext } from 'react';
import { CONTA_ANONIMA, type ResumoConta } from '../lib/conta';

export interface DadosRegistro {
  nome: string;
  telefone: string;
  aceiteTermos: boolean;
}

export interface ContaContextoValor {
  conta: ResumoConta;
  /** Abre o login do Google. */
  entrar: () => Promise<void>;
  sair: () => Promise<void>;
  /** Cria ou atualiza usuarios/{uid} pela Cloud Function registrarUsuario. */
  registrar: (dados: DadosRegistro) => Promise<void>;
  /** Etapa 1.3: relê as empresas da conta (ex.: depois de editar o nome). */
  recarregarOrganizacoes?: () => void;
}

const semProvedor = async () => {
  throw new Error('ContaProvider ausente.');
};

export const ContaContexto = createContext<ContaContextoValor>({
  conta: CONTA_ANONIMA,
  entrar: semProvedor,
  sair: semProvedor,
  registrar: semProvedor,
});

export const useConta = () => useContext(ContaContexto);
