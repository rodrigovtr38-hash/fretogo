// =========================================================
// NOME DO ARQUIVO: src/pages/MinhaConta.tsx
// Fase E4 (E4-2): /conta. Dados da conta e o pedido de exclusão (LGPD).
// A exclusão é pedida aqui e decidida pela Torre (functions/modulos/conta.js):
// nada é apagado na hora, e o pedido pode ser cancelado enquanto estiver
// em análise. O que é apagado, anonimizado e guardado está explicado na tela.
// =========================================================

import { FormEvent, useCallback, useEffect, useState } from 'react';

import { Aviso, Campo, Pagina, Secao, Selo, estiloBotao } from './empresa/ui';
import { Carregando } from '../ui';
import { useConta } from '../context/contaContexto';
import { FRASE_CONFIRMACAO, useServicosPrivacidade, type Impedimento, type PedidoDeExclusao } from '../context/privacidadeContexto';
import { mensagemDeErro } from '../lib/empresa';
import { CATEGORIAS_AVISO, DESCRICAO_CATEGORIA, motivoPreferenciasInvalidas, type PreferenciasAvisos } from '../lib/avisos';

const NOME_ESTADO: Record<PedidoDeExclusao['status'], string> = {
  pendente: 'Em análise pela Torre',
  cancelada: 'Cancelado por você',
  recusada: 'Recusado pela Torre',
  concluida: 'Concluído',
};

function ListaImpedimentos({ itens }: { itens: Impedimento[] }) {
  if (!itens.length) return null;
  return (
    <Aviso tom="atencao">
      <p className="font-bold">Antes de excluir, resolva:</p>
      <ul className="mt-1 list-disc pl-5">{itens.map(i => <li key={i.codigo}>{i.mensagem}</li>)}</ul>
    </Aviso>
  );
}

type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; pedido: PedidoDeExclusao | null };

