// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/ServicosMotoristas.tsx
// Etapa UX-4a: página /servicos/motoristas (motorista sem veículo, por diária).
// O endereço não começa com "/motorista" (prefixo da área logada, bloqueado
// no robots.txt). Conteúdo em src/publico/conteudoProfissionais.ts.
// =========================================================

import PaginaProfissional from '../componentes/PaginaProfissional';

export default function ServicosMotoristas() {
  return <PaginaProfissional perfil="motoristaSemVeiculo" />;
}
