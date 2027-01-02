// =========================================================
// NOME DO ARQUIVO: src/context/contratosContexto.ts
// Fase E4 (E4-1): operações do "Meu contrato" (os dois tipos de vaga).
// Não importa o Firebase; a implementação real é
// src/services/contratosService.ts, entregue pelo ContaLayout. Nos testes,
// injetam-se serviços simulados pelo mesmo contexto.
// =========================================================

import { createContext, useContext } from 'react';
import type { ContratoDigitalResumo, ItemContrato, PresencaDoDia, ResumoContrato, TermosContrato, TipoPresenca, VagaDoContrato } from '../lib/contrato';
import type { SituacaoFiscal, TipoDocumentoFiscal } from '../lib/fiscal';
import type { Extrato } from '../lib/financeiroServicos';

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

export type { TermosContrato };

export interface EvidenciasPresenca {
  posicao?: { lat: number; lng: number; precisao: number | null };
  foto?: { contentType: 'image/jpeg' | 'image/png'; conteudoBase64: string };
  /** CONT-2: PIN de entrada que a empresa mostra no local. */
  pin?: string;
}

/** CONT-2: PIN gerado pela empresa (só volta nesta resposta). */
export interface PinPresenca {
  pin: string;
  dia: string;
  expiraEmMs: number;
  validadeMinutos: number;
}

export type AcaoDeslocamento = 'iniciar' | 'atualizar' | 'parar';

/** CONT-2: ponto de chegada da vaga (o raio da entrada é medido a partir dele). */
export interface PontoChegada {
  lat: number;
  lng: number;
  origem: 'endereco' | 'aparelho';
  definidoEmMs: number | null;
}

/** CONT-1: assinatura registrada (as partes não veem IP nem navegador; a Torre vê). */
export interface AssinaturaContrato {
  papel: 'empresa' | 'profissional';
  nome: string | null;
  em: number | null;
  hash: string;
  termo: string;
}

export interface DiferencaAditivo { campo: string; rotulo: string; de: string; para: string }

export interface VersaoContrato {
  versao: number;
  hash: string;
  situacao: 'em_assinatura' | 'assinada' | 'substituida' | 'recusada' | 'expirada';
  assinaturas: { empresa: AssinaturaContrato | null; profissional: AssinaturaContrato | null };
  aditivo: { diferencas: DiferencaAditivo[]; justificativa: string } | null;
}

export interface ContratoDigitalLido {
  contrato: (ContratoDigitalResumo & { termoAceite: string }) | null;
  versoes: VersaoContrato[];
  /** O PDF da versão pedida (a mais nova, se nenhuma for pedida). */
  pdf: { versao: number; conteudoBase64: string; integro: boolean } | null;
}

/** Mudanças de um aditivo (só os campos que mudam) e o motivo. */
export interface PropostaAditivo {
  valorDiaria?: number;
  fim?: string;
  horario?: { inicio: string; fim: string };
  endereco?: string;
  justificativa: string;
}

/** CONT-4: documento fiscal (functions/modulos/fiscal.js). */
export interface VersaoDocumentoFiscal {
  versao: number;
  tipo: string;
  numero: string | null;
  hash: string;
  status: 'em_conferencia' | 'conferido' | 'recusado';
  enviadoEm: number | null;
  decididoEm: number | null;
  motivo: string | null;
}
export interface DocumentoFiscalLido {
  situacao: SituacaoFiscal;
  versoes: VersaoDocumentoFiscal[];
  pdf: { versao: number; conteudoBase64: string; integro: boolean } | null;
}

