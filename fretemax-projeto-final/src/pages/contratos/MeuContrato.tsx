// =========================================================
// NOME DO ARQUIVO: src/pages/contratos/MeuContrato.tsx
// Fase E4 (E4-1): "Meu contrato" do profissional, para os dois tipos de vaga:
//   /vagas/ajudante/contrato/:vagaId   e   /vagas/motorista/contrato/:vagaId
// (o caminho mantém o menu inferior da atividade).
// - Hoje: registrar entrada e saída, com foto e localização opcionais.
// - Onde e quando: endereço e contato (só para quem foi escolhido).
// - Dias registrados.
// - Depois da conclusão pela empresa: avaliar a empresa.
// - CONT-1: contrato digital (PDF, assinatura, aditivo). Selecionado ainda não
//   é contratado: a tela mostra só o contrato para ler e assinar.
// Sem valores nem pagamento (fase E5).
// =========================================================

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Camera, CheckCircle2, Clock, MapPin } from 'lucide-react';

import { Aviso, Pagina, Selo, estiloBotao } from '../empresa/ui';
import { Carregando } from '../../ui';
import { Info } from '../../components/oportunidades/Feed';
import FormularioAvaliacao, { AvaliacaoFeita } from '../../components/contratos/FormularioAvaliacao';
import ContratoDigital from '../../components/contratos/ContratoDigital';
import { useServicosContratos, type DetalheContrato } from '../../context/contratosContexto';
import { rotuloDia, rotuloDistancia, situacaoDeHoje, momentoLocal, type PresencaDoDia, type TipoPresenca } from '../../lib/contrato';
import { lerPosicaoAtual, prepararFotoPresenca } from '../../lib/fotoPresenca';
import { mensagemDeErro } from '../../lib/empresa';
import { NOME_STATUS_CANDIDATURA } from '../../lib/vagasMotorista';

type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; contrato: DetalheContrato | null };

const dataBR = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

function Registro({ rotulo, r }: { rotulo: string; r: PresencaDoDia['entrada'] }) {
  if (!r) return <span className="text-slate-500">{rotulo}: —</span>;
  const extras = [r.comFoto ? 'com foto' : null, r.posicao ? (rotuloDistancia(r.distanciaMetros) || 'com localização') : null].filter(Boolean);
  return <span>{rotulo}: <strong className="text-tinta">{r.hora}</strong>{extras.length ? <span className="text-slate-600"> · {extras.join(' · ')}</span> : null}</span>;
}

