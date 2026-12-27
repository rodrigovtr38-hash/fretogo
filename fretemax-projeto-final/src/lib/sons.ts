// =========================================================
// NOME DO ARQUIVO: src/lib/sons.ts
// PWA-1: sons de alerta servidos pelo próprio app (public/sons), guardados
// no cache do service worker: tocam sem depender de site externo.
// =========================================================

export const SONS = Object.freeze({
  nova_carga: '/sons/nova-carga.wav',
  sucesso: '/sons/sucesso.wav',
  alerta: '/sons/alerta.wav',
});

export type TipoSom = keyof typeof SONS;
