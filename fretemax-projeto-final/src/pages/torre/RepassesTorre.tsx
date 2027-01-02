// =========================================================
// NOME DO ARQUIVO: src/pages/torre/RepassesTorre.tsx
// E5-3a: "Financeiro e Repasses" da Torre. Fila de cada dia trabalhado a pagar.
// O botão "Registrar pagamento manual" NÃO faz Pix: a Torre faz o Pix na conta
// da empresa FRETOGO e depois registra aqui valor, data, identificação,
// provedor e comprovante. Só a conferência marca "pago".
// =========================================================

import { FormEvent, useCallback, useEffect, useState } from 'react';

import { useServicosRepasses, type DadosPagamentoLidos } from '../../context/repassesContexto';
import { ESTADOS, diaCurto, tempoAguardando, type ItemRepasse, type ResumoFila } from '../../lib/repasses';
import { reaisDeCentavos } from '../../lib/financeiroServicos';

const CARTAO = 'rounded-2xl border border-white/5 bg-slate-900/60 p-4';
const BOTAO = 'min-h-11 rounded-xl px-4 text-xs font-black uppercase transition disabled:cursor-not-allowed disabled:opacity-50';
const CAMPO = 'min-h-11 w-full rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white';

const FILTROS: { id: string; rotulo: string }[] = [
  { id: 'pronto_para_repasse', rotulo: 'Prontos para o Pix' },
  { id: 'em_processamento', rotulo: 'Em conferência' },
  { id: 'contestado', rotulo: 'Contestados' },
  { id: 'falha', rotulo: 'Com falha' },
  { id: 'pago', rotulo: 'Pagos' },
  { id: '', rotulo: 'Todos' },
];

const erroDe = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível concluir.');

function arquivoParaBase64(arquivo: File): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => rejeitar(new Error('Não foi possível ler o comprovante.'));
    leitor.readAsDataURL(arquivo);
  });
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className={CARTAO}>
      <p className="text-[11px] font-bold uppercase text-slate-400">{rotulo}</p>
      <p className="mt-1 text-xl font-black text-white">{valor}</p>
    </div>
  );
}

function RegistroManual({ item, aoConcluir }: { item: ItemRepasse; aoConcluir: () => void }) {
  const servicos = useServicosRepasses();
  const [chave, setChave] = useState<DadosPagamentoLidos | null>(null);
  const [dataHora, setDataHora] = useState('');
  const [idTransacao, setIdTransacao] = useState('');
  const [provedor, setProvedor] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function verChave() {
    setErro(null);
    try { setChave(await servicos.lerChaveDoRepasse(item.id, 'Fazer o Pix manual deste dia')); } catch (e) { setErro(erroDe(e)); }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!arquivo) return setErro('Anexe o comprovante do Pix.');
    if (!dataHora) return setErro('Informe a data e a hora do Pix.');
    setOcupado(true);
    try {
      await servicos.registrarPix(item.id, {
        valorCentavos: item.valorCentavos,
        dataHora: new Date(dataHora).toISOString(),
        idTransacao, provedor,
        comprovante: { contentType: arquivo.type, conteudoBase64: await arquivoParaBase64(arquivo) },
      });
      aoConcluir();
    } catch (e2) {
      setErro(erroDe(e2));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar} className="mt-3 space-y-2 rounded-xl border border-cyan-500/30 p-3" aria-label="Registrar pagamento manual">
      <p className="text-xs text-slate-300">1. Faça o Pix de <strong>{reaisDeCentavos(item.valorCentavos)}</strong> no app do banco da empresa FRETOGO. 2. Volte aqui e registre.</p>
      {!chave ? (
        <button type="button" className={`${BOTAO} border border-white/10 text-slate-200`} onClick={verChave}>Ver chave Pix (fica registrado)</button>
      ) : (
        <p className="break-all text-xs text-white">Chave: <strong>{chave.chave}</strong> · {chave.nomeTitular} · {chave.tipoDocumento} {chave.documentoTitular}</p>
      )}
      <label className="block text-xs text-slate-300">Data e hora do Pix<input type="datetime-local" className={CAMPO} value={dataHora} onChange={e => setDataHora(e.target.value)} /></label>
      <label className="block text-xs text-slate-300">Identificação da transação (ID do Pix)<input className={CAMPO} value={idTransacao} onChange={e => setIdTransacao(e.target.value)} /></label>
      <label className="block text-xs text-slate-300">Banco ou provedor de origem<input className={CAMPO} value={provedor} onChange={e => setProvedor(e.target.value)} /></label>
      <label className="block text-xs text-slate-300">Comprovante (PDF, JPG ou PNG)<input type="file" accept="application/pdf,image/jpeg,image/png" className="mt-1 block text-xs text-slate-300" onChange={e => setArquivo(e.target.files?.[0] || null)} /></label>
      {erro && <p role="alert" className="text-xs text-red-400">{erro}</p>}
      <button type="submit" className={`${BOTAO} bg-cyan-600 text-white`} disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar Pix feito'}</button>
    </form>
  );
}

