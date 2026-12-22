// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/FrotaEmpresa.tsx
// Fase E3 (T4): /empresa/:orgId/frota ("Minha frota").
// - Lista os veículos da empresa (qualquer membro ativo consulta).
// - Dono e gestor cadastram, editam, tiram de uso e voltam a usar.
// - A CNH exigida aparece como prévia; quem calcula e grava é o servidor.
// - Todo veículo novo, ou com dado técnico alterado, vai para a análise da
//   Torre com o CRLV. O arquivo vai para o servidor (enviarDocumentoVerificacao)
//   e o app só guarda o caminho interno, nunca uma URL.
// =========================================================

import { FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosCadastro, type DocumentoEnviado } from '../../context/cadastroContexto';
import { useServicosFrota } from '../../context/frotaContexto';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import { NOME_DOCUMENTO, TIPOS_ARQUIVO_DOCUMENTO, problemaDoArquivo } from '../../lib/prestador';
import {
  CARROCERIAS,
  CATEGORIAS_VEICULO,
  FORMULARIO_VAZIO,
  NOME_CARROCERIA,
  NOME_CATEGORIA,
  NOME_COMPOSICAO,
  NOME_STATUS_VEICULO,
  ORDEM_CATEGORIAS,
  aplicarCategoria,
  aplicarComposicao,
  cnhExigida,
  dadosDoFormulario,
  formularioDoVeiculo,
  nomeDoVeiculo,
  problemasDoVeiculo,
  type CategoriaVeiculo,
  type Composicao,
  type FormularioVeiculo,
  type VeiculoFrota,
} from '../../lib/frota';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Campo, Pagina, Secao, Selecao, Selo, estiloBotao } from './ui';

const TOM_STATUS = { pendente: 'atencao', aprovado: 'ok', recusado: 'erro' } as const;
const kg = (n: number | null) => (n === null ? '—' : `${n.toLocaleString('pt-BR')} kg`);

