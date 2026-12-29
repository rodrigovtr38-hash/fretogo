// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/CartaoPerfil.tsx
// Etapa UX-4a: cartão de entrada de cada profissional, com a ilustração
// própria. Usado na Home, na página Sobre e em "outros perfis".
// =========================================================

import { Cena } from './Ilustracoes';
import { PAGINAS_PROFISSIONAIS, RESUMO_PROFISSIONAL, type IdProfissional } from '../conteudoProfissionais';
import { BotaoLink } from '../../ui';

/** Cartão de entrada de um perfil, com a ilustração própria (Home e "outros perfis"). */
export default function CartaoPerfil({ perfil }: { perfil: IdProfissional }) {
  const p = PAGINAS_PROFISSIONAIS[perfil];
  return (
    <article className="fg-elevar flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <Cena cena={p.cena} className="h-auto w-full" />
      <div className="flex flex-1 flex-col p-5">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">{p.mercado} · {p.ganho.modelo}</span>
        <h3 className="mt-1 font-bold text-marinho">Sou {p.nome.toLowerCase()}</h3>
        <p className="mt-1 flex-1 text-sm text-slate-600">{RESUMO_PROFISSIONAL[perfil]}</p>
        <div className="mt-4">
          <BotaoLink to={p.caminho} variante="fantasma">
            Quero ser {p.nome.toLowerCase()}
          </BotaoLink>
        </div>
      </div>
    </article>
  );
}
