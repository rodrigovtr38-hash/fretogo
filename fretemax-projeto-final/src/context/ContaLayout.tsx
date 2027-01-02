// =========================================================
// NOME DO ARQUIVO: src/context/ContaLayout.tsx
// Etapa 1.2: layout das rotas da conta única (/entrar, /inicio e as áreas
// novas das próximas etapas). Envolve só essas rotas com o ContaProvider:
// /cliente, /motorista e /admin continuam com o login e as leituras de hoje.
// Etapa 1.3: entrega também as operações da área da empresa (/empresa).
// Etapa 1.4: e as do perfil do prestador e do envio de documentos.
// Fase E3 (T4): e as da frota (veículos e motoristas vinculados).
// Fase E3 (T5 e T9): e as das vagas de motorista e das vagas de ajudante.
// E5-3a: e as do repasse manual (chave Pix, dias a receber, fila da Torre).
// Etapa UX-3: tudo dentro da casca visual clara (src/components/AreaLogada.tsx).
// =========================================================

import { Outlet } from 'react-router-dom';
import ContaProvider from './ContaProvider';
import { PrivacidadeContexto } from './privacidadeContexto';
import { servicosPrivacidadeFirebase } from '../services/privacidadeService';
import AreaLogada from '../components/AreaLogada';
import { EmpresaContexto } from './empresaContexto';
import { servicosEmpresaFirebase } from '../services/empresaService';
import { CadastroContexto } from './cadastroContexto';
import { servicosCadastroFirebase } from '../services/cadastroService';
import { FrotaContexto } from './frotaContexto';
import { servicosFrotaFirebase } from '../services/frotaService';
import { VagasContexto } from './vagasContexto';
import { servicosVagasFirebase } from '../services/vagasService';
import { AjudantesContexto } from './ajudantesContexto';
import { servicosAjudantesFirebase } from '../services/ajudantesService';
import { ContratosContexto } from './contratosContexto';
import { servicosContratosFirebase } from '../services/contratosService';
import { FinanceiroContexto } from './financeiroContexto';
import { servicosFinanceiroFirebase } from '../services/financeiroService';
import { RepassesContexto } from './repassesContexto';
import { servicosRepassesFirebase } from '../services/repassesService';

export default function ContaLayout() {
  return (
    <ContaProvider>
      <EmpresaContexto.Provider value={servicosEmpresaFirebase}>
        <CadastroContexto.Provider value={servicosCadastroFirebase}>
          <FrotaContexto.Provider value={servicosFrotaFirebase}>
            <VagasContexto.Provider value={servicosVagasFirebase}>
              <AjudantesContexto.Provider value={servicosAjudantesFirebase}>
                <ContratosContexto.Provider value={servicosContratosFirebase}>
                  <PrivacidadeContexto.Provider value={servicosPrivacidadeFirebase}>
                    <FinanceiroContexto.Provider value={servicosFinanceiroFirebase}>
                      <RepassesContexto.Provider value={servicosRepassesFirebase}>
                        <AreaLogada>
                          <Outlet />
                        </AreaLogada>
                      </RepassesContexto.Provider>
                    </FinanceiroContexto.Provider>
                  </PrivacidadeContexto.Provider>
                </ContratosContexto.Provider>
              </AjudantesContexto.Provider>
            </VagasContexto.Provider>
          </FrotaContexto.Provider>
        </CadastroContexto.Provider>
      </EmpresaContexto.Provider>
    </ContaProvider>
  );
}
