// =========================================================
// NOME DO ARQUIVO: src/context/ContaLayout.tsx
// Etapa 1.2: layout das rotas da conta única (/entrar, /inicio e as áreas
// novas das próximas etapas). Envolve só essas rotas com o ContaProvider:
// /cliente, /motorista e /admin continuam com o login e as leituras de hoje.
// =========================================================

import { Outlet } from 'react-router-dom';
import ContaProvider from './ContaProvider';

export default function ContaLayout() {
  return (
    <ContaProvider>
      <Outlet />
    </ContaProvider>
  );
}
