// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/ui.tsx
// Etapa 1.3: peças visuais comuns das áreas logadas (empresa, perfis, vagas),
// com alvos de toque de 48 px e áreas seguras.
// Etapa UX-3: mesmo visual do design system (src/ui): fundo claro, marinho e
// amarelo da logo. A interface (nomes e propriedades) não mudou.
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
      <Link to={voltar.para} className="inline-flex min-h-11 items-center rounded-lg text-sm font-semibold text-marinho hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho">
        ← {voltar.rotulo}
      </Link>
      <h1 className="mt-2 break-words font-titulo text-2xl font-black text-marinho sm:text-3xl">{titulo}</h1>
      {subtitulo && <p className="mt-1 text-sm text-slate-600">{subtitulo}</p>}
      <div className="mt-6 flex flex-col gap-4">{children}</div>
    </main>
  );
}

export function Secao({ titulo, children, id }: { titulo: string; children: ReactNode; id?: string }) {
  const idTitulo = `secao-${id || titulo.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <section aria-labelledby={idTitulo} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 id={idTitulo} className="text-lg font-black text-marinho">{titulo}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Aviso({ tom = 'atencao', children }: { tom?: 'ok' | 'atencao' | 'erro'; children: ReactNode }) {
  const cores = {
    ok: 'border-emerald-600/30 bg-emerald-50 text-emerald-900',
    atencao: 'border-amber-500/40 bg-amber-50 text-amber-900',
    erro: 'border-red-600/40 bg-red-50 text-red-900',
  }[tom];
  return <p role={tom === 'erro' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${cores}`}>{children}</p>;
}

export function Selo({ children, tom = 'neutro' }: { children: ReactNode; tom?: 'neutro' | 'ok' | 'atencao' | 'erro' }) {
  const cores = {
    neutro: 'border-marinho/10 bg-marinho-100 text-marinho',
    ok: 'border-emerald-600/20 bg-emerald-100 text-emerald-900',
    atencao: 'border-amber-500/30 bg-amber-100 text-amber-900',
    erro: 'border-red-600/30 bg-red-100 text-red-900',
  }[tom];
  return <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${cores}`}>{children}</span>;
}

const ESTILO_CAMPO = 'min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-tinta outline-none placeholder:text-slate-400 focus:border-marinho focus:ring-2 focus:ring-marinho/20 disabled:bg-slate-100 disabled:opacity-70';

export function Campo({ rotulo, ajuda, ...props }: InputHTMLAttributes<HTMLInputElement> & { rotulo: string; ajuda?: string }) {
  const idAjuda = useId();
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2 text-sm font-semibold text-tinta">
        {rotulo}
        <input {...props} aria-describedby={ajuda ? idAjuda : undefined} className={ESTILO_CAMPO} />
      </label>
      {ajuda && <span id={idAjuda} className="text-xs font-normal text-slate-600">{ajuda}</span>}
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
    <label className="flex flex-col gap-2 text-sm font-semibold text-tinta">
      {rotulo}
      <select name={nome} value={valor} onChange={e => aoMudar(e.target.value)} className={ESTILO_CAMPO}>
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
    <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 has-[:checked]:border-marinho has-[:checked]:bg-marinho-100/60">
      <input
        type="checkbox"
        name={nome}
        checked={marcado}
        disabled={desabilitado}
        onChange={e => aoMudar(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-marinho"
      />
      <span>
        <span className="font-semibold text-tinta">{rotulo}</span>
        {descricao && <span className="block text-xs text-slate-600">{descricao}</span>}
      </span>
    </label>
  );
}

const BOTAO = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export const estiloBotao = {
  principal: `${BOTAO} bg-amarelo text-marinho hover:bg-amarelo-escuro`,
  secundario: `${BOTAO} border-2 border-marinho bg-white text-marinho hover:bg-marinho-100`,
  perigo: `${BOTAO} border border-red-600/40 bg-white text-red-700 hover:bg-red-50`,
};
