// =========================================================
// NOME DO ARQUIVO: src/pages/MinhaConta.tsx
// Fase E4 (E4-2): /conta. Dados da conta e o pedido de exclusão (LGPD).
// A exclusão é pedida aqui e decidida pela Torre (functions/modulos/conta.js):
// nada é apagado na hora, e o pedido pode ser cancelado enquanto estiver
// em análise. O que é apagado, anonimizado e guardado está explicado na tela.
// =========================================================

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';

import { Aviso, Campo, Pagina, Secao, Selo, estiloBotao } from './empresa/ui';
import { Carregando } from '../ui';
import { useConta } from '../context/contaContexto';
import { FRASE_CONFIRMACAO, useServicosPrivacidade, type Impedimento, type PedidoDeExclusao } from '../context/privacidadeContexto';
import { mensagemDeErro } from '../lib/empresa';
import { CATEGORIAS_AVISO, DESCRICAO_CATEGORIA, motivoPreferenciasInvalidas, type PreferenciasAvisos } from '../lib/avisos';
import { prepararFotoPresenca } from '../lib/fotoPresenca';
import {
  NOME_RELACAO, RELACOES_EMERGENCIA, TEXTO_CONSENTIMENTO_EMERGENCIA, iniciais, problemasDoContato, telefoneLegivel,
  type ContatoEmergencia, type RelacaoEmergencia,
} from '../lib/perfilPessoal';
import type { FotoPerfil } from '../context/privacidadeContexto';
import DadosPagamento from '../components/repasses/DadosPagamento';
import { comoInstalar, estaInstalado, ouvirPedidoDeInstalacao, pedirInstalacao, temPedidoDeInstalacao } from '../pwa/instalacao';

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

