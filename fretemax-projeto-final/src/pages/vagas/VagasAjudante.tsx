// =========================================================
// NOME DO ARQUIVO: src/pages/vagas/VagasAjudante.tsx
// Fase E3 (T9): /vagas/ajudante, o feed exclusivo do ajudante (prestador).
// - Só vagas do tipo ajudante (as regras recusam o feed a quem não tem a
//   atividade prestador; motorista sem veículo e transportador não veem).
// - Cada cartão mostra a diária, quanto a pessoa recebe no período, a
//   distância e se pode se candidatar; se não pode, diz por quê
//   (motivoDeInelegibilidadeAjudante; o servidor confere de novo).
// - "Minhas candidaturas": situação, confirmar, desistir e, depois da
//   seleção, o endereço e o contato da empresa.
// O cadastro é o perfil de prestador (/perfil/prestador, etapa 1.4).
// Etapa UX-3: abas "Serviços" e "Minhas candidaturas", filtros rápidos
// (quando, ordem, atividade), cartão resumido e detalhe em tela cheia com
// "Tenho interesse" fixo (src/components/oportunidades/Feed.tsx).
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';

import { useServicosAjudantes } from '../../context/ajudantesContexto';
import type { RespostaCandidatura } from '../../context/vagasContexto';
import { mensagemDeErro } from '../../lib/empresa';
import { notaCurta, textoReputacao } from '../../lib/contrato';
import type { ResumoReputacao } from '../../context/contratosContexto';
import { useReputacaoDasEmpresas } from '../../hooks/useReputacao';
import { useAgendaConfirmada } from '../../hooks/useAgenda';
import { LIMITE_CONTRATOS_ATIVOS, conflitoNaAgenda } from '../../lib/agenda';
import { FUNCOES_PRESTADOR, NOME_FUNCAO } from '../../lib/prestador';
import {
  CANDIDATURA_ATIVA,
  NOME_ALIMENTACAO_VAGA,
  NOME_DIA_CURTO,
  NOME_EPI,
  NOME_ESFORCO,
  NOME_SEGMENTO,
  DESCRICAO_ESFORCO,
  ESFORCOS,
  SEGMENTOS,
  NOME_STATUS_CANDIDATURA,
  NOME_TRANSPORTE_VAGA,
  distanciaKm,
  motivoDeInelegibilidadeAjudante,
  periodo,
  reais,
  type CandidaturaAjudante,
  type PerfilAjudante,
  type VagaAjudante,
} from '../../lib/vagasAjudante';
import { Aviso, Marcacao, Pagina, Selecao, Selo, estiloBotao } from '../empresa/ui';
import { Carregando } from '../../ui';
import { Abas, CartaoOportunidade, Chips, DetalheOportunidade, Info, PainelAba, type TomSituacao } from '../../components/oportunidades/Feed';
import {
  NOME_ORDEM, OPCOES_DURACAO, combinaComPreferencias, OPCOES_QUANDO, OPCOES_TURNO, aconteceEm, dataLocalISO, naDuracao, noTurno, ordenarVagas, rotuloDias,
  type FaixaDuracao, type FaixaTurno, type Ordem, type Quando,
} from '../../lib/feedOportunidades';

type Dados = { perfil: PerfilAjudante | null; vagas: VagaAjudante[]; candidaturas: CandidaturaAjudante[] };
type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | ({ estado: 'ok' } & Dados);

function distanciaDaVaga(perfil: PerfilAjudante, vaga: VagaAjudante): number | null {
  const { lat, lng } = perfil.regiao;
  if (lat === null || lng === null || !vaga.localAproximado) return null;
  return distanciaKm({ lat, lng }, vaga.localAproximado);
}

function situacaoNaVaga(motivo: string | null, jaCandidatou: boolean, conflito: string | null = null): { tom: TomSituacao; texto: string } {
  if (jaCandidatou) return { tom: 'info', texto: 'Você se candidatou' };
  // CONT-3: a vaga continua no feed; o cartão só avisa que choca com a agenda.
  if (conflito && motivo === conflito) return { tom: 'atencao', texto: 'Choca com um contrato seu' };
  if (motivo) return { tom: 'atencao', texto: 'Não disponível para você' };
  return { tom: 'ok', texto: 'Você pode se candidatar' };
}

