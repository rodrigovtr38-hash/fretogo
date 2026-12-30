// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/AjudantesEmpresa.tsx
// Fase E3 (T9): /empresa/:orgId/ajudantes ("Solicitar ajudantes").
// - A empresa publica serviços para ajudantes: atividades, quantidade, datas,
//   dias da semana, turno, local (cidade com coordenada; endereço exato só para
//   os selecionados), alimentação, transporte, EPIs, requisitos e a diária.
// - A diária mostra quanto cada ajudante recebe e o total estimado. Não há
//   taxa, cobrança nem pagamento pelo FRETOGO até a fase E5.
// - Lista as vagas e os candidatos (só o resumo: nome, atividades, região,
//   distância; nunca CPF nem documentos), seleciona, recusa e cancela.
// - Publicar, decidir e cancelar: dono, gestor e operador (operacoes.publicar).
//   Financeiro só consulta. Exige "Contratar ajudantes" na empresa.
// Separado das vagas de motorista (VagasEmpresa.tsx): as modalidades não se misturam.
// =========================================================

import FotoDoCandidato from '../../components/FotoDoCandidato';
import type { ResumoReputacao } from '../../context/contratosContexto';
import { useReputacaoDosCandidatos } from '../../hooks/useReputacao';
import { textoReputacao } from '../../lib/contrato';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosAjudantes } from '../../context/ajudantesContexto';
import { useServicosCadastro } from '../../context/cadastroContexto';
import type { DecisaoCandidatura } from '../../context/vagasContexto';
import { capacidadesDaOrganizacao } from '../../lib/capacidades';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import { DIAS_SEMANA, FUNCOES_PRESTADOR, NOME_FUNCAO, UFS, type DiaSemana, type FuncaoPrestador } from '../../lib/prestador';
import {
  ALIMENTACAO_VAGA,
  EPIS,
  NOME_ALIMENTACAO_VAGA,
  NOME_DIA_CURTO,
  NOME_EPI,
  NOME_STATUS_CANDIDATURA,
  NOME_STATUS_VAGA,
  NOME_TRANSPORTE_VAGA,
  TRANSPORTE_VAGA,
  VAGA_AJUDANTE_VAZIA,
  periodo,
  previaDaVaga,
  problemasDaVagaAjudante,
  reais,
  vagaAjudanteDoFormulario,
  SEGMENTOS,
  ESFORCOS,
  NOME_SEGMENTO,
  NOME_ESFORCO,
  DESCRICAO_ESFORCO,
  type CandidaturaAjudante,
  type Epi,
  type FormularioVagaAjudante,
  type VagaAjudante,
} from '../../lib/vagasAjudante';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import ContratoNaEmpresa from '../../components/contratos/ContratoNaEmpresa';
import PontoDeChegada from '../../components/contratos/PontoDeChegada';
import { Aviso, Campo, Marcacao, Pagina, Secao, Selecao, Selo, estiloBotao } from './ui';
import SimulacaoValores from '../../components/oportunidades/SimulacaoValores';

const VAGA_ATIVA = ['aberta', 'preenchida'];

function alternar<T>(lista: T[], item: T): T[] {
  return lista.includes(item) ? lista.filter(x => x !== item) : [...lista, item];
}