function CartaoVeiculo({ veiculo, podeGerir, ocupado, aoEditar, aoAlterar }: {
  veiculo: VeiculoFrota;
  podeGerir: boolean;
  ocupado: boolean;
  aoEditar: () => void;
  aoAlterar: (acao: 'inativar' | 'reativar') => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const nome = nomeDoVeiculo(veiculo);
  return (
    <li aria-label={nome} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-white">{nome}</p>
          <p className="text-xs text-slate-400">
            {NOME_CATEGORIA[veiculo.categoria]} · {NOME_COMPOSICAO[veiculo.composicao]} · {veiculo.eixos} eixos · {NOME_CARROCERIA[veiculo.carroceria]}
          </p>
          <p className="text-xs text-slate-400">Placas: {veiculo.placas.join(', ')} · Carga: {kg(veiculo.capacidadeKg)} · PBT: {kg(veiculo.pbtKg)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Selo tom={TOM_STATUS[veiculo.status]}>{NOME_STATUS_VEICULO[veiculo.status]}</Selo>
          <Selo>CNH {veiculo.cnhExigida}</Selo>
          {!veiculo.ativo && <Selo tom="atencao">Fora de uso</Selo>}
        </div>
      </div>
      {veiculo.motivoRecusa && <Aviso tom="erro">Motivo da recusa: {veiculo.motivoRecusa}. Corrija os dados ou envie o documento de novo.</Aviso>}
      {podeGerir && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {veiculo.ativo && <button type="button" disabled={ocupado} onClick={aoEditar} className={estiloBotao.secundario}>Editar</button>}
          {veiculo.ativo && !confirmar && (
            <button type="button" disabled={ocupado} onClick={() => setConfirmar(true)} className={estiloBotao.perigo}>Tirar de uso</button>
          )}
          {veiculo.ativo && confirmar && (
            <>
              <button type="button" disabled={ocupado} onClick={() => aoAlterar('inativar')} className={estiloBotao.perigo}>Confirmar: tirar de uso</button>
              <button type="button" disabled={ocupado} onClick={() => setConfirmar(false)} className={estiloBotao.secundario}>Cancelar</button>
            </>
          )}
          {!veiculo.ativo && <button type="button" disabled={ocupado} onClick={() => aoAlterar('reativar')} className={estiloBotao.secundario}>Voltar a usar</button>}
        </div>
      )}
    </li>
  );
}

function Documentos({ enviados, aoMudar, obrigatorio }: {
  enviados: DocumentoEnviado[];
  aoMudar: (lista: DocumentoEnviado[]) => void;
  obrigatorio: boolean;
}) {
  const servicos = useServicosCadastro();
  const [tipo, setTipo] = useState<'crlv' | 'rntrc' | 'outro'>('crlv');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const idArquivo = useId();

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    const problema = problemaDoArquivo(arquivo);
    if (problema) { setErro(problema); return; }
    setEnviando(true);
    try {
      const doc = await servicos.enviarDocumento(tipo, arquivo);
      aoMudar([...enviados, doc]);
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível enviar o arquivo agora.'));
    } finally {
      setEnviando(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-xl border border-white/10 p-4">
      <legend className="px-1 text-sm font-bold text-white">Documentos do veículo</legend>
      <p className="text-xs text-slate-400">
        {obrigatorio ? 'O CRLV é obrigatório. ' : 'Mudou placa, PBT, capacidade, eixos ou carroceria? Envie o CRLV atualizado. '}
        Foto (JPG ou PNG) ou PDF de até 4 MB. Só a equipe de análise vê.
      </p>
      <Selecao nome="tipoDocumentoVeiculo" rotulo="Tipo de documento" valor={tipo} aoMudar={v => setTipo(v as typeof tipo)}
        opcoes={(['crlv', 'rntrc', 'outro'] as const).map(t => ({ valor: t, rotulo: NOME_DOCUMENTO[t] }))} />
      <label htmlFor={idArquivo} className="text-sm font-semibold text-slate-200">Arquivo</label>
      <input id={idArquivo} ref={entrada} type="file" accept={TIPOS_ARQUIVO_DOCUMENTO.join(',')} disabled={enviando || enviados.length >= 10}
        onChange={e => void escolher(e.target.files?.[0])}
        className="min-h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-600 file:px-3 file:py-2 file:font-bold file:text-white" />
      {enviando && <p role="status" className="text-sm text-cyan-200">Enviando arquivo…</p>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {enviados.length > 0 && (
        <ul aria-label="Documentos anexados" className="flex flex-col gap-2">
          {enviados.map((d, i) => (
            <li key={d.caminho} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm">
              <span className="min-w-0"><span className="block font-semibold text-white">{NOME_DOCUMENTO[d.tipo]}</span><span className="block truncate text-xs text-slate-400">{d.nomeArquivo}</span></span>
              <button type="button" onClick={() => aoMudar(enviados.filter((_, j) => j !== i))} className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-bold text-slate-300 hover:text-white" aria-label={`Tirar ${NOME_DOCUMENTO[d.tipo]}`}>Tirar</button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

function FormularioVeiculoFrota({ org, veiculo, aoConcluir, aoCancelar }: {
  org: DadosOrganizacao;
  veiculo: VeiculoFrota | null;
  aoConcluir: (texto: string) => void;
  aoCancelar: () => void;
}) {
  const servicos = useServicosFrota();
  const [f, setF] = useState<FormularioVeiculo>(veiculo ? formularioDoVeiculo(veiculo) : FORMULARIO_VAZIO);
  const [documentos, setDocumentos] = useState<DocumentoEnviado[]>([]);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const problemas = problemasDoVeiculo(f);
  const faltaCrlv = !veiculo && !documentos.some(d => d.tipo === 'crlv');
  const regra = f.categoria ? CATEGORIAS_VEICULO[f.categoria] : null;
  const articulado = f.placas.length > 1;
  const previaCnh = f.composicao ? cnhExigida({ composicao: f.composicao, pbtKg: Number(f.pbtKg) || null, pbtAcopladoKg: Number(f.pbtAcopladoKg) || null }) : null;
  const mostrar = (campo: keyof FormularioVeiculo) => (tentou ? problemas[campo] : undefined);
  const mudar = (campo: keyof FormularioVeiculo) => (valor: string) => setF(atual => ({ ...atual, [campo]: valor }));

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setTentou(true);
    setErro(null);
    if (Object.keys(problemas).length > 0 || faltaCrlv || enviando) return;
    setEnviando(true);
    try {
      const r = await servicos.salvarVeiculo(org.id, veiculo?.id || null, dadosDoFormulario(f), documentos.map(d => ({ tipo: d.tipo, caminho: d.caminho })));
      aoConcluir(r.status === 'pendente'
        ? `Veículo enviado para análise. CNH exigida: ${r.cnhExigida}. Avisaremos quando a Torre decidir.`
        : 'Dados do veículo atualizados.');
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível salvar o veículo agora.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Secao titulo={veiculo ? `Editar ${nomeDoVeiculo(veiculo)}` : 'Cadastrar veículo'} id="formulario-veiculo">
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4" aria-label="Dados do veículo">
        <Selecao nome="categoria" rotulo="Categoria" valor={f.categoria}
          aoMudar={v => setF(atual => (v ? aplicarCategoria(atual, v as CategoriaVeiculo) : { ...atual, categoria: '' }))}
          opcoes={[{ valor: '', rotulo: 'Escolha' }, ...ORDEM_CATEGORIAS.map(c => ({ valor: c, rotulo: NOME_CATEGORIA[c] }))]} />
        {mostrar('categoria') && <Aviso tom="erro">{mostrar('categoria')}</Aviso>}
        {regra && (
          <>
            <Selecao nome="composicao" rotulo="Composição" valor={f.composicao}
              aoMudar={v => setF(atual => aplicarComposicao(atual, v as Composicao))}
              opcoes={regra.composicoes.map(c => ({ valor: c, rotulo: NOME_COMPOSICAO[c] }))} />
            <Campo rotulo="Eixos (total da composição)" name="eixos" inputMode="numeric" value={f.eixos} onChange={e => mudar('eixos')(e.target.value)}
              ajuda={mostrar('eixos') || (regra.eixos[0] === regra.eixos[1] ? `${regra.eixos[0]} eixos` : `De ${regra.eixos[0]} a ${regra.eixos[1]}`)} aria-invalid={Boolean(mostrar('eixos'))} />
            <Selecao nome="carroceria" rotulo="Carroceria" valor={f.carroceria} aoMudar={mudar('carroceria')}
              opcoes={[{ valor: '', rotulo: 'Escolha' }, ...CARROCERIAS.map(c => ({ valor: c, rotulo: NOME_CARROCERIA[c] }))]} />
            {mostrar('carroceria') && <Aviso tom="erro">{mostrar('carroceria')}</Aviso>}
            {f.placas.map((placa, i) => (
              <Campo key={i} rotulo={f.placas.length === 1 ? 'Placa' : i === 0 ? 'Placa do cavalo' : `Placa da unidade acoplada ${i}`} name={`placa${i}`}
                value={placa} maxLength={8} autoCapitalize="characters" onChange={e => setF(atual => ({ ...atual, placas: atual.placas.map((p, j) => (j === i ? e.target.value : p)) }))}
                ajuda={i === f.placas.length - 1 ? mostrar('placas') : undefined} aria-invalid={Boolean(mostrar('placas'))} />
            ))}
            <Campo rotulo={articulado ? 'PBTC da composição (kg)' : 'Peso bruto total, PBT (kg)'} name="pbtKg" inputMode="numeric" value={f.pbtKg}
              onChange={e => mudar('pbtKg')(e.target.value)} ajuda={mostrar('pbtKg') || 'Está no CRLV.'} aria-invalid={Boolean(mostrar('pbtKg'))} />
            {articulado && (
              <Campo rotulo="PBT da unidade acoplada (kg, opcional)" name="pbtAcopladoKg" inputMode="numeric" value={f.pbtAcopladoKg}
                onChange={e => mudar('pbtAcopladoKg')(e.target.value)} ajuda={mostrar('pbtAcopladoKg') || 'Sem este dado, vale a exigência de CNH E.'} />
            )}
            <Campo rotulo="Capacidade de carga (kg)" name="capacidadeKg" inputMode="numeric" value={f.capacidadeKg}
              onChange={e => mudar('capacidadeKg')(e.target.value)} ajuda={mostrar('capacidadeKg')} aria-invalid={Boolean(mostrar('capacidadeKg'))} />
            <Campo rotulo="Volume (m³, opcional)" name="volumeM3" inputMode="decimal" value={f.volumeM3} onChange={e => mudar('volumeM3')(e.target.value)} ajuda={mostrar('volumeM3')} />
            <Campo rotulo="Identificação (opcional)" name="identificacao" value={f.identificacao} maxLength={60} placeholder="Ex.: Truck 01" onChange={e => mudar('identificacao')(e.target.value)} />
            <Campo rotulo="Marca e modelo (opcional)" name="modelo" value={f.modelo} maxLength={80} onChange={e => mudar('modelo')(e.target.value)} />
            <Campo rotulo="RNTRC (opcional)" name="rntrc" inputMode="numeric" value={f.rntrc} maxLength={20} onChange={e => mudar('rntrc')(e.target.value)} ajuda={mostrar('rntrc')} />
            {previaCnh && (
              <p role="status" className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-3 text-sm text-cyan-100">
                CNH exigida para dirigir: <strong>{previaCnh}</strong>. O valor final é calculado pelo servidor.
              </p>
            )}
            <Documentos enviados={documentos} aoMudar={setDocumentos} obrigatorio={!veiculo} />
            {tentou && faltaCrlv && <Aviso tom="erro">Envie o CRLV do veículo.</Aviso>}
          </>
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="submit" disabled={enviando} className={estiloBotao.principal}>
            {enviando ? 'Salvando…' : veiculo ? 'Salvar alterações' : 'Enviar para análise'}
          </button>
          <button type="button" disabled={enviando} onClick={aoCancelar} className={estiloBotao.secundario}>Cancelar</button>
        </div>
      </form>
    </Secao>
  );
}

type Lista = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; veiculos: VeiculoFrota[] };

function Frota({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosFrota();
  const podeGerir = temPermissaoOrganizacao(org.meuPapel, 'org.editar');
  const [lista, setLista] = useState<Lista>({ estado: 'carregando' });
  const [formulario, setFormulario] = useState<{ veiculo: VeiculoFrota | null } | null>(null);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setLista({ estado: 'ok', veiculos: await servicos.listarVeiculos(org.id) });
    } catch (e) {
      setLista({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar a frota agora.') });
    }
  }, [servicos, org.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function alterar(veiculo: VeiculoFrota, acao: 'inativar' | 'reativar') {
    setMensagem(null);
    setOcupado(true);
    try {
      await servicos.alterarVeiculo(org.id, veiculo.id, acao);
      setMensagem({ tom: 'ok', texto: acao === 'inativar' ? `${nomeDoVeiculo(veiculo)} saiu de uso.` : `${nomeDoVeiculo(veiculo)} voltou a ser usado.` });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  const ativos = lista.estado === 'ok' ? lista.veiculos.filter(v => v.ativo) : [];
  return (
    <>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {podeGerir && !formulario && (
        <button type="button" onClick={() => { setMensagem(null); setFormulario({ veiculo: null }); }} className={estiloBotao.principal}>Cadastrar veículo</button>
      )}
      {formulario && (
        <FormularioVeiculoFrota
          key={formulario.veiculo?.id || 'novo'}
          org={org}
          veiculo={formulario.veiculo}
          aoCancelar={() => setFormulario(null)}
          aoConcluir={texto => { setFormulario(null); setMensagem({ tom: 'ok', texto }); void carregar(); }}
        />
      )}
      <Secao titulo="Veículos">
        {lista.estado === 'carregando' && <p role="status" className="text-sm text-slate-300">Carregando frota…</p>}
        {lista.estado === 'erro' && (
          <div className="flex flex-col gap-3">
            <Aviso tom="erro">{lista.mensagem}</Aviso>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
          </div>
        )}
        {lista.estado === 'ok' && lista.veiculos.length === 0 && (
          <p className="text-sm text-slate-300">Nenhum veículo cadastrado ainda.{podeGerir ? ' Comece por "Cadastrar veículo".' : ''}</p>
        )}
        {lista.estado === 'ok' && lista.veiculos.length > 0 && (
          <>
            <p className="text-xs text-slate-400">{ativos.length} em uso · {ativos.filter(v => v.status === 'aprovado').length} aprovados</p>
            <ul>
              {lista.veiculos.map(v => (
                <CartaoVeiculo key={v.id} veiculo={v} podeGerir={podeGerir} ocupado={ocupado}
                  aoEditar={() => { setMensagem(null); setFormulario({ veiculo: v }); }}
                  aoAlterar={acao => void alterar(v, acao)} />
              ))}
            </ul>
          </>
        )}
      </Secao>
    </>
  );
}

export default function FrotaEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const voltar = { para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) };

  if (!org.capacidades.prestaFrete) {
    return (
      <Pagina titulo="Minha frota" voltar={voltar}>
        <p className="text-sm text-slate-300">A frota é para empresas que fazem fretes com veículos próprios.</p>
        {temPermissaoOrganizacao(org.meuPapel, 'org.editar') && (
          <Link to={`/empresa/${orgId}/configuracoes`} className={estiloBotao.secundario}>Ativar "Minha frota faz fretes"</Link>
        )}
      </Pagina>
    );
  }

  return (
    <Pagina titulo="Minha frota" subtitulo="Veículos da empresa. Cada veículo passa pela análise da Torre antes de rodar." voltar={voltar}>
      <Link to={`/empresa/${orgId}/motoristas`} className={estiloBotao.secundario}>Motoristas da frota</Link>
      <Frota org={org} />
    </Pagina>
  );
}
