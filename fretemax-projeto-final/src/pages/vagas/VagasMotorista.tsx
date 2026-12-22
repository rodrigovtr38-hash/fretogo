// =========================================================
// NOME DO ARQUIVO: src/pages/vagas/VagasMotorista.tsx
// Fase E3 (T5): /vagas/motorista, o feed exclusivo do motorista sem veículo.
// - Só vagas do tipo motorista (as regras recusam o feed a quem não tem a
//   atividade motoristaSemVeiculo; ajudante e transportador não veem).
// - Cada cartão diz se a pessoa pode se candidatar e, se não, por quê
//   (motivoDeInelegibilidade; o servidor confere de novo).
// - "Minhas candidaturas": situação, confirmar, desistir e, depois da
//   seleção, o endereço e o contato da empresa.
// Sem valores (fase E5).
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosVagas, type RespostaCandidatura } from '../../context/vagasContexto';
import { mensagemDeErro } from '../../lib/empresa';
import { NOME_CATEGORIA, NOME_COMPOSICAO } from '../../lib/frota';
import { UFS } from '../../lib/prestador';
import {
  CANDIDATURA_ATIVA,
  NOME_STATUS_CANDIDATURA,
  motivoDeInelegibilidade,
  periodo,
  type CandidaturaMotorista,
  type PerfilMotoristaSemVeiculo,
  type VagaMotorista,
} from '../../lib/vagasMotorista';
import { Aviso, Pagina, Secao, Selecao, Selo, estiloBotao } from '../empresa/ui';

type Dados = { perfil: PerfilMotoristaSemVeiculo | null; vagas: VagaMotorista[]; candidaturas: CandidaturaMotorista[] };
type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | ({ estado: 'ok' } & Dados);

function descricaoVeiculo(v: VagaMotorista['veiculo']) {
  return `${NOME_CATEGORIA[v.categoria] || 'Veículo'} · ${NOME_COMPOSICAO[v.composicao] || ''}`;
}

