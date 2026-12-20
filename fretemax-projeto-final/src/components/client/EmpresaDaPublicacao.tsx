// =========================================================
// NOME DO ARQUIVO: src/components/client/EmpresaDaPublicacao.tsx
// Etapa 1.5: "Publicar como" no formulário de frete (/cliente).
// Aparece só para quem tem empresa que pode publicar fretes. Sem empresa, o
// formulário continua igual (dados digitados). Os dados mostrados aqui vêm
// do cadastro da empresa; o servidor grava os mesmos dados no frete.
// =========================================================

import type { EmpresaDaPublicacao as Empresa } from '../../lib/publicacaoFrete';

export const SEM_EMPRESA = '__sem_empresa__';

export default function EmpresaDaPublicacao({ empresas, escolhida, aoEscolher }: {
  empresas: Empresa[];
  escolhida: Empresa | null;
  aoEscolher: (id: string | null) => void;
}) {
  if (empresas.length === 0) return null;

  return (
    <div className="mb-5 flex flex-col gap-2">
      <label htmlFor="publicar-como" className="text-xs font-black uppercase tracking-widest text-slate-500">
        Publicar como
      </label>
      <select
        id="publicar-como"
        value={escolhida?.id || SEM_EMPRESA}
        onChange={e => aoEscolher(e.target.value === SEM_EMPRESA ? null : e.target.value)}
        className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-white px-4 text-base font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
      >
        {!escolhida && empresas.length > 1 && <option value={SEM_EMPRESA}>Escolha a empresa (ou publique sem empresa)</option>}
        {empresas.map(e => (
          <option key={e.id} value={e.id}>{e.nome}</option>
        ))}
        {(escolhida || empresas.length === 1) && <option value={SEM_EMPRESA}>Sem empresa (digitar os dados)</option>}
      </select>
      <p className="text-sm text-slate-500" aria-live="polite">
        {escolhida
          ? 'Nome e documento vêm do cadastro da empresa. O frete fica na lista da empresa para toda a equipe.'
          : 'Sem empresa, o frete fica só na sua conta, com os dados que você digitar.'}
      </p>
    </div>
  );
}
