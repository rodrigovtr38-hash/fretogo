// =========================================================
// NOME DO ARQUIVO: src/ui/Modal.tsx
// Etapa UX-2: janela sobre a página (role="dialog", aria-modal).
// Leva o foco para dentro ao abrir, mantém o Tab dentro dela, fecha com Esc
// (quando permitido) e devolve o foco para quem abriu.
// =========================================================

import { useEffect, useId, useRef, type ReactNode } from 'react';

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ aberto, titulo, aoFechar, children, rodape, fecharComEsc = true, descricao }: {
  aberto: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  rodape?: ReactNode;
  fecharComEsc?: boolean;
  descricao?: string;
}) {
  const idTitulo = useId();
  const idDescricao = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;

  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const primeiro = caixa.current?.querySelector<HTMLElement>(FOCAVEIS);
    (primeiro || caixa.current)?.focus();

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fecharComEsc) {
        e.preventDefault();
        aoFecharRef.current();
        return;
      }
      if (e.key !== 'Tab' || !caixa.current) return;
      const itens = Array.from(caixa.current.querySelectorAll<HTMLElement>(FOCAVEIS));
      if (itens.length === 0) return;
      const [inicio, fim] = [itens[0], itens[itens.length - 1]];
      if (e.shiftKey && document.activeElement === inicio) { e.preventDefault(); fim.focus(); }
      else if (!e.shiftKey && document.activeElement === fim) { e.preventDefault(); inicio.focus(); }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      anterior?.focus?.();
    };
  }, [aberto, fecharComEsc]);

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-marinho-950/60 p-0 sm:items-center sm:p-6">
      <div
        ref={caixa}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={descricao ? idDescricao : undefined}
        tabIndex={-1}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 text-tinta shadow-2xl outline-none [padding-bottom:max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
      >
        <h2 id={idTitulo} className="text-xl font-bold text-marinho">{titulo}</h2>
        {descricao && <p id={idDescricao} className="mt-2 text-sm text-slate-600">{descricao}</p>}
        <div className="mt-4">{children}</div>
        {rodape && <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">{rodape}</div>}
      </div>
    </div>
  );
}
