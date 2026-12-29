// =========================================================
// ADMIN-1: textos da limpeza dos fretes de teste ("Zerar QA").
// Quem decide o que sai é o servidor (functions/lib/limpeza-qa.js):
// só frete marcado como teste e sem pagamento real. Aqui só a mensagem.
// =========================================================

export type Preservado = { id: string; motivo: string };
export type ResultadoLimpeza =
  | { simulacao: true; apagaveis: number; preservados: Preservado[]; limite: number }
  | { simulacao: false; apagados: number; preservados: Preservado[]; limite: number };

export const PALAVRA_CONFIRMACAO = 'ZERAR';

export function textoDaSimulacao(r: Extract<ResultadoLimpeza, { simulacao: true }>): string {
  const linhas = [
    r.apagaveis === 0
      ? 'Nenhum frete de teste para apagar.'
      : `${r.apagaveis} frete(s) de teste (marcados como QA e sem pagamento real) serão apagados, com chat e PINs.`,
    'Fretes reais nunca entram na limpeza, pagos ou não.',
  ];
  if (r.preservados.length) linhas.push(`${r.preservados.length} frete(s) de teste com pagamento real ficam para análise manual.`);
  if (r.apagaveis >= r.limite) linhas.push(`Cada execução apaga no máximo ${r.limite}; repita para continuar.`);
  return linhas.join('\n');
}

export function textoDoResultado(r: Extract<ResultadoLimpeza, { simulacao: false }>): string {
  const base = `${r.apagados} frete(s) de teste apagado(s). A execução ficou registrada na auditoria da Torre.`;
  return r.preservados.length ? `${base}\n${r.preservados.length} frete(s) preservado(s) para análise manual.` : base;
}
