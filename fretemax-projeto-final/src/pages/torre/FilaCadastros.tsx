// =========================================================
// NOME DO ARQUIVO: src/pages/torre/FilaCadastros.tsx
// Etapa 1.4: aba "Frota" da Torre de Controle (antes, um botão sem conteúdo).
// - Motoristas aguardando análise (cadastro legado, documentos como já estão).
// - Frota aprovada por categoria.
// - Prestadores, empresas e veículos da frota (fase E3) aguardando análise, com os documentos privados
//   abertos pelo servidor (consulta auditada).
// - Histórico das decisões: quem decidiu e quando.
// Aprovar e recusar passam pelas Cloud Functions; recusa exige motivo.
// =========================================================

import { useCallback, useEffect, useState } from 'react';

import { useServicosTorre, type DecisaoNoHistorico, type VerificacaoNaFila } from '../../context/torreContexto';
import { NOME_DOCUMENTO, mensagemDeErroCadastro } from '../../lib/prestador';

export interface MotoristaNaFila {
  id: string;
  nome?: string;
  whatsapp?: string;
  cpf?: string;
  placa?: string;
  veiculo?: string;
  categoria?: string;
  fotoCnh?: string;
  fotoDocumento?: string;
  fotoSelfie?: string;
  criadoEm?: { toDate?: () => Date } | null;
}

const CATEGORIAS = [
  { id: 'moto', rotulo: 'Moto' },
  { id: 'carro', rotulo: 'Carro' },
  { id: 'utilitarios', rotulo: 'Utilitário' },
  { id: 'toco', rotulo: 'Toco' },
  { id: 'truck', rotulo: 'Truck' },
  { id: 'carreta', rotulo: 'Carreta' },
  { id: 'bitrem', rotulo: 'Bitrem' },
];

const NOME_TIPO = { motorista: 'Motorista', prestador: 'Prestador', organizacao: 'Empresa', veiculo: 'Veículo da frota', motoristaSemVeiculo: 'Motorista sem veículo' } as const;
const ROTULO_DECISAO = { prestador: 'prestador', organizacao: 'empresa', veiculo: 'veículo', motoristaSemVeiculo: 'motorista sem veículo' } as const;

