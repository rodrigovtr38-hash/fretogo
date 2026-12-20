// =========================================================
// NOME DO ARQUIVO: src/pwa/politicaAtualizacao.ts
// PWA-1: quando oferecer a atualização do app.
// A versão nova NUNCA é aplicada sozinha com o app aberto. Nas telas de
// operação (/motorista, com viagem ativa, GPS e PIN; /cliente, com
// pagamento e acompanhamento) nem o aviso aparece: a versão nova entra
// quando o app for fechado e aberto de novo.
// =========================================================

export const ROTAS_DE_OPERACAO: readonly string[] = Object.freeze(['/motorista', '/cliente', '/admin']);

export function podeOferecerAtualizacao(pathname: string): boolean {
  const caminho = (pathname || '/').toLowerCase();
  return !ROTAS_DE_OPERACAO.some(rota => caminho === rota || caminho.startsWith(`${rota}/`));
}
