// Valores da contratação por período (E5-1). Cópia de functions/lib/financeiro-servicos.js,
// comparada em tests/unit/financeiro-servicos.test.ts. Só cálculo: nada cobra nem paga.

export type PoliticaServicos = {
  versao: string;
  status: 'proposta' | 'aprovada';
  taxaPadraoBp: number;
  taxaPromocionalBp: number;
  promocaoAtiva: boolean;
  cobrancaAtiva: boolean;
  desde: string;
  origem: string;
};

export const POLITICAS_SERVICOS: readonly PoliticaServicos[] = Object.freeze([
  Object.freeze({
    versao: 'servicos-v1',
    status: 'proposta',
    taxaPadraoBp: 1500,
    taxaPromocionalBp: 1000,
    promocaoAtiva: false,
    cobrancaAtiva: false,
    desde: '2026-12-29',
    origem: 'Decisões CD1 e CD2 (docs/decisoes-comerciais.md) e E5-0 (docs/E5-0-especificacao.md)',
  }) as PoliticaServicos,
]);

export const SITUACOES_PAGAMENTO = Object.freeze({ sem_cobranca: 'Sem cobrança nesta fase' });
export const AVISO_EXTRATO = 'Valores previstos. Nesta fase o FRETOGO não cobra nem paga: o pagamento é combinado entre a empresa e o profissional.';
/** E5-3a: contrato pago antecipadamente pela empresa. */
export const AVISO_PRE_PAGO = 'A empresa já pagou este contrato. Cada dia trabalhado é pago ao profissional por Pix depois da confirmação: veja "Pagamento por dia".';
export const AVISO_TAXA = 'Taxa FRETOGO proposta, ainda não cobrada.';

export function politicaVigente(): PoliticaServicos {
  return POLITICAS_SERVICOS[POLITICAS_SERVICOS.length - 1];
}

export function politicaDaVersao(versao: string | null | undefined): PoliticaServicos | null {
  return POLITICAS_SERVICOS.find(p => p.versao === versao) || null;
}

export function taxaBpDa(politica: PoliticaServicos): number {
  return politica.promocaoAtiva ? politica.taxaPromocionalBp : politica.taxaPadraoBp;
}

export function paraCentavos(reais: number): number {
  const v = Number(reais);
  if (!Number.isFinite(v) || v < 0) throw new Error('Valor inválido.');
  return Math.round(v * 100);
}

export function taxaEmCentavos(baseCentavos: number, bp: number): number {
  return Math.floor((baseCentavos * bp + 5000) / 10000);
}

export type ValoresServicos = {
  politicaVersao: string;
  politicaStatus: string;
  taxaBp: number;
  diariaCentavos: number;
  porProfissionalCentavos: number;
  profissionaisCentavos: number;
  taxaCentavos: number;
  totalEmpresaCentavos: number;
  cobranca: 'ativa' | 'nenhuma';
};

export function calcularValores(
  { valorDiaria, dias, pessoas }: { valorDiaria: number; dias: number; pessoas: number },
  politica: PoliticaServicos = politicaVigente(),
): ValoresServicos {
  if (!Number.isInteger(dias) || dias < 0) throw new Error('Dias inválidos.');
  if (!Number.isInteger(pessoas) || pessoas < 1) throw new Error('Quantidade inválida.');
  const diariaCentavos = paraCentavos(valorDiaria);
  const porProfissionalCentavos = diariaCentavos * dias;
  const profissionaisCentavos = porProfissionalCentavos * pessoas;
  const bp = taxaBpDa(politica);
  const taxaCentavos = taxaEmCentavos(profissionaisCentavos, bp);
  return {
    politicaVersao: politica.versao,
    politicaStatus: politica.status,
    taxaBp: bp,
    diariaCentavos,
    porProfissionalCentavos,
    profissionaisCentavos,
    taxaCentavos,
    totalEmpresaCentavos: profissionaisCentavos + taxaCentavos,
    cobranca: politica.cobrancaAtiva ? 'ativa' : 'nenhuma',
  };
}

export type Extrato =
  | { disponivel: false; motivo: string }
  | {
      disponivel: true;
      diariaCentavos: number;
      diasPrevistos: number;
      diasCompletos: number;
      previstoProfissionalCentavos: number;
      realizadoProfissionalCentavos: number;
      situacaoPagamento: keyof typeof SITUACOES_PAGAMENTO;
      aviso: string;
      politicaVersao?: string;
      politicaStatus?: string;
      politicaOrigem?: 'vaga' | 'simulacao';
      taxaBp?: number;
      previstoTaxaCentavos?: number;
      previstoTotalCentavos?: number;
      realizadoTaxaCentavos?: number;
      realizadoTotalCentavos?: number;
      avisoTaxa?: string;
    };

export function extratoDoContrato(p: {
  valorDiaria: number | null | undefined;
  diasPrevistos: number;
  diasCompletos: number;
  politicaVersao: string | null | undefined;
  papel: 'profissional' | 'empresa';
}): Extrato {
  const { valorDiaria, diasPrevistos, diasCompletos, politicaVersao, papel } = p;
  if (valorDiaria === null || valorDiaria === undefined || !Number.isFinite(Number(valorDiaria))) {
    return { disponivel: false, motivo: 'Esta contratação não tem diária registrada no FRETOGO.' };
  }
  const gravada = politicaDaVersao(politicaVersao);
  const politica = gravada || politicaVigente();
  const previsto = calcularValores({ valorDiaria, dias: diasPrevistos, pessoas: 1 }, politica);
  const realizado = calcularValores({ valorDiaria, dias: Math.min(diasCompletos, diasPrevistos), pessoas: 1 }, politica);
  const base = {
    disponivel: true as const,
    diariaCentavos: previsto.diariaCentavos,
    diasPrevistos,
    diasCompletos,
    previstoProfissionalCentavos: previsto.profissionaisCentavos,
    realizadoProfissionalCentavos: realizado.profissionaisCentavos,
    situacaoPagamento: 'sem_cobranca' as const,
    aviso: AVISO_EXTRATO,
  };
  if (papel !== 'empresa') return base;
  return {
    ...base,
    politicaVersao: politica.versao,
    politicaStatus: politica.status,
    politicaOrigem: gravada ? 'vaga' : 'simulacao',
    taxaBp: previsto.taxaBp,
    previstoTaxaCentavos: previsto.taxaCentavos,
    previstoTotalCentavos: previsto.totalEmpresaCentavos,
    realizadoTaxaCentavos: realizado.taxaCentavos,
    realizadoTotalCentavos: realizado.totalEmpresaCentavos,
    avisoTaxa: AVISO_TAXA,
  };
}

/** Centavos para "R$ 1.234,56". */
export function reaisDeCentavos(c: number): string {
  return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** 1500 → "15%". */
export function percentualDeBp(bp: number): string {
  return `${(bp / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}