export interface ServicosContratos {
  /** Contrato da própria pessoa (null se não existe ou não é dela). */
  lerMeuContrato: (vagaId: string) => Promise<DetalheContrato | null>;
  registrarPresenca: (vagaId: string, tipo: TipoPresenca, evidencias: EvidenciasPresenca) => Promise<{ hora: string; distanciaMetros: number | null; foraDoRaio?: boolean }>;
  /** CONT-2: a empresa gera o PIN de entrada de hoje de um contratado. */
  gerarPinPresenca: (vagaId: string, uid: string) => Promise<PinPresenca>;
  /** CONT-2: "Estou a caminho" (o profissional começa, atualiza ou para). */
  /** CONT-2: ponto de chegada e endereço da vaga (só a empresa e quem foi escolhido leem). */
  lerPontoChegada: (vagaId: string) => Promise<{ ponto: PontoChegada | null; endereco: string | null }>;
  definirPontoChegada: (vagaId: string, ponto: { lat: number; lng: number; precisao?: number | null; origem: 'endereco' | 'aparelho' }) => Promise<void>;
  /** Endereço → coordenada (Maps no navegador). No demo não existe: a tela oferece "Estou no local". */
  localizarEndereco: (endereco: string) => Promise<{ lat: number; lng: number }>;
  deslocamento: (vagaId: string, acao: AcaoDeslocamento, posicao?: { lat: number; lng: number; precisao: number | null } | null) => Promise<{ ignorado: boolean }>;
  /** Presenças de um contratado (a própria pessoa ou a empresa da vaga). */
  listarPresencas: (vagaId: string, uid: string) => Promise<PresencaDoDia[]>;
  /** Foto de um registro, pronta para <img src>. */
  lerFotoPresenca: (vagaId: string, uid: string, data: string, tipo: TipoPresenca) => Promise<string>;
  /** CONT-1: com dias faltando, `excecao.justificativa` é obrigatória (o servidor confere). */
  concluir: (vagaId: string, uid: string, excecao?: { justificativa: string }) => Promise<void>;
  /** CONT-1: sem `uid`, o próprio contrato; com `uid`, o de um contratado da empresa. */
  lerContratoDigital: (vagaId: string, uid?: string, versao?: number) => Promise<ContratoDigitalLido>;
  /** CONT-1: "Li, concordo e assino digitalmente" (ou recusar). `uid` só quando é a empresa. */
  assinarContratoDigital: (p: { vagaId: string; uid?: string; versao: number; hash: string; decisao: 'assinar' | 'recusar' }) => Promise<string>;
  /** CONT-1: gera a versão 1 se a geração automática da seleção falhou. */
  gerarContratoDigital: (vagaId: string, uid: string) => Promise<void>;
  /** CONT-1: aditivo (a empresa assina ao propor). */
  proporAditivo: (vagaId: string, uid: string, proposta: PropostaAditivo) => Promise<DiferencaAditivo[]>;
  /** Sem `uid`: o profissional avalia a empresa. Com `uid`: a empresa avalia o profissional. */
  /** CONT-4: o profissional envia o PDF do documento fiscal (contrato concluído). */
  enviarDocumentoFiscal: (p: { vagaId: string; tipo: TipoDocumentoFiscal; numero: string; arquivo: File }) => Promise<void>;
  /** CONT-4: situação, versões e (com `conteudo`) o PDF. Profissional, empresa ou Torre. */
  lerDocumentoFiscal: (vagaId: string, uid?: string, conteudo?: boolean) => Promise<DocumentoFiscalLido>;
  /** CONT-4: empresa ou Torre marca conferido ou recusado (com motivo). */
  conferirDocumentoFiscal: (p: { vagaId: string; uid: string; versao: number; decisao: 'conferir' | 'recusar'; motivo?: string }) => Promise<void>;
  /** E5-1: valores previstos do contrato (profissional: só o dele; empresa: com a taxa proposta). Não cobra. */
  lerExtrato: (vagaId: string, uid?: string) => Promise<ExtratoLido>;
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

/** E5-1: resposta de lerExtratoContrato. */
export type ExtratoLido = { papel: 'profissional' | 'empresa'; origemDiaria: 'vaga' | 'contrato'; status: string; extrato: Extrato; /** E5-3a */ pagoAntecipado?: boolean };

const indisponivel = () => Promise.reject(new Error('Contratos indisponíveis.'));

export const ContratosContexto = createContext<ServicosContratos>({
  lerMeuContrato: indisponivel,
  registrarPresenca: indisponivel,
  gerarPinPresenca: indisponivel,
  lerPontoChegada: indisponivel,
  definirPontoChegada: indisponivel,
  localizarEndereco: indisponivel,
  deslocamento: indisponivel,
  listarPresencas: indisponivel,
  lerFotoPresenca: indisponivel,
  concluir: indisponivel,
  lerContratoDigital: indisponivel,
  assinarContratoDigital: indisponivel,
  gerarContratoDigital: indisponivel,
  proporAditivo: indisponivel,
  enviarDocumentoFiscal: indisponivel,
  lerDocumentoFiscal: indisponivel,
  conferirDocumentoFiscal: indisponivel,
  lerExtrato: indisponivel,
  avaliar: indisponivel,
  listarMeusContratos: indisponivel,
  listarContratosDaEmpresa: indisponivel,
  // A nota é complemento: sem o serviço, a tela segue sem ela.
  reputacaoDasEmpresas: () => Promise.resolve({}),
  reputacaoDosCandidatos: () => Promise.resolve({}),
});

export const useServicosContratos = () => useContext(ContratosContexto);
