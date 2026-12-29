// =========================================================
// NOME DO ARQUIVO: src/routes/AppRoutes.tsx
// Etapa 1.2: mapa de rotas do app (antes dentro de App.tsx).
//
// PRESERVADO sem mudança de comportamento:
// - /cliente (inclusive o retorno do Mercado Pago em /cliente?order=...)
// - /motorista (start_url dos apps PWA já instalados)
// - /admin e os redirecionamentos de links antigos.
// NOVO: /entrar e /inicio, dentro do ContaLayout (conta única).
// Etapa 1.4: perfil do prestador em /perfil/prestador.
// Etapa 1.5: fretes da empresa em /empresa/:orgId/fretes.
// Fase E3 (T4): /empresa/:orgId/frota, /empresa/:orgId/motoristas e /perfil/frotas.
// Fase E3 (T6): /empresa/:orgId/fretes-frota.
// Etapa COM-3: /fretes e /fretes/motoristas (páginas comerciais).
// Etapa COM-4: /servicos e /servicos/prestadores (páginas comerciais).
// Etapa COM-5: /empresas (conta única) e /ajuda (central de ajuda).
// Etapa COM-1: páginas públicas dentro do LayoutPublico (aviso de cookies) e /cookies.
// Etapa 1.3: área da empresa em /empresa (lista, cadastro, painel, equipe,
// dados e configurações), também dentro do ContaLayout.
//
// Cada área é carregada só quando aberta (React.lazy). A Home continua no
// pacote principal para a página pública abrir rápido.
// =========================================================

import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import Home from '../pages/Home';
import { ClientProvider } from '../context/ClientContext';
import { DriverProvider } from '../context/DriverContext';
import RotaProtegida, { TelaCarregando } from '../components/RotaProtegida';
import LayoutPublico from '../publico/LayoutPublico';

const Cliente = lazy(() => import('../pages/Cliente'));
const Motorista = lazy(() => import('../pages/Motorista'));
const Admin = lazy(() => import('../pages/Admin'));
const ContaLayout = lazy(() => import('../context/ContaLayout'));
const Entrar = lazy(() => import('../pages/Entrar'));
const Inicio = lazy(() => import('../pages/Inicio'));
const ListaEmpresas = lazy(() => import('../pages/empresa/ListaEmpresas'));
const NovaEmpresa = lazy(() => import('../pages/empresa/NovaEmpresa'));
const PainelEmpresa = lazy(() => import('../pages/empresa/PainelEmpresa'));
const EquipeEmpresa = lazy(() => import('../pages/empresa/EquipeEmpresa'));
const DadosEmpresa = lazy(() => import('../pages/empresa/DadosEmpresa'));
const FretesEmpresa = lazy(() => import('../pages/empresa/FretesEmpresa'));
const PerfilPrestador = lazy(() => import('../pages/perfil/PerfilPrestador'));
const FrotaEmpresa = lazy(() => import('../pages/empresa/FrotaEmpresa'));
const MotoristasFrota = lazy(() => import('../pages/empresa/MotoristasFrota'));
const FretesFrota = lazy(() => import('../pages/empresa/FretesFrota'));
const MinhasFrotas = lazy(() => import('../pages/perfil/MinhasFrotas'));
// Fase E3 (T5): motorista sem veículo, feed de vagas de motorista e vagas da empresa.
const PerfilMotoristaSemVeiculo = lazy(() => import('../pages/perfil/PerfilMotoristaSemVeiculo'));
const VagasMotorista = lazy(() => import('../pages/vagas/VagasMotorista'));
const VagasEmpresa = lazy(() => import('../pages/empresa/VagasEmpresa'));
// Fase E3 (T9): vagas de ajudante (feed e empresa) e a escolha "Publicar oportunidade".
const VagasAjudante = lazy(() => import('../pages/vagas/VagasAjudante'));
const MeuContrato = lazy(() => import('../pages/contratos/MeuContrato'));
const HistoricoContratos = lazy(() => import('../pages/contratos/HistoricoContratos'));
const ContratosEmpresa = lazy(() => import('../pages/empresa/ContratosEmpresa'));
const FinanceiroEmpresa = lazy(() => import('../pages/empresa/FinanceiroEmpresa'));
const MinhaConta = lazy(() => import('../pages/MinhaConta'));
const AjudantesEmpresa = lazy(() => import('../pages/empresa/AjudantesEmpresa'));
const PublicarOportunidade = lazy(() => import('../pages/empresa/PublicarOportunidade'));
const PaginaCookies = lazy(() => import('../publico/paginas/Cookies'));
const FretesEmpresas = lazy(() => import('../publico/paginas/FretesEmpresas'));
const FretesMotoristas = lazy(() => import('../publico/paginas/FretesMotoristas'));
const ServicosEmpresas = lazy(() => import('../publico/paginas/ServicosEmpresas'));
const ServicosPrestadores = lazy(() => import('../publico/paginas/ServicosPrestadores'));
const Empresas = lazy(() => import('../publico/paginas/Empresas'));
const Ajuda = lazy(() => import('../publico/paginas/Ajuda'));
// Etapa UX-4a: páginas dos profissionais de Serviços e página Sobre.
const ServicosAjudantes = lazy(() => import('../publico/paginas/ServicosAjudantes'));
const ServicosMotoristas = lazy(() => import('../publico/paginas/ServicosMotoristas'));
const Sobre = lazy(() => import('../publico/paginas/Sobre'));

/** Área da empresa: exige conta registrada (usuarios/{uid}). */
const comRegistro = (pagina: JSX.Element) => <RotaProtegida requisito="registro">{pagina}</RotaProtegida>;

