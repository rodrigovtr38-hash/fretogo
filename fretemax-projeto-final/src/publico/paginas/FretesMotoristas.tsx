// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/FretesMotoristas.tsx
// Etapa COM-3: página comercial /fretes/motoristas.
// UX-4a: passa a usar o modelo único das páginas de profissional
// (transportador com veículo próprio), mantendo as categorias de veículo.
// (/motoristas é redirecionamento antigo para /motorista e não muda.)
// Os botões levam à área real do motorista (/motorista).
// =========================================================

import { TituloSecao } from '../componentes/EstruturaPublica';
import PaginaProfissional from '../componentes/PaginaProfissional';
import { IconeVeiculo } from '../componentes/Ilustracoes';
import { CATEGORIAS_VEICULO, formatarPeso } from '../conteudoHome';

export default function FretesMotoristas() {
  return (
    <PaginaProfissional
      perfil="transportador"
      extra={(
        <section aria-labelledby="categorias-motorista" className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="categorias-motorista" sobretitulo="Veículos aceitos" titulo="Escolha a sua categoria no cadastro" texto="Você recebe fretes da sua categoria com peso até o limite dela." />
            <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {CATEGORIAS_VEICULO.map(c => (
                <li key={c.id} className="fg-elevar flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
                  <IconeVeiculo categoria={c.id} className="mb-3 h-10 w-full max-w-[5.5rem]" />
                  <span className="font-bold text-marinho">{c.nome}</span>
                  <span className="mt-1 text-sm font-semibold text-slate-700">{formatarPeso(c.pesoMaxKg)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    />
  );
}
