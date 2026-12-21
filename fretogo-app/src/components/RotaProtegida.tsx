// =========================================================
// NOME DO ARQUIVO: src/components/RotaProtegida.tsx
// Etapa 1.2: protege as rotas novas conforme login, cadastro e Torre.
// Só decide o que mostrar; quem protege os dados são as regras do Firestore
// e as Cloud Functions. Regras em src/lib/conta.ts (decidirAcesso).
// =========================================================

import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';

import { useConta } from '../context/contaContexto';
import { decidirAcesso, type RequisitoRota } from '../lib/conta';

export function TelaCarregando({ texto = 'Carregando sua conta...' }: { texto?: string }) {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center px-6" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-cyan-400" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-300">{texto}</p>
      </div>
    </div>
  );
}

interface RotaProtegidaProps {
  requisito: RequisitoRota;
  children: ReactNode;
}

export default function RotaProtegida({ requisito, children }: RotaProtegidaProps) {
  const { conta } = useConta();
  const location = useLocation();
  const decisao = decidirAcesso(conta, requisito);

  if (decisao === 'carregando') return <TelaCarregando />;

  if (decisao === 'entrar') {
    const voltar = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/entrar?voltar=${voltar}`} replace />;
  }

  // Cadastro incompleto: a área inicial mostra o formulário de registro.
  if (decisao === 'completar') return <Navigate to="/inicio" replace />;

  if (decisao === 'negado') {
    // Cadastro novo ainda não publicado/legível: não é falta de permissão.
    const indisponivel = conta.estado === 'indisponivel';
    return (
      <div className="flex min-h-dvh w-full items-center justify-center px-6">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-black text-white">{indisponivel ? 'Área ainda não disponível' : 'Acesso não permitido'}</h1>
          <p className="mt-2 text-sm text-slate-300">
            {indisponivel
              ? 'Esta área ainda não está disponível para a sua conta. Use os atalhos do início normalmente.'
              : 'Sua conta não tem permissão para abrir esta área.'}
          </p>
          <Link to="/inicio" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-cyan-600 px-6 text-sm font-bold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
            Voltar para o início
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