function CartaoVaga({ vaga, perfil, nota, motivo, conflito = null, jaCandidatou, aoAbrir }: {
  vaga: VagaAjudante;
  perfil: PerfilAjudante;
  nota: ResumoReputacao | null | undefined;
  motivo: string | null;
  conflito?: string | null;
  jaCandidatou: boolean;
  aoAbrir: () => void;
}) {
  const km = distanciaDaVaga(perfil, vaga);
  const restantes = vaga.quantidade - vaga.selecionados;
  return (
    <CartaoOportunidade
      titulo={vaga.titulo}
      empresa={vaga.organizacaoNome}
      local={`${vaga.cidade}/${vaga.uf}`}
      destaque={{ valor: reais(vaga.remuneracao.valorDiaria), legenda: 'por dia' }}
      etiquetas={[
        ...(km !== null ? [`a ${km} km de você`] : []),
        ...(combinaComPreferencias({ turnoInicio: vaga.turno.inicio, dias: vaga.dias }, perfil.preferencias) ? ['Combina com você'] : []),
        ...(notaCurta(nota) ? [notaCurta(nota)!] : []),
        periodo(vaga),
        `${vaga.turno.inicio} às ${vaga.turno.fim}`,
        rotuloDias(vaga.dias),
        ...(vaga.segmento ? [NOME_SEGMENTO[vaga.segmento]] : []),
        ...(vaga.esforco ? [NOME_ESFORCO[vaga.esforco]] : []),
        `${restantes} de ${vaga.quantidade} vaga${vaga.quantidade > 1 ? 's' : ''}`,
      ]}
      situacao={situacaoNaVaga(motivo, jaCandidatou, conflito)}
      aoAbrir={aoAbrir}
    />
  );
}

