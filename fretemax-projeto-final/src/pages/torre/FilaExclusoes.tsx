// =========================================================
// NOME DO ARQUIVO: src/pages/torre/FilaExclusoes.tsx
// Fase E4 (E4-2): pedidos de exclusão de conta (LGPD) na Torre (aba Frota,
// abaixo da fila de cadastros; mesmo tema escuro do Admin.tsx).
// "Excluir conta" confere de novo os impedimentos no servidor e pede uma
// confirmação; "Recusar" exige motivo, que a pessoa vê em /conta.
// =========================================================

import { useCallback, useEffect, useState } from 'react';

import { useServicosPrivacidade, type PedidoNaTorre } from '../../context/privacidadeContexto';
import { mensagemDeErroCadastro } from '../../lib/prestador';

const CARTAO = 'rounded-2xl border border-white/5 bg-slate-900/60 p-5';
const BOTAO = 'min-h-11 rounded-xl px-4 text-xs font-black uppercase transition disabled:cursor-not-allowed disabled:opacity-50';

function Pedido({ pedido, aoDecidir }: { pedido: PedidoNaTorre; aoDecidir: () => void }) {
  const servicos = useServicosPrivacidade();
  const [modo, setModo] = useState<'nada' | 'confirmar' | 'recusar'>('nada');
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const impedido = pedido.impedimentos.length > 0;

  async function decidir(decisao: 'executar' | 'recusar') {
    setOcupado(true);
    setErro(null);
    try {
      await servicos.decidir(pedido.uid, decisao, decisao === 'recusar' ? motivo.trim() : null);
      aoDecidir();
    } catch (e) {
      setErro(mensagemDeErroCadastro(e));
      setOcupado(false);
    }
  }

  return (
    <article className={CARTAO} aria-label={`Pedido de exclusão de ${pedido.nome || pedido.uid}`}>
      <h3 className="text-base font-black text-white">{pedido.nome || 'Sem nome'}</h3>
      <p className="break-all text-xs text-slate-400">{pedido.email || 'sem e-mail'} · pedido em {pedido.criadoEm ? pedido.criadoEm.toLocaleDateString('pt-BR') : '—'}</p>
      {pedido.motivo && <p className="mt-2 text-sm text-slate-200">Motivo: {pedido.motivo}</p>}
      {impedido && (
        <ul className="mt-2 list-disc pl-5 text-xs text-amber-300">
          {pedido.impedimentos.map(i => <li key={i.codigo}>{i.mensagem}</li>)}
        </ul>
      )}
      {pedido.motoristaLegado && (
        <p className="mt-2 text-xs text-slate-400">Tem cadastro antigo de motorista (motoristas_cadastros): ele fica guardado até a validação jurídica.</p>
      )}

      {modo === 'nada' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={impedido} onClick={() => setModo('confirmar')} className={`${BOTAO} bg-red-600 text-white hover:bg-red-500`}>Excluir conta</button>
          <button type="button" onClick={() => setModo('recusar')} className={`${BOTAO} border border-white/10 text-slate-300`}>Recusar</button>
        </div>
      )}
      {modo === 'confirmar' && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-sm text-red-200">Isto apaga os dados pessoais e o login desta pessoa. Não dá para desfazer.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} onClick={() => void decidir('executar')} className={`${BOTAO} bg-red-600 text-white hover:bg-red-500`}>
              {ocupado ? 'Excluindo…' : 'Confirmar exclusão'}
            </button>
            <button type="button" disabled={ocupado} onClick={() => setModo('nada')} className={`${BOTAO} border border-white/10 text-slate-300`}>Voltar</button>
          </div>
        </div>
      )}
      {modo === 'recusar' && (
        <div className="mt-3 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs font-bold text-slate-300">
            Motivo da recusa (a pessoa vê)
            <textarea value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={500}
              className="min-h-20 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-red-400" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado || !motivo.trim()} onClick={() => void decidir('recusar')} className={`${BOTAO} bg-slate-200 text-slate-900`}>Recusar pedido</button>
            <button type="button" disabled={ocupado} onClick={() => setModo('nada')} className={`${BOTAO} border border-white/10 text-slate-300`}>Voltar</button>
          </div>
        </div>
      )}
      {erro && <p role="alert" className="mt-2 text-xs text-red-300">{erro}</p>}
    </article>
  );
}

export default function FilaExclusoes() {
  const servicos = useServicosPrivacidade();
  const [pedidos, setPedidos] = useState<PedidoNaTorre[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setErro(null);
      setPedidos(await servicos.listarPedidos());
    } catch (e) {
      setErro(mensagemDeErroCadastro(e));
    }
  }, [servicos]);
  useEffect(() => { void carregar(); }, [carregar]);

  return (
    <section aria-labelledby="fila-exclusoes">
      <h2 id="fila-exclusoes" className="mb-4 text-lg font-black uppercase text-white">Pedidos de exclusão de conta (LGPD)</h2>
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}{' '}
          <button type="button" onClick={() => void carregar()} className="underline">Tentar de novo</button>
        </p>
      )}
      {!erro && pedidos === null && <p className="text-sm text-slate-400">Carregando…</p>}
      {pedidos && pedidos.length === 0 && <p className="text-sm text-slate-400">Nenhum pedido de exclusão aguardando.</p>}
      {pedidos && pedidos.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {pedidos.map(p => <Pedido key={p.uid} pedido={p} aoDecidir={() => void carregar()} />)}
        </div>
      )}
    </section>
  );
}