// ---------------------------------------------------------
// UX-4c: foto de perfil (opcional)
// ---------------------------------------------------------
function FotoDePerfil({ nome }: { nome: string | null }) {
  const servicos = useServicosPrivacidade();
  const [foto, setFoto] = useState<FotoPerfil | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const disponivel = Boolean(servicos.lerFoto && servicos.salvarFoto);

  useEffect(() => {
    if (!servicos.lerFoto) { setFoto(null); return; }
    let ativo = true;
    servicos.lerFoto().then(f => { if (ativo) setFoto(f); }, () => { if (ativo) setFoto(null); });
    return () => { ativo = false; };
  }, [servicos]);

  async function escolher(arquivo: File | undefined) {
    if (!arquivo || !servicos.salvarFoto) return;
    setOcupado(true); setErro(null); setAviso(null);
    try {
      const pronta = await prepararFotoPresenca(arquivo, 512);
      await servicos.salvarFoto(pronta);
      setFoto({ dataUrl: `data:${pronta.contentType};base64,${pronta.conteudoBase64}` });
      setAviso('Foto salva.');
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível salvar a foto. Tente outra, em JPG ou PNG.'));
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function remover() {
    if (!servicos.removerFoto) return;
    setOcupado(true); setErro(null); setAviso(null);
    try { await servicos.removerFoto(); setFoto(null); setAviso('Foto removida.'); }
    catch (e) { setErro(mensagemDeErro(e, 'Não foi possível remover a foto agora.')); }
    finally { setOcupado(false); }
  }

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex items-center gap-4">
        {foto ? (
          <img src={foto.dataUrl} alt="Sua foto de perfil" className="h-20 w-20 shrink-0 rounded-full object-cover ring-2 ring-marinho/20" />
        ) : (
          <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-marinho text-2xl font-black text-white">{iniciais(nome)}</span>
        )}
        <div className="text-sm text-slate-700">
          {foto === undefined ? 'Carregando…' : foto ? 'Sua foto aparece para as empresas das vagas em que você se candidatar.' : 'Sem foto. Com foto, a empresa reconhece você no dia do trabalho.'}
        </div>
      </div>
      <p className="text-xs text-slate-600">Use uma foto do rosto, de frente e com boa luz. Só a empresa da vaga em que você se candidatar e a Torre veem.</p>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {aviso && <Aviso tom="ok">{aviso}</Aviso>}
      {disponivel ? (
        <div className="flex flex-wrap gap-2">
          <label className={`${estiloBotao.principal} cursor-pointer`}>
            {foto ? 'Trocar foto' : 'Enviar foto'}
            <input ref={entrada} type="file" accept="image/jpeg,image/png" className="sr-only" aria-label="Escolher foto de perfil"
              disabled={ocupado} onChange={e => void escolher(e.target.files?.[0])} />
          </label>
          {foto && <button type="button" onClick={() => void remover()} disabled={ocupado} className={estiloBotao.secundario}>Remover foto</button>}
        </div>
      ) : <Aviso tom="atencao">A foto de perfil ainda não está disponível neste ambiente.</Aviso>}
    </div>
  );
}

// ---------------------------------------------------------
// UX-4c: contato de emergência (opcional, só a pessoa e a Torre veem)
// ---------------------------------------------------------
const CONTATO_VAZIO: ContatoEmergencia = { nome: '', telefone: '', relacao: '' };

function ContatoDeEmergencia() {
  const servicos = useServicosPrivacidade();
  const [salvo, setSalvo] = useState<ContatoEmergencia | null | undefined>(undefined);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<ContatoEmergencia>(CONTATO_VAZIO);
  const [consentimento, setConsentimento] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!servicos.lerContatoEmergencia) { setSalvo(null); return; }
    let ativo = true;
    servicos.lerContatoEmergencia().then(c => { if (ativo) setSalvo(c); }, () => { if (ativo) setSalvo(null); });
    return () => { ativo = false; };
  }, [servicos]);

  if (!servicos.salvarContatoEmergencia) return <Aviso tom="atencao">O contato de emergência ainda não está disponível neste ambiente.</Aviso>;
  if (salvo === undefined) return <p className="mt-3 text-sm text-slate-600">Carregando…</p>;

  const problemas = problemasDoContato(form, consentimento);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setTentou(true);
    if (problemas.length || !servicos.salvarContatoEmergencia) return;
    setOcupado(true); setErro(null);
    try {
      await servicos.salvarContatoEmergencia(form);
      setSalvo({ ...form, nome: form.nome.trim() });
      setEditando(false);
    } catch (er) {
      setErro(mensagemDeErro(er, 'Não foi possível salvar o contato agora.'));
    } finally { setOcupado(false); }
  }

  async function remover() {
    if (!servicos.removerContatoEmergencia) return;
    setOcupado(true); setErro(null);
    try { await servicos.removerContatoEmergencia(); setSalvo(null); }
    catch (er) { setErro(mensagemDeErro(er, 'Não foi possível remover o contato agora.')); }
    finally { setOcupado(false); }
  }

  if (!editando) {
    return (
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-sm text-slate-700">Para a Torre avisar alguém se acontecer algo com você durante um trabalho. A empresa não vê este contato.</p>
        {salvo ? (
          <dl className="grid gap-1 rounded-xl border border-slate-200 bg-white p-3 text-sm" aria-label="Contato de emergência salvo">
            <div><dt className="inline font-semibold text-slate-600">Nome: </dt><dd className="inline text-tinta">{salvo.nome}</dd></div>
            <div><dt className="inline font-semibold text-slate-600">Telefone: </dt><dd className="inline text-tinta">{telefoneLegivel(salvo.telefone)}</dd></div>
            <div><dt className="inline font-semibold text-slate-600">Quem é: </dt><dd className="inline text-tinta">{salvo.relacao ? NOME_RELACAO[salvo.relacao] : '—'}</dd></div>
          </dl>
        ) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-3 text-sm text-slate-600">Nenhum contato de emergência cadastrado.</p>}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={estiloBotao.principal} onClick={() => { setForm(salvo || CONTATO_VAZIO); setConsentimento(false); setTentou(false); setEditando(true); }}>
            {salvo ? 'Alterar contato' : 'Cadastrar contato'}
          </button>
          {salvo && <button type="button" className={estiloBotao.secundario} onClick={() => void remover()} disabled={ocupado}>Remover contato</button>}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={salvar} aria-label="Contato de emergência" className="mt-3 flex flex-col gap-3" noValidate>
      <Campo rotulo="Nome do contato" name="contatoNome" value={form.nome} maxLength={80} autoComplete="off" onChange={e => setForm({ ...form, nome: e.target.value })} />
      <Campo rotulo="Telefone com DDD" name="contatoTelefone" inputMode="tel" value={form.telefone} autoComplete="off" onChange={e => setForm({ ...form, telefone: e.target.value })} />
      <label className="flex flex-col gap-1 text-sm font-semibold text-slate-800">
        Quem é a pessoa
        <select name="contatoRelacao" value={form.relacao} onChange={e => setForm({ ...form, relacao: e.target.value as RelacaoEmergencia })}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal text-tinta">
          <option value="">Escolha</option>
          {RELACOES_EMERGENCIA.map(r => <option key={r} value={r}>{NOME_RELACAO[r]}</option>)}
        </select>
      </label>
      <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={consentimento} onChange={e => setConsentimento(e.target.checked)} />
        <span>{TEXTO_CONSENTIMENTO_EMERGENCIA}</span>
      </label>
      {tentou && problemas.length > 0 && (
        <Aviso tom="atencao"><ul className="list-disc pl-5">{problemas.map(p => <li key={p}>{p}</li>)}</ul></Aviso>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={ocupado} className={estiloBotao.principal}>Salvar contato</button>
        <button type="button" onClick={() => setEditando(false)} className={estiloBotao.secundario}>Cancelar</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------
// UX-4c: app e avisos neste aparelho (opcionais; nada aqui bloqueia o uso)
// ---------------------------------------------------------
type SituacaoAvisos = 'ativado' | 'negado' | 'pendente' | 'sem_suporte';
const situacaoAvisos = (): SituacaoAvisos => {
  if (typeof Notification === 'undefined') return 'sem_suporte';
  if (Notification.permission === 'granted') return 'ativado';
  if (Notification.permission === 'denied') return 'negado';
  return 'pendente';
};

function AppEAvisos() {
  const servicos = useServicosPrivacidade();
  const [, atualizar] = useState(0);
  const [avisos, setAvisos] = useState<SituacaoAvisos>(situacaoAvisos);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro' | 'atencao'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => ouvirPedidoDeInstalacao(() => atualizar(n => n + 1)), []);

  const instalar = comoInstalar({ userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '', instalado: estaInstalado(), temPedido: temPedidoDeInstalacao() });
  const ehIphone = instalar === 'iphone' || (instalar === 'instalado' && /iphone|ipad|ipod/i.test(typeof navigator !== 'undefined' ? navigator.userAgent : ''));

  async function aoInstalar() {
    const r = await pedirInstalacao();
    if (r === 'aceito') setMensagem({ tom: 'ok', texto: 'App instalado. Ele abre direto na sua área.' });
    atualizar(n => n + 1);
  }

  async function aoAtivarAvisos() {
    if (!servicos.ativarAvisosNoAparelho) return;
    setOcupado(true); setMensagem(null);
    try {
      const r = await servicos.ativarAvisosNoAparelho();
      setAvisos(situacaoAvisos());
      if (r === 'ativado') setMensagem({ tom: 'ok', texto: 'Avisos ativados neste aparelho.' });
      else if (r === 'negado') setMensagem({ tom: 'atencao', texto: 'O navegador bloqueou os avisos. Libere nas configurações do site e tente de novo.' });
      else setMensagem({ tom: 'erro', texto: 'Não foi possível ativar os avisos neste aparelho agora.' });
    } catch {
      setMensagem({ tom: 'erro', texto: 'Não foi possível ativar os avisos neste aparelho agora.' });
    } finally { setOcupado(false); }
  }

  return (
    <div className="mt-3 flex flex-col gap-4">
      <div className="flex flex-col gap-2" aria-label="Instalar o app">
        <p className="font-semibold text-tinta">Instalar o app</p>
        <p className="text-sm text-slate-700">É opcional: tudo funciona pelo navegador. Instalado, o FRETOGO abre como aplicativo, direto na sua área, um só app para todas as suas atividades.</p>
        {instalar === 'instalado' && <p className="text-sm font-semibold text-emerald-800">O app já está instalado neste aparelho.</p>}
        {instalar === 'botao' && <button type="button" onClick={() => void aoInstalar()} className={`${estiloBotao.principal} self-start`}>Instalar o app</button>}
        {instalar === 'iphone' && (
          <ol className="list-decimal pl-5 text-sm text-slate-700" aria-label="Como instalar no iPhone">
            <li>Abra este site no Safari.</li>
            <li>Toque em Compartilhar (o quadrado com a seta para cima).</li>
            <li>Escolha "Adicionar à Tela de Início" e confirme.</li>
          </ol>
        )}
        {instalar === 'menu_navegador' && (
          <p className="text-sm text-slate-700">No Android, abra o menu do Chrome (⋮) e toque em "Instalar app" ou "Adicionar à tela inicial". No computador, use o ícone de instalar na barra de endereço.</p>
        )}
      </div>
      <div className="flex flex-col gap-2" aria-label="Avisos neste aparelho">
        <p className="font-semibold text-tinta">Avisos neste aparelho</p>
        <p className="text-sm text-slate-700">Seleção, contrato para assinar e lembretes do dia chegam como notificação. O navegador pede a sua permissão.</p>
        {ehIphone && <p className="text-xs text-slate-600">No iPhone, os avisos só chegam com o app instalado (iOS 16.4 ou mais novo).</p>}
        {avisos === 'ativado' && <p className="text-sm font-semibold text-emerald-800">Avisos permitidos neste navegador.</p>}
        {avisos === 'negado' && <p className="text-sm text-slate-700">Os avisos estão bloqueados neste navegador. Libere nas configurações do site.</p>}
        {avisos === 'sem_suporte' && <p className="text-sm text-slate-700">Este navegador não recebe avisos.</p>}
        {avisos !== 'sem_suporte' && avisos !== 'negado' && servicos.ativarAvisosNoAparelho && (
          <button type="button" disabled={ocupado} onClick={() => void aoAtivarAvisos()} className={`${estiloBotao.secundario} self-start`}>
            {avisos === 'ativado' ? 'Registrar este aparelho de novo' : 'Ativar avisos neste aparelho'}
          </button>
        )}
      </div>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
    </div>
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
      <Secao titulo="Foto de perfil">
        <FotoDePerfil nome={conta.usuario?.nome || conta.nomeExibicao} />
      </Secao>
      <Secao titulo="Dados para receber (Pix)">
        <DadosPagamento />
      </Secao>
      <Secao titulo="Contato de emergência">
        <ContatoDeEmergencia />
      </Secao>
      <Secao titulo="App e avisos neste aparelho">
        <AppEAvisos />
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
