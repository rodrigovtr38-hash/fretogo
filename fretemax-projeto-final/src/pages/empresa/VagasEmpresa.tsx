// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/VagasEmpresa.tsx
// Fase E3 (T5): /empresa/:orgId/vagas ("Contratar motorista").
// - A empresa publica vagas para motorista sem veículo dirigir o veículo dela
//   (da frota aprovada ou descrito na hora). A CNH exigida aparece como prévia;
//   quem calcula e grava é o servidor.
// - Lista as vagas, os candidatos de cada uma (só o resumo da candidatura:
//   nome, CNH, experiência, região; nunca CPF nem documentos) e permite
//   selecionar, recusar e cancelar a vaga.
// - Publicar, decidir e cancelar: dono, gestor e operador (operacoes.publicar).
//   Financeiro só consulta. Exige a opção "contratar motorista" na empresa.
// Sem valores nem taxas (fase E5).
// =========================================================

import FotoDoCandidato from '../../components/FotoDoCandidato';
import type { ResumoReputacao } from '../../context/contratosContexto';
import { useReputacaoDosCandidatos } from '../../hooks/useReputacao';
import { textoReputacao } from '../../lib/contrato';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosFrota } from '../../context/frotaContexto';
import { useServicosVagas, type DecisaoCandidatura } from '../../context/vagasContexto';
import { capacidadesDaOrganizacao } from '../../lib/capacidades';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import { CATEGORIAS_VEICULO, NOME_CATEGORIA, NOME_COMPOSICAO, ORDEM_CATEGORIAS, nomeDoVeiculo, type CategoriaVeiculo, type Composicao, type VeiculoFrota } from '../../lib/frota';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import { UFS } from '../../lib/prestador';
import {
  NOME_STATUS_CANDIDATURA,
  NOME_STATUS_VAGA,
  VAGA_VAZIA,
  periodo,
  duracaoEmDias,
  previaCnhDaVaga,
  problemasDaVaga,
  vagaDoFormulario,
  type CandidaturaMotorista,
  type FormularioVaga,
  type VagaMotorista,
} from '../../lib/vagasMotorista';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import ContratoNaEmpresa from '../../components/contratos/ContratoNaEmpresa';
import PontoDeChegada from '../../components/contratos/PontoDeChegada';
import { Aviso, Campo, Marcacao, Pagina, Secao, Selecao, Selo, estiloBotao } from './ui';
import SimulacaoValores from '../../components/oportunidades/SimulacaoValores';

const VAGA_ATIVA = ['aberta', 'preenchida'];

