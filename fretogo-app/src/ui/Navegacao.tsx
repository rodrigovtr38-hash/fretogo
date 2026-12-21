// =========================================================
// NOME DO ARQUIVO: src/ui/Navegacao.tsx
// Etapa UX-2: logo, cabeçalho das páginas públicas (com menu no celular) e
// barra de navegação inferior das áreas logadas (motorista, prestador,
// empresa). Os itens chegam por props: o componente não decide destinos.
// =========================================================

import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

/** Logo oficial (public/icon-192.png) com o nome ao lado. */
export function Logo({ tom = 'claro', para = '/' }: { tom?: 'claro' | 'escuro'; para?: string }) {
  return (
    <Link to={para} className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo" aria-label="FRETOGO, página inicial">
      <img src="/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 rounded-lg" />
      <span className={`font-titulo text-xl font-bold tracking-tight ${tom === 'escuro' ? 'text-white' : 'text-marinho'}`}>FRETOGO</span>
    </Link>
  );
}

export interface ItemMenu {
  rotulo: string;
  para: string;
}

/**
 * Cabeçalho fixo das páginas públicas. Fundo marinho; os links do menu
 * levam a rotas ou âncoras da própria página; as ações ficam à direita
 * (no celular, no fim do menu).
 */
export function Cabecalho({ itens, acoes }: { itens: ReadonlyArray<ItemMenu>; acoes: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const local = useLocation();

  useEffect(() => { setAberto(false); }, [local.pathname, local.hash]);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-marinho/95 text-white backdrop-blur [padding-top:env(safe-area-inset-top)]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-[70] focus:rounded-lg focus:bg-amarelo focus:px-4 focus:py-2 focus:text-marinho">
        Ir para o conteúdo
      </a>
      <nav aria-label="Principal" className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Logo tom="escuro" />
        <ul className="hidden items-center gap-1 lg:flex">
          {itens.map(item => (
            <li key={item.para}>
              <Link to={item.para} className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-marinho-100 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">
                {item.rotulo}
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden items-center gap-2 lg:flex">{acoes}</div>
        <button
          type="button"
          onClick={() => setAberto(a => !a)}
          aria-expanded={aberto}
          aria-controls="menu-celular"
          aria-label={aberto ? 'Fechar menu' : 'Abrir menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo lg:hidden"
        >
          <span aria-hidden="true" className="text-2xl leading-none">{aberto ? '×' : '☰'}</span>
        </button>
      </nav>
      {aberto && (
        <div id="menu-celular" className="border-t border-white/10 px-4 pb-5 pt-2 lg:hidden">
          <ul className="flex flex-col">
            {itens.map(item => (
              <li key={item.para}>
                <Link to={item.para} onClick={() => setAberto(false)} className="flex min-h-12 items-center rounded-lg px-3 text-base font-semibold hover:bg-white/10">
                  {item.rotulo}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-col gap-2">{acoes}</div>
        </div>
      )}
    </header>
  );
}

export interface ItemNavegacaoInferior {
  rotulo: string;
  para: string;
  icone: ReactNode;
}

/** Barra inferior das áreas logadas (até 5 itens), respeitando a área segura do iPhone. */
export function NavegacaoInferior({ itens, rotulo }: { itens: ReadonlyArray<ItemNavegacaoInferior>; rotulo: string }) {
  return (
    <nav aria-label={rotulo} className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white [padding-bottom:env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${Math.min(itens.length, 5)}, minmax(0, 1fr))` }}>
        {itens.slice(0, 5).map(item => (
          <li key={item.para}>
            <NavLink
              to={item.para}
              end
              className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marinho ${
                isActive ? 'text-marinho' : 'text-slate-500 hover:text-marinho'
              }`}
            >
              {({ isActive }) => (
                <>
                  <span aria-hidden="true" className={`inline-flex h-8 w-12 items-center justify-center rounded-full ${isActive ? 'bg-amarelo' : ''}`}>{item.icone}</span>
                  <span>{item.rotulo}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
