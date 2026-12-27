// =========================================================
// NOME DO ARQUIVO: src/components/AreaLogada.tsx
// Etapa UX-3: casca visual das rotas da conta única (dentro do ContaLayout):
// fundo claro com as cores da logo e o menu inferior da atividade, quando a
// área tem um (regras em src/lib/navegacaoConta.ts). /cliente, /motorista e
// /admin ficam fora do ContaLayout e não mudam.
// =========================================================

import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Briefcase, Building2, FileCheck2, Home, PlusCircle, Search, Truck, User, Users } from 'lucide-react';

import { NavegacaoInferior } from '../ui';
import { menuDaArea, type IconeMenu } from '../lib/navegacaoConta';

const TAMANHO = 20;
const ICONES: Record<IconeMenu, ReactNode> = {
  inicio: <Home size={TAMANHO} />,
  servicos: <Search size={TAMANHO} />,
  vagas: <Briefcase size={TAMANHO} />,
  perfil: <User size={TAMANHO} />,
  painel: <Building2 size={TAMANHO} />,
  publicar: <PlusCircle size={TAMANHO} />,
  equipe: <Users size={TAMANHO} />,
  contratos: <FileCheck2 size={TAMANHO} />,
  frotas: <Truck size={TAMANHO} />,
};

export default function AreaLogada({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const menu = menuDaArea(pathname);

  return (
    <div className="min-h-[100dvh] bg-nevoa text-tinta" data-area-logada="">
      {/* Espaço reservado para o menu fixo não cobrir o fim da página. */}
      <div className={menu ? 'pb-[calc(5rem+env(safe-area-inset-bottom))]' : undefined}>{children}</div>
      {menu && (
        <NavegacaoInferior
          rotulo={menu.rotulo}
          itens={menu.itens.map(item => ({ rotulo: item.rotulo, para: item.para, icone: ICONES[item.icone] }))}
        />
      )}
    </div>
  );
}
