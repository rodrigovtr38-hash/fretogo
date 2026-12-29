// =========================================================
// NOME DO ARQUIVO: src/lib/livroFinanceiro.ts
// Fase E5 (E5-2): textos e tipos do livro financeiro dos dois mercados, sem
// Firebase. Cópia dos textos de functions/lib/livro-servicos.js e
// functions/lib/livro-fretes.js (tests/unit/livro-financeiro-app.test.tsx compara).
// Serviços e Fretes têm estados próprios: nunca se misturam.
// =========================================================

export type Mercado = 'servicos' | 'fretes';

export const ESTADOS_COBRANCA_SERVICOS = Object.freeze({
  sem_cobranca: 'Sem cobrança nesta fase',
  pendente: 'Cobrança pendente',
  recebida: 'Recebido',
  estornada: 'Estornado',
  em_analise: 'Em análise pela Torre',
});

export const ESTADOS_REPASSE_SERVICOS = Object.freeze({
  fora_da_plataforma: 'Combinado direto entre a empresa e o profissional',
  aguardando_execucao: 'Aguardando o serviço',
  aguardando_pagamento: 'Aguardando o pagamento da empresa',
  em_analise: 'Valor em análise pela Torre',
  a_repassar: 'A repassar',
  autorizado: 'Repasse autorizado',
  pago: 'Pago',
  nao_se_aplica: 'Sem valor a repassar',
});

export const ESTADOS_FISCAL_SERVICOS = Object.freeze({
  nao_exigido_ainda: 'Pedido só depois da conclusão',
  pendente: 'Documento fiscal pendente',
  em_conferencia: 'Documento fiscal em conferência',
  conferido: 'Documento fiscal conferido',
  recusado: 'Documento fiscal recusado',
});

export const PENDENCIAS_SERVICOS = Object.freeze({
  dias_divergentes: 'Dias comprovados diferentes dos previstos: a Torre confirma o valor devido.',
  cancelado_apos_confirmar: 'Cancelado depois de confirmado: a Torre confirma o valor devido.',
  documento_fiscal: 'Documento fiscal ainda não conferido (a exigência para pagar depende da decisão contábil C1).',
});

export const TIPOS_LANCAMENTO_SERVICOS = Object.freeze({
  contratado: 'Contrato assinado',
  aditivo: 'Aditivo assinado',
  cancelamento: 'Cancelado depois de confirmado',
  conclusao: 'Serviço concluído',
});

export const ESTADOS_COBRANCA_FRETES = Object.freeze({
  pendente: 'Aguardando pagamento',
  recusada: 'Pagamento recusado (o link continua válido)',
  recebida: 'Recebido pelo Mercado Pago',
  em_analise: 'Estorno em análise pela Torre',
  estornada: 'Estornado',
  cancelada: 'Cancelado sem pagamento',
});

export const ESTADOS_REPASSE_FRETES = Object.freeze({
  aguardando_pagamento: 'Aguardando o pagamento da empresa',
  aguardando_execucao: 'Aguardando a entrega',
  a_repassar: 'A repassar ao motorista',
  pago: 'Repassado ao motorista',
  em_analise: 'Em análise pela Torre',
  nao_se_aplica: 'Sem valor a repassar',
});

export const AVISO_LIVRO = 'Registro dos valores combinados. Nada é cobrado nem pago pelo FRETOGO nesta fase.';
export const AVISO_TAXA_PROPOSTA = 'A taxa FRETOGO de Serviços é uma proposta ainda não aprovada: não é cobrada.';

export interface ValoresServicos { profissionalCentavos: number; taxaCentavos: number; totalCentavos: number }

/** Item da lista de Serviços (como listarFinanceiro devolve para a empresa). */
export interface ItemServicos {
  candidaturaId: string;
  vagaId: string;
  profissionalUid: string;
  profissionalNome: string | null;
  tipoVaga: 'ajudante' | 'motorista' | null;
  tituloVaga: string | null;
  status: string;
  politicaVersao: string;
  politicaStatus: string;
  versaoContrato: number;
  taxaBp: number;
  semDiaria: boolean;
  diariaCentavos: number | null;
  diasPrevistos: number;
  diasCompletos: number;
  devido: ValoresServicos;
  cobranca: keyof typeof ESTADOS_COBRANCA_SERVICOS;
  repasse: keyof typeof ESTADOS_REPASSE_SERVICOS;
  fiscal: keyof typeof ESTADOS_FISCAL_SERVICOS;
  pendencias: Array<keyof typeof PENDENCIAS_SERVICOS>;
}

/** Item da lista de Fretes (empresa: sem comissão nem valor do motorista). */
export interface ItemFretes {
  freteId: string;
  teste: boolean;
  origem: string | null;
  destino: string | null;
  categoria: string | null;
  status: string | null;
  brutoCentavos: number | null;
  pedagioCentavos: number | null;
  cobranca: keyof typeof ESTADOS_COBRANCA_FRETES;
  repasse: keyof typeof ESTADOS_REPASSE_FRETES;
}

export interface PaginaFinanceiro<T> { itens: T[]; proximoCursor: string | null }

export function reais(centavos: number | null | undefined): string {
  if (!Number.isFinite(centavos as number)) return '—';
  const v = (centavos as number) / 100;
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const texto = <T extends Record<string, string>>(tabela: T, chave: string | null | undefined) =>
  (chave && (tabela as Record<string, string>)[chave]) || '—';

export const textoCobrancaServicos = (c: string) => texto(ESTADOS_COBRANCA_SERVICOS, c);
export const textoRepasseServicos = (r: string) => texto(ESTADOS_REPASSE_SERVICOS, r);
export const textoFiscalServicos = (f: string) => texto(ESTADOS_FISCAL_SERVICOS, f);
export const textoPendencia = (p: string) => texto(PENDENCIAS_SERVICOS, p);
export const textoCobrancaFretes = (c: string) => texto(ESTADOS_COBRANCA_FRETES, c);
export const textoRepasseFretes = (r: string) => texto(ESTADOS_REPASSE_FRETES, r);

/** Totais de uma página de Serviços (a lista é paginada: são os totais do que foi carregado). */
export function totaisServicos(itens: ItemServicos[]): ValoresServicos & { pendencias: number } {
  return itens.reduce((t, i) => ({
    profissionalCentavos: t.profissionalCentavos + (i.devido?.profissionalCentavos || 0),
    taxaCentavos: t.taxaCentavos + (i.devido?.taxaCentavos || 0),
    totalCentavos: t.totalCentavos + (i.devido?.totalCentavos || 0),
    pendencias: t.pendencias + (i.pendencias?.length ? 1 : 0),
  }), { profissionalCentavos: 0, taxaCentavos: 0, totalCentavos: 0, pendencias: 0 });
}

/** Quais abas a empresa vê: cada mercado só se ela contrata nele. */
export function mercadosDaEmpresa(c: { contrataFrete?: boolean; contrataMotorista?: boolean; contrataAjudante?: boolean }): Mercado[] {
  const m: Mercado[] = [];
  if (c.contrataMotorista || c.contrataAjudante) m.push('servicos');
  if (c.contrataFrete) m.push('fretes');
  return m;
}