function FormularioPublicacao({ org, aoPublicar, aoCancelar }: {
  org: DadosOrganizacao;
  aoPublicar: (texto: string) => void;
  aoCancelar: () => void;
}) {
  const servicos = useServicosAjudantes();
  const cadastro = useServicosCadastro();
  const [f, setF] = useState<FormularioVagaAjudante>(VAGA_AJUDANTE_VAZIA);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [localizando, setLocalizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const problemas = problemasDaVagaAjudante(f);
  const mostrar = (campo: keyof FormularioVagaAjudante) => (tentou ? problemas[campo] : undefined);
  const mudar = (campo: keyof FormularioVagaAjudante) => (valor: string) => setF(a => ({ ...a, [campo]: valor }));
  const previa = previaDaVaga(f);

  async function confirmarLocal() {
    setErro(null);
    if (!f.cidade.trim() || !f.uf) { setErro('Informe a cidade e o estado antes de confirmar a localização.'); return; }
    setLocalizando(true);
    try {
      const { lat, lng } = await cadastro.localizarCidade(f.cidade.trim(), f.uf);
      setF(a => ({ ...a, lat, lng }));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível localizar a cidade agora.'));
    } finally {
      setLocalizando(false);
    }
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setTentou(true);
    setErro(null);
    if (Object.keys(problemas).length > 0 || enviando) return;
    setEnviando(true);
    try {
      const r = await servicos.publicarVaga(org.id, vagaAjudanteDoFormulario(f));
      aoPublicar(`Serviço publicado (${r.dias} dia${r.dias > 1 ? 's' : ''} de trabalho). Ajudantes aprovados da região já podem se candidatar.`);
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível publicar o serviço agora.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate aria-label="Publicar serviço para ajudantes" className="flex flex-col gap-4">
      <Secao titulo="O serviço">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Título" name="titulo" maxLength={80} value={f.titulo} onChange={e => mudar('titulo')(e.target.value)}
            ajuda={mostrar('titulo') || 'Ex.: Descarga de caminhão no centro de distribuição'} aria-invalid={Boolean(mostrar('titulo'))} />
          <Campo rotulo="O que a equipe vai fazer" name="descricao" maxLength={1000} value={f.descricao} onChange={e => mudar('descricao')(e.target.value)}
            ajuda={mostrar('descricao') || 'Tipo de carga, peso, rotina do trabalho.'} aria-invalid={Boolean(mostrar('descricao'))} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-slate-800">Atividades</legend>
            {FUNCOES_PRESTADOR.map(fn => (
              <Marcacao key={fn} nome={`funcao_${fn}`} rotulo={NOME_FUNCAO[fn]} marcado={f.funcoes.includes(fn)}
                aoMudar={() => setF(a => ({ ...a, funcoes: alternar<FuncaoPrestador>(a.funcoes, fn) }))} />
            ))}
            {mostrar('funcoes') && <Aviso tom="erro">{mostrar('funcoes')}</Aviso>}
          </fieldset>
          <Campo rotulo="Quantos ajudantes" name="quantidade" inputMode="numeric" value={f.quantidade} onChange={e => mudar('quantidade')(e.target.value)}
            ajuda={mostrar('quantidade')} aria-invalid={Boolean(mostrar('quantidade'))} />
          <Campo rotulo="Requisitos (opcional)" name="requisitos" maxLength={500} value={f.requisitos} onChange={e => mudar('requisitos')(e.target.value)} ajuda="Ex.: experiência com carga pesada." />
        </div>
      </Secao>

      <Secao titulo="Onde">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Cidade" name="cidade" maxLength={120} value={f.cidade} onChange={e => setF(a => ({ ...a, cidade: e.target.value, lat: null, lng: null }))}
            ajuda={mostrar('cidade')} aria-invalid={Boolean(mostrar('cidade'))} />
          <Selecao nome="uf" rotulo="Estado" valor={f.uf} aoMudar={v => setF(a => ({ ...a, uf: v, lat: null, lng: null }))}
            opcoes={[{ valor: '', rotulo: 'Escolha' }, ...UFS.map(u => ({ valor: u, rotulo: u }))]} />
          {mostrar('uf') && <Aviso tom="erro">{mostrar('uf')}</Aviso>}
          {f.lat !== null && f.lng !== null
            ? <Aviso tom="ok">Localização confirmada. Os ajudantes veem só a cidade e a distância aproximada.</Aviso>
            : <button type="button" disabled={localizando} onClick={() => void confirmarLocal()} className={estiloBotao.secundario}>{localizando ? 'Localizando…' : 'Confirmar localização da cidade'}</button>}
          {mostrar('lat') && <Aviso tom="erro">{mostrar('lat')}</Aviso>}
          <Campo rotulo="Endereço de apresentação" name="endereco" maxLength={200} value={f.endereco} onChange={e => mudar('endereco')(e.target.value)}
            ajuda={mostrar('endereco') || 'Só aparece para quem você selecionar.'} aria-invalid={Boolean(mostrar('endereco'))} />
          <Campo rotulo="Contato no local (opcional)" name="contato" maxLength={120} value={f.contato} onChange={e => mudar('contato')(e.target.value)} ajuda="Só aparece para quem você selecionar." />
        </div>
      </Secao>

      <Secao titulo="Quando">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Início" name="inicio" type="date" value={f.inicio} onChange={e => mudar('inicio')(e.target.value)} ajuda={mostrar('inicio')} aria-invalid={Boolean(mostrar('inicio'))} />
            <Campo rotulo="Fim" name="fim" type="date" value={f.fim} onChange={e => mudar('fim')(e.target.value)} ajuda={mostrar('fim')} aria-invalid={Boolean(mostrar('fim'))} />
            <Campo rotulo="Entrada" name="turnoInicio" type="time" value={f.turnoInicio} onChange={e => mudar('turnoInicio')(e.target.value)} ajuda={mostrar('turnoInicio')} aria-invalid={Boolean(mostrar('turnoInicio'))} />
            <Campo rotulo="Saída" name="turnoFim" type="time" value={f.turnoFim} onChange={e => mudar('turnoFim')(e.target.value)} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-800">Dias da semana</legend>
            <div className="flex flex-wrap gap-2">
              {DIAS_SEMANA.map(d => {
                const marcado = f.diasDaSemana.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={marcado} onClick={() => setF(a => ({ ...a, diasDaSemana: alternar<DiaSemana>(a.diasDaSemana, d) }))}
                    className={`min-h-11 min-w-12 rounded-xl border px-3 text-sm font-semibold ${marcado ? 'border-marinho bg-marinho-100 text-marinho' : 'border-slate-300 text-slate-700'}`}>
                    {NOME_DIA_CURTO[d]}
                  </button>
                );
              })}
            </div>
            {mostrar('diasDaSemana') && <div className="mt-2"><Aviso tom="erro">{mostrar('diasDaSemana')}</Aviso></div>}
          </fieldset>
        </div>
      </Secao>

      <Secao titulo="Condições">
        <div className="flex flex-col gap-4">
          <Selecao nome="segmento" rotulo="Segmento da operação" valor={f.segmento} aoMudar={mudar('segmento')}
            opcoes={[{ valor: '', rotulo: 'Escolha' }, ...SEGMENTOS.map(x => ({ valor: x, rotulo: NOME_SEGMENTO[x] }))]} />
          {mostrar('segmento') && <Aviso tom="erro">{mostrar('segmento')}</Aviso>}
          <Selecao nome="esforco" rotulo="Esforço físico" valor={f.esforco} aoMudar={mudar('esforco')}
            opcoes={[{ valor: '', rotulo: 'Escolha' }, ...ESFORCOS.map(x => ({ valor: x, rotulo: `${NOME_ESFORCO[x]}: ${DESCRICAO_ESFORCO[x]}` }))]} />
          {mostrar('esforco') && <Aviso tom="erro">{mostrar('esforco')}</Aviso>}
          <Selecao nome="alimentacao" rotulo="Alimentação" valor={f.alimentacao} aoMudar={mudar('alimentacao')}
            opcoes={[{ valor: '', rotulo: 'Escolha' }, ...ALIMENTACAO_VAGA.map(a => ({ valor: a, rotulo: NOME_ALIMENTACAO_VAGA[a] }))]} />
          {mostrar('alimentacao') && <Aviso tom="erro">{mostrar('alimentacao')}</Aviso>}
          <Selecao nome="transporte" rotulo="Transporte" valor={f.transporte} aoMudar={mudar('transporte')}
            opcoes={[{ valor: '', rotulo: 'Escolha' }, ...TRANSPORTE_VAGA.map(t => ({ valor: t, rotulo: NOME_TRANSPORTE_VAGA[t] }))]} />
          {mostrar('transporte') && <Aviso tom="erro">{mostrar('transporte')}</Aviso>}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-slate-800">EPIs necessários (opcional)</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {EPIS.map(e => (
                <Marcacao key={e} nome={`epi_${e}`} rotulo={NOME_EPI[e]} marcado={f.epis.includes(e)} aoMudar={() => setF(a => ({ ...a, epis: alternar<Epi>(a.epis, e) }))} />
              ))}
            </div>
            {f.epis.length > 0 && (
              <Marcacao nome="episFornecidos" rotulo="A empresa fornece os EPIs" descricao="Se não marcar, o ajudante precisa levar os seus." marcado={f.episFornecidos} aoMudar={m => setF(a => ({ ...a, episFornecidos: m }))} />
            )}
          </fieldset>
        </div>
      </Secao>

      <Secao titulo="Remuneração">
        <div className="flex flex-col gap-3">
          <Campo rotulo="Diária por ajudante (R$)" name="valorDiaria" inputMode="decimal" value={f.valorDiaria} onChange={e => mudar('valorDiaria')(e.target.value)}
            ajuda={mostrar('valorDiaria') || 'Quanto cada ajudante recebe por dia de trabalho.'} aria-invalid={Boolean(mostrar('valorDiaria'))} />
          {previa && previa.remuneracao && (
            <dl aria-label="Resumo da remuneração" className="grid grid-cols-1 gap-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 sm:grid-cols-3">
              <div><dt className="text-xs text-slate-600">Dias de trabalho</dt><dd className="font-bold">{previa.dias}</dd></div>
              <div><dt className="text-xs text-slate-600">Cada ajudante recebe</dt><dd className="font-bold">{reais(previa.remuneracao.porProfissional)}</dd></div>
              <div><dt className="text-xs text-slate-600">Total estimado da equipe</dt><dd className="font-bold">{reais(previa.remuneracao.totalEstimado)}</dd></div>
            </dl>
          )}
          {previa && previa.remuneracao && <SimulacaoValores valorDiaria={previa.remuneracao.valorDiaria} dias={previa.dias} pessoas={Number(f.quantidade)} rotuloPessoa="ajudante" porPessoa={false} />}
          <p className="text-xs text-slate-600">Por enquanto o pagamento é combinado direto com os ajudantes. A cobrança pelo FRETOGO entra em uma etapa futura, com a taxa separada do valor do ajudante.</p>
        </div>
      </Secao>

      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={enviando} className={estiloBotao.principal}>{enviando ? 'Publicando…' : 'Publicar serviço'}</button>
        <button type="button" disabled={enviando} onClick={aoCancelar} className={estiloBotao.secundario}>Voltar</button>
      </div>
    </form>
  );
}