function DetalheVaga({ vaga, perfil, nota, motivo, conflito = null, jaCandidatou, ocupado, aoCandidatar, aoFechar, aoVerCandidaturas }: {
  vaga: VagaAjudante;
  perfil: PerfilAjudante;
  nota: ResumoReputacao | null | undefined;
  motivo: string | null;
  conflito?: string | null;
  jaCandidatou: boolean;
  ocupado: boolean;
  aoCandidatar: () => void;
  aoFechar: () => void;
  aoVerCandidaturas: () => void;
}) {
  const km = distanciaDaVaga(perfil, vaga);
  const restantes = vaga.quantidade - vaga.selecionados;
  const rodape = jaCandidatou ? (
    <button type="button" onClick={aoVerCandidaturas} className={`${estiloBotao.secundario} w-full`}>Já se candidatou · Ver candidaturas</button>
  ) : conflito && motivo === conflito ? (
    <p className="text-sm font-semibold text-amber-900">Candidatura indisponível: o horário choca com um contrato seu.</p>
  ) : motivo ? (
    <p className="text-sm font-semibold text-amber-900">{motivo}</p>
  ) : (
    <button type="button" disabled={ocupado} onClick={aoCandidatar} className={`${estiloBotao.principal} w-full min-h-14 text-base`}>Tenho interesse</button>
  );
  return (
    <DetalheOportunidade titulo={vaga.titulo} subtitulo={`${vaga.organizacaoNome} · ${vaga.cidade}/${vaga.uf}`} rotuloVoltar="Voltar aos serviços" aoFechar={aoFechar} rodape={rodape}>
      {conflito && !jaCandidatou && (
        <section aria-label="Conflito de agenda" className="mb-4 rounded-2xl border border-amber-500/40 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-bold">Este serviço choca com a sua agenda</p>
          <p className="mt-1">{conflito}</p>
          <p className="mt-1 text-xs">Outros dias e horários continuam disponíveis no feed.</p>
        </section>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-amarelo-claro p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-marinho">Diária</p>
          <p className="mt-1 text-2xl font-black text-marinho">{reais(vaga.remuneracao.valorDiaria)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Você recebe no período</p>
          <p className="mt-1 text-2xl font-black text-tinta">{reais(vaga.remuneracao.porProfissional)}</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-600">O pagamento, por enquanto, é combinado direto com a empresa.</p>

      <dl className="mt-4 rounded-2xl bg-white px-4 shadow-sm">
        <Info rotulo="Avaliação da empresa">{textoReputacao(nota)}</Info>
        <Info rotulo="Quando">{periodo(vaga)} · {rotuloDias(vaga.dias)} de trabalho</Info>
        <Info rotulo="Turno">{vaga.turno.inicio} às {vaga.turno.fim} · {vaga.diasDaSemana.map(d => NOME_DIA_CURTO[d]).join(', ')}</Info>
        <Info rotulo="Atividades">{vaga.funcoes.map(f => NOME_FUNCAO[f] || f).join(', ')}</Info>
        {vaga.segmento && <Info rotulo="Segmento">{NOME_SEGMENTO[vaga.segmento]}</Info>}
        {vaga.esforco && <Info rotulo="Esforço físico">{NOME_ESFORCO[vaga.esforco]}. {DESCRICAO_ESFORCO[vaga.esforco]}</Info>}
        <Info rotulo="Vagas">{restantes} de {vaga.quantidade}</Info>
        <Info rotulo="Alimentação">{NOME_ALIMENTACAO_VAGA[vaga.alimentacao] || '—'}</Info>
        <Info rotulo="Transporte">{NOME_TRANSPORTE_VAGA[vaga.transporte] || '—'}</Info>
        {vaga.epis.length > 0 && <Info rotulo="EPIs">{vaga.epis.map(e => NOME_EPI[e] || e).join(', ')} ({vaga.episFornecidos ? 'a empresa fornece' : 'leve os seus'})</Info>}
      </dl>

      {(vaga.descricao || vaga.requisitos) && (
        <div className="mt-4 rounded-2xl bg-white p-4 text-sm text-slate-800 shadow-sm">
          {vaga.descricao && <p className="whitespace-pre-line">{vaga.descricao}</p>}
          {vaga.requisitos && <p className={vaga.descricao ? 'mt-3' : ''}><strong>Requisitos:</strong> {vaga.requisitos}</p>}
        </div>
      )}

      <div className="mt-4 flex items-start gap-3 rounded-2xl border border-dashed border-marinho/40 bg-white p-4">
        <MapPin size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-marinho" />
        <p className="text-sm text-slate-800">
          <strong>Região de {vaga.cidade}/{vaga.uf}</strong>{km !== null ? `, a ${km} km de você` : ''}.
          <span className="block text-slate-600">O endereço exato aparece depois que a empresa escolher você.</span>
        </p>
      </div>
    </DetalheOportunidade>
  );
}

function MinhaCandidatura({ c, ocupado, aoResponder }: { c: CandidaturaAjudante; ocupado: boolean; aoResponder: (r: RespostaCandidatura) => void }) {
  const servicos = useServicosAjudantes();
  const [local, setLocal] = useState<{ endereco: string; contato: string | null } | null>(null);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const selecionado = c.status === 'selecionada' || c.status === 'confirmada';
  useEffect(() => {
    if (!selecionado) return;
    servicos.lerLocalDaVagaAjudante(c.vagaId).then(setLocal).catch(() => setLocal(null));
  }, [servicos, c.vagaId, selecionado]);
  const emContrato = c.status === 'confirmada' || c.status === 'concluida';
  // E4-1: depois do primeiro dia registrado, desistir é com a empresa.
  const jaComecou = (c.contrato?.presenca.dias ?? 0) > 0;
  const tom = selecionado ? 'ok' : c.status === 'enviada' ? 'atencao' : 'neutro';
  return (
    <li aria-label={`Candidatura ${c.vaga.titulo}`} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{c.vaga.titulo}</p>
          <p className="text-xs text-slate-600">
            {c.vaga.organizacaoNome} · {c.vaga.cidade}/{c.vaga.uf} · {periodo(c.vaga)} · {c.vaga.turno.inicio} às {c.vaga.turno.fim}
            {c.vaga.valorDiaria !== null ? ` · ${reais(c.vaga.valorDiaria)} / dia` : ''}
          </p>
        </div>
        <Selo tom={tom}>{NOME_STATUS_CANDIDATURA[c.status]}</Selo>
      </div>
      {c.status === 'selecionada' && <Aviso tom="ok">A empresa escolheu você. Leia e assine o contrato digital para confirmar.</Aviso>}
      {selecionado && local && (
        <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800">
          Apresentar-se em: <strong>{local.endereco}</strong>{local.contato ? ` · Contato: ${local.contato}` : ''}
        </p>
      )}
      {emContrato && (
        <Link to={`/vagas/ajudante/contrato/${c.vagaId}`} className={estiloBotao.principal}>
          {c.status === 'concluida' ? 'Ver contrato e avaliar' : 'Abrir meu contrato'}
        </Link>
      )}
      {jaComecou && c.status === 'confirmada' && <p className="text-xs text-slate-600">Você já começou este serviço. Para encerrar antes do fim, fale com a empresa.</p>}
      {CANDIDATURA_ATIVA.includes(c.status) && !jaComecou && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {c.status === 'selecionada' && <Link to={`/vagas/ajudante/contrato/${c.vagaId}`} className={estiloBotao.principal}>Ler e assinar o contrato</Link>}
          {!confirmarSaida && <button type="button" disabled={ocupado} onClick={() => setConfirmarSaida(true)} className={estiloBotao.perigo}>Desistir</button>}
          {confirmarSaida && (
            <>
              <button type="button" disabled={ocupado} onClick={() => aoResponder('desistir')} className={estiloBotao.perigo}>Confirmar desistência</button>
              <button type="button" disabled={ocupado} onClick={() => setConfirmarSaida(false)} className={estiloBotao.secundario}>Voltar</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default function VagasAjudante() {
  const servicos = useServicosAjudantes();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [aba, setAba] = useState<'servicos' | 'candidaturas' | null>(null);
  const [quando, setQuando] = useState<Quando>('todos');
  const [ordem, setOrdem] = useState<Ordem>('cedo');
  const [funcao, setFuncao] = useState('');
  const [soAptas, setSoAptas] = useState(false);
  const [turno, setTurno] = useState<FaixaTurno>('todos');
  const [duracao, setDuracao] = useState<FaixaDuracao>('todas');
  const [segmento, setSegmento] = useState('');
  const [esforco, setEsforco] = useState('');
  const filtrosExtras = [turno !== 'todos', duracao !== 'todas', Boolean(segmento), Boolean(esforco)].filter(Boolean).length;
  const [aberta, setAberta] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    try {
      const perfil = await servicos.meuPerfilAjudante();
      if (!perfil) { setLeitura({ estado: 'ok', perfil: null, vagas: [], candidaturas: [] }); return; }
      const [vagas, candidaturas] = await Promise.all([servicos.feedVagasAjudante(), servicos.minhasCandidaturasAjudante()]);
      setLeitura({ estado: 'ok', perfil, vagas, candidaturas });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar os serviços agora.') });
    }
  }, [servicos]);

  useEffect(() => { void carregar(); }, [carregar]);

  // CONT-3: contratos confirmados (as duas modalidades) para avisar conflito de agenda.
  const agenda = useAgendaConfirmada(leitura);
  const conflitoDe = useCallback((v: Parameters<typeof conflitoNaAgenda>[0]) => conflitoNaAgenda(v, agenda), [agenda]);

  const vagasFiltradas = useMemo(() => {
    if (leitura.estado !== 'ok' || !leitura.perfil) return [];
    const perfil = leitura.perfil;
    const hoje = dataLocalISO(new Date());
    const filtradas = leitura.vagas
      .filter(v => aconteceEm(v, quando, hoje))
      .filter(v => !funcao || (v.funcoes as string[]).includes(funcao))
      .filter(v => noTurno(v.turno.inicio, turno))
      .filter(v => naDuracao(v.dias, duracao))
      .filter(v => !segmento || v.segmento === segmento)
      .filter(v => !esforco || v.esforco === esforco)
      .filter(v => !soAptas || (motivoDeInelegibilidadeAjudante(perfil, v) === null && conflitoDe(v) === null));
    return ordenarVagas(filtradas, ordem, { distancia: v => distanciaDaVaga(perfil, v), valor: v => v.remuneracao.valorDiaria });
  }, [leitura, quando, funcao, soAptas, ordem, turno, duracao, segmento, esforco, conflitoDe]);
  const notas = useReputacaoDasEmpresas(leitura.estado === 'ok' ? leitura.vagas.map(v => v.organizacaoId) : []);

  async function agir(acao: () => Promise<void>, texto: string, depois?: () => void) {
    setMensagem(null);
    setOcupado(true);
    try {
      await acao();
      setMensagem({ tom: 'ok', texto });
      depois?.();
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  const voltar = { para: '/inicio', rotulo: 'Início' };
  const titulo = 'Serviços para ajudante';
  if (leitura.estado === 'carregando') return <Pagina titulo={titulo} voltar={voltar}><Carregando texto="Carregando serviços…" /></Pagina>;
  if (leitura.estado === 'erro') {
    return (
      <Pagina titulo={titulo} voltar={voltar}>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
      </Pagina>
    );
  }
  if (!leitura.perfil) {
    return (
      <Pagina titulo={titulo} voltar={voltar}>
        <p className="text-sm text-slate-700">Para ver os serviços, faça primeiro o seu cadastro de prestador: atividades, região, distância e dias em que pode trabalhar.</p>
        <Link to="/perfil/prestador" className={estiloBotao.principal}>Fazer meu cadastro</Link>
      </Pagina>
    );
  }

  const { perfil, candidaturas } = leitura;
  const candidatou = new Set(candidaturas.map(c => c.vagaId));
  const ativas = candidaturas.filter(c => CANDIDATURA_ATIVA.includes(c.status));
  const encerradas = candidaturas.filter(c => !CANDIDATURA_ATIVA.includes(c.status));
  const escolhido = ativas.filter(c => c.status === 'selecionada');
  const abaAtual = aba ?? (escolhido.length > 0 ? 'candidaturas' : 'servicos');
  const emAnalise = perfil.verificacao.status !== 'aprovada';
  const motivoGeral = emAnalise ? motivoDeInelegibilidadeAjudante(perfil, { funcoes: [], localAproximado: null, diasDaSemana: [], turno: { inicio: '00:00', fim: '00:00' } }) : null;
  const vagaAberta = aberta ? leitura.vagas.find(v => v.id === aberta) ?? null : null;

  return (
    <Pagina titulo={titulo} subtitulo="Carga, descarga, conferência e outras atividades. Só aparecem serviços para ajudante." voltar={voltar}>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {motivoGeral && (
        <Aviso>
          {motivoGeral} Você já pode ver os serviços; a candidatura libera depois da aprovação.{' '}
          <Link to="/perfil/prestador" className="font-bold underline">Ver meu cadastro</Link>
        </Aviso>
      )}
      {agenda.length >= LIMITE_CONTRATOS_ATIVOS && (
        <Aviso>
          Você tem {agenda.length} contratos em andamento, o limite do FRETOGO. Pode se candidatar, mas só assina outro contrato depois de concluir um.
        </Aviso>
      )}
      {escolhido.length > 0 && abaAtual !== 'candidaturas' && (
        <Aviso tom="ok">
          A empresa escolheu você em {escolhido.length === 1 ? 'um serviço' : `${escolhido.length} serviços`}.{' '}
          <button type="button" onClick={() => setAba('candidaturas')} className="font-bold underline">Confirmar presença</button>
        </Aviso>
      )}

      <Link to="/vagas/ajudante/contratos" className="self-end text-sm font-bold text-marinho underline underline-offset-2">Meus contratos e histórico</Link>

      <Abas<'servicos' | 'candidaturas'>
        rotulo="Serviços e candidaturas"
        ativa={abaAtual}
        aoTrocar={setAba}
        abas={[
          { id: 'servicos', rotulo: 'Serviços', contagem: vagasFiltradas.length },
          { id: 'candidaturas', rotulo: 'Candidaturas', contagem: ativas.length, alerta: escolhido.length > 0 },
        ]}
      />

      {abaAtual === 'servicos' && (
        <PainelAba id="servicos">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <Chips<Quando> rotulo="Quando" opcoes={OPCOES_QUANDO} valor={quando} aoMudar={setQuando} />
            <Chips<Ordem> rotulo="Ordenar por" opcoes={(['cedo', 'perto', 'valor'] as Ordem[]).map(o => ({ valor: o, rotulo: NOME_ORDEM[o] }))} valor={ordem} aoMudar={setOrdem} />
            <Selecao nome="filtroFuncao" rotulo="Atividade" valor={funcao} aoMudar={setFuncao}
              opcoes={[{ valor: '', rotulo: 'Todas' }, ...FUNCOES_PRESTADOR.map(f => ({ valor: f, rotulo: NOME_FUNCAO[f] }))]} />
            <details className="group" open={filtrosExtras > 0 || undefined}>
              <summary className="cursor-pointer select-none text-sm font-bold text-marinho">
                Mais filtros{filtrosExtras > 0 ? ` (${filtrosExtras})` : ''}
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                <Chips<FaixaTurno> rotulo="Turno" opcoes={OPCOES_TURNO} valor={turno} aoMudar={setTurno} />
                <Chips<FaixaDuracao> rotulo="Duração" opcoes={OPCOES_DURACAO} valor={duracao} aoMudar={setDuracao} />
                <Selecao nome="filtroSegmento" rotulo="Segmento" valor={segmento} aoMudar={setSegmento}
                  opcoes={[{ valor: '', rotulo: 'Todos' }, ...SEGMENTOS.map(x => ({ valor: x, rotulo: NOME_SEGMENTO[x] }))]} />
                <Selecao nome="filtroEsforco" rotulo="Esforço físico" valor={esforco} aoMudar={setEsforco}
                  opcoes={[{ valor: '', rotulo: 'Qualquer' }, ...ESFORCOS.map(x => ({ valor: x, rotulo: NOME_ESFORCO[x] }))]} />
              </div>
            </details>
            <Marcacao nome="soAptas" rotulo="Só os que posso me candidatar" marcado={soAptas} aoMudar={setSoAptas} />
          </div>
          {vagasFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="font-bold text-tinta">Nenhum serviço aberto com esses filtros agora.</p>
              <p className="mt-1 text-sm text-slate-600">Tente outra data ou atividade. Avisamos quando surgir um serviço perto de você.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3" aria-label="Serviços abertos">
              {vagasFiltradas.map(v => (
                <CartaoVaga key={v.id} vaga={v} perfil={perfil} nota={notas[v.organizacaoId]} motivo={motivoDeInelegibilidadeAjudante(perfil, v) ?? conflitoDe(v)} conflito={conflitoDe(v)} jaCandidatou={candidatou.has(v.id)} aoAbrir={() => setAberta(v.id)} />
              ))}
            </ul>
          )}
        </PainelAba>
      )}

      {abaAtual === 'candidaturas' && (
        <PainelAba id="candidaturas">
          {ativas.length === 0 && encerradas.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="font-bold text-tinta">Você ainda não se candidatou.</p>
              <button type="button" onClick={() => setAba('servicos')} className={`${estiloBotao.principal} mt-4`}>Ver serviços abertos</button>
            </div>
          )}
          {ativas.length > 0 && (
            <ul className="flex flex-col gap-3">
              {ativas.map(c => (
                <MinhaCandidatura key={c.id} c={c} ocupado={ocupado}
                  aoResponder={r => void agir(() => servicos.responderCandidatura(c.vagaId, r), r === 'confirmar' ? 'Presença confirmada. Bom trabalho!' : 'Você desistiu do serviço.')} />
              ))}
            </ul>
          )}
          {encerradas.length > 0 && (
            <details className="rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-700">
              <summary className="min-h-12 cursor-pointer py-3 font-semibold">Encerradas ({encerradas.length})</summary>
              <ul className="flex flex-col gap-3 pb-4">{encerradas.map(c => <MinhaCandidatura key={c.id} c={c} ocupado={ocupado} aoResponder={() => undefined} />)}</ul>
            </details>
          )}
        </PainelAba>
      )}

      {vagaAberta && (
        <DetalheVaga
          vaga={vagaAberta}
          perfil={perfil}
          nota={notas[vagaAberta.organizacaoId]}
          motivo={motivoDeInelegibilidadeAjudante(perfil, vagaAberta) ?? conflitoDe(vagaAberta)}
          conflito={conflitoDe(vagaAberta)}
          jaCandidatou={candidatou.has(vagaAberta.id)}
          ocupado={ocupado}
          aoFechar={() => setAberta(null)}
          aoVerCandidaturas={() => { setAberta(null); setAba('candidaturas'); }}
          aoCandidatar={() => void agir(() => servicos.candidatar(vagaAberta.id), `Candidatura enviada para "${vagaAberta.titulo}". A empresa vai analisar.`, () => setAberta(null))}
        />
      )}
    </Pagina>
  );
}
