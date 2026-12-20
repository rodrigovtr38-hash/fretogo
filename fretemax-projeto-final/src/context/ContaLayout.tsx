// =========================================================
// NOME DO ARQUIVO: src/context/ContaLayout.tsx
// Etapa 1.2: layout das rotas da conta única (/entrar, /inicio e as áreas
// novas das próximas etapas). Envolve só essas rotas com o ContaProvider:
// /cliente, /motorista e /admin continuam com o login e as leituras de hoje.
// Etapa 1.3: entrega também as operações da área da empresa (/empresa).
// =========================================================

import { Outlet } from 'react-router-dom';
import ContaProvider from './ContaProvider';
import { EmpresaContexto } from './empresaContexto';
import { servicosEmpresaFirebase } from '../services/empresaService';

export default function ContaLayout() {
  return (
    <ContaProvider>
      <EmpresaContexto.Provider value={servicosEmpresaFirebase}>
        <Outlet />
      </EmpresaContexto.Provider>
    </ContaProvider>
  );
}
