// =========================================================
// NOME DO ARQUIVO: src/publico/LayoutPublico.tsx
// Etapa COM-1: envolve as páginas públicas (Home, /cookies e as páginas
// comerciais que vierem) com o consentimento de cookies. As áreas logadas
// (/cliente, /motorista, /admin, /inicio...) ficam de fora: lá só há
// armazenamento essencial e nenhum script opcional.
// =========================================================

import { Outlet } from 'react-router-dom';
import ConsentimentoProvider from './consentimento/ConsentimentoProvider';

export default function LayoutPublico() {
  return (
    <ConsentimentoProvider>
      <Outlet />
    </ConsentimentoProvider>
  );
}