function Candidato({ c, nota, podeDecidir, vagaAberta, ocupado, aoDecidir, aoMudar }: {
  nota: ResumoReputacao | null | undefined;
  c: CandidaturaAjudante;
  podeDecidir: boolean;
  vagaAberta: boolean;
  ocupado: boolean;
  aoDecidir: (d: DecisaoCandidatura) => void;
  aoMudar: () => void;
}) {
  const p = c.perfil;
  const tom = c.status === 'selecionada' || c.status === 'confirmada' || c.status === 'concluida' ? 'ok' : c.status === 'enviada' ? 'atencao' : 'neutro';
  return (
    <li aria-label={`Candidato ${p.nome || ''}`} className="flex flex-col gap-2 border-b border-slate-200 py-3 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          <FotoDoCandidato uid={c.profissionalUid} vagaId={c.vagaId} nome={p.nome} />
          <div className="min-w-0">
          <p className="break-words font-semibold text-tinta">{p.nome || 'Ajudante'}</p>
          <p className="text-xs text-slate-600">
            {p.funcoes.map(f => NOME_FUNCAO[f] || f).join(', ')}
            {p.cidade ? ` · ${p.cidade}/${p.uf}` : ''}
            {p.distanciaKm !== null ? ` · a ${p.distanciaKm} km` : ''}
            {p.porEmpresa ? ' · por empresa prestadora' : ' · autônomo'}
          </p>
          </div>
        </div>
        <Selo tom={tom}>{NOME_STATUS_CANDIDATURA[c.status]}</Selo>
      </div>
      <p className="text-xs font-semibold text-slate-700">Avaliação: {textoReputacao(nota)}</p>
      {podeDecidir && c.status === 'enviada' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {vagaAberta && <button type="button" disabled={ocupado} onClick={() => aoDecidir('selecionar')} className={estiloBotao.principal}>Selecionar</button>}
          <button type="button" disabled={ocupado} onClick={() => aoDecidir('recusar')} className={estiloBotao.secundario}>Não selecionar</button>
        </div>
      )}
      {(c.status === 'selecionada' || c.status === 'confirmada' || c.status === 'concluida') && (
        <ContratoNaEmpresa tipo="ajudante" vagaId={c.vagaId} uid={c.profissionalUid} nome={p.nome || 'Ajudante'} status={c.status} contrato={c.contrato} podeGerir={podeDecidir} aoMudar={aoMudar} />
      )}
    </li>
  );
}

