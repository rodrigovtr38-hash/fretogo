// =========================================================
// NOME DO ARQUIVO: src/pages/Entrar.tsx
// Etapa 1.2: entrada única pelo Google. Depois do login volta para o
// caminho pedido (?voltar=), sempre interno ao app (destinoSeguro).
// =========================================================

import { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';

import { useConta } from '../context/contaContexto';
import { destinoSeguro } from '../lib/conta';
import { TelaCarregando } from '../components/RotaProtegida';
import { modoDemoAtivo } from '../lib/ambienteDemo';

// Carregado só no modo de demonstração (npm run demo): fora dele, a tela de
// login não importa o Firebase por aqui.
const EntradaDemo = lazy(() => import('../components/EntradaDemo').then((m) => ({ default: m.EntradaDemo })));

/**
 * Mensagem para cada erro do login com Google. O código do Firebase
 * aparece junto (e no console), para o suporte achar a causa sem adivinhar.
 * null = a pessoa fechou a janela (não é erro).
 */
export function mensagemDeErro(erro: unknown): { texto: string; codigo: string } | null {
  const codigo = String((erro as { code?: unknown })?.code || 'desconhecido');
  if (codigo === 'auth/popup-closed-by-user' || codigo === 'auth/cancelled-popup-request') return null;
  const textos: Record<string, string> = {
    'auth/popup-blocked': 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente de novo.',
    'auth/network-request-failed': 'Sem conexão com o servidor de login. Verifique sua rede e tente de novo.',
    'auth/unauthorized-domain': 'Este endereço ainda não está autorizado para login no Firebase. Use www.fretogo.com.br ou peça ao suporte para autorizar este endereço.',
    'auth/operation-not-allowed': 'O login com Google está desligado no Firebase. Avise o suporte.',
    'auth/configuration-not-found': 'O login com Google não está configurado no Firebase. Avise o suporte.',
    'auth/invalid-api-key': 'A configuração do Firebase deste site está incorreta. Avise o suporte.',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'A configuração do Firebase deste site está incorreta. Avise o suporte.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
    'auth/user-disabled': 'Esta conta foi desativada. Fale com o suporte.',
    'auth/web-storage-unsupported': 'O navegador está bloqueando o armazenamento do site (modo privado ou cookies bloqueados). Libere e tente de novo.',
    'auth/internal-error': 'O serviço de login respondeu com erro. Tente de novo; se continuar, avise o suporte.',
  };
  return { texto: textos[codigo] ?? 'Não foi possível entrar agora. Tente de novo em instantes.', codigo };
}

export default function Entrar() {
  const { conta, entrar } = useConta();
  const [params] = useSearchParams();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<{ texto: string; codigo: string } | null>(null);
  const destino = destinoSeguro(params.get('voltar'));

  if (conta.estado === 'carregando') return <TelaCarregando />;
  if (conta.estado !== 'anonimo') return <Navigate to={destino} replace />;

  const aoEntrar = async () => {
    setErro(null);
    setEnviando(true);
    try {
      await entrar();
    } catch (e) {
      console.error('[login] falha no Google:', (e as { code?: string })?.code, e);
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="relative z-10 flex min-h-dvh w-full items-center justify-center px-5 py-10 [padding-top:max(2.5rem,env(safe-area-inset-top))]">
      <div className="w-full max-w-sm">
        <img src="/icon-192.png" alt="FRETOGO" className="mx-auto h-16 w-16 rounded-2xl" />
        <h1 className="mt-6 text-center text-2xl font-black text-tinta">Entre no FRETOGO</h1>
        <p className="mt-2 text-center text-sm text-slate-700">
          Uma conta só para publicar fretes, encontrar fretes e trabalhar em serviços.
        </p>

        <button
          type="button"
          onClick={aoEntrar}
          disabled={enviando}
          className="mt-8 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-xl border-2 border-slate-300 bg-white px-5 text-base font-bold text-slate-900 shadow-sm transition hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho"
        >
          {enviando ? 'Abrindo o Google...' : 'Entrar com Google'}
        </button>

        {modoDemoAtivo() && (
          <Suspense fallback={null}>
            <EntradaDemo aoErro={(texto, codigo) => setErro({ texto, codigo })} />
          </Suspense>
        )}

        {erro && (
          <p role="alert" className="mt-4 rounded-xl border border-red-600/40 bg-red-50 px-4 py-3 text-sm text-red-800">
            {erro.texto}
            <span className="mt-1 block text-xs text-red-700">Código: {erro.codigo}</span>
          </p>
        )}

        <p className="mt-6 text-center text-xs leading-relaxed text-slate-600">
          Ao continuar, você vai precisar aceitar os Termos de uso e a Política de privacidade para concluir o cadastro.
        </p>
        <Link to="/" className="mt-6 block text-center text-sm font-semibold text-marinho hover:text-marinho">
          Voltar para a página inicial
        </Link>
      </div>
    </main>
  );
}