function PainelRegistro({ tipo, ocupado, aoConfirmar, aoCancelar }: {
  tipo: TipoPresenca;
  ocupado: boolean;
  aoConfirmar: (opcoes: { arquivo: File | null; comLocal: boolean }) => void;
  aoCancelar: () => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [comLocal, setComLocal] = useState(true);
  const nome = tipo === 'entrada' ? 'entrada' : 'saída';
  function enviar(e: FormEvent) {
    e.preventDefault();
    aoConfirmar({ arquivo, comLocal });
  }
  return (
    <form aria-label={`Registrar ${nome}`} onSubmit={enviar} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      {/* Botão próprio: o do navegador mostra textos em inglês ("Choose File"). */}
      <div className="flex flex-col gap-2 text-sm">
        <span className="font-semibold text-tinta">Foto do local (opcional)</span>
        <label className={`${estiloBotao.secundario} cursor-pointer focus-within:ring-2 focus-within:ring-marinho`}>
          <Camera size={18} aria-hidden="true" />
          {arquivo ? 'Trocar foto' : 'Tirar ou escolher foto'}
          <input type="file" accept="image/*" capture="environment" onChange={e => setArquivo(e.target.files?.[0] || null)} className="sr-only" />
        </label>
        {arquivo && (
          <p className="flex flex-wrap items-center gap-2 text-slate-700">
            Foto escolhida: <span className="break-all font-semibold">{arquivo.name}</span>
            <button type="button" onClick={() => setArquivo(null)} className="font-semibold text-marinho underline underline-offset-2">Remover</button>
          </p>
        )}
      </div>
      <label className="flex min-h-12 items-center gap-3 text-sm text-tinta">
        <input type="checkbox" checked={comLocal} onChange={e => setComLocal(e.target.checked)} className="h-5 w-5 accent-marinho" />
        Enviar minha localização agora
      </label>
      <p className="text-xs text-slate-600">A hora é a do servidor. Foto e localização ajudam a empresa a confirmar o serviço e ficam visíveis só para ela e para a equipe do FRETOGO.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={ocupado} className={estiloBotao.principal}>{ocupado ? 'Registrando…' : `Confirmar ${nome}`}</button>
        <button type="button" disabled={ocupado} onClick={aoCancelar} className={estiloBotao.secundario}>Voltar</button>
      </div>
    </form>
  );
}

export default function MeuContrato() {
  const { vagaId = '' } = useParams();
  const { pathname } = useLocation();
  const servicos = useServicosContratos();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [registrando, setRegistrando] = useState<TipoPresenca | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro' | 'atencao'; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    try {
      setLeitura({ estado: 'ok', contrato: await servicos.lerMeuContrato(vagaId) });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível abrir o contrato agora.') });
    }
  }, [servicos, vagaId]);

  useEffect(() => { void carregar(); }, [carregar]);

  const tipoDaRota = pathname.startsWith('/vagas/motorista') ? 'motorista' : 'ajudante';
  const voltar = { para: `/vagas/${tipoDaRota}`, rotulo: tipoDaRota === 'motorista' ? 'Vagas' : 'Serviços' };

  if (leitura.estado === 'carregando') return <Pagina titulo="Meu contrato" voltar={voltar}><Carregando texto="Abrindo o contrato…" /></Pagina>;
  if (leitura.estado === 'erro') {
    return (
      <Pagina titulo="Meu contrato" voltar={voltar}>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
      </Pagina>
    );
  }
  const c = leitura.contrato;
  const mensagemDoEvento = (evento: string) => ({
    confirmado: 'Contrato assinado pelas duas partes. Sua presença está confirmada.',
    recusado: 'Você recusou o contrato. A empresa foi avisada.',
    aditivo_assinado: 'Aditivo assinado. O contrato foi atualizado.',
    aditivo_recusado: 'Aditivo recusado. Continua valendo a versão anterior.',
  } as Record<string, string>)[evento];
  // CONT-1: escolhido pela empresa, com contrato para assinar.
  if (c && c.status === 'selecionada') {
    return (
      <Pagina titulo="Meu contrato" subtitulo={`${c.titulo} · ${c.organizacaoNome}`} voltar={voltar}>
        <Aviso tom="ok">A empresa escolheu você. A contratação só vale depois que as duas partes assinarem o contrato.</Aviso>
        {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
        <ContratoDigital vagaId={vagaId} papel="profissional" aoMudar={evento => {
          const texto = mensagemDoEvento(evento);
          if (texto) setMensagem({ tom: 'ok', texto });
          void carregar();
        }} />
      </Pagina>
    );
  }
  if (!c || !['confirmada', 'concluida'].includes(c.status)) {
    return (
      <Pagina titulo="Meu contrato" voltar={voltar}>
        <Aviso>{mensagem ? mensagem.texto : 'O contrato aparece aqui depois que a empresa escolhe você.'}</Aviso>
        <Link to={voltar.para} className={estiloBotao.secundario}>Ver minhas candidaturas</Link>
      </Pagina>
    );
  }

  const agora = Date.now();
  const hojeIso = momentoLocal(agora).data;
  const hoje = c.presencas.find(p => p.data === hojeIso) || null;
  const situacao = situacaoDeHoje(c.vaga, c.status, hoje, agora);

  async function registrar(tipo: TipoPresenca, opcoes: { arquivo: File | null; comLocal: boolean }) {
    setMensagem(null);
    setOcupado(true);
    try {
      const [foto, posicao] = await Promise.all([
        opcoes.arquivo ? prepararFotoPresenca(opcoes.arquivo) : Promise.resolve(null),
        opcoes.comLocal ? lerPosicaoAtual() : Promise.resolve(null),
      ]);
      const r = await servicos.registrarPresenca(vagaId, tipo, { ...(foto ? { foto } : {}), ...(posicao ? { posicao } : {}) });
      const distancia = rotuloDistancia(r.distanciaMetros);
      const semLocal = opcoes.comLocal && !posicao ? ' Não conseguimos a sua localização; o registro valeu mesmo assim.' : '';
      setMensagem({ tom: semLocal ? 'atencao' : 'ok', texto: `${tipo === 'entrada' ? 'Entrada' : 'Saída'} registrada às ${r.hora}${distancia ? `, ${distancia}` : ''}.${semLocal}` });
      setRegistrando(null);
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  async function avaliar(avaliacao: { nota: number; comentario: string }) {
    setMensagem(null);
    setOcupado(true);
    try {
      await servicos.avaliar(vagaId, avaliacao);
      setMensagem({ tom: 'ok', texto: 'Obrigado! Sua avaliação foi enviada.' });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  const horario = c.vaga.horario ? `${c.vaga.horario.inicio} às ${c.vaga.horario.fim}` : '—';

  return (
    <Pagina titulo="Meu contrato" subtitulo={`${c.titulo} · ${c.organizacaoNome}`} voltar={voltar}>
      <div className="flex flex-wrap items-center gap-2">
        <Selo tom={c.status === 'concluida' ? 'neutro' : 'ok'}>{NOME_STATUS_CANDIDATURA[c.status as keyof typeof NOME_STATUS_CANDIDATURA] || c.status}</Selo>
        <span className="text-sm text-slate-600">{c.contrato.presenca.completos} dia(s) completo(s)</span>
      </div>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}

      <section aria-labelledby="titulo-hoje" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="titulo-hoje" className="flex items-center gap-2 text-lg font-black text-marinho"><Clock size={20} aria-hidden="true" /> Hoje, {rotuloDia(hojeIso)}</h2>
        {hoje && (
          <p className="mt-2 flex flex-col gap-1 text-sm text-slate-700">
            <Registro rotulo="Entrada" r={hoje.entrada} />
            <Registro rotulo="Saída" r={hoje.saida} />
          </p>
        )}
        <div className="mt-3">
          {situacao.acao === 'nenhuma' ? (
            <p className="flex items-start gap-2 text-sm font-semibold text-slate-700">
              {c.status === 'concluida' || (hoje?.entrada && hoje.saida) ? <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-700" /> : null}
              {situacao.texto}
            </p>
          ) : registrando === situacao.acao ? (
            <PainelRegistro tipo={situacao.acao} ocupado={ocupado} aoCancelar={() => setRegistrando(null)} aoConfirmar={o => void registrar(situacao.acao as TipoPresenca, o)} />
          ) : (
            <button type="button" onClick={() => setRegistrando(situacao.acao as TipoPresenca)} className={`${estiloBotao.principal} w-full min-h-14 text-base`}>
              {situacao.acao === 'entrada' ? 'Registrar entrada' : 'Registrar saída'}
            </button>
          )}
        </div>
      </section>

      {c.status === 'concluida' && (
        c.contrato.avaliacaoDoProfissional
          ? <AvaliacaoFeita rotulo="Sua avaliação da empresa" avaliacao={c.contrato.avaliacaoDoProfissional} />
          : <FormularioAvaliacao titulo="Como foi trabalhar com esta empresa?" ajuda="Sua nota ajuda outros profissionais. A empresa vê a nota e o comentário." ocupado={ocupado} aoEnviar={a => void avaliar(a)} />
      )}
      {c.status === 'concluida' && c.contrato.avaliacaoDaEmpresa && <AvaliacaoFeita rotulo="A empresa avaliou você" avaliacao={c.contrato.avaliacaoDaEmpresa} />}

      <ContratoDigital vagaId={vagaId} papel="profissional" aoMudar={evento => {
        const texto = mensagemDoEvento(evento);
        if (texto) setMensagem({ tom: 'ok', texto });
        void carregar();
      }} />

      <section aria-labelledby="titulo-onde" className="rounded-2xl border border-slate-200 bg-white px-4 pt-4 shadow-sm">
        <h2 id="titulo-onde" className="flex items-center gap-2 text-lg font-black text-marinho"><MapPin size={20} aria-hidden="true" /> Onde e quando</h2>
        <dl>
          <Info rotulo="Endereço">{c.local?.endereco || `${c.cidade}/${c.uf}`}</Info>
          {c.local?.contato && <Info rotulo="Contato no local">{c.local.contato}</Info>}
          <Info rotulo="Período">{dataBR(c.vaga.inicio)} a {dataBR(c.vaga.fim)}</Info>
          <Info rotulo="Horário">{horario}</Info>
        </dl>
      </section>

      <section aria-labelledby="titulo-dias" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="titulo-dias" className="text-lg font-black text-marinho">Dias registrados</h2>
        {c.presencas.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Nenhum dia registrado ainda. No dia do serviço, registre a entrada ao chegar.</p>
        ) : (
          <ul className="mt-2 flex flex-col divide-y divide-slate-200">
            {c.presencas.map(p => (
              <li key={p.data} aria-label={`Dia ${p.data}`} className="flex flex-col gap-1 py-3 text-sm">
                <span className="font-bold text-tinta">{rotuloDia(p.data)}</span>
                <Registro rotulo="Entrada" r={p.entrada} />
                <Registro rotulo="Saída" r={p.saida} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Pagina>
  );
}
