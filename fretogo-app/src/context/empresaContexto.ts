// =========================================================
// NOME DO ARQUIVO: src/context/empresaContexto.ts
// Etapa 1.3: contrato das operações da área da empresa. Não importa o
// Firebase: as telas e os testes dependem só deste contrato. A implementação
// real (Cloud Functions do cadastro único) fica em src/services/empresaService.ts
// e é entregue pelo ContaLayout.
// =========================================================

import { createContext, useContext } from 'react';
import type { AcaoMembro, DadosOrganizacao, EntradaOrganizacao, MembroOrganizacao } from '../lib/empresa';
import type { FreteDaEmpresa } from '../lib/publicacaoFrete';

export interface ServicosEmpresa {
  /** organizacoes/{id} e o vínculo da pessoa; null sem vínculo ativo. */
  lerOrganizacao: (organizacaoId: string) => Promise<DadosOrganizacao | null>;
  criarOrganizacao: (dados: EntradaOrganizacao & { tipoDocumento: 'CNPJ' | 'CPF'; documento: string }) => Promise<string>;
  atualizarOrganizacao: (organizacaoId: string, dados: Partial<EntradaOrganizacao>) => Promise<void>;
  listarMembros: (organizacaoId: string) => Promise<MembroOrganizacao[]>;
  adicionarMembro: (organizacaoId: string, email: string, papel: string) => Promise<void>;
  alterarMembro: (organizacaoId: string, uid: string, acao: AcaoMembro, papel?: string) => Promise<void>;
  /** Etapa 1.5: fretes com organizacaoId da empresa (leitura liberada a membro ativo). */
  listarFretes: (organizacaoId: string) => Promise<FreteDaEmpresa[]>;
}

const semProvedor = async (): Promise<never> => {
  throw new Error('Serviços da empresa indisponíveis.');
};

export const EmpresaContexto = createContext<ServicosEmpresa>({
  lerOrganizacao: semProvedor,
  criarOrganizacao: semProvedor,
  atualizarOrganizacao: semProvedor,
  listarMembros: semProvedor,
  adicionarMembro: semProvedor,
  alterarMembro: semProvedor,
  listarFretes: semProvedor,
});

export const useServicosEmpresa = () => useContext(EmpresaContexto);
