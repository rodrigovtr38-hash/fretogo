// =========================================================
// NOME DO ARQUIVO: src/pages/Entrar.tsx
// Etapa 1.2: entrada única pelo Google. Depois do login volta para o
// caminho pedido (?voltar=), sempre interno ao app (destinoSeguro).
// =========================================================

import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';

import { useConta } from '../context/contaContexto';
import { destinoSeguro } from '../lib/conta';
import { TelaCarregando } from '../components/RotaProtegida';

function mensagemDeErro(erro: unknown): string | null {
  const codigo = (erro as { code?: string })?.code || '';
  if (codigo === 'auth/popup-closed-by-user' || codigo === 'auth/cancelled-popup-request') return null;
  if (codigo === 'auth/popup-blocked') return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.';
  if (codigo === 'auth/network-request-failed') return 'Sem conexão com a internet. Verifique sua rede e tente de novo.';
  return 'Não foi possível entrar agora. Tente de novo em instantes.';
}

export default function Entrar() {
  const { conta, entrar } = useConta();
  const [params] = useSearchParams();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const destino = destinoSeguro(params.get('voltar'));

  if (conta.estado === 'carregando') return <TelaCarregando />;
  if (conta.estado !== 'anonimo') return <Navigate to={destino} replace />;

  const aoEntrar = async () => {
    setErro(null);
    setEnviando(true);
    try {
      await entrar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="relative z-10 flex min-h-dvh w-full items-center justify-center px-5 py-10 [padding-top:max(2.5rem,env(safe-area-inset-top))]">
      <div className="w-full max-w-sm">
        <img src="/icon-192.png" alt="FRETOGO" className="mx-auto h-16 w-16 rounded-2xl" />
        <h1 className="mt-6 text-center text-2xl font-black text-white">Entre no FRETOGO</h1>
        <p className="mt-2 text-center text-sm text-slate-300">
          Uma conta só para publicar fretes, encontrar fretes e trabalhar em serviços.
        </p>

        <button
          type="button"
          onClick={aoEntrar}
          disabled={enviando}
          className="mt-8 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-xl bg-white px-5 text-base font-bold text-slate-900 transition hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          {enviando ? 'Abrindo o Google...' : 'Entrar com Google'}
        </button>

        {erro && (
          <p role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {erro}
          </p>
        )}

        <p className="mt-6 text-center text-xs leading-relaxed text-slate-400">
          Ao continuar, você vai precisar aceitar os Termos de uso e a Política de privacidade para concluir o cadastro.
        </p>
        <Link to="/" className="mt-6 block text-center text-sm font-semibold text-cyan-300 hover:text-cyan-200">
          Voltar para a página inicial
        </Link>
      </div>
    </main>
  );
}
