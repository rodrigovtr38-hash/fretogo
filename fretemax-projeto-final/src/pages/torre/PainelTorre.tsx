// =========================================================
// NOME DO ARQUIVO: src/pages/torre/PainelTorre.tsx
// Fase ADMIN-2: visão geral da Torre (aba Dashboard do Admin.tsx, mesmo tema
// escuro). Os números vêm do servidor (painelTorre), calculados sobre as
// coleções inteiras: substituem os cartões que somavam os últimos 500 fretes
// no navegador. Serviços e Fretes ficam em blocos separados e nunca se somam.
// =========================================================

import { useCallback, useEffect, useRef, useState } from 'react';

import { useServicosPainelTorre } from '../../context/painelTorreContexto';
import {
  GRUPOS,
  PERIODOS,
  formatarIndicador,
  horaDoCalculo,
  indicadoresDoGrupo,
  textoDaFonte,
  type Grupo,
  type PainelCalculado,
  type Periodo,
} from '../../lib/painelTorre';

const CARTAO = 'rounded-2xl border border-white/5 bg-slate-900/60 p-4';
const BOTAO = 'min-h-11 rounded-xl px-4 text-xs font-black uppercase transition disabled:cursor-not-allowed disabled:opacity-50';
const ORDEM: Grupo[] = ['servicos', 'fretes', 'cadastros'];

export default function PainelTorre() {
  const servicos = useServicosPainelTorre();
  const [periodo, setPeriodo] = useState<Periodo>('mes_atual');
  const [painel, setPainel] = useState<PainelCalculado | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  // Só a resposta do último pedido vale (trocar de período rápido não mistura números).
  const ultimoPedido = useRef(0);

  const carregar = useCallback(async (p: Periodo, atualizar: boolean) => {
    const pedido = ++ultimoPedido.current;
    setCarregando(true);
    setErro(null);
    try {
      const resultado = await servicos.painel(p, atualizar);
      if (pedido === ultimoPedido.current) setPainel(resultado);
    } catch {
      if (pedido === ultimoPedido.current) setErro('Não foi possível calcular os números agora. Tente de novo em instantes.');
    } finally {
      if (pedido === ultimoPedido.current) setCarregando(false);
    }
  }, [servicos]);

  useEffect(() => { void carregar(periodo, false); }, [carregar, periodo]);

  return (
    <section aria-label="Visão geral da Torre" className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-black text-white">Visão geral</h2>
          <p className="text-xs text-slate-400">Números calculados pelo servidor sobre todos os registros. Volume contratado não é faturamento.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Período" className="flex flex-wrap gap-1 rounded-xl border border-white/5 bg-slate-900/50 p-1">
            {(Object.keys(PERIODOS) as Periodo[]).map(p => (
              <button
                key={p}
                type="button"
                aria-pressed={periodo === p}
                onClick={() => setPeriodo(p)}
                className={`rounded-lg px-3 py-2 text-[11px] font-black uppercase ${periodo === p ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}
              >
                {PERIODOS[p]}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void carregar(periodo, true)} disabled={carregando} className={`${BOTAO} border border-white/10 bg-slate-950 text-slate-200`}>
            Atualizar números
          </button>
        </div>
      </div>

      {erro && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{erro}</p>}
      {carregando && !painel && <p role="status" className="text-sm text-slate-400">Calculando os números…</p>}
      {carregando && painel && <p role="status" className="text-sm text-cyan-300">Recalculando…</p>}

      {painel && (
        <>
          <p role="status" className="text-[11px] text-slate-500">
            Calculado às {horaDoCalculo(painel.calculadoEm)}{painel.doCache ? ' (guardado; atualiza a cada 5 minutos)' : ''}.
            {' '}Cadastros mostram a situação de agora; Serviços e Fretes respeitam o período.
          </p>
          {textoDaFonte(painel) && <p className="text-[11px] text-slate-400">{textoDaFonte(painel)}</p>}
          {ORDEM.map(grupo => (
            <section key={grupo} aria-label={GRUPOS[grupo]} className="space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wide text-slate-300">{GRUPOS[grupo]}</h3>
              {grupo === 'servicos' && (
                <p className="text-[11px] text-amber-300/90">Taxa de Serviços é proposta: não é cobrada nem é receita nesta fase.</p>
              )}
              <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {indicadoresDoGrupo(painel, grupo).map(ind => (
                  <div key={ind.id} className={CARTAO} title={ind.explicacao}>
                    <dt className="text-[11px] font-bold uppercase text-slate-400">{ind.rotulo}</dt>
                    <dd className={`mt-1 text-xl font-black ${ind.disponivel ? 'text-white' : 'text-slate-500'}`}>
                      {formatarIndicador(ind.tipo, ind.disponivel ? ind.valor : null)}
                    </dd>
                    <dd className="mt-1 text-[11px] leading-snug text-slate-500">
                      {ind.disponivel ? ind.explicacao : 'O servidor não conseguiu calcular este número (por exemplo, índice ainda não criado). Os outros continuam valendo.'}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </>
      )}
    </section>
  );
}
