// =========================================================
// Entrada rápida nas contas fictícias do ambiente de demonstração.
// Só é montada quando modoDemoAtivo() (npm run demo, em localhost).
// =========================================================

import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import { CONTAS_DEMO, SENHA_DEMO } from '../lib/ambienteDemo';

export function EntradaDemo({ aoErro }: { aoErro: (texto: string, codigo: string) => void }) {
  const [entrando, setEntrando] = useState<string | null>(null);

  const entrarComo = async (email: string) => {
    setEntrando(email);
    try {
      await signInWithEmailAndPassword(auth, email, SENHA_DEMO);
    } catch (e) {
      const codigo = (e as { code?: string })?.code || 'desconhecido';
      aoErro('Não foi possível entrar na conta de demonstração. Os emuladores estão rodando (npm run demo)?', codigo);
    } finally {
      setEntrando(null);
    }
  };

  return (
    <section aria-labelledby="titulo-demo" className="mt-6 rounded-2xl border border-amber-300/40 bg-amber-300/10 p-4">
      <h2 id="titulo-demo" className="text-sm font-black text-amber-900">Demonstração local (dados fictícios)</h2>
      <p className="mt-1 text-xs text-amber-900">Escolha um perfil. Nada aqui usa o Firebase real.</p>
      <ul className="mt-3 space-y-2">
        {CONTAS_DEMO.map((c) => (
          <li key={c.email}>
            <button
              type="button"
              onClick={() => entrarComo(c.email)}
              disabled={entrando !== null}
              className="w-full rounded-xl bg-white px-4 py-3 text-left shadow-sm text-tinta transition hover:bg-slate-200 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <span className="block text-sm font-bold">{entrando === c.email ? 'Entrando...' : c.rotulo}</span>
              <span className="block text-xs text-slate-700">{c.descricao}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
