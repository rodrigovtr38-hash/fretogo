// =========================================================
// NOME DO ARQUIVO: src/components/contratos/FormularioAvaliacao.tsx
// Fase E4 (E4-1): avaliação de 1 a 5 com comentário opcional, usada pelos dois
// lados do contrato (profissional avalia a empresa; empresa avalia o
// profissional). Uma vez só: o servidor recusa a segunda.
// =========================================================

import { useState, type FormEvent } from 'react';
import { Star } from 'lucide-react';

import { NOME_NOTA, NOTAS, type Avaliacao } from '../../lib/contrato';
import { estiloBotao } from '../../pages/empresa/ui';

export function Estrelas({ nota, tamanho = 18 }: { nota: number; tamanho?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Nota ${nota} de 5`}>
      {NOTAS.map(n => (
        <Star key={n} size={tamanho} aria-hidden="true" className={n <= nota ? 'fill-amarelo text-amarelo-escuro' : 'text-slate-300'} />
      ))}
    </span>
  );
}

export function AvaliacaoFeita({ rotulo, avaliacao }: { rotulo: string; avaliacao: Avaliacao }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-slate-50 p-3 text-sm">
      <p className="font-semibold text-tinta">{rotulo}</p>
      <p className="flex items-center gap-2"><Estrelas nota={avaliacao.nota} /> <span className="text-slate-700">{NOME_NOTA[avaliacao.nota]}</span></p>
      {avaliacao.comentario && <p className="text-slate-700">“{avaliacao.comentario}”</p>}
    </div>
  );
}

export default function FormularioAvaliacao({ titulo, ajuda, ocupado, aoEnviar }: {
  titulo: string;
  ajuda: string;
  ocupado: boolean;
  aoEnviar: (avaliacao: { nota: number; comentario: string }) => void;
}) {
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (nota < 1) { setErro('Escolha uma nota de 1 a 5.'); return; }
    setErro(null);
    aoEnviar({ nota, comentario: comentario.trim() });
  }

  return (
    <form aria-label={titulo} onSubmit={enviar} className="flex flex-col gap-3 rounded-2xl border border-amarelo/60 bg-amarelo-claro/40 p-4">
      <div>
        <p className="font-bold text-tinta">{titulo}</p>
        <p className="text-sm text-slate-700">{ajuda}</p>
      </div>
      <fieldset>
        <legend className="sr-only">Nota</legend>
        <div className="flex gap-1">
          {NOTAS.map(n => (
            <label key={n} className="cursor-pointer rounded-lg p-1 focus-within:ring-2 focus-within:ring-marinho">
              <input type="radio" name="nota" value={n} checked={nota === n} onChange={() => setNota(n)} className="sr-only" aria-label={`${n} – ${NOME_NOTA[n]}`} />
              <Star size={34} aria-hidden="true" className={n <= nota ? 'fill-amarelo text-amarelo-escuro' : 'text-slate-400'} />
            </label>
          ))}
        </div>
        <p className="mt-1 min-h-5 text-sm font-semibold text-marinho">{nota > 0 ? NOME_NOTA[nota] : ''}</p>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-semibold text-tinta">
        Comentário (opcional)
        <textarea value={comentario} maxLength={500} onChange={e => setComentario(e.target.value)} rows={3}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal text-tinta focus:border-marinho focus:outline-none focus:ring-2 focus:ring-marinho/30" />
      </label>
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      <button type="submit" disabled={ocupado} className={estiloBotao.principal}>Enviar avaliação</button>
    </form>
  );
}