const dataHora = (d: Date | null | undefined) => (d ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const nomeCategoria = (c?: string) => CATEGORIAS.find(x => x.id === (c || '').toLowerCase())?.rotulo || c || '—';
/** Só links https do próprio cadastro legado; qualquer outra coisa não vira link. */
const linkSeguro = (url?: string) => (typeof url === 'string' && /^https:\/\//i.test(url) ? url : null);

const CARTAO = 'rounded-2xl border border-white/5 bg-slate-900/60 p-5';
const BOTAO = 'min-h-11 rounded-xl px-4 text-xs font-black uppercase transition disabled:cursor-not-allowed disabled:opacity-50';

/** Aprovar ou recusar (com motivo obrigatório). */
function Decisao({ rotulo, aoDecidir }: { rotulo: string; aoDecidir: (aprovar: boolean, motivo: string | null) => Promise<void> }) {
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function decidir(aprovar: boolean) {
    setErro(null);
    setOcupado(true);
    try {
      await aoDecidir(aprovar, aprovar ? null : motivo.trim());
    } catch (e) {
      setErro(mensagemDeErroCadastro(e));
      setOcupado(false);
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-2">
      {recusando ? (
        <>
          <label className="flex flex-col gap-1 text-xs font-bold text-slate-300">
            Motivo da recusa ({rotulo})
            <textarea
              value={motivo}
              maxLength={500}
              onChange={e => setMotivo(e.target.value)}
              className="min-h-20 rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-red-400"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado || !motivo.trim()} onClick={() => decidir(false)} className={`${BOTAO} bg-red-600 text-white hover:bg-red-500`}>
              Confirmar recusa
            </button>
            <button type="button" disabled={ocupado} onClick={() => setRecusando(false)} className={`${BOTAO} border border-white/10 text-slate-300`}>
              Voltar
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={ocupado} onClick={() => decidir(true)} className={`${BOTAO} bg-emerald-600 text-white hover:bg-emerald-500`}>
            Aprovar {rotulo}
          </button>
          <button type="button" disabled={ocupado} onClick={() => setRecusando(true)} className={`${BOTAO} border border-red-500/40 text-red-300 hover:bg-red-500/10`}>
            Recusar {rotulo}
          </button>
        </div>
      )}
      {erro && <p role="alert" className="text-xs text-red-300">{erro}</p>}
    </div>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-white/5 py-1.5 text-xs last:border-0">
      <dt className="text-slate-500">{rotulo}</dt>
      <dd className="break-words text-right text-slate-200">{valor}</dd>
    </div>
  );
}

export default function FilaCadastros({ motoristasPendentes, contagemFrota }: {
  motoristasPendentes: MotoristaNaFila[];
  contagemFrota: Record<string, number>;
}) {
  const servicos = useServicosTorre();
  const [verificacoes, setVerificacoes] = useState<VerificacaoNaFila[] | null>(null);
  const [historico, setHistorico] = useState<DecisaoNoHistorico[] | null>(null);
  const [erroLeitura, setErroLeitura] = useState(false);
  const [erroDocumento, setErroDocumento] = useState<string | null>(null);

  const recarregar = useCallback(() => {
    setErroLeitura(false);
    Promise.all([servicos.listarVerificacoesPendentes(), servicos.listarHistorico()]).then(
      ([v, h]) => { setVerificacoes(v); setHistorico(h); },
      () => setErroLeitura(true),
    );
  }, [servicos]);

  useEffect(() => { recarregar(); }, [recarregar]);

  async function verDocumento(verificacaoId: string, indice: number) {
    setErroDocumento(null);
    // A janela abre já no toque (bloqueadores de pop-up), e recebe o arquivo depois.
    const janela = window.open('', '_blank');
    try {
      const blob = await servicos.abrirDocumento(verificacaoId, indice);
      const url = URL.createObjectURL(blob);
      if (janela) janela.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      janela?.close();
      setErroDocumento(mensagemDeErroCadastro(e));
    }
  }

  const decidirMotorista = (id: string) => async (aprovar: boolean, motivo: string | null) => {
    await servicos.decidirMotorista(id, aprovar ? 'aprovado' : 'rejeitado', motivo);
    // A lista de pendentes da Torre é ao vivo; o histórico é relido.
    recarregar();
  };

  const decidirVerificacao = (id: string) => async (aprovar: boolean, motivo: string | null) => {
    await servicos.decidirVerificacao(id, aprovar ? 'aprovada' : 'recusada', motivo);
    recarregar();
  };

  return (
    <div className="animate-in fade-in duration-500 space-y-8">
      <section aria-labelledby="fila-motoristas">
        <h2 id="fila-motoristas" className="mb-4 text-lg font-black uppercase text-white">
          Motoristas aguardando análise ({motoristasPendentes.length})
        </h2>
        {motoristasPendentes.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhum motorista aguardando análise.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {motoristasPendentes.map(m => {
              const documentos = [
                { rotulo: 'CNH', url: linkSeguro(m.fotoCnh) },
                { rotulo: 'Documento do veículo', url: linkSeguro(m.fotoDocumento) },
                { rotulo: 'Selfie', url: linkSeguro(m.fotoSelfie) },
              ];
              return (
                <article key={m.id} className={CARTAO} aria-label={`Motorista ${m.nome || m.id}`}>
                  <h3 className="text-base font-black text-white">{m.nome || 'Sem nome'}</h3>
                  <dl className="mt-2">
                    <Linha rotulo="Categoria" valor={nomeCategoria(m.categoria)} />
                    <Linha rotulo="Veículo" valor={[m.veiculo, m.placa].filter(Boolean).join(' · ') || '—'} />
                    <Linha rotulo="WhatsApp" valor={m.whatsapp || '—'} />
                    <Linha rotulo="CPF" valor={m.cpf || '—'} />
                    <Linha rotulo="Enviado em" valor={dataHora(m.criadoEm?.toDate?.() || null)} />
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {documentos.map(d => d.url
                      ? <a key={d.rotulo} href={d.url} target="_blank" rel="noopener noreferrer" className={`${BOTAO} inline-flex items-center border border-cyan-500/30 text-cyan-300`}>Ver {d.rotulo}</a>
                      : <span key={d.rotulo} className="text-xs text-slate-500">{d.rotulo}: não enviado</span>)}
                  </div>
                  <Decisao rotulo="motorista" aoDecidir={decidirMotorista(m.id)} />
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="frota-aprovada">
        <h2 id="frota-aprovada" className="mb-4 text-lg font-black uppercase text-white">Frota aprovada por categoria</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {CATEGORIAS.map(c => (
            <li key={c.id} className={`${CARTAO} p-4`}>
              <p className="text-[10px] font-black uppercase text-slate-400">{c.rotulo}</p>
              <p className="text-2xl font-black text-white">{contagemFrota[c.id] ?? 0}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="fila-verificacoes">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="fila-verificacoes" className="text-lg font-black uppercase text-white">
            Prestadores, empresas e veículos aguardando análise{verificacoes ? ` (${verificacoes.length})` : ''}
          </h2>
          <button type="button" onClick={recarregar} className={`${BOTAO} border border-white/10 text-slate-300`}>Atualizar</button>
        </div>
        {erroLeitura && <p role="alert" className="text-sm text-red-300">Não foi possível ler a fila. Tente atualizar.</p>}
        {erroDocumento && <p role="alert" className="mb-3 text-sm text-red-300">{erroDocumento}</p>}
        {!verificacoes && !erroLeitura && <p className="text-sm text-slate-400">Carregando…</p>}
        {verificacoes && verificacoes.length === 0 && <p className="text-sm text-slate-400">Nenhum pedido aguardando análise.</p>}
        {verificacoes && verificacoes.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {verificacoes.map(v => (
              <article key={v.id} className={CARTAO} aria-label={`${NOME_TIPO[v.alvo.tipo]} ${v.nome}`}>
                <p className="text-[10px] font-black uppercase text-cyan-400">{NOME_TIPO[v.alvo.tipo]}</p>
                <h3 className="text-base font-black text-white">{v.nome}</h3>
                <dl className="mt-2">
                  {v.detalhes.map(d => <Linha key={d.rotulo} rotulo={d.rotulo} valor={d.valor} />)}
                  <Linha rotulo="Pedido em" valor={dataHora(v.criadoEm)} />
                </dl>
                <div className="mt-3 flex flex-wrap gap-2">
                  {v.documentos.map(d => (
                    <button key={d.indice} type="button" onClick={() => verDocumento(v.id, d.indice)} className={`${BOTAO} border border-cyan-500/30 text-cyan-300`}>
                      Ver {(NOME_DOCUMENTO as Record<string, string>)[d.tipo] || d.tipo}
                    </button>
                  ))}
                </div>
                <Decisao rotulo={ROTULO_DECISAO[v.alvo.tipo]} aoDecidir={decidirVerificacao(v.id)} />
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="historico-decisoes">
        <h2 id="historico-decisoes" className="mb-4 text-lg font-black uppercase text-white">Histórico de decisões</h2>
        {historico && historico.length === 0 && <p className="text-sm text-slate-400">Nenhuma decisão registrada ainda.</p>}
        {historico && historico.length > 0 && (
          <ul className="flex flex-col gap-2">
            {historico.map(h => (
              <li key={h.chave} className={`${CARTAO} flex flex-col gap-1 p-4 text-sm sm:flex-row sm:items-center sm:justify-between`}>
                <span>
                  <span className={`mr-2 font-black ${h.decisao === 'aprovado' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {h.decisao === 'aprovado' ? 'Aprovado' : 'Recusado'}
                  </span>
                  <span className="text-white">{NOME_TIPO[h.tipo]}: {h.nome}</span>
                  {h.motivo && <span className="block text-xs text-slate-400">Motivo: {h.motivo}</span>}
                </span>
                <span className="text-xs text-slate-400">por {h.decididoPor} · {dataHora(h.decididoEm)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
