// =========================================================
// NOME DO ARQUIVO: src/ui/Formulario.tsx
// Etapa UX-2: campos de formulário no tema claro. Rótulo sempre visível,
// ajuda e erro ligados ao campo (aria-describedby), erro anunciado
// (aria-invalid + role="alert") e alvo de toque de 48 px.
// =========================================================

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

const CAMPO = 'min-h-12 w-full rounded-xl border bg-white px-4 text-base text-tinta placeholder:text-slate-400 outline-none transition-colors focus:border-marinho focus:ring-2 focus:ring-marinho/20 disabled:bg-nevoa disabled:text-slate-500';

function bordaDoCampo(erro?: string | null) {
  return erro ? 'border-red-600' : 'border-slate-300';
}

interface Comum {
  rotulo: string;
  ajuda?: string;
  erro?: string | null;
  obrigatorio?: boolean;
}

function Rotulo({ texto, obrigatorio, htmlFor }: { texto: string; obrigatorio?: boolean; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-semibold text-tinta">
      {texto}
      {obrigatorio && <span className="text-red-700" aria-hidden="true"> *</span>}
    </label>
  );
}

function Rodape({ idAjuda, idErro, ajuda, erro }: { idAjuda: string; idErro: string; ajuda?: string; erro?: string | null }) {
  return (
    <>
      {ajuda && <span id={idAjuda} className="text-xs text-slate-600">{ajuda}</span>}
      {erro && <span id={idErro} role="alert" className="text-xs font-semibold text-red-700">{erro}</span>}
    </>
  );
}

function descritores(ajuda: string | undefined, erro: string | null | undefined, idAjuda: string, idErro: string) {
  const ids = [ajuda ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(' ');
  return ids || undefined;
}

export function Campo({ rotulo, ajuda, erro, obrigatorio, id, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & Comum) {
  const gerado = useId();
  const idCampo = id || gerado;
  const idAjuda = `${idCampo}-ajuda`;
  const idErro = `${idCampo}-erro`;
  return (
    <div className="flex flex-col gap-1.5">
      <Rotulo texto={rotulo} obrigatorio={obrigatorio} htmlFor={idCampo} />
      <input
        {...props}
        id={idCampo}
        required={obrigatorio || props.required}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descritores(ajuda, erro, idAjuda, idErro)}
        className={`${CAMPO} ${bordaDoCampo(erro)} ${className}`.trim()}
      />
      <Rodape idAjuda={idAjuda} idErro={idErro} ajuda={ajuda} erro={erro} />
    </div>
  );
}

export function AreaTexto({ rotulo, ajuda, erro, obrigatorio, id, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Comum) {
  const gerado = useId();
  const idCampo = id || gerado;
  const idAjuda = `${idCampo}-ajuda`;
  const idErro = `${idCampo}-erro`;
  return (
    <div className="flex flex-col gap-1.5">
      <Rotulo texto={rotulo} obrigatorio={obrigatorio} htmlFor={idCampo} />
      <textarea
        {...props}
        id={idCampo}
        required={obrigatorio || props.required}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descritores(ajuda, erro, idAjuda, idErro)}
        className={`${CAMPO} ${bordaDoCampo(erro)} min-h-28 py-3 ${className}`.trim()}
      />
      <Rodape idAjuda={idAjuda} idErro={idErro} ajuda={ajuda} erro={erro} />
    </div>
  );
}

export function Selecao({ rotulo, ajuda, erro, obrigatorio, id, opcoes, className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement> & Comum & {
  opcoes: ReadonlyArray<{ valor: string; rotulo: string }>;
}) {
  const gerado = useId();
  const idCampo = id || gerado;
  const idAjuda = `${idCampo}-ajuda`;
  const idErro = `${idCampo}-erro`;
  return (
    <div className="flex flex-col gap-1.5">
      <Rotulo texto={rotulo} obrigatorio={obrigatorio} htmlFor={idCampo} />
      <select
        {...props}
        id={idCampo}
        required={obrigatorio || props.required}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descritores(ajuda, erro, idAjuda, idErro)}
        className={`${CAMPO} ${bordaDoCampo(erro)} ${className}`.trim()}
      >
        {opcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
      </select>
      <Rodape idAjuda={idAjuda} idErro={idErro} ajuda={ajuda} erro={erro} />
    </div>
  );
}

/** Caixa de marcação com texto de apoio. Usada também como interruptor de categoria (cookies). */
export function Marcacao({ rotulo, descricao, marcado, aoMudar, nome, desabilitado }: {
  rotulo: string;
  descricao?: ReactNode;
  marcado: boolean;
  aoMudar: (valor: boolean) => void;
  nome: string;
  desabilitado?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-12 items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <input
        id={id}
        type="checkbox"
        name={nome}
        checked={marcado}
        disabled={desabilitado}
        onChange={e => aoMudar(e.target.checked)}
        aria-describedby={descricao ? `${id}-descricao` : undefined}
        className="mt-0.5 h-5 w-5 shrink-0 accent-marinho disabled:opacity-60"
      />
      <div className="text-sm">
        <label htmlFor={id} className="font-semibold text-tinta">{rotulo}</label>
        {descricao && <p id={`${id}-descricao`} className="mt-0.5 text-slate-600">{descricao}</p>}
      </div>
    </div>
  );
}
