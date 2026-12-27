// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/ui.tsx
// Etapa 1.3: peças visuais comuns da área da empresa, no mesmo estilo do
// /inicio (fundo escuro, ciano, alvos de toque de 48 px, áreas seguras).
// =========================================================

import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Pagina({ titulo, subtitulo, voltar, children }: {
  titulo: string;
  subtitulo?: string | null;
  voltar: { para: string; rotulo: string };
  children: ReactNode;
}) {
  return (
    <main className="relative z-10 mx-auto w-full max-w-2xl px-5 py-8 [padding-top:max(2rem,env(safe-area-inset-top))] [padding-bottom:max(2rem,env(safe-area-inset-bottom))]">
      <Link to={voltar.para} className="inline-flex min-h-11 items-center text-sm font-semibold text-cyan-300 hover:text-cyan-200">
        ← {voltar.rotulo}
      </Link>
      <h1 className="mt-2 break-words text-2xl font-black text-white">{titulo}</h1>
      {subtitulo && <p className="mt-1 text-sm text-slate-300">{subtitulo}</p>}
      <div className="mt-6 flex flex-col gap-4">{children}</div>
    </main>
  );
}

export function Secao({ titulo, children, id }: { titulo: string; children: ReactNode; id?: string }) {
  const idTitulo = `secao-${id || titulo.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <section aria-labelledby={idTitulo} className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
      <h2 id={idTitulo} className="text-lg font-black text-white">{titulo}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Aviso({ tom = 'atencao', children }: { tom?: 'ok' | 'atencao' | 'erro'; children: ReactNode }) {
  const cores = {
    ok: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100',
    atencao: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
    erro: 'border-red-500/40 bg-red-500/10 text-red-200',
  }[tom];
  return <p role={tom === 'erro' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${cores}`}>{children}</p>;
}

export function Selo({ children, tom = 'neutro' }: { children: ReactNode; tom?: 'neutro' | 'ok' | 'atencao' | 'erro' }) {
  const cores = {
    neutro: 'border-white/15 bg-white/5 text-slate-200',
    ok: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200',
    atencao: 'border-amber-400/40 bg-amber-400/10 text-amber-200',
    erro: 'border-red-500/40 bg-red-500/10 text-red-200',
  }[tom];
  return <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${cores}`}>{children}</span>;
}

const ESTILO_CAMPO = 'min-h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-base text-white outline-none focus:border-cyan-400 disabled:opacity-60';

export function Campo({ rotulo, ajuda, ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string; ajuda?: string }) {
  const idAjuda = useId();
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
        {rotulo}
        <input {...props} aria-describedby={ajuda ? idAjuda : undefined} className={ESTILO_CAMPO} />
      </label>
      {ajuda && <span id={idAjuda} className="text-xs font-normal text-slate-400">{ajuda}</span>}
    </div>
  );
}

export function Selecao({ rotulo, valor, aoMudar, opcoes, nome }: {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: { valor: string; rotulo: string }[];
  nome: string;
}) {
  return (
    <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
      {rotulo}
      <select name={nome} value={valor} onChange={e => aoMudar(e.target.value)} className={`${ESTILO_CAMPO} [&>option]:text-slate-900`}>
        {opcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
    </label>
  );
}

export function Marcacao({ rotulo, descricao, marcado, aoMudar, nome, desabilitado }: {
  rotulo: string;
  descricao?: string;
  marcado: boolean;
  aoMudar: (valor: boolean) => void;
  nome: string;
  desabilitado?: boolean;
}) {
  return (
    <label className="flex min-h-12 items-start gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200">
      <input
        type="checkbox"
        name={nome}
        checked={marcado}
        disabled={desabilitado}
        onChange={e => aoMudar(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-cyan-500"
      />
      <span>
        <span className="font-semibold text-white">{rotulo}</span>
        {descricao && <span className="block text-xs text-slate-400">{descricao}</span>}
      </span>
    </label>
  );
}

const BOTAO = 'inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-50';

export const estiloBotao = {
  principal: `${BOTAO} bg-cyan-600 text-white hover:bg-cyan-500`,
  secundario: `${BOTAO} border border-white/15 bg-white/5 text-white hover:bg-white/10`,
  perigo: `${BOTAO} border border-red-500/40 bg-red-500/10 text-red-100 hover:bg-red-500/20`,
};
