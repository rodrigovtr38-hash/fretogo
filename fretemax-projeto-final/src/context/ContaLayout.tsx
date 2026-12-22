// =========================================================
// NOME DO ARQUIVO: src/context/ContaLayout.tsx
// Etapa 1.2: layout das rotas da conta única (/entrar, /inicio e as áreas
// novas das próximas etapas). Envolve só essas rotas com o ContaProvider:
// /cliente, /motorista e /admin continuam com o login e as leituras de hoje.
// Etapa 1.3: entrega também as operações da área da empresa (/empresa).
// Etapa 1.4: e as do perfil do prestador e do envio de documentos.
// Fase E3 (T4): e as da frota (veículos e motoristas vinculados).
// =========================================================

import { Outlet } from 'react-router-dom';
import ContaProvider from './ContaProvider';
import { EmpresaContexto } from './empresaContexto';
import { servicosEmpresaFirebase } from '../services/empresaService';
import { CadastroContexto } from './cadastroContexto';
import { servicosCadastroFirebase } from '../services/cadastroService';
import { FrotaContexto } from './frotaContexto';
import { servicosFrotaFirebase } from '../services/frotaService';
import { VagasContexto } from './vagasContexto';
import { servicosVagasFirebase } from '../services/vagasService';

export default function ContaLayout() {
  return (
    <ContaProvider>
      <EmpresaContexto.Provider value={servicosEmpresaFirebase}>
        <CadastroContexto.Provider value={servicosCadastroFirebase}>
          <FrotaContexto.Provider value={servicosFrotaFirebase}>
            <VagasContexto.Provider value={servicosVagasFirebase}>
              <Outlet />
            </VagasContexto.Provider>
          </FrotaContexto.Provider>
        </CadastroContexto.Provider>
      </EmpresaContexto.Provider>
    </ContaProvider>
  );
}
