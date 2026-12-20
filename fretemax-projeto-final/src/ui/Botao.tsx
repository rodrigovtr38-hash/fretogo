// =========================================================
// NOME DO ARQUIVO: src/ui/Botao.tsx
// Etapa UX-2: botões do FRETOGO. Alvo de toque de 48 px, foco visível e
// estado "carregando" que desativa o botão e avisa leitores de tela.
// - principal: amarelo com texto marinho (a ação mais importante da tela)
// - secundario: marinho com texto branco
// - contorno: borda marinho (fundo claro) ou branca (fundo escuro, tom="escuro")
// - fantasma: só texto
// =========================================================

import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

export type VarianteBotao = 'principal' | 'secundario' | 'contorno' | 'fantasma' | 'perigo';
export type TamanhoBotao = 'padrao' | 'grande' | 'pequeno';
export type TomFundo = 'claro' | 'escuro';

const BASE = 'inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

const TAMANHOS: Record<TamanhoBotao, string> = {
  pequeno: 'min-h-10 px-4 text-sm',
  padrao: 'min-h-12 px-5 text-sm sm:text-base',
  grande: 'min-h-14 px-6 text-base sm:text-lg',
};

function cores(variante: VarianteBotao, tom: TomFundo): string {
  const anel = tom === 'escuro' ? 'focus-visible:ring-amarelo focus-visible:ring-offset-marinho' : 'focus-visible:ring-marinho focus-visible:ring-offset-white';
  switch (variante) {
    case 'principal':
      return `bg-amarelo text-marinho hover:bg-amarelo-escuro ${anel}`;
    case 'secundario':
      return tom === 'escuro'
        ? `bg-white text-marinho hover:bg-marinho-100 ${anel}`
        : `bg-marinho text-white hover:bg-marinho-800 ${anel}`;
    case 'contorno':
      return tom === 'escuro'
        ? `border-2 border-white/80 text-white hover:bg-white/10 ${anel}`
        : `border-2 border-marinho text-marinho hover:bg-marinho-100 ${anel}`;
    case 'fantasma':
      return tom === 'escuro'
        ? `text-white hover:bg-white/10 ${anel}`
        : `text-marinho hover:bg-marinho-100 ${anel}`;
    case 'perigo':
      return `bg-red-700 text-white hover:bg-red-800 ${anel}`;
  }
}

export function estiloBotao(variante: VarianteBotao = 'principal', tamanho: TamanhoBotao = 'padrao', tom: TomFundo = 'claro', larguraTotal = false): string {
  return `${BASE} ${TAMANHOS[tamanho]} ${cores(variante, tom)}${larguraTotal ? ' w-full' : ''}`;
}

interface OpcoesVisuais {
  variante?: VarianteBotao;
  tamanho?: TamanhoBotao;
  tom?: TomFundo;
  larguraTotal?: boolean;
  icone?: ReactNode;
}

function Giro() {
  return <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent fg-sem-movimento-reduzido" />;
}

export function Botao({
  variante, tamanho, tom, larguraTotal, icone, carregando = false, textoCarregando = 'Aguarde…',
  children, className = '', type = 'button', disabled, ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & OpcoesVisuais & { carregando?: boolean; textoCarregando?: string }) {
  return (
    <button
      type={type}
      {...props}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={`${estiloBotao(variante, tamanho, tom, larguraTotal)} ${className}`.trim()}
    >
      {carregando ? <Giro /> : icone}
      <span>{carregando ? textoCarregando : children}</span>
    </button>
  );
}

/** Botão que navega dentro do app (react-router). */
export function BotaoLink({ variante, tamanho, tom, larguraTotal, icone, children, className = '', ...props }: LinkProps & OpcoesVisuais) {
  return (
    <Link {...props} className={`${estiloBotao(variante, tamanho, tom, larguraTotal)} ${className}`.trim()}>
      {icone}
      <span>{children}</span>
    </Link>
  );
}

/** Botão que abre um endereço externo, sempre em nova aba e sem acesso à janela de origem. */
export function BotaoExterno({ variante, tamanho, tom, larguraTotal, icone, children, className = '', ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & OpcoesVisuais & { href: string }) {
  return (
    <a {...props} target="_blank" rel="noopener noreferrer" className={`${estiloBotao(variante, tamanho, tom, larguraTotal)} ${className}`.trim()}>
      {icone}
      <span>{children}</span>
    </a>
  );
}
