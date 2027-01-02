// =========================================================
// E5-3a: pagamento de cada dia trabalhado de um contrato.
// - Profissional: valor do dia e situação ("Aguardando", "Pago e conferido").
//   Nunca diz que o dinheiro caiu antes da conferência da Torre.
// - Empresa: valor, taxa, prazo de 24 h, aprovar ou contestar o dia.
// Sem contrato pré-pago, não aparece nada (fase "sem cobrança").
// =========================================================

import { useCallback, useEffect, useState } from 'react';

import { Aviso, Selo, estiloBotao } from '../../pages/empresa/ui';
import { useServicosRepasses } from '../../context/repassesContexto';
import { ESTADOS, diaCurto, tomDoEstado, type ItemRepasse } from '../../lib/repasses';
import { reaisDeCentavos } from '../../lib/financeiroServicos';
import { mensagemDeErro } from '../../lib/empresa';

const TOM_SELO = { ok: 'ok', alerta: 'atencao', erro: 'erro', neutro: 'neutro' } as const;

function horasRestantes(liberaEmMs: number) {
  const h = Math.ceil((liberaEmMs - Date.now()) / 3600000);
  return h > 0 ? `${h} h` : null;
}

export default function DiasDoContrato({ vagaId, papel, organizacaoId, profissionalUid, podeDecidir = false }: {
  vagaId: string;
  papel: 'profissional' | 'empresa';
  organizacaoId?: string;
  profissionalUid?: string;
  podeDecidir?: boolean;
}) {
  const servicos = useServicosRepasses();
  const [itens, setItens] = useState<ItemRepasse[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [contestando, setContestando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');

  const carregar = useCallback(async () => {
    try {
      const filtro = papel === 'empresa' ? { organizacaoId, vagaId } : { vagaId };
      const r = await servicos.listar(filtro);
      setItens(papel === 'empresa' && profissionalUid ? r.itens.filter(i => i.profissionalUid === profissionalUid) : r.itens);
    } catch {
      setItens([]);
    }
  }, [servicos, papel, organizacaoId, vagaId, profissionalUid]);

  useEffect(() => { carregar(); }, [carregar]);

  async function decidir(id: string, acao: 'aprovar' | 'contestar') {
    setErro(null);
    setOcupado(id);
    try {
      await servicos.decidirDia(id, acao, acao === 'contestar' ? motivo : undefined);
      setContestando(null);
      setMotivo('');
      await carregar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(null);
    }
  }

  if (!itens || itens.length === 0) return null;
  const totalPago = itens.filter(i => i.estado === 'pago').reduce((s, i) => s + i.valorCentavos, 0);
  const ordenados = [...itens].sort((a, b) => a.dia.localeCompare(b.dia));

  return (
    <div className="mt-3 space-y-3 text-sm" aria-label="Pagamento por dia">
      <h3 className="font-titulo text-base font-bold text-tinta">Pagamento por dia</h3>
      <p className="text-slate-600">Total já pago ao profissional: <strong className="text-tinta">{reaisDeCentavos(totalPago)}</strong></p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <ul className="space-y-2">
        {ordenados.map(i => {
          const restante = horasRestantes(i.liberaEmMs);
          const decidivel = papel === 'empresa' && podeDecidir && i.estado === 'aguardando_confirmacao';
          return (
            <li key={i.id} className="rounded-2xl border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-tinta">Dia {diaCurto(i.dia)}</span>
                <span className="font-semibold text-tinta">{reaisDeCentavos(i.valorCentavos)}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Selo tom={TOM_SELO[tomDoEstado(i.estado)]}>{ESTADOS[i.estado] || i.estado}</Selo>
                {papel === 'empresa' && typeof i.taxaCentavos === 'number' && <span className="text-xs text-slate-600">Taxa FRETOGO {reaisDeCentavos(i.taxaCentavos)}</span>}
              </div>
              {papel === 'profissional' && i.texto && <p className="mt-1 text-slate-600">{i.texto}</p>}
              {papel === 'empresa' && i.contestacao && <p className="mt-1 text-slate-600">Contestação: {i.contestacao.motivo}</p>}
              {decidivel && contestando !== i.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button type="button" className={estiloBotao.principal} disabled={ocupado === i.id} onClick={() => decidir(i.id, 'aprovar')}>Aprovar dia</button>
                  <button type="button" className={estiloBotao.secundario} disabled={ocupado === i.id} onClick={() => { setContestando(i.id); setMotivo(''); }}>Contestar</button>
                  {restante && <span className="text-xs text-slate-600">Sem resposta em {restante}, o dia vai para pagamento.</span>}
                </div>
              )}
              {decidivel && contestando === i.id && (
                <div className="mt-2 space-y-2">
                  <label className="flex flex-col gap-1 text-sm font-semibold text-tinta">
                    O que aconteceu neste dia?
                    <textarea className="rounded-xl border border-slate-300 p-2 font-normal" rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={estiloBotao.perigo} disabled={ocupado === i.id || motivo.trim().length < 5} onClick={() => decidir(i.id, 'contestar')}>Enviar contestação</button>
                    <button type="button" className={estiloBotao.secundario} onClick={() => setContestando(null)}>Voltar</button>
                  </div>
                  <p className="text-xs text-slate-600">Só este dia fica segurado. Os outros continuam normalmente.</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
