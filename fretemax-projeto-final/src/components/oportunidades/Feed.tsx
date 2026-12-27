// =========================================================
// NOME DO ARQUIVO: src/components/oportunidades/Feed.tsx
// Etapa UX-3: peças dos feeds de contratação por período (ajudante e
// motorista sem veículo): abas, filtros rápidos, cartão da oportunidade e
// tela de detalhe com o botão de ação fixo. Só visual: os dados e as ações
// vêm da página (e as regras continuam no servidor).
// =========================================================

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Abas no topo do feed (por exemplo: Serviços e Minhas candidaturas). */
export function Abas<T extends string>({ abas, ativa, aoTrocar, rotulo }: {
  abas: ReadonlyArray<{ id: T; rotulo: string; contagem?: number; alerta?: boolean }>;
  ativa: T;
  aoTrocar: (id: T) => void;
  rotulo: string;
}) {
  return (
    <div role="tablist" aria-label={rotulo} className="grid rounded-2xl bg-marinho-100 p-1" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}>
      {abas.map(aba => {
        const selecionada = aba.id === ativa;
        return (
          <button
            key={aba.id}
            type="button"
            role="tab"
            id={`aba-${aba.id}`}
            aria-selected={selecionada}
            aria-controls={`painel-${aba.id}`}
            onClick={() => aoTrocar(aba.id)}
            className={`relative inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho ${
              selecionada ? 'bg-white text-marinho shadow-sm' : 'text-slate-700 hover:text-marinho'
            }`}
          >
            {aba.rotulo}
            {aba.contagem !== undefined && (
              <span className={`inline-flex min-w-6 justify-center rounded-full px-1.5 text-xs ${selecionada ? 'bg-marinho text-white' : 'bg-white text-marinho'}`}>{aba.contagem}</span>
            )}
            {aba.alerta && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-600" aria-label="tem novidade" />}
          </button>
        );
      })}
    </div>
  );
}

export function PainelAba({ id, children }: { id: string; children: ReactNode }) {
  return <div role="tabpanel" id={`painel-${id}`} aria-labelledby={`aba-${id}`} className="flex flex-col gap-4">{children}</div>;
}

/** Filtro de escolha única em botões (rola de lado no celular). */
export function Chips<T extends string>({ rotulo, opcoes, valor, aoMudar }: {
  rotulo: string;
  opcoes: ReadonlyArray<{ valor: T; rotulo: string }>;
  valor: T;
  aoMudar: (v: T) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">{rotulo}</p>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {opcoes.map(o => {
          const ativo = o.valor === valor;
          return (
            <button
              key={o.valor}
              type="button"
              aria-pressed={ativo}
              onClick={() => aoMudar(o.valor)}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho ${
                ativo ? 'border-marinho bg-marinho text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-marinho'
              }`}
            >
              {o.rotulo}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export type TomSituacao = 'ok' | 'atencao' | 'neutro' | 'info';

const TOM_SITUACAO: Record<TomSituacao, string> = {
  ok: 'bg-emerald-100 text-emerald-900',
  atencao: 'bg-amber-100 text-amber-900',
  neutro: 'bg-slate-100 text-slate-700',
  info: 'bg-marinho-100 text-marinho',
};

export function Situacao({ tom, children }: { tom: TomSituacao; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${TOM_SITUACAO[tom]}`}>{children}</span>;
}

/**
 * Cartão do feed: o valor (quando existe) em destaque, título, empresa e
 * local, etiquetas curtas e a situação da pessoa. O cartão inteiro abre o
 * detalhe.
 */
export function CartaoOportunidade({ titulo, empresa, local, destaque, etiquetas, situacao, aoAbrir }: {
  titulo: string;
  empresa: string;
  local: string;
  destaque: { valor: string; legenda: string } | null;
  etiquetas: ReadonlyArray<string>;
  situacao: { tom: TomSituacao; texto: string };
  aoAbrir: () => void;
}) {
  return (
    <li aria-label={titulo}>
      <button
        type="button"
        onClick={aoAbrir}
        className="group flex w-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-[box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho fg-sem-movimento-reduzido"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words font-bold leading-snug text-tinta">{titulo}</p>
            <p className="mt-0.5 text-xs text-slate-600">{empresa} · {local}</p>
          </div>
          {destaque && (
            <div className="shrink-0 rounded-xl bg-amarelo-claro px-3 py-1.5 text-right">
              <p className="text-base font-black leading-tight text-marinho">{destaque.valor}</p>
              <p className="text-[11px] font-semibold text-marinho">{destaque.legenda}</p>
            </div>
          )}
        </div>
        {etiquetas.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Resumo">
            {etiquetas.map(e => <li key={e} className="rounded-lg bg-nevoa px-2 py-1 text-xs font-semibold text-slate-700">{e}</li>)}
          </ul>
        )}
        <div className="flex items-center justify-between gap-2">
          <Situacao tom={situacao.tom}>{situacao.texto}</Situacao>
          <span className="inline-flex items-center gap-0.5 text-sm font-bold text-marinho">
            Ver detalhes <ChevronRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </button>
    </li>
  );
}

/** Linha de informação do detalhe (rótulo e valor). */
export function Info({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-slate-100 py-3 last:border-0">
      <dt className="text-xs font-bold uppercase tracking-wide text-slate-600">{rotulo}</dt>
      <dd className="text-sm text-tinta">{children}</dd>
    </div>
  );
}

/**
 * Detalhe da oportunidade em tela cheia (celular) ou janela (computador),
 * com o botão de ação fixo embaixo. Fecha com Esc ou "Voltar" e devolve o
 * foco ao cartão que abriu.
 */
export function DetalheOportunidade({ titulo, subtitulo, rotuloVoltar, aoFechar, rodape, children }: {
  titulo: string;
  subtitulo: string;
  rotuloVoltar: string;
  aoFechar: () => void;
  rodape: ReactNode;
  children: ReactNode;
}) {
  const idTitulo = useId();
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    tituloRef.current?.focus();
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar.current(); };
    document.addEventListener('keydown', aoTeclar);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = rolagem;
      anterior?.focus?.();
    };
  }, []);

  // Portal no <body>: a página tem a própria camada (z-10) e, sem isso, o menu
  // inferior ficaria por cima do botão de ação.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-center bg-marinho-950/50 sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby={idTitulo} className="flex h-full w-full max-w-xl flex-col bg-nevoa sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl sm:shadow-2xl">
        <div className="shrink-0 bg-marinho px-4 pb-4 text-white [padding-top:max(0.75rem,env(safe-area-inset-top))] sm:rounded-t-2xl">
          <button type="button" onClick={aoFechar} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-marinho-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">
            <ChevronLeft size={18} aria-hidden="true" /> {rotuloVoltar}
          </button>
          <h2 id={idTitulo} ref={tituloRef} tabIndex={-1} className="mt-1 break-words font-titulo text-xl font-black leading-snug outline-none">{titulo}</h2>
          <p className="mt-1 text-sm text-marinho-100">{subtitulo}</p>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">{rodape}</div>
      </div>
    </div>,
    document.body,
  );
}
