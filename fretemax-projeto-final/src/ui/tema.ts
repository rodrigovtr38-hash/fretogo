// =========================================================
// NOME DO ARQUIVO: src/ui/tema.ts
// Etapa UX-2: cores oficiais do FRETOGO (logo em public/icon-512.png) e a
// conta de contraste usada pelos testes. As mesmas cores estão no @theme de
// src/index.css, que gera as classes do Tailwind (bg-marinho, text-amarelo...).
// =========================================================

export const CORES = Object.freeze({
  marinho: '#08294F',
  marinho950: '#041629',
  marinho800: '#0D3A6B',
  marinho100: '#E3EAF3',
  amarelo: '#FECE02',
  amareloEscuro: '#E0B500',
  amareloClaro: '#FFF3B8',
  nevoa: '#F4F7FB',
  tinta: '#0B1B2E',
  branco: '#FFFFFF',
  cinzaTexto: '#475569',
});

function canal(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminancia(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Razão de contraste WCAG entre duas cores (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Pares de texto e fundo usados pelos componentes. Todos precisam de 4,5:1
 * (texto comum, WCAG AA). Amarelo nunca é usado como texto sobre branco.
 */
export const PARES_DE_TEXTO: ReadonlyArray<readonly [string, string, string]> = Object.freeze([
  ['texto do botão principal', CORES.marinho, CORES.amarelo],
  ['texto sobre o marinho', CORES.branco, CORES.marinho],
  ['destaque amarelo sobre o marinho', CORES.amarelo, CORES.marinho],
  ['texto comum sobre o branco', CORES.tinta, CORES.branco],
  ['texto secundário sobre o branco', CORES.cinzaTexto, CORES.branco],
  ['texto secundário sobre a névoa', CORES.cinzaTexto, CORES.nevoa],
  ['título marinho sobre a névoa', CORES.marinho, CORES.nevoa],
  ['selo amarelo-claro', CORES.marinho, CORES.amareloClaro],
  // COM-7: selo "Em homologação" (Tailwind sky-900 sobre sky-100).
  ['selo em homologação', '#0c4a6e', '#e0f2fe'],
] as const);