function Exclusao() {
  const servicos = useServicosPrivacidade();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [abrir, setAbrir] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setLeitura({ estado: 'ok', pedido: await servicos.lerMeuPedido() });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível ler o pedido agora.') });
    }
  }, [servicos]);
  useEffect(() => { void carregar(); }, [carregar]);

  const confirmado = confirmacao.trim().toUpperCase() === FRASE_CONFIRMACAO;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!confirmado) return;
    setEnviando(true);
    setErro(null);
    try {
      await servicos.solicitar(confirmacao, motivo);
      setAbrir(false);
      setConfirmacao('');
      setMotivo('');
      await carregar();
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível enviar o pedido.'));
    } finally {
      setEnviando(false);
    }
  }

  async function cancelar() {
    setEnviando(true);
    setErro(null);
    try {
      await servicos.cancelar();
      await carregar();
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível cancelar o pedido.'));
    } finally {
      setEnviando(false);
    }
  }

  if (leitura.estado === 'carregando') return <Carregando texto="Lendo o pedido…" />;
  if (leitura.estado === 'erro') {
    return (
      <>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
      </>
    );
  }
  const { pedido } = leitura;
  return (
    <div className="mt-3 flex flex-col gap-4">
      <div className="flex flex-col gap-2 text-sm text-slate-700">
        <p>Quando a Torre conclui a exclusão:</p>
        <ul className="list-disc pl-5">
          <li><strong>Apagamos</strong> seu perfil de prestador e de motorista sem veículo, os documentos pessoais enviados, as fotos de presença, os aparelhos de aviso e o seu login.</li>
          <li><strong>Tiramos seu nome</strong> dos contratos e das equipes: as empresas continuam vendo que houve o serviço, sem saber quem fez.</li>
          <li><strong>Guardamos</strong> fretes, pagamentos e registros de auditoria pelo prazo que a lei exige.</li>
        </ul>
      </div>

      {pedido && (
        <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-tinta">Seu pedido de exclusão</p>
            <Selo tom={pedido.status === 'pendente' ? 'atencao' : 'neutro'}>{NOME_ESTADO[pedido.status]}</Selo>
          </div>
          {pedido.status === 'recusada' && pedido.motivoDecisao && <p className="text-sm text-slate-700">Motivo: {pedido.motivoDecisao}</p>}
          {pedido.status === 'pendente' && (
            <>
              <ListaImpedimentos itens={pedido.impedimentos} />
              <p className="text-sm text-slate-700">Você ainda pode usar a conta normalmente enquanto o pedido está em análise.</p>
              <button type="button" disabled={enviando} onClick={() => void cancelar()} className={estiloBotao.secundario}>
                {enviando ? 'Cancelando…' : 'Cancelar pedido de exclusão'}
              </button>
            </>
          )}
        </div>
      )}

      {erro && <Aviso tom="erro">{erro}</Aviso>}

      {pedido?.status !== 'pendente' && !abrir && (
        <button type="button" onClick={() => setAbrir(true)} className={estiloBotao.perigo}>Quero excluir minha conta</button>
      )}

      {pedido?.status !== 'pendente' && abrir && (
        <form onSubmit={e => void enviar(e)} className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4" aria-label="Pedido de exclusão de conta">
          <label className="flex flex-col gap-2 text-sm font-semibold text-tinta">
            Motivo (opcional)
            <textarea value={motivo} maxLength={300} rows={3} onChange={e => setMotivo(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white p-3 text-base font-normal text-tinta focus-visible:outline-2 focus-visible:outline-marinho" />
          </label>
          <Campo rotulo={`Para confirmar, escreva ${FRASE_CONFIRMACAO}`} value={confirmacao} autoComplete="off"
            onChange={e => setConfirmacao(e.target.value)} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="submit" disabled={!confirmado || enviando} className={estiloBotao.perigo}>
              {enviando ? 'Enviando…' : 'Pedir exclusão da conta'}
            </button>
            <button type="button" onClick={() => { setAbrir(false); setErro(null); }} className={estiloBotao.secundario}>Voltar</button>
          </div>
        </form>
      )}
    </div>
  );
}

/** CONT-3: o que a pessoa quer receber de lembrete e quando ficar em silêncio. */
function PreferenciasDeAviso() {
  const servicos = useServicosPrivacidade();
  const [prefs, setPrefs] = useState<PreferenciasAvisos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    servicos.lerPreferenciasAvisos().then(setPrefs).catch(e => setErro(mensagemDeErro(e, 'Não foi possível ler as preferências agora.')));
  }, [servicos]);
  if (!prefs) return erro ? <Aviso tom="erro">{erro}</Aviso> : <Carregando texto="Carregando avisos…" />;
  const mudar = (p: PreferenciasAvisos) => { setPrefs(p); setSalvo(false); };

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!prefs) return;
    const motivo = motivoPreferenciasInvalidas(prefs);
    if (motivo) { setErro(motivo); return; }
    setSalvando(true);
    setErro(null);
    try {
      await servicos.salvarPreferenciasAvisos(prefs);
      setSalvo(true);
    } catch (e2) {
      setErro(mensagemDeErro(e2, 'Não foi possível salvar agora.'));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} aria-label="Preferências de aviso" className="mt-3 flex flex-col gap-3">
      <p className="text-sm text-slate-700">Lembretes dos contratos de ajudante e de motorista sem veículo. Avisos de seleção e de contrato novo continuam chegando sempre.</p>
      {CATEGORIAS_AVISO.map(c => (
        <label key={c} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={prefs[c]} onChange={e => mudar({ ...prefs, [c]: e.target.checked })} />
          <span>
            <span className="block font-semibold text-tinta">{DESCRICAO_CATEGORIA[c].titulo}</span>
            <span className="block text-xs text-slate-600">{DESCRICAO_CATEGORIA[c].texto}</span>
          </span>
        </label>
      ))}
      <fieldset className="rounded-xl border border-slate-200 bg-white p-3">
        <legend className="px-1 text-sm font-semibold text-tinta">Horário de silêncio</legend>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5" checked={prefs.silencio.ativo} onChange={e => mudar({ ...prefs, silencio: { ...prefs.silencio, ativo: e.target.checked } })} />
          Não enviar lembretes neste horário
        </label>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-sm">De
            <input type="time" aria-label="Silêncio começa às" value={prefs.silencio.inicio} disabled={!prefs.silencio.ativo}
              onChange={e => mudar({ ...prefs, silencio: { ...prefs.silencio, inicio: e.target.value } })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="text-sm">Até
            <input type="time" aria-label="Silêncio termina às" value={prefs.silencio.fim} disabled={!prefs.silencio.ativo}
              onChange={e => mudar({ ...prefs, silencio: { ...prefs.silencio, fim: e.target.value } })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-600">Durante o silêncio o lembrete espera; se ainda fizer sentido, chega quando o silêncio acabar. Um lembrete de turno pode se perder se o turno começar antes.</p>
      </fieldset>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {salvo && <Aviso tom="ok">Preferências salvas.</Aviso>}
      <button type="submit" disabled={salvando} className={estiloBotao.principal}>Salvar avisos</button>
    </form>
  );
}

export default function MinhaConta() {
  const { conta } = useConta();
  return (
    <Pagina titulo="Minha conta" subtitulo="Seus dados de acesso e a sua privacidade." voltar={{ para: '/inicio', rotulo: 'Início' }}>
      <Secao titulo="Dados da conta">
        <dl className="mt-3 grid gap-2 text-sm">
          <div><dt className="font-semibold text-slate-600">Nome</dt><dd className="text-tinta">{conta.usuario?.nome || conta.nomeExibicao || '—'}</dd></div>
          <div><dt className="font-semibold text-slate-600">E-mail de acesso</dt><dd className="break-all text-tinta">{conta.email || '—'}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-slate-600">Seus dados são tratados conforme a Lei Geral de Proteção de Dados (LGPD). Você pode pedir a exclusão da conta a qualquer momento.</p>
      </Secao>
      <Secao titulo="Avisos">
        <PreferenciasDeAviso />
      </Secao>
      <Secao titulo="Excluir minha conta">
        <Exclusao />
      </Secao>
    </Pagina>
  );
}
