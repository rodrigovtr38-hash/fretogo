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
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosAjudantes } from '../../context/ajudantesContexto';
import type { RespostaCandidatura } from '../../context/vagasContexto';
import { mensagemDeErro } from '../../lib/empresa';
import { FUNCOES_PRESTADOR, NOME_FUNCAO } from '../../lib/prestador';
import {
  CANDIDATURA_ATIVA,
  NOME_ALIMENTACAO_VAGA,
  NOME_DIA_CURTO,
  NOME_EPI,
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
import { Aviso, Pagina, Secao, Selecao, Selo, estiloBotao } from '../empresa/ui';

type Dados = { perfil: PerfilAjudante | null; vagas: VagaAjudante[]; candidaturas: CandidaturaAjudante[] };
type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | ({ estado: 'ok' } & Dados);

function distanciaDaVaga(perfil: PerfilAjudante, vaga: VagaAjudante): number | null {
  const { lat, lng } = perfil.regiao;
  if (lat === null || lng === null || !vaga.localAproximado) return null;
  return distanciaKm({ lat, lng }, vaga.localAproximado);
}

function CartaoVaga({ vaga, perfil, motivo, jaCandidatou, ocupado, aoCandidatar }: {
  vaga: VagaAjudante;
  perfil: PerfilAjudante;
  motivo: string | null;
  jaCandidatou: boolean;
  ocupado: boolean;
  aoCandidatar: () => void;
}) {
  const km = distanciaDaVaga(perfil, vaga);
  return (
    <li aria-label={vaga.titulo} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-white">{vaga.titulo}</p>
          <p className="text-xs text-slate-400">{vaga.organizacaoNome} · {vaga.cidade}/{vaga.uf}{km !== null ? ` · a ${km} km de você` : ''}</p>
        </div>
        <Selo tom={motivo ? 'neutro' : 'ok'}>{reais(vaga.remuneracao.valorDiaria)} / dia</Selo>
      </div>
      <dl className="grid grid-cols-1 gap-1 text-sm text-slate-300 sm:grid-cols-2">
        <div><dt className="inline text-slate-500">Período: </dt><dd className="inline">{periodo(vaga)} ({vaga.dias} dia{vaga.dias > 1 ? 's' : ''} de trabalho)</dd></div>
        <div><dt className="inline text-slate-500">Turno: </dt><dd className="inline">{vaga.turno.inicio} às {vaga.turno.fim} · {vaga.diasDaSemana.map(d => NOME_DIA_CURTO[d]).join(', ')}</dd></div>
        <div><dt className="inline text-slate-500">Você recebe no período: </dt><dd className="inline font-semibold text-white">{reais(vaga.remuneracao.porProfissional)}</dd></div>
        <div><dt className="inline text-slate-500">Vagas: </dt><dd className="inline">{vaga.quantidade - vaga.selecionados} de {vaga.quantidade}</dd></div>
        <div><dt className="inline text-slate-500">Atividades: </dt><dd className="inline">{vaga.funcoes.map(f => NOME_FUNCAO[f] || f).join(', ')}</dd></div>
        <div><dt className="inline text-slate-500">Alimentação: </dt><dd className="inline">{NOME_ALIMENTACAO_VAGA[vaga.alimentacao] || '—'}</dd></div>
        <div><dt className="inline text-slate-500">Transporte: </dt><dd className="inline">{NOME_TRANSPORTE_VAGA[vaga.transporte] || '—'}</dd></div>
        {vaga.epis.length > 0 && (
          <div><dt className="inline text-slate-500">EPIs: </dt><dd className="inline">{vaga.epis.map(e => NOME_EPI[e] || e).join(', ')} ({vaga.episFornecidos ? 'a empresa fornece' : 'leve os seus'})</dd></div>
        )}
      </dl>
      {vaga.descricao && <p className="text-sm text-slate-300">{vaga.descricao}</p>}
      {vaga.requisitos && <p className="text-sm text-slate-300">Requisitos: {vaga.requisitos}</p>}
      <p className="text-xs text-slate-500">O endereço exato aparece depois da seleção. O pagamento, por enquanto, é combinado direto com a empresa.</p>
      {jaCandidatou ? (
        <p className="text-sm font-semibold text-cyan-200">Você já se candidatou. Acompanhe em "Minhas candidaturas".</p>
      ) : motivo ? (
        <p className="text-sm text-amber-200">{motivo}</p>
      ) : (
        <button type="button" disabled={ocupado} onClick={aoCandidatar} className={estiloBotao.principal}>Tenho interesse</button>
      )}
    </li>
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
  const tom = selecionado ? 'ok' : c.status === 'enviada' ? 'atencao' : 'neutro';
  return (
    <li aria-label={`Candidatura ${c.vaga.titulo}`} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-white">{c.vaga.titulo}</p>
          <p className="text-xs text-slate-400">
            {c.vaga.organizacaoNome} · {c.vaga.cidade}/{c.vaga.uf} · {periodo(c.vaga)} · {c.vaga.turno.inicio} às {c.vaga.turno.fim}
            {c.vaga.valorDiaria !== null ? ` · ${reais(c.vaga.valorDiaria)} / dia` : ''}
          </p>
        </div>
        <Selo tom={tom}>{NOME_STATUS_CANDIDATURA[c.status]}</Selo>
      </div>
      {c.status === 'selecionada' && <Aviso tom="ok">A empresa escolheu você. Confirme que vai trabalhar nesse serviço.</Aviso>}
      {selecionado && local && (
        <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200">
          Apresentar-se em: <strong>{local.endereco}</strong>{local.contato ? ` · Contato: ${local.contato}` : ''}
        </p>
      )}
      {CANDIDATURA_ATIVA.includes(c.status) && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {c.status === 'selecionada' && <button type="button" disabled={ocupado} onClick={() => aoResponder('confirmar')} className={estiloBotao.principal}>Confirmar</button>}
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
  const [funcao, setFuncao] = useState('');
  const [soAptas, setSoAptas] = useState(false);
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

  const vagasFiltradas = useMemo(() => {
    if (leitura.estado !== 'ok' || !leitura.perfil) return [];
    const perfil = leitura.perfil;
    return leitura.vagas
      .filter(v => !funcao || (v.funcoes as string[]).includes(funcao))
      .filter(v => !soAptas || motivoDeInelegibilidadeAjudante(perfil, v) === null);
  }, [leitura, funcao, soAptas]);

  async function agir(acao: () => Promise<void>, texto: string) {
    setMensagem(null);
    setOcupado(true);
    try {
      await acao();
      setMensagem({ tom: 'ok', texto });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  const voltar = { para: '/inicio', rotulo: 'Início' };
  const titulo = 'Serviços para ajudante';
  if (leitura.estado === 'carregando') return <Pagina titulo={titulo} voltar={voltar}><p role="status" className="text-sm text-slate-300">Carregando serviços…</p></Pagina>;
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
        <p className="text-sm text-slate-300">Para ver os serviços, faça primeiro o seu cadastro de prestador: atividades, região, distância e dias em que pode trabalhar.</p>
        <Link to="/perfil/prestador" className={estiloBotao.principal}>Fazer meu cadastro</Link>
      </Pagina>
    );
  }

  const { perfil, candidaturas } = leitura;
  const candidatou = new Set(candidaturas.map(c => c.vagaId));
  const ativas = candidaturas.filter(c => CANDIDATURA_ATIVA.includes(c.status));
  const encerradas = candidaturas.filter(c => !CANDIDATURA_ATIVA.includes(c.status));
  const emAnalise = perfil.verificacao.status !== 'aprovada';
  const motivoGeral = emAnalise ? motivoDeInelegibilidadeAjudante(perfil, { funcoes: [], localAproximado: null, diasDaSemana: [], turno: { inicio: '00:00', fim: '00:00' } }) : null;

  return (
    <Pagina titulo={titulo} subtitulo="Carga, descarga, conferência e outras atividades. Só aparecem serviços para ajudante." voltar={voltar}>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {motivoGeral && (
        <Aviso>
          {motivoGeral} Você já pode ver os serviços; a candidatura libera depois da aprovação.{' '}
          <Link to="/perfil/prestador" className="font-bold underline">Ver meu cadastro</Link>
        </Aviso>
      )}

      <Secao titulo="Minhas candidaturas">
        {ativas.length === 0 && encerradas.length === 0 && <p className="text-sm text-slate-300">Você ainda não se candidatou.</p>}
        {ativas.length > 0 && (
          <ul>
            {ativas.map(c => (
              <MinhaCandidatura key={c.id} c={c} ocupado={ocupado}
                aoResponder={r => void agir(() => servicos.responderCandidatura(c.vagaId, r), r === 'confirmar' ? 'Presença confirmada. Bom trabalho!' : 'Você desistiu do serviço.')} />
            ))}
          </ul>
        )}
        {encerradas.length > 0 && (
          <details className="mt-2 text-sm text-slate-300">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">Encerradas ({encerradas.length})</summary>
            <ul>{encerradas.map(c => <MinhaCandidatura key={c.id} c={c} ocupado={ocupado} aoResponder={() => undefined} />)}</ul>
          </details>
        )}
      </Secao>

      <Secao titulo="Serviços abertos">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Selecao nome="filtroFuncao" rotulo="Atividade" valor={funcao} aoMudar={setFuncao}
            opcoes={[{ valor: '', rotulo: 'Todas' }, ...FUNCOES_PRESTADOR.map(f => ({ valor: f, rotulo: NOME_FUNCAO[f] }))]} />
          <label className="flex min-h-12 items-center gap-2 text-sm text-slate-200">
            <input type="checkbox" checked={soAptas} onChange={e => setSoAptas(e.target.checked)} className="h-5 w-5" />
            Só os que posso me candidatar
          </label>
        </div>
        {vagasFiltradas.length === 0 && <p className="text-sm text-slate-300">Nenhum serviço aberto com esses filtros agora.</p>}
        {vagasFiltradas.length > 0 && (
          <ul>
            {vagasFiltradas.map(v => (
              <CartaoVaga key={v.id} vaga={v} perfil={perfil} motivo={motivoDeInelegibilidadeAjudante(perfil, v)} jaCandidatou={candidatou.has(v.id)} ocupado={ocupado}
                aoCandidatar={() => void agir(() => servicos.candidatar(v.id), `Candidatura enviada para "${v.titulo}". A empresa vai analisar.`)} />
            ))}
          </ul>
        )}
      </Secao>
    </Pagina>
  );
}