/** Endereços antigos que continuam funcionando. */
export const REDIRECIONAMENTOS_LEGADOS: ReadonlyArray<readonly [string, string]> = Object.freeze([
  ['/contratar', '/cliente'],
  ['/simular', '/cliente'],
  ['/frete', '/cliente'],
  ['/cargas', '/cliente'],
  ['/parceiros', '/motorista'],
  ['/motoristas', '/motorista'],
  ['/radar', '/motorista'],
] as const);

export default function AppRoutes() {
  return (
    <Suspense fallback={<TelaCarregando texto="Carregando..." />}>
      <Routes>
        {/* Portal público, com o aviso de cookies (etapa COM-1) */}
        <Route element={<LayoutPublico />}>
          <Route path="/" element={<Home />} />
          <Route path="/cookies" element={<PaginaCookies />} />
          {/* Páginas comerciais de Fretes (etapa COM-3) */}
          <Route path="/fretes" element={<FretesEmpresas />} />
          <Route path="/fretes/motoristas" element={<FretesMotoristas />} />
          {/* Páginas comerciais de Serviços (etapa COM-4) */}
          <Route path="/servicos" element={<ServicosEmpresas />} />
          <Route path="/servicos/prestadores" element={<ServicosPrestadores />} />
          <Route path="/servicos/ajudantes" element={<ServicosAjudantes />} />
          <Route path="/servicos/motoristas" element={<ServicosMotoristas />} />
          {/* Conta da empresa e central de ajuda (etapa COM-5) */}
          <Route path="/empresas" element={<Empresas />} />
          <Route path="/ajuda" element={<Ajuda />} />
          <Route path="/sobre" element={<Sobre />} />
        </Route>

        {/* Empresa publica e paga o frete (fluxo atual, retorno do Mercado Pago) */}
        <Route
          path="/cliente"
          element={(
            <ClientProvider>
              <Cliente />
            </ClientProvider>
          )}
        />

        {/* Motorista (fluxo atual) */}
        <Route
          path="/motorista"
          element={(
            <DriverProvider>
              <Motorista />
            </DriverProvider>
          )}
        />

        {/* Torre de Controle (a própria página confere a permissão) */}
        <Route path="/admin" element={<Admin />} />

        {/* Conta única (etapa 1.2) */}
        <Route element={<ContaLayout />}>
          <Route path="/entrar" element={<Entrar />} />
          <Route
            path="/inicio"
            element={(
              <RotaProtegida requisito="login">
                <Inicio />
              </RotaProtegida>
            )}
          />

          {/* Área da empresa (etapa 1.3) */}
          <Route path="/conta" element={comRegistro(<MinhaConta />)} />
          <Route path="/empresa" element={comRegistro(<ListaEmpresas />)} />
          <Route path="/empresa/nova" element={comRegistro(<NovaEmpresa />)} />
          <Route path="/empresa/:orgId" element={comRegistro(<PainelEmpresa />)} />
          <Route path="/empresa/:orgId/equipe" element={comRegistro(<EquipeEmpresa />)} />
          <Route path="/empresa/:orgId/dados" element={comRegistro(<DadosEmpresa modo="ver" />)} />
          <Route path="/empresa/:orgId/configuracoes" element={comRegistro(<DadosEmpresa modo="editar" />)} />
          {/* Etapa 1.5: fretes publicados em nome da empresa */}
          <Route path="/empresa/:orgId/fretes" element={comRegistro(<FretesEmpresa />)} />
          {/* Fase E3 (T4): frota e motoristas vinculados */}
          <Route path="/empresa/:orgId/frota" element={comRegistro(<FrotaEmpresa />)} />
          <Route path="/empresa/:orgId/motoristas" element={comRegistro(<MotoristasFrota />)} />
          {/* Fase E3 (T6): fretes para a frota da empresa */}
          <Route path="/empresa/:orgId/fretes-frota" element={comRegistro(<FretesFrota />)} />
          <Route path="/empresa/:orgId/vagas" element={comRegistro(<VagasEmpresa />)} />
          <Route path="/empresa/:orgId/ajudantes" element={comRegistro(<AjudantesEmpresa />)} />
          <Route path="/empresa/:orgId/contratos" element={comRegistro(<ContratosEmpresa />)} />
          <Route path="/empresa/:orgId/financeiro" element={comRegistro(<FinanceiroEmpresa />)} />
          <Route path="/empresa/:orgId/publicar" element={comRegistro(<PublicarOportunidade />)} />
          {/* Perfil do prestador de serviços operacionais (etapa 1.4) */}
          <Route path="/perfil/prestador" element={comRegistro(<PerfilPrestador />)} />
          <Route path="/perfil/frotas" element={comRegistro(<MinhasFrotas />)} />
          <Route path="/perfil/motorista-sem-veiculo" element={comRegistro(<PerfilMotoristaSemVeiculo />)} />
          <Route path="/vagas/motorista" element={comRegistro(<VagasMotorista />)} />
          <Route path="/vagas/ajudante" element={comRegistro(<VagasAjudante />)} />
          <Route path="/vagas/ajudante/contratos" element={comRegistro(<HistoricoContratos />)} />
          <Route path="/vagas/motorista/contratos" element={comRegistro(<HistoricoContratos />)} />
          <Route path="/vagas/ajudante/contrato/:vagaId" element={comRegistro(<MeuContrato />)} />
          <Route path="/vagas/motorista/contrato/:vagaId" element={comRegistro(<MeuContrato />)} />
        </Route>

        {/* Links antigos */}
        {REDIRECIONAMENTOS_LEGADOS.map(([de, para]) => (
          <Route key={de} path={de} element={<Navigate to={para} replace />} />
        ))}

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
