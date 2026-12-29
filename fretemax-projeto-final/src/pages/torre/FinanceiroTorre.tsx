// =========================================================
// NOME DO ARQUIVO: src/pages/torre/FinanceiroTorre.tsx
// Fase ADMIN-2: financeiro na Torre, um mercado por vez (Serviços ou Fretes),
// paginado pelo servidor (listarFinanceiro sem empresa: só a Torre pode). A
// Torre vê a taxa e o valor do motorista; nada aqui cobra, paga ou altera.
// =========================================================

import { useCallback, useEffect, useState } from 'react';

import { useServicosPainelTorre, type ItemFinanceiroTorre } from '../../context/painelTorreContexto';
import {
  AVISO_LIVRO,
  reais,
  textoCobrancaFretes,
  textoCobrancaServicos,
  textoFiscalServicos,
  textoPendencia,
  textoRepasseFretes,
  textoRepasseServicos,
  type Mercado,
} from '../../lib/livroFinanceiro';

const CARTAO = 'rounded-2xl border border-white/5 bg-slate-900/60 p-4';
const BOTAO = 'min-h-11 rounded-xl px-4 text-xs font-black uppercase transition disabled:cursor-not-allowed disabled:opacity-50';

const n = (v: unknown) => (typeof v === 'number' ? v : null);
const s = (v: unknown) => (typeof v === 'string' ? v : '');

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-slate-400">{rotulo}</span>
      <span className="font-bold text-slate-100">{valor}</span>
    </div>
  );
}

function ItemServicos({ item }: { item: ItemFinanceiroTorre }) {
  const devido = (item.devido || {}) as Record<string, number>;
  const pendencias = Array.isArray(item.pendencias) ? (item.pendencias as string[]) : [];
  const titulo = s(item.tituloVaga) || 'Contrato';
  return (
    <li aria-label={`Serviço ${titulo} ${s(item.profissionalNome)}`} className={CARTAO}>
      <p className="text-sm font-black text-white">{titulo}</p>
      <p className="mb-2 text-[11px] text-slate-400">{s(item.profissionalNome) || 'Profissional'} · {item.tipoVaga === 'motorista' ? 'Motorista sem veículo' : 'Ajudante'} · {s(item.status)}</p>
      {item.semDiaria ? (
        <p className="text-xs text-slate-400">Sem diária na vaga: o valor foi combinado fora da plataforma.</p>
      ) : (
        <>
          <Linha rotulo="Valor do profissional" valor={reais(devido.profissionalCentavos)} />
          <Linha rotulo="Taxa (proposta, não cobrada)" valor={reais(devido.taxaCentavos)} />
          <Linha rotulo="Total combinado" valor={reais(devido.totalCentavos)} />
        </>
      )}
      <Linha rotulo="Dias comprovados" valor={`${n(item.diasCompletos) ?? 0} de ${n(item.diasPrevistos) ?? 0}`} />
      <p className="mt-2 text-[11px] text-slate-400">{textoCobrancaServicos(s(item.cobranca))} · {textoRepasseServicos(s(item.repasse))} · {textoFiscalServicos(s(item.fiscal))}</p>
      {pendencias.length > 0 && (
        <ul aria-label="Pendências" className="mt-2 list-disc pl-4 text-[11px] text-amber-300">
          {pendencias.map(p => <li key={p}>{textoPendencia(p)}</li>)}
        </ul>
      )}
    </li>
  );
}

function ItemFretes({ item }: { item: ItemFinanceiroTorre }) {
  const percentual = n(item.taxaPercentual);
  return (
    <li aria-label={`Frete ${s(item.origem)} ${s(item.destino)}`} className={CARTAO}>
      <p className="text-sm font-black text-white">{s(item.origem) || 'Origem'} → {s(item.destino) || 'Destino'}</p>
      <p className="mb-2 text-[11px] text-slate-400">{s(item.categoria)} · {s(item.status)}{item.teste ? ' · teste' : ''}</p>
      <Linha rotulo="Valor do frete" valor={reais(n(item.brutoCentavos))} />
      <Linha rotulo={`Comissão FRETOGO${percentual !== null ? ` (${percentual}%)` : ''}`} valor={reais(n(item.taxaCentavos))} />
      <Linha rotulo="Valor do motorista" valor={reais(n(item.motoristaCentavos))} />
      <p className="mt-2 text-[11px] text-slate-400">{textoCobrancaFretes(s(item.cobranca))} · {textoRepasseFretes(s(item.repasse))}</p>
    </li>
  );
}

export default function FinanceiroTorre() {
  const servicos = useServicosPainelTorre();
  const [mercado, setMercado] = useState<Mercado>('servicos');
  const [itens, setItens] = useState<ItemFinanceiroTorre[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (m: Mercado, depois: string | null) => {
    setCarregando(true);
    setErro(null);
    try {
      const pagina = await servicos.listarFinanceiro(m, depois);
      setItens(atual => (depois ? [...atual, ...pagina.itens] : pagina.itens));
      setCursor(pagina.proximoCursor);
    } catch {
      setErro('Não foi possível carregar o financeiro agora.');
    } finally {
      setCarregando(false);
    }
  }, [servicos]);

  useEffect(() => {
    setItens([]);
    setCursor(null);
    void carregar(mercado, null);
  }, [carregar, mercado]);

  return (
    <section aria-label="Financeiro da Torre" className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-white">Financeiro por mercado</h2>
        <p className="text-xs text-slate-400">{AVISO_LIVRO}</p>
      </div>
      <div role="tablist" aria-label="Mercado" className="flex gap-1 rounded-xl border border-white/5 bg-slate-900/50 p-1">
        {(['servicos', 'fretes'] as Mercado[]).map(m => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mercado === m}
            onClick={() => setMercado(m)}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-black uppercase ${mercado === m ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}
          >
            {m === 'servicos' ? 'Serviços' : 'Fretes'}
          </button>
        ))}
      </div>
      {erro && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{erro}</p>}
      {!carregando && !erro && itens.length === 0 && (
        <p className="text-sm text-slate-400">{mercado === 'servicos' ? 'Nenhum contrato de Serviços registrado ainda.' : 'Nenhum frete encontrado.'}</p>
      )}
      <ul aria-label={mercado === 'servicos' ? 'Registros de Serviços' : 'Registros de Fretes'} className="grid gap-3 md:grid-cols-2">
        {itens.map(item => (mercado === 'servicos'
          ? <ItemServicos key={s(item.candidaturaId)} item={item} />
          : <ItemFretes key={s(item.freteId)} item={item} />))}
      </ul>
      {carregando && <p role="status" className="text-sm text-slate-400">Carregando…</p>}
      {cursor && !carregando && (
        <button type="button" onClick={() => void carregar(mercado, cursor)} className={`${BOTAO} border border-white/10 bg-slate-950 text-slate-200`}>
          Carregar mais
        </button>
      )}
    </section>
  );
}
