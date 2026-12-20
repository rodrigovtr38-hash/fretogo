// =========================================================
// NOME DO ARQUIVO: src/ui/index.ts
// Etapa UX-2: componentes visuais compartilhados do FRETOGO (tema claro,
// cores da logo). Sem Firebase e sem regras de negócio. As telas antigas
// (tema escuro, src/pages/empresa/ui.tsx) migram aos poucos, na UX-3.
// =========================================================

export { CORES, contraste, PARES_DE_TEXTO } from './tema';
export { Botao, BotaoLink, BotaoExterno, estiloBotao } from './Botao';
export type { VarianteBotao, TamanhoBotao, TomFundo } from './Botao';
export { Campo, AreaTexto, Selecao, Marcacao } from './Formulario';
export { Cartao, CartaoLink, Alerta, Selo, EmBreve, Carregando, Esqueleto, Perguntas } from './Superficies';
export { Modal } from './Modal';
export { Logo, Cabecalho, NavegacaoInferior } from './Navegacao';
export type { ItemMenu, ItemNavegacaoInferior } from './Navegacao';