function FormularioPublicacao({ org, veiculos, aoPublicar, aoCancelar }: {
  org: DadosOrganizacao;
  veiculos: VeiculoFrota[];
  aoPublicar: (cnh: string) => void;
  aoCancelar: () => void;
}) {
  const servicos = useServicosVagas();
  const [f, setF] = useState<FormularioVaga>(VAGA_VAZIA);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const problemas = problemasDaVaga(f);
  const mostrar = (campo: keyof FormularioVaga) => (tentou ? problemas[campo] : undefined);
  const mudar = (campo: keyof FormularioVaga) => (valor: string) => setF(a => ({ ...a, [campo]: valor }));
  const prontos = veiculos.filter(v => v.status === 'aprovado' && v.ativo);
  const previa = previaCnhDaVaga(f, prontos);
  const composicoes: readonly Composicao[] = f.categoria ? (CATEGORIAS_VEICULO[f.categoria].composicoes as readonly Composicao[]) : [];

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setTentou(true);
    setErro(null);
    if (Object.keys(problemas).length > 0 || enviando) return;
    setEnviando(true);
    try {
      const r = await servicos.publicarVaga(org.id, vagaDoFormulario(f));
      aoPublicar(r.cnhExigida);
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível publicar a vaga agora.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate aria-label="Publicar vaga de motorista" className="flex flex-col gap-4">
      <Secao titulo="A vaga">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Título" name="titulo" maxLength={80} value={f.titulo} onChange={e => mudar('titulo')(e.target.value)}
            ajuda={mostrar('titulo') || 'Ex.: Motorista de truck para entregas na região'} aria-invalid={Boolean(mostrar('titulo'))} />
          <Campo rotulo="Descrição (opcional)" name="descricao" maxLength={1000} value={f.descricao} onChange={e => mudar('descricao')(e.target.value)} ajuda="Rota, tipo de carga, rotina do trabalho." />
          <Campo rotulo="Requisitos (opcional)" name="requisitos" maxLength={500} value={f.requisitos} onChange={e => mudar('requisitos')(e.target.value)} ajuda="Ex.: MOPP, conhecer a região." />
        </div>
      </Secao>
      <Secao titulo="Veículo que a pessoa vai dirigir">
        <div className="flex flex-col gap-4">
          <Selecao nome="origemVeiculo" rotulo="De onde vem o veículo" valor={f.origemVeiculo} aoMudar={v => setF(a => ({ ...a, origemVeiculo: v as FormularioVaga['origemVeiculo'] }))}
            opcoes={[{ valor: 'descrito', rotulo: 'Vou descrever o veículo' }, ...(prontos.length > 0 ? [{ valor: 'frota', rotulo: 'Um veículo aprovado da minha frota' }] : [])]} />
          {f.origemVeiculo === 'frota' ? (
            <>
              <Selecao nome="veiculoId" rotulo="Veículo" valor={f.veiculoId} aoMudar={mudar('veiculoId')}
                opcoes={[{ valor: '', rotulo: 'Escolha' }, ...prontos.map(v => ({ valor: v.id, rotulo: `${nomeDoVeiculo(v)} (CNH ${v.cnhExigida})` }))]} />
              {mostrar('veiculoId') && <Aviso tom="erro">{mostrar('veiculoId')}</Aviso>}
            </>
          ) : (
            <>
              <Selecao nome="categoria" rotulo="Categoria" valor={f.categoria}
                aoMudar={v => setF(a => ({ ...a, categoria: v as CategoriaVeiculo, composicao: (CATEGORIAS_VEICULO[v as CategoriaVeiculo]?.composicoes[0] || '') as Composicao, pbtAcopladoKg: '' }))}
                opcoes={[{ valor: '', rotulo: 'Escolha' }, ...ORDEM_CATEGORIAS.map(c => ({ valor: c, rotulo: NOME_CATEGORIA[c] }))]} />
              {mostrar('categoria') && <Aviso tom="erro">{mostrar('categoria')}</Aviso>}
              {composicoes.length > 1 && (
                <Selecao nome="composicao" rotulo="Composição" valor={f.composicao} aoMudar={mudar('composicao')} opcoes={composicoes.map(c => ({ valor: c, rotulo: NOME_COMPOSICAO[c] }))} />
              )}
              {f.composicao !== 'motocicleta' && (
                <Campo rotulo="PBT do veículo (kg, está no CRLV)" name="pbtKg" inputMode="numeric" value={f.pbtKg} onChange={e => mudar('pbtKg')(e.target.value)} ajuda={mostrar('pbtKg')} aria-invalid={Boolean(mostrar('pbtKg'))} />
              )}
            </>
          )}
          {previa && <Aviso tom="ok">CNH exigida: {previa}. A conferência final é feita pelo sistema ao publicar.</Aviso>}
        </div>
      </Secao>
      <Secao titulo="Onde e quando">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Cidade" name="cidade" maxLength={120} value={f.cidade} onChange={e => mudar('cidade')(e.target.value)} ajuda={mostrar('cidade')} aria-invalid={Boolean(mostrar('cidade'))} />
          <Selecao nome="uf" rotulo="Estado" valor={f.uf} aoMudar={mudar('uf')} opcoes={[{ valor: '', rotulo: 'Escolha' }, ...UFS.map(u => ({ valor: u, rotulo: u }))]} />
          {mostrar('uf') && <Aviso tom="erro">{mostrar('uf')}</Aviso>}
          <Campo rotulo="Endereço de apresentação" name="endereco" maxLength={200} value={f.endereco} onChange={e => mudar('endereco')(e.target.value)}
            ajuda={mostrar('endereco') || 'Só aparece para quem você selecionar.'} aria-invalid={Boolean(mostrar('endereco'))} />
          <Campo rotulo="Contato no local (opcional)" name="contato" maxLength={120} value={f.contato} onChange={e => mudar('contato')(e.target.value)} ajuda="Só aparece para quem você selecionar." />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Início" name="inicio" type="date" value={f.inicio} onChange={e => mudar('inicio')(e.target.value)} ajuda={mostrar('inicio')} aria-invalid={Boolean(mostrar('inicio'))} />
            <Campo rotulo="Fim" name="fim" type="date" value={f.fim} onChange={e => mudar('fim')(e.target.value)} ajuda={mostrar('fim')} aria-invalid={Boolean(mostrar('fim'))} />
            <Campo rotulo="Entrada" name="horarioInicio" type="time" value={f.horarioInicio} onChange={e => mudar('horarioInicio')(e.target.value)} ajuda={mostrar('horarioInicio')} />
            <Campo rotulo="Saída" name="horarioFim" type="time" value={f.horarioFim} onChange={e => mudar('horarioFim')(e.target.value)} />
          </div>
        </div>
      </Secao>
      <Secao titulo="Quem você procura">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Quantos motoristas" name="quantidade" inputMode="numeric" value={f.quantidade} onChange={e => mudar('quantidade')(e.target.value)} ajuda={mostrar('quantidade')} />
          <Campo rotulo="Experiência mínima (anos)" name="experienciaMinimaAnos" inputMode="numeric" value={f.experienciaMinimaAnos} onChange={e => mudar('experienciaMinimaAnos')(e.target.value)} ajuda={mostrar('experienciaMinimaAnos')} />
          <Marcacao nome="exigeEar" rotulo="Exigir EAR na CNH" descricao="Observação de quem exerce atividade remunerada como motorista." marcado={f.exigeEar} aoMudar={m => setF(a => ({ ...a, exigeEar: m }))} />
        </div>
      </Secao>
      <Secao titulo="Remuneração (opcional)">
        <div className="flex flex-col gap-3">
          <Campo rotulo="Diária por motorista (R$)" name="valorDiaria" inputMode="decimal" value={f.valorDiaria} onChange={e => mudar('valorDiaria')(e.target.value)}
            ajuda={mostrar('valorDiaria') || 'Se informar, a diária aparece no contrato e no extrato. Sem ela, o valor fica combinado direto com o motorista.'} aria-invalid={Boolean(mostrar('valorDiaria'))} />
          {f.valorDiaria.trim() && !problemas.valorDiaria && /^\d{4}-\d{2}-\d{2}$/.test(f.inicio) && /^\d{4}-\d{2}-\d{2}$/.test(f.fim) && f.fim >= f.inicio && (
            <SimulacaoValores valorDiaria={Number(f.valorDiaria.replace(',', '.'))} dias={duracaoEmDias(f.inicio, f.fim)} pessoas={Number(f.quantidade)} rotuloPessoa="motorista" />
          )}
          <p className="text-xs text-slate-600">Por enquanto o pagamento é combinado direto com o motorista; a cobrança pelo FRETOGO entra em uma etapa futura.</p>
        </div>
      </Secao>
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={enviando} className={estiloBotao.principal}>{enviando ? 'Publicando…' : 'Publicar vaga'}</button>
        <button type="button" disabled={enviando} onClick={aoCancelar} className={estiloBotao.secundario}>Voltar</button>
      </div>
    </form>
  );
}