function ItemFila({ item, aoMudar }: { item: ItemRepasse; aoMudar: () => void }) {
  const servicos = useServicosRepasses();
  const [registrando, setRegistrando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function agir(fn: () => Promise<unknown>) {
    setErro(null);
    setOcupado(true);
    try { await fn(); setMotivo(''); aoMudar(); } catch (e) { setErro(erroDe(e)); } finally { setOcupado(false); }
  }
  const ultima = item.tentativas && item.tentativas.length ? item.tentativas[item.tentativas.length - 1] : null;
  const pedeMotivo = item.estado === 'contestado' || item.estado === 'em_processamento' || item.estado === 'falha' || item.estado === 'pronto_para_repasse';

  return (
    <li className={CARTAO} aria-label={`Repasse ${item.profissionalNome || ''} ${item.dia}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-black text-white">{item.profissionalNome || 'Profissional'} · dia {diaCurto(item.dia)}</p>
        <p className="text-sm font-black text-white">{reaisDeCentavos(item.valorCentavos)}</p>
      </div>
      <p className="text-[11px] text-slate-400">
        {item.modalidade === 'motorista' ? 'Motorista sem veículo' : 'Ajudante'} · {item.tituloVaga || 'Contrato'}{item.numeroContrato ? ` · contrato ${item.numeroContrato}` : ''}
      </p>
      <p className="mt-1 text-[11px] text-slate-400">
        Taxa FRETOGO {reaisDeCentavos(item.taxaCentavos || 0)} · pagamento da empresa {item.pagamentoEmpresa === 'confirmado' ? 'confirmado' : 'pendente'}
        {item.aguardandoHa ? ` · aguardando ${tempoAguardando(item.aguardandoHa)}` : ''}
      </p>
      <p className="mt-1 text-xs font-bold text-cyan-300">{ESTADOS[item.estado] || item.estado}</p>
      <p className="text-[11px] text-slate-400">Pix: {item.beneficiario ? `${item.beneficiario.chaveMascarada} · ${item.beneficiario.nomeTitular} (versão ${item.beneficiario.versao})` : 'profissional ainda sem chave'}</p>
      {item.contestacao && <p className="mt-1 text-[11px] text-amber-300">Contestação da empresa: {item.contestacao.motivo}</p>}
      {ultima && <p className="mt-1 text-[11px] text-slate-400">Último Pix registrado: {ultima.provedor} · {ultima.idTransacao}{ultima.conferencia ? ` · ${ultima.conferencia.decisao === 'confirmar' ? 'conferido' : `falhou: ${ultima.conferencia.motivo}`}` : ' · aguardando conferência'}</p>}
      {erro && <p role="alert" className="mt-2 text-xs text-red-400">{erro}</p>}

      {(item.estado === 'pronto_para_repasse' || item.estado === 'falha') && !registrando && (
        <button type="button" className={`${BOTAO} mt-3 bg-cyan-600 text-white`} onClick={() => setRegistrando(true)}>Registrar pagamento manual</button>
      )}
      {registrando && <RegistroManual item={item} aoConcluir={() => { setRegistrando(false); setAviso('Pix registrado. Agora confira em "Em conferência".'); aoMudar(); }} />}
      {aviso && <p role="status" className="mt-2 text-xs text-emerald-300">{aviso}</p>}

      {item.estado === 'em_processamento' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={ocupado} className={`${BOTAO} bg-emerald-600 text-white`} onClick={() => agir(() => servicos.conferirPix(item.id, 'confirmar'))}>Conferido: marcar pago</button>
          <button type="button" disabled={ocupado || motivo.trim().length < 5} className={`${BOTAO} border border-red-500/40 text-red-300`} onClick={() => agir(() => servicos.conferirPix(item.id, 'falha', motivo))}>Pix falhou</button>
        </div>
      )}
      {item.estado === 'contestado' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={ocupado || motivo.trim().length < 5} className={`${BOTAO} bg-cyan-600 text-white`} onClick={() => agir(() => servicos.decidirDia(item.id, 'liberar', motivo))}>Liberar para pagamento</button>
          <button type="button" disabled={ocupado || motivo.trim().length < 5} className={`${BOTAO} border border-red-500/40 text-red-300`} onClick={() => agir(() => servicos.decidirDia(item.id, 'cancelar', motivo))}>Cancelar dia</button>
        </div>
      )}
      {pedeMotivo && (item.estado !== 'pronto_para_repasse') && (
        <label className="mt-2 block text-[11px] text-slate-400">Motivo (obrigatório para falha, liberar ou cancelar)
          <input className={CAMPO} value={motivo} onChange={e => setMotivo(e.target.value)} />
        </label>
      )}
    </li>
  );
}

export default function RepassesTorre() {
  const servicos = useServicosRepasses();
  const [filtro, setFiltro] = useState('pronto_para_repasse');
  const [itens, setItens] = useState<ItemRepasse[] | null>(null);
  const [resumo, setResumo] = useState<ResumoFila | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await servicos.listar({ todos: true, limite: 100, ...(filtro ? { estado: filtro } : {}) });
      setItens(r.itens);
      setResumo(r.resumo);
    } catch (e) {
      setErro(erroDe(e));
      setItens([]);
    }
  }, [servicos, filtro]);
  useEffect(() => { carregar(); }, [carregar]);

  return (
    <section aria-label="Financeiro e Repasses" className="space-y-4">
      <div>
        <h2 className="text-lg font-black uppercase text-white">Financeiro e Repasses</h2>
        <p className="text-xs text-slate-400">Cada dia trabalhado vira um pagamento. O Pix é feito por você no banco da empresa; aqui você registra e confere. Nada é transferido por este botão.</p>
      </div>
      {resumo && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Pagamentos pendentes" valor={String(resumo.pendentes)} />
          <Numero rotulo="Valor a repassar" valor={reaisDeCentavos(resumo.valorPendenteCentavos)} />
          <Numero rotulo="Pagamentos realizados" valor={String(resumo.pagos)} />
          <Numero rotulo="Em contestação" valor={String(resumo.contestados)} />
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar repasses">
        {FILTROS.map(f => (
          <button key={f.id || 'todos'} type="button" role="tab" aria-selected={filtro === f.id} onClick={() => setFiltro(f.id)}
            className={`${BOTAO} ${filtro === f.id ? 'bg-cyan-600 text-white' : 'border border-white/10 text-slate-300'}`}>{f.rotulo}</button>
        ))}
      </div>
      {erro && <p role="alert" className="text-sm text-red-400">{erro}</p>}
      {itens === null && <p className="text-sm text-slate-400">Carregando…</p>}
      {itens && itens.length === 0 && <p className="text-sm text-slate-400">Nada nesta lista.</p>}
      {itens && itens.length > 0 && <ul className="space-y-3">{itens.map(i => <ItemFila key={i.id} item={i} aoMudar={carregar} />)}</ul>}
    </section>
  );
}