function CartaoVaga({ vaga, motivo, jaCandidatou, ocupado, aoCandidatar }: {
  vaga: VagaMotorista;
  motivo: string | null;
  jaCandidatou: boolean;
  ocupado: boolean;
  aoCandidatar: () => void;
}) {
  return (
    <li aria-label={vaga.titulo} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-white">{vaga.titulo}</p>
          <p className="text-xs text-slate-400">{vaga.organizacaoNome} · {vaga.cidade}/{vaga.uf}</p>
        </div>
        <Selo tom={motivo ? 'neutro' : 'ok'}>CNH {vaga.cnhExigida}</Selo>
      </div>
      <dl className="grid grid-cols-1 gap-1 text-sm text-slate-300 sm:grid-cols-2">
        <div><dt className="inline text-slate-500">Período: </dt><dd className="inline">{periodo(vaga)} ({vaga.dias} dia{vaga.dias > 1 ? 's' : ''})</dd></div>
        <div><dt className="inline text-slate-500">Horário: </dt><dd className="inline">{vaga.horario.inicio} às {vaga.horario.fim}</dd></div>
        <div><dt className="inline text-slate-500">Veículo: </dt><dd className="inline">{descricaoVeiculo(vaga.veiculo)}</dd></div>
        <div><dt className="inline text-slate-500">Vagas: </dt><dd className="inline">{vaga.quantidade - vaga.selecionados} de {vaga.quantidade}</dd></div>
        {vaga.experienciaMinimaAnos > 0 && <div><dt className="inline text-slate-500">Experiência: </dt><dd className="inline">{vaga.experienciaMinimaAnos} ano(s) ou mais</dd></div>}
        {vaga.exigeToxicologico && <div><dt className="inline text-slate-500">Exame toxicológico: </dt><dd className="inline">em dia</dd></div>}
      </dl>
      {vaga.descricao && <p className="text-sm text-slate-300">{vaga.descricao}</p>}
      {vaga.requisitos && <p className="text-sm text-slate-300">Requisitos: {vaga.requisitos}</p>}
      <p className="text-xs text-slate-500">O valor e a forma de pagamento são combinados com a empresa. O endereço aparece depois da seleção.</p>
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

function MinhaCandidatura({ c, ocupado, aoResponder }: { c: CandidaturaMotorista; ocupado: boolean; aoResponder: (r: RespostaCandidatura) => void }) {
  const servicos = useServicosVagas();
  const [local, setLocal] = useState<{ endereco: string; contato: string | null } | null>(null);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const selecionado = c.status === 'selecionada' || c.status === 'confirmada';
  useEffect(() => {
    if (!selecionado) return;
    servicos.lerLocalDaVaga(c.vagaId).then(setLocal).catch(() => setLocal(null));
  }, [servicos, c.vagaId, selecionado]);
  const tom = selecionado ? 'ok' : c.status === 'enviada' ? 'atencao' : 'neutro';
  return (
    <li aria-label={`Candidatura ${c.vaga.titulo}`} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-white">{c.vaga.titulo}</p>
          <p className="text-xs text-slate-400">{c.vaga.organizacaoNome} · {c.vaga.cidade}/{c.vaga.uf} · {periodo(c.vaga)}</p>
        </div>
        <Selo tom={tom}>{NOME_STATUS_CANDIDATURA[c.status]}</Selo>
      </div>
      {c.status === 'selecionada' && <Aviso tom="ok">A empresa escolheu você. Confirme que vai trabalhar nessa vaga.</Aviso>}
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

export default function VagasMotorista() {
  const servicos = useServicosVagas();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [uf, setUf] = useState('');
  const [soAptas, setSoAptas] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    try {
      const perfil = await servicos.meuPerfilMotorista();
      if (!perfil) { setLeitura({ estado: 'ok', perfil: null, vagas: [], candidaturas: [] }); return; }
      const [vagas, candidaturas] = await Promise.all([servicos.feedVagasMotorista(), servicos.minhasCandidaturas()]);
      setLeitura({ estado: 'ok', perfil, vagas, candidaturas });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar as vagas agora.') });
    }
  }, [servicos]);

  useEffect(() => { void carregar(); }, [carregar]);

  const vagasFiltradas = useMemo(() => {
    if (leitura.estado !== 'ok') return [];
    return leitura.vagas
      .filter(v => !uf || v.uf === uf)
      .filter(v => !soAptas || motivoDeInelegibilidade(leitura.perfil, v) === null);
  }, [leitura, uf, soAptas]);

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
  if (leitura.estado === 'carregando') return <Pagina titulo="Vagas de motorista" voltar={voltar}><p role="status" className="text-sm text-slate-300">Carregando vagas…</p></Pagina>;
  if (leitura.estado === 'erro') {
    return (
      <Pagina titulo="Vagas de motorista" voltar={voltar}>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
      </Pagina>
    );
  }
  if (!leitura.perfil) {
    return (
      <Pagina titulo="Vagas de motorista" voltar={voltar}>
        <p className="text-sm text-slate-300">Para ver as vagas, faça primeiro o cadastro de motorista para dirigir veículo de empresa.</p>
        <Link to="/perfil/motorista-sem-veiculo" className={estiloBotao.principal}>Fazer meu cadastro</Link>
      </Pagina>
    );
  }

  const { perfil, candidaturas } = leitura;
  const candidatou = new Set(candidaturas.map(c => c.vagaId));
  const ativas = candidaturas.filter(c => CANDIDATURA_ATIVA.includes(c.status));
  const encerradas = candidaturas.filter(c => !CANDIDATURA_ATIVA.includes(c.status));
  const motivoGeral = perfil.verificacao.status !== 'aprovada' || !perfil.cnh.conferida ? motivoDeInelegibilidade(perfil, { fim: '0000-00-00', cnhExigida: 'B', exigeEar: false, experienciaMinimaAnos: 0 }) : null;

  return (
    <Pagina titulo="Vagas de motorista" subtitulo="Para dirigir o veículo da empresa. Só aparecem vagas para motorista sem veículo." voltar={voltar}>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {motivoGeral && (
        <Aviso>
          {motivoGeral} Você já pode ver as vagas; a candidatura libera depois da aprovação.{' '}
          <Link to="/perfil/motorista-sem-veiculo" className="font-bold underline">Ver meu cadastro</Link>
        </Aviso>
      )}

      <Secao titulo="Minhas candidaturas">
        {ativas.length === 0 && encerradas.length === 0 && <p className="text-sm text-slate-300">Você ainda não se candidatou.</p>}
        {ativas.length > 0 && (
          <ul>
            {ativas.map(c => (
              <MinhaCandidatura key={c.id} c={c} ocupado={ocupado}
                aoResponder={r => void agir(() => servicos.responderCandidatura(c.vagaId, r), r === 'confirmar' ? 'Presença confirmada. Bom trabalho!' : 'Você desistiu da vaga.')} />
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

      <Secao titulo="Vagas abertas">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Selecao nome="filtroUf" rotulo="Estado" valor={uf} aoMudar={setUf} opcoes={[{ valor: '', rotulo: 'Todos' }, ...UFS.map(u => ({ valor: u, rotulo: u }))]} />
          <label className="flex min-h-12 items-center gap-2 text-sm text-slate-200">
            <input type="checkbox" checked={soAptas} onChange={e => setSoAptas(e.target.checked)} className="h-5 w-5" />
            Só as que posso me candidatar
          </label>
        </div>
        {vagasFiltradas.length === 0 && <p className="text-sm text-slate-300">Nenhuma vaga aberta com esses filtros agora.</p>}
        {vagasFiltradas.length > 0 && (
          <ul>
            {vagasFiltradas.map(v => (
              <CartaoVaga key={v.id} vaga={v} motivo={motivoDeInelegibilidade(perfil, v)} jaCandidatou={candidatou.has(v.id)} ocupado={ocupado}
                aoCandidatar={() => void agir(() => servicos.candidatar(v.id), `Candidatura enviada para "${v.titulo}". A empresa vai analisar.`)} />
            ))}
          </ul>
        )}
      </Secao>
    </Pagina>
  );
}
