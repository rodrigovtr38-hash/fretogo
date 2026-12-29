// =========================================================
// NOME DO ARQUIVO: src/lib/fiscal.ts
// CONT-4: cópia das regras do documento fiscal (functions/lib/fiscal.js),
// comparada em tests/unit/fiscal.test.ts, mais os textos das telas.
// O FRETOGO não emite nota, não calcula tributo e não libera pagamento:
// o profissional envia o PDF que emitiu e a empresa confere à mão.
// =========================================================

export const TIPOS_DOCUMENTO = Object.freeze({
  nfse: 'Nota fiscal de serviço (NFS-e)',
  rpa: 'Recibo de pagamento a autônomo (RPA)',
  outro: 'Outro documento fiscal',
} as const);
export type TipoDocumentoFiscal = keyof typeof TIPOS_DOCUMENTO;

export const TIPOS_POR_MODALIDADE: Readonly<Record<'ajudante' | 'motorista', ReadonlyArray<TipoDocumentoFiscal>>> = Object.freeze({
  ajudante: Object.freeze(['nfse', 'rpa', 'outro'] as TipoDocumentoFiscal[]),
  motorista: Object.freeze(['nfse', 'rpa', 'outro'] as TipoDocumentoFiscal[]),
});

export const ESTADOS_DOCUMENTO = Object.freeze(['em_conferencia', 'conferido', 'recusado'] as const);
export type SituacaoFiscal = 'nao_se_aplica' | 'aguardando_envio' | (typeof ESTADOS_DOCUMENTO)[number];

export const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;
export const MOTIVO_MIN = 5;
export const MOTIVO_MAX = 500;
export const NUMERO_MAX = 40;

export const AVISO_CONFERENCIA = 'A conferência só registra que a empresa viu o documento. O FRETOGO não emite notas, não calcula tributos e não libera pagamento por aqui.';

/** Mesma regra do servidor. */
export function situacaoFiscal(candidatura: { status?: unknown; documentoFiscal?: { status?: unknown } | null } | null | undefined): SituacaoFiscal {
  if (!candidatura || candidatura.status !== 'concluida') return 'nao_se_aplica';
  const s = candidatura.documentoFiscal?.status;
  if (typeof s !== 'string' || !(ESTADOS_DOCUMENTO as readonly string[]).includes(s)) return 'aguardando_envio';
  return s as SituacaoFiscal;
}

export interface ResumoFiscal {
  situacao: SituacaoFiscal;
  versao: number | null;
  tipo: TipoDocumentoFiscal | null;
  numero: string | null;
  motivo: string | null;
}

export function lerResumoFiscal(candidatura: Record<string, any> | null | undefined): ResumoFiscal {
  const d = candidatura?.documentoFiscal || {};
  const tipo = typeof d.tipo === 'string' && d.tipo in TIPOS_DOCUMENTO ? (d.tipo as TipoDocumentoFiscal) : null;
  return {
    situacao: situacaoFiscal(candidatura as any),
    versao: Number.isInteger(d.versao) ? d.versao : null,
    tipo,
    numero: typeof d.numero === 'string' && d.numero ? d.numero : null,
    motivo: typeof d.motivo === 'string' && d.motivo ? d.motivo : null,
  };
}

/** Frase da situação, para cada lado. */
export function textoFiscal(situacao: SituacaoFiscal, lado: 'profissional' | 'empresa'): string {
  const profissional = lado === 'profissional';
  switch (situacao) {
    case 'aguardando_envio': return profissional ? 'Envie o documento fiscal deste contrato.' : 'Aguardando o documento fiscal do profissional.';
    case 'em_conferencia': return profissional ? 'Documento enviado. A empresa vai conferir.' : 'Documento fiscal enviado. Abra e confira.';
    case 'conferido': return 'Documento fiscal conferido pela empresa.';
    case 'recusado': return profissional ? 'A empresa recusou o documento. Veja o motivo e envie outro.' : 'Documento recusado. Aguardando um novo envio.';
    default: return '';
  }
}

export const SELO_FISCAL: Readonly<Record<SituacaoFiscal, { texto: string; tom: 'neutro' | 'aviso' | 'ok' | 'erro' }>> = Object.freeze({
  nao_se_aplica: { texto: '', tom: 'neutro' },
  aguardando_envio: { texto: 'Documento fiscal pendente', tom: 'aviso' },
  em_conferencia: { texto: 'Documento em conferência', tom: 'neutro' },
  conferido: { texto: 'Documento conferido', tom: 'ok' },
  recusado: { texto: 'Documento recusado', tom: 'erro' },
});

/** Confere o arquivo no aparelho antes de enviar (o servidor confere de novo). */
export function motivoArquivoInvalido(arquivo: { type?: string; name?: string; size: number } | null): string | null {
  if (!arquivo) return 'Escolha o arquivo PDF do documento.';
  const ehPdf = arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name || '');
  if (!ehPdf) return 'O arquivo precisa ser um PDF.';
  if (arquivo.size === 0) return 'Arquivo vazio.';
  if (arquivo.size > TAMANHO_MAXIMO_BYTES) return 'O PDF passa de 5 MB. Envie um arquivo menor.';
  return null;
}
