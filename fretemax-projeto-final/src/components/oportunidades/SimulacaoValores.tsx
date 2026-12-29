// E5-1: simulação dos valores na publicação (Serviços). Só mostra: nada é cobrado.
// A conta é a mesma do servidor (src/lib/financeiroServicos.ts).
import { calcularValores, percentualDeBp, politicaVigente, reaisDeCentavos } from '../../lib/financeiroServicos';

export default function SimulacaoValores({ valorDiaria, dias, pessoas, rotuloPessoa, porPessoa = true }: { valorDiaria: number; dias: number; pessoas: number; rotuloPessoa: string; porPessoa?: boolean }) {
  if (!Number.isFinite(valorDiaria) || valorDiaria <= 0 || !Number.isInteger(dias) || dias < 1 || !Number.isInteger(pessoas) || pessoas < 1) return null;
  const politica = politicaVigente();
  const v = calcularValores({ valorDiaria, dias, pessoas }, politica);
  return (
    <div aria-label="Simulação de valores" className="rounded-xl border border-slate-200 bg-nevoa px-4 py-3 text-sm text-slate-800">
      <dl className="flex flex-col gap-1">
        {porPessoa && <div className="flex justify-between gap-3"><dt>Cada {rotuloPessoa} recebe</dt><dd className="tabular-nums">{reaisDeCentavos(v.porProfissionalCentavos)}</dd></div>}
        <div className="flex justify-between gap-3"><dt>Profissionais ({pessoas} × {dias} dia{dias > 1 ? 's' : ''})</dt><dd className="tabular-nums">{reaisDeCentavos(v.profissionaisCentavos)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Taxa FRETOGO ({percentualDeBp(v.taxaBp)}, proposta)</dt><dd className="tabular-nums">{reaisDeCentavos(v.taxaCentavos)}</dd></div>
        <div className="flex justify-between gap-3 border-t border-slate-200 pt-1 font-semibold text-tinta"><dt>Total previsto para a empresa</dt><dd className="tabular-nums">{reaisDeCentavos(v.totalEmpresaCentavos)}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-slate-600">Simulação. A taxa é uma proposta e não é cobrada nesta fase. O {rotuloPessoa} vê só o valor dele, sem desconto.</p>
    </div>
  );
}
