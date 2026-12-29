// =========================================================
// NOME DO ARQUIVO: src/ui/Superficies.tsx
// Etapa UX-2: cartões, alertas, selos, carregamento e perguntas frequentes.
// Só apresentação: nenhum desses componentes busca ou grava dados.
// =========================================================

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Cartao({ children, className = '', como: Tag = 'div' }: { children: ReactNode; className?: string; como?: 'div' | 'article' | 'section' | 'li' }) {
  return <Tag className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`.trim()}>{children}</Tag>;
}

/** Cartão inteiro clicável que leva a uma rota do app. */
export function CartaoLink({ para, titulo, descricao, icone, rotuloAcao, destaque = false }: {
  para: string;
  titulo: string;
  descricao: string;
  icone?: ReactNode;
  rotuloAcao: string;
  destaque?: boolean;
}) {
  return (
    <Link
      to={para}
      className={`group flex h-full flex-col rounded-2xl border p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho focus-visible:ring-offset-2 fg-sem-movimento-reduzido sm:p-6 ${
        destaque ? 'border-marinho bg-marinho text-white' : 'border-slate-200 bg-white text-tinta'
      }`}
    >
      {icone && (
        <span className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl ${destaque ? 'bg-amarelo text-marinho' : 'bg-marinho-100 text-marinho'}`} aria-hidden="true">
          {icone}
        </span>
      )}
      <span className="text-lg font-bold">{titulo}</span>
      <span className={`mt-2 flex-1 text-sm ${destaque ? 'text-marinho-100' : 'text-slate-600'}`}>{descricao}</span>
      <span className={`mt-4 inline-flex items-center gap-1 text-sm font-bold ${destaque ? 'text-amarelo' : 'text-marinho'}`}>
        {rotuloAcao} <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
      </span>
    </Link>
  );
}

const TONS_ALERTA = {
  info: 'border-marinho/20 bg-marinho-100 text-marinho',
  ok: 'border-emerald-600/30 bg-emerald-50 text-emerald-900',
  atencao: 'border-amber-500/40 bg-amber-50 text-amber-900',
  erro: 'border-red-600/40 bg-red-50 text-red-900',
} as const;

export function Alerta({ tom = 'info', titulo, children }: { tom?: keyof typeof TONS_ALERTA; titulo?: string; children: ReactNode }) {
  return (
    <div role={tom === 'erro' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${TONS_ALERTA[tom]}`}>
      {titulo && <p className="font-bold">{titulo}</p>}
      <div className={titulo ? 'mt-1' : ''}>{children}</div>
    </div>
  );
}

const TONS_SELO = {
  neutro: 'bg-marinho-100 text-marinho',
  destaque: 'bg-amarelo-claro text-marinho',
  ok: 'bg-emerald-100 text-emerald-900',
  embreve: 'border border-dashed border-slate-400 bg-white text-slate-700',
  homologacao: 'bg-sky-100 text-sky-900',
} as const;

export function Selo({ tom = 'neutro', children }: { tom?: keyof typeof TONS_SELO; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${TONS_SELO[tom]}`}>{children}</span>;
}

/** Recurso que ainda não existe: aparece como texto, nunca como link. */
export function EmBreve({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-slate-600">
      {children} <Selo tom="embreve">Em breve</Selo>
    </span>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 text-sm text-slate-600">
      <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-marinho border-t-transparent fg-sem-movimento-reduzido" />
      <span>{texto}</span>
    </div>
  );
}

/** Bloco cinza no lugar do conteúdo enquanto ele carrega. */
export function Esqueleto({ className = 'h-4 w-full' }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-lg bg-slate-200 fg-sem-movimento-reduzido ${className}`} />;
}

/** Lista de perguntas e respostas com <details>: funciona sem JavaScript e com teclado. */
export function Perguntas({ itens }: { itens: ReadonlyArray<{ pergunta: string; resposta: ReactNode }> }) {
  return (
    <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
      {itens.map(item => (
        <details key={item.pergunta} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-left font-semibold text-tinta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho rounded-lg">
            {item.pergunta}
            <span aria-hidden="true" className="text-xl text-marinho transition-transform duration-200 group-open:rotate-45 fg-sem-movimento-reduzido">+</span>
          </summary>
          <div className="pb-4 text-sm leading-relaxed text-slate-600">{item.resposta}</div>
        </details>
      ))}
    </div>
  );
}
