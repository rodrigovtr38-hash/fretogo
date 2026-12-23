// =========================================================
// NOME DO ARQUIVO: src/context/frotaContexto.ts
// Fase E3 (T4): contrato das operações da frota (veículos e motoristas
// vinculados). Não importa o Firebase: telas e testes dependem só daqui.
// A implementação real fica em src/services/frotaService.ts e é entregue
// pelo ContaLayout.
// =========================================================

import { createContext, useContext } from 'react';
import type { FreteParaFrota, MinhaFrota, MotoristaDaFrota, VeiculoFrota } from '../lib/frota';
import type { TipoDocumento } from '../lib/prestador';

export type AcaoVeiculo = 'inativar' | 'reativar';
export type AcaoVinculo = 'suspender' | 'reativar' | 'remover';
export type RespostaVinculo = 'aceitar' | 'recusar' | 'sair' | 'atualizar_cnh';

export interface ServicosFrota {
  /** organizacoes/{id}/veiculos (leitura liberada a membro ativo). */
  listarVeiculos: (organizacaoId: string) => Promise<VeiculoFrota[]>;
  /** Cria (sem veiculoId) ou edita. Documentos: caminhos devolvidos por enviarDocumento. */
  salvarVeiculo: (organizacaoId: string, veiculoId: string | null, veiculo: Record<string, unknown>, documentos: { tipo: TipoDocumento; caminho: string }[]) => Promise<{ veiculoId: string; status: string; cnhExigida: string }>;
  alterarVeiculo: (organizacaoId: string, veiculoId: string, acao: AcaoVeiculo) => Promise<void>;
  /** organizacoes/{id}/motoristas (leitura liberada a membro ativo). */
  listarMotoristas: (organizacaoId: string) => Promise<MotoristaDaFrota[]>;
  vincularMotorista: (organizacaoId: string, email: string) => Promise<void>;
  alterarVinculo: (organizacaoId: string, uid: string, acao: AcaoVinculo) => Promise<void>;
  /** Frotas da própria pessoa (usuarios/{uid}.frotasIds). */
  minhasFrotas: () => Promise<MinhaFrota[]>;
  responderVinculo: (organizacaoId: string, resposta: RespostaVinculo, cnh?: { categoria: string; validade: string }) => Promise<void>;
  /** Fase E3 (T6): fretes abertos compatíveis com a frota (listarFretesParaFrota). */
  listarFretesParaFrota: (organizacaoId: string) => Promise<{ fretes: FreteParaFrota[]; veiculosAprovados: number }>;
  /** Fase E3 (T6): aceita o frete com um veículo e um motorista da frota (atenderFreteComFrota). */
  atenderFreteComFrota: (organizacaoId: string, freteId: string, veiculoId: string, motoristaUid: string) => Promise<void>;
}

const semProvedor = async (): Promise<never> => {
  throw new Error('Serviços da frota indisponíveis.');
};

export const FrotaContexto = createContext<ServicosFrota>({
  listarVeiculos: semProvedor,
  salvarVeiculo: semProvedor,
  alterarVeiculo: semProvedor,
  listarMotoristas: semProvedor,
  vincularMotorista: semProvedor,
  alterarVinculo: semProvedor,
  minhasFrotas: semProvedor,
  responderVinculo: semProvedor,
  listarFretesParaFrota: semProvedor,
  atenderFreteComFrota: semProvedor,
});

export const useServicosFrota = () => useContext(FrotaContexto);