function Candidato({ c, nota, podeDecidir, vagaAberta, ocupado, aoDecidir, aoMudar }: {
  nota: ResumoReputacao | null | undefined;
  c: CandidaturaMotorista;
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
          <p className="break-words font-semibold text-tinta">{p.nome || 'Motorista'}</p>
          <p className="text-xs text-slate-600">
            CNH {p.cnhCategoria}{p.ear ? ' com EAR' : ''} · {p.experienciaAnos} ano(s) de experiência{p.cidade ? ` · ${p.cidade}/${p.uf}` : ''}
          </p>
          {p.categoriasExperiencia.length > 0 && <p className="text-xs text-slate-600">Já dirigiu: {p.categoriasExperiencia.map(x => NOME_CATEGORIA[x] || x).join(', ')}</p>}
          {p.apresentacao && <p className="mt-1 text-sm text-slate-700">{p.apresentacao}</p>}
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
        <ContratoNaEmpresa tipo="motorista" vagaId={c.vagaId} uid={c.profissionalUid} nome={p.nome || 'Motorista'} status={c.status} contrato={c.contrato} podeGerir={podeDecidir} aoMudar={aoMudar} />
      )}
    </li>
  );
}

function CartaoVaga({ vaga, org, podeGerir, ocupado, aoAgir }: {
  vaga: VagaMotorista;
  org: DadosOrganizacao;
  podeGerir: boolean;
  ocupado: boolean;
  aoAgir: (acao: () => Promise<void>, texto: string) => Promise<void>;
}) {
  const servicos = useServicosVagas();
  const [aberta, setAberta] = useState(false);
  const [candidatos, setCandidatos] = useState<CandidaturaMotorista[] | null>(null);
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
          <p className="text-xs text-slate-600">{vaga.cidade}/{vaga.uf} · {periodo(vaga)} · {vaga.horario.inicio} às {vaga.horario.fim}</p>
          <p className="text-xs text-slate-600">{NOME_CATEGORIA[vaga.veiculo.categoria]} · CNH {vaga.cnhExigida} · {vaga.selecionados} de {vaga.quantidade} selecionado(s) · {vaga.candidatos} candidatura(s)</p>
        </div>
        <Selo tom={vaga.status === 'aberta' ? 'ok' : vaga.status === 'cancelada' ? 'neutro' : 'atencao'}>{NOME_STATUS_VAGA[vaga.status]}</Selo>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={() => setAberta(a => !a)} aria-expanded={aberta} className={estiloBotao.secundario}>{aberta ? 'Esconder candidatos' : 'Ver candidatos'}</button>
        {podeGerir && ativa && !confirmarCancelamento && <button type="button" disabled={ocupado} onClick={() => setConfirmarCancelamento(true)} className={estiloBotao.perigo}>Cancelar vaga</button>}
        {podeGerir && ativa && confirmarCancelamento && (
          <>
            <button type="button" disabled={ocupado} onClick={() => void aoAgir(() => servicos.cancelarVaga(vaga.id), 'Vaga cancelada. Os candidatos foram avisados.')} className={estiloBotao.perigo}>Confirmar cancelamento</button>
            <button type="button" disabled={ocupado} onClick={() => setConfirmarCancelamento(false)} className={estiloBotao.secundario}>Manter vaga</button>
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
                  aoDecidir={d => void aoAgir(() => servicos.decidirCandidatura(vaga.id, c.profissionalUid, d), d === 'selecionar' ? `${c.perfil.nome || 'Motorista'} foi selecionado e já recebeu o endereço.` : 'Candidatura encerrada.')} />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function Conteudo({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosVagas();
  const frota = useServicosFrota();
  const [vagas, setVagas] = useState<VagaMotorista[] | null>(null);
  const [veiculos, setVeiculos] = useState<VeiculoFrota[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const podeGerir = temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar');
  const c = capacidadesDaOrganizacao(org);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      setVagas(await servicos.listarVagasDaEmpresa(org.id));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível carregar as vagas agora.'));
    }
  }, [servicos, org.id]);

  useEffect(() => {
    if (!c.contrataMotorista) return;
    void carregar();
    if (c.prestaFrete) frota.listarVeiculos(org.id).then(setVeiculos).catch(() => setVeiculos([]));
  }, [carregar, frota, org.id, c.prestaFrete, c.contrataMotorista]);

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

  if (!c.contrataMotorista) {
    return (
      <>
        <p className="text-sm text-slate-700">Esta empresa não tem a opção "Contratar motorista para dirigir os veículos da empresa".</p>
        {temPermissaoOrganizacao(org.meuPapel, 'org.editar') && <Link to={`/empresa/${org.id}/dados`} className={estiloBotao.secundario}>Ativar nos dados da empresa</Link>}
      </>
    );
  }

  if (publicando) {
    return (
      <FormularioPublicacao org={org} veiculos={veiculos} aoCancelar={() => setPublicando(false)}
        aoPublicar={cnh => { setPublicando(false); setMensagem({ tom: 'ok', texto: `Vaga publicada (CNH ${cnh}). Motoristas aprovados já podem se candidatar.` }); void carregar(); }} />
    );
  }

  const ativas = (vagas || []).filter(v => VAGA_ATIVA.includes(v.status));
  const encerradas = (vagas || []).filter(v => !VAGA_ATIVA.includes(v.status));
  return (
    <>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {podeGerir
        ? <button type="button" onClick={() => { setMensagem(null); setPublicando(true); }} className={estiloBotao.principal}>Publicar vaga de motorista</button>
        : <Aviso>Seu papel nesta empresa permite só consultar as vagas.</Aviso>}
      <Secao titulo="Vagas">
        {erro && (
          <div className="flex flex-col gap-2">
            <Aviso tom="erro">{erro}</Aviso>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
          </div>
        )}
        {!erro && vagas === null && <p role="status" className="text-sm text-slate-700">Carregando vagas…</p>}
        {vagas !== null && vagas.length === 0 && <p className="text-sm text-slate-700">Nenhuma vaga publicada ainda.</p>}
        {ativas.length > 0 && <ul>{ativas.map(v => <CartaoVaga key={v.id} vaga={v} org={org} podeGerir={podeGerir} ocupado={ocupado} aoAgir={agir} />)}</ul>}
        {encerradas.length > 0 && (
          <details className="mt-2 text-sm text-slate-700">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">Encerradas ({encerradas.length})</summary>
            <ul>{encerradas.map(v => <CartaoVaga key={v.id} vaga={v} org={org} podeGerir={podeGerir} ocupado={ocupado} aoAgir={agir} />)}</ul>
          </details>
        )}
      </Secao>
    </>
  );
}

export default function VagasEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  return (
    <Pagina titulo="Contratar motorista" subtitulo="Vagas para motorista sem veículo dirigir os veículos da empresa." voltar={{ para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) }}>
      <Conteudo org={org} />
    </Pagina>
  );
}
