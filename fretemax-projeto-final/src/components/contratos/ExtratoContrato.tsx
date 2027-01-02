// =========================================================
// NOME DO ARQUIVO: src/components/contratos/ExtratoContrato.tsx
// E5-1: valores previstos do contrato por período.
// - Profissional: diária, dias e o valor dele (sem taxa).
// - Empresa: valor do profissional, taxa FRETOGO proposta e total.
// Os números vêm do servidor (lerExtratoContrato). Nada aqui cobra ou paga.
// =========================================================

import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';

import { useServicosContratos, type ExtratoLido } from '../../context/contratosContexto';
import { AVISO_PRE_PAGO, SITUACOES_PAGAMENTO, percentualDeBp, reaisDeCentavos } from '../../lib/financeiroServicos';
import { mensagemDeErro } from '../../lib/empresa';

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${forte ? 'border-t border-slate-200 pt-2 font-semibold text-tinta' : 'text-slate-700'}`}>
      <dt className="text-sm">{rotulo}</dt>
      <dd className="text-sm tabular-nums">{valor}</dd>
    </div>
  );
}

export default function ExtratoContrato({ vagaId, uid, papel }: { vagaId: string; uid?: string; papel: 'profissional' | 'empresa' }) {
  const servicos = useServicosContratos();
  const [dados, setDados] = useState<ExtratoLido | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.resolve()
      .then(() => servicos.lerExtrato(vagaId, papel === 'empresa' ? uid : undefined))
      .then(r => { if (vivo) setDados(r); })
      .catch(e => { if (vivo) setErro(mensagemDeErro(e)); });
    return () => { vivo = false; };
  }, [servicos, vagaId, uid, papel]);

  const e = dados?.extrato;
  // E5-3a: no contrato pré-pago, o aviso "não cobra nem paga" não vale.
  const pago = dados?.pagoAntecipado === true;
  return (
    <section aria-label="Valores do contrato" className="rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="mb-2 flex items-center gap-2 font-titulo text-base font-bold text-marinho">
        <Wallet size={18} aria-hidden="true" /> Valores do contrato
      </h3>
      {erro && <p role="status" className="text-sm text-red-800">Não foi possível carregar os valores agora. {erro}</p>}
      {!erro && !dados && <p className="text-sm text-slate-600">Carregando valores…</p>}
      {e && e.disponivel === false && <p className="text-sm text-slate-600">{e.motivo}</p>}
      {e && e.disponivel === true && (
        <>
          <dl>
            <Linha rotulo="Diária" valor={reaisDeCentavos(e.diariaCentavos)} />
            <Linha rotulo="Dias previstos" valor={String(e.diasPrevistos)} />
            <Linha rotulo="Dias com entrada e saída" valor={String(e.diasCompletos)} />
            <Linha rotulo={papel === 'empresa' ? 'Valor do profissional (previsto)' : 'Você recebe (previsto)'} valor={reaisDeCentavos(e.previstoProfissionalCentavos)} forte={papel !== 'empresa'} />
            <Linha rotulo={papel === 'empresa' ? 'Valor do profissional pelos dias registrados' : 'Pelos dias registrados'} valor={reaisDeCentavos(e.realizadoProfissionalCentavos)} />
            {papel === 'empresa' && e.taxaBp !== undefined && (
              <>
                <Linha rotulo={`Taxa FRETOGO (${percentualDeBp(e.taxaBp)}${pago ? '' : ', proposta'})`} valor={reaisDeCentavos(e.previstoTaxaCentavos ?? 0)} />
                <Linha rotulo="Total previsto para a empresa" valor={reaisDeCentavos(e.previstoTotalCentavos ?? 0)} forte />
              </>
            )}
          </dl>
          <p className="mt-3 inline-flex rounded-full bg-marinho-100 px-3 py-1 text-xs font-semibold text-marinho">
            {pago ? 'Pago antecipadamente pela empresa' : SITUACOES_PAGAMENTO[e.situacaoPagamento]}
          </p>
          <p className="mt-2 text-xs text-slate-600">{pago ? AVISO_PRE_PAGO : e.aviso}</p>
          {papel === 'empresa' && e.avisoTaxa && !pago && (
            <p className="mt-1 text-xs text-slate-600">
              {e.avisoTaxa} {e.politicaOrigem === 'simulacao' ? 'Vaga publicada antes da política: valores simulados com a política atual.' : `Política ${e.politicaVersao}, gravada na publicação da vaga.`}
            </p>
          )}
        </>
      )}
    </section>
  );
}