function CartaoVaga({ vaga, org, podeGerir, ocupado, aoAgir }: {
  vaga: VagaAjudante;
  org: DadosOrganizacao;
  podeGerir: boolean;
  ocupado: boolean;
  aoAgir: (acao: () => Promise<void>, texto: string) => Promise<void>;
}) {
  const servicos = useServicosAjudantes();
  const [aberta, setAberta] = useState(false);
  const [candidatos, setCandidatos] = useState<CandidaturaAjudante[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmarCancelamento, setConfirmarCancelamento] = useState(false);
  const notas = useReputacaoDosCandidatos(vaga.id, candidatos ? candidatos.map(c => c.profissionalUid) : null);
  const ativa = VAGA_ATIVA.includes(vaga.status);

  const carregarCandidatos = useCallback(async () => {
    setErro(null);
    try {
      setCandidatos(await servicos.listarCandidaturasDaVaga(org.id, vaga.id));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível carregar os candidatos.'));
    }
  }, [servicos, org.id, vaga.id]);

  useEffect(() => { if (aberta) void carregarCandidatos(); }, [aberta, carregarCandidatos, vaga.selecionados, vaga.candidatos, vaga.status]);

  return (
    <li aria-label={vaga.titulo} className="flex flex-col gap-3 border-b border-slate-200 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{vaga.titulo}</p>
          <p className="text-xs text-slate-600">{vaga.cidade}/{vaga.uf} · {periodo(vaga)} · {vaga.turno.inicio} às {vaga.turno.fim} · {vaga.diasDaSemana.map(d => NOME_DIA_CURTO[d]).join(', ')}</p>
          <p className="text-xs text-slate-600">
            {reais(vaga.remuneracao.valorDiaria)} por dia · {vaga.selecionados} de {vaga.quantidade} selecionado(s) · {vaga.candidatos} candidatura(s)
          </p>
        </div>
        <Selo tom={vaga.status === 'aberta' ? 'ok' : vaga.status === 'cancelada' ? 'neutro' : 'atencao'}>{NOME_STATUS_VAGA[vaga.status]}</Selo>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={() => setAberta(a => !a)} aria-expanded={aberta} className={estiloBotao.secundario}>{aberta ? 'Esconder candidatos' : 'Ver candidatos'}</button>
        {podeGerir && ativa && !confirmarCancelamento && <button type="button" disabled={ocupado} onClick={() => setConfirmarCancelamento(true)} className={estiloBotao.perigo}>Cancelar serviço</button>}
        {podeGerir && ativa && confirmarCancelamento && (
          <>
            <button type="button" disabled={ocupado} onClick={() => void aoAgir(() => servicos.cancelarVaga(vaga.id), 'Serviço cancelado. Os candidatos foram avisados.')} className={estiloBotao.perigo}>Confirmar cancelamento</button>
            <button type="button" disabled={ocupado} onClick={() => setConfirmarCancelamento(false)} className={estiloBotao.secundario}>Manter serviço</button>
          </>
        )}
      </div>
      {aberta && ativa && <PontoDeChegada vagaId={vaga.id} podeGerir={podeGerir} />}
      {aberta && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2">
          {erro && <Aviso tom="erro">{erro}</Aviso>}
          {!erro && candidatos === null && <p role="status" className="py-2 text-sm text-slate-700">Carregando candidatos…</p>}
          {candidatos !== null && candidatos.length === 0 && <p className="py-2 text-sm text-slate-700">Ainda não há candidatos.</p>}
          {candidatos !== null && candidatos.length > 0 && (
            <ul>
              {candidatos.map(c => (
                <Candidato key={c.id} c={c} nota={notas[c.profissionalUid]} podeDecidir={podeGerir} vagaAberta={vaga.status === 'aberta'} ocupado={ocupado} aoMudar={() => void carregarCandidatos()}
                  aoDecidir={d => void aoAgir(() => servicos.decidirCandidatura(vaga.id, c.profissionalUid, d), d === 'selecionar' ? `${c.perfil.nome || 'Ajudante'} foi selecionado e já recebeu o endereço.` : 'Candidatura encerrada.')} />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function Conteudo({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosAjudantes();
  const [vagas, setVagas] = useState<VagaAjudante[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const podeGerir = temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar');
  const contrata = capacidadesDaOrganizacao(org).contrataAjudante;

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      setVagas(await servicos.listarVagasAjudanteDaEmpresa(org.id));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível carregar os serviços agora.'));
    }
  }, [servicos, org.id]);

  useEffect(() => { if (contrata) void carregar(); }, [carregar, contrata]);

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

  if (!contrata) {
    return (
      <>
        <p className="text-sm text-slate-700">Esta empresa não tem a opção "Contratar ajudantes".</p>
        {temPermissaoOrganizacao(org.meuPapel, 'org.editar') && <Link to={`/empresa/${org.id}/dados`} className={estiloBotao.secundario}>Ativar nos dados da empresa</Link>}
      </>
    );
  }

  if (publicando) {
    return (
      <FormularioPublicacao org={org} aoCancelar={() => setPublicando(false)}
        aoPublicar={texto => { setPublicando(false); setMensagem({ tom: 'ok', texto }); void carregar(); }} />
    );
  }

  const ativas = (vagas || []).filter(v => VAGA_ATIVA.includes(v.status));
  const encerradas = (vagas || []).filter(v => !VAGA_ATIVA.includes(v.status));
  return (
    <>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {podeGerir
        ? <button type="button" onClick={() => { setMensagem(null); setPublicando(true); }} className={estiloBotao.principal}>Publicar serviço para ajudantes</button>
        : <Aviso>Seu papel nesta empresa permite só consultar os serviços.</Aviso>}
      <Secao titulo="Serviços">
        {erro && (
          <div className="flex flex-col gap-2">
            <Aviso tom="erro">{erro}</Aviso>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
          </div>
        )}
        {!erro && vagas === null && <p role="status" className="text-sm text-slate-700">Carregando serviços…</p>}
        {vagas !== null && vagas.length === 0 && <p className="text-sm text-slate-700">Nenhum serviço publicado ainda.</p>}
        {ativas.length > 0 && <ul>{ativas.map(v => <CartaoVaga key={v.id} vaga={v} org={org} podeGerir={podeGerir} ocupado={ocupado} aoAgir={agir} />)}</ul>}
        {encerradas.length > 0 && (
          <details className="mt-2 text-sm text-slate-700">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">Encerrados ({encerradas.length})</summary>
            <ul>{encerradas.map(v => <CartaoVaga key={v.id} vaga={v} org={org} podeGerir={podeGerir} ocupado={ocupado} aoAgir={agir} />)}</ul>
          </details>
        )}
      </Secao>
    </>
  );
}

export default function AjudantesEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  return (
    <Pagina titulo="Solicitar ajudantes" subtitulo="Serviços de carga, descarga, conferência e outras atividades operacionais." voltar={{ para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) }}>
      <Conteudo org={org} />
    </Pagina>
  );
}
