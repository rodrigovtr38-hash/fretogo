// =========================================================
// NOME DO ARQUIVO: src/pages/perfil/PerfilPrestador.tsx
// Etapa 1.4: /perfil/prestador — perfil de quem trabalha em serviços
// operacionais (funções, região, distância, dias, transporte, alimentação,
// autônomo ou por empresa prestadora) e envio de documentos para a Torre.
// Grava só pela Cloud Function salvarPerfilPrestador. O feed de serviços
// que usa estes dados vem na Fase 3.
// =========================================================

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import EnvioDocumentos from '../../components/EnvioDocumentos';
import { TelaCarregando } from '../../components/RotaProtegida';
import { useConta } from '../../context/contaContexto';
import { useServicosCadastro } from '../../context/cadastroContexto';
import {
  ALIMENTACAO_PRESTADOR,
  DIAS_SEMANA,
  FUNCOES_PRESTADOR,
  NOME_ALIMENTACAO,
  NOME_DURACAO_PREFERIDA,
  NOME_TURNO_PREFERIDO,
  DURACAO_PREFERIDA,
  TURNO_PREFERIDO,
  completudeDoPerfil,
  type DuracaoPreferida,
  type TurnoPreferido,
  NOME_DIA,
  NOME_FUNCAO,
  LOCOMOCAO_PRESTADOR,
  NOME_LOCOMOCAO,
  alternarLocomocao,
  UFS,
  mensagemDeErroCadastro,
  paraEnvio,
  problemasDoPerfil,
  textoSituacao,
  type DiaSemana,
  type FuncaoPrestador,
  type PerfilPrestador as Perfil,
  type SituacaoVerificacao,
} from '../../lib/prestador';
import { Aviso, Campo, Marcacao, Pagina, Secao, Selecao, Selo, estiloBotao } from '../empresa/ui';

type Leitura =
  | { estado: 'carregando' }
  | { estado: 'erro' }
  | { estado: 'ok'; perfil: Perfil; situacao: SituacaoVerificacao };

const PERIODO_PADRAO = { inicio: '08:00', fim: '17:00' };

function tomDaSituacao(status: SituacaoVerificacao['status']): 'ok' | 'atencao' | 'erro' | 'neutro' {
  if (status === 'aprovada') return 'ok';
  if (status === 'recusada' || status === 'suspensa') return 'erro';
  if (status === 'sem_perfil') return 'neutro';
  return 'atencao';
}

export default function PerfilPrestador() {
  const { conta } = useConta();
  const servicos = useServicosCadastro();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [problemas, setProblemas] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [localizando, setLocalizando] = useState(false);
  const [versao, setVersao] = useState(0);

  const recarregar = useCallback(() => setVersao(v => v + 1), []);

  useEffect(() => {
    let ativo = true;
    servicos.lerPerfilPrestador().then(
      r => {
        if (!ativo) return;
        setLeitura({ estado: 'ok', ...r });
        setPerfil(r.perfil);
      },
      () => { if (ativo) setLeitura({ estado: 'erro' }); },
    );
    return () => { ativo = false; };
  }, [servicos, versao]);

  if (leitura.estado === 'carregando' || !perfil) {
    if (leitura.estado === 'erro') {
      return (
        <Pagina titulo="Perfil de prestador" voltar={{ para: '/inicio', rotulo: 'Início' }}>
          <Aviso tom="erro">Não foi possível abrir seu perfil agora.</Aviso>
          <button type="button" className={estiloBotao.secundario} onClick={recarregar}>Tentar de novo</button>
        </Pagina>
      );
    }
    return <TelaCarregando />;
  }

  const { situacao } = leitura as Extract<Leitura, { estado: 'ok' }>;
  const textos = textoSituacao(situacao);
  const prestadoras = conta.organizacoes.filter(o => o.statusMembro === 'ativo' && o.capacidades.prestaServico);
  const mudar = (parcial: Partial<Perfil>) => {
    setSalvo(false);
    setPerfil(atual => ({ ...(atual as Perfil), ...parcial }));
  };
  const mudarRegiao = (parcial: Partial<Perfil['regiao']>) => {
    // Trocar a cidade apaga a localização confirmada.
    const limpa = 'cidade' in parcial || 'uf' in parcial ? { lat: null, lng: null } : {};
    mudar({ regiao: { ...perfil.regiao, ...limpa, ...parcial } });
  };

  const alternarFuncao = (funcao: FuncaoPrestador, marcado: boolean) => {
    const funcoes = marcado ? [...perfil.funcoes, funcao] : perfil.funcoes.filter(f => f !== funcao);
    mudar({ funcoes });
  };

  const alternarDia = (dia: DiaSemana, marcado: boolean) => {
    const disponibilidade = { ...perfil.disponibilidade };
    if (marcado) disponibilidade[dia] = disponibilidade[dia]?.length ? disponibilidade[dia] : [{ ...PERIODO_PADRAO }];
    else delete disponibilidade[dia];
    mudar({ disponibilidade });
  };

  const mudarHorario = (dia: DiaSemana, campo: 'inicio' | 'fim', valor: string) => {
    const [primeiro, ...outros] = perfil.disponibilidade[dia] || [{ ...PERIODO_PADRAO }];
    mudar({ disponibilidade: { ...perfil.disponibilidade, [dia]: [{ ...primeiro, [campo]: valor }, ...outros] } });
  };

  async function localizar(origem: 'aparelho' | 'cidade') {
    setErro(null);
    setLocalizando(true);
    try {
      const local = origem === 'aparelho'
        ? await servicos.localizarAparelho()
        : await servicos.localizarCidade(perfil!.regiao.cidade.trim(), perfil!.regiao.uf);
      mudar({ regiao: { ...perfil!.regiao, lat: local.lat, lng: local.lng } });
    } catch (e: any) {
      setErro(e?.message || 'Não foi possível localizar.');
    } finally {
      setLocalizando(false);
    }
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    setSalvo(false);
    const lista = problemasDoPerfil(perfil!);
    setProblemas(lista);
    if (lista.length) return;
    setSalvando(true);
    try {
      await servicos.salvarPerfilPrestador(paraEnvio(perfil!));
      setSalvo(true);
      recarregar();
    } catch (e) {
      setErro(mensagemDeErroCadastro(e));
    } finally {
      setSalvando(false);
    }
  }

  const podeEnviarDocumentos = situacao.status !== 'sem_perfil'
    && (situacao.status === 'pendente' || situacao.status === 'recusada')
    && !situacao.emAnalise;
  const localizacaoConfirmada = perfil.regiao.lat !== null && perfil.regiao.lng !== null;

  return (
    <Pagina
      titulo="Perfil de prestador"
      subtitulo="Para receber serviços operacionais perto de você."
      voltar={{ para: '/inicio', rotulo: 'Início' }}
    >
      <Secao titulo="Situação do cadastro">
        <div className="flex flex-col gap-2">
          <Selo tom={tomDaSituacao(situacao.status)}>{textos.titulo}</Selo>
          {textos.detalhe && <p className="text-sm text-slate-700">{textos.detalhe}</p>}
        </div>
      </Secao>

      <CompletudePerfil itens={completudeDoPerfil(perfil, situacao, { documentoEnviado: false, telefone: Boolean(conta.usuario?.telefone), foto: Boolean(conta.usuario?.fotoVersao), contatoEmergencia: conta.usuario?.temContatoEmergencia === true })} />

      <form onSubmit={salvar} className="flex flex-col gap-4" noValidate>
        <Secao titulo="O que você faz">
          <div className="grid gap-2 sm:grid-cols-2">
            {FUNCOES_PRESTADOR.map(f => (
              <Marcacao key={f} nome={`funcao_${f}`} rotulo={NOME_FUNCAO[f]} marcado={perfil.funcoes.includes(f)} aoMudar={m => alternarFuncao(f, m)} />
            ))}
          </div>
        </Secao>

        <Secao titulo="Onde você atende">
          <div className="flex flex-col gap-3">
            <Campo rotulo="Cidade" name="cidade" value={perfil.regiao.cidade} autoComplete="address-level2" onChange={e => mudarRegiao({ cidade: e.target.value })} />
            <Selecao
              nome="uf"
              rotulo="Estado"
              valor={perfil.regiao.uf}
              aoMudar={uf => mudarRegiao({ uf })}
              opcoes={[{ valor: '', rotulo: 'Escolha' }, ...UFS.map(uf => ({ valor: uf, rotulo: uf }))]}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" className={estiloBotao.secundario} disabled={localizando} onClick={() => localizar('aparelho')}>
                Usar minha localização
              </button>
              <button
                type="button"
                className={estiloBotao.secundario}
                disabled={localizando || !perfil.regiao.cidade.trim() || !perfil.regiao.uf}
                onClick={() => localizar('cidade')}
              >
                Localizar pela cidade
              </button>
            </div>
            <p role="status" className="text-xs text-slate-600">
              {localizando ? 'Localizando…' : localizacaoConfirmada ? 'Localização confirmada.' : 'Confirme a localização para calcular a distância dos serviços.'}
            </p>
            <Campo
              rotulo="Distância máxima (km)"
              name="raioKm"
              type="number"
              inputMode="numeric"
              min={1}
              max={200}
              value={String(perfil.raioKm)}
              onChange={e => mudar({ raioKm: Number(e.target.value) })}
              ajuda="Até quantos quilômetros você aceita ir. De 1 a 200."
            />
          </div>
        </Secao>

        <Secao titulo="Quando você pode trabalhar">
          <div className="flex flex-col gap-2">
            {DIAS_SEMANA.map(dia => {
              const periodos = perfil.disponibilidade[dia];
              const marcado = Boolean(periodos?.length);
              return (
                <div key={dia} className="flex flex-col gap-2">
                  <Marcacao nome={`dia_${dia}`} rotulo={NOME_DIA[dia]} marcado={marcado} aoMudar={m => alternarDia(dia, m)} />
                  {marcado && (
                    <div className="grid grid-cols-2 gap-2 pl-2">
                      <Campo rotulo={`Início (${NOME_DIA[dia]})`} type="time" name={`inicio_${dia}`} value={periodos![0].inicio} onChange={e => mudarHorario(dia, 'inicio', e.target.value)} />
                      <Campo rotulo={`Fim (${NOME_DIA[dia]})`} type="time" name={`fim_${dia}`} value={periodos![0].fim} onChange={e => mudarHorario(dia, 'fim', e.target.value)} />
                      {periodos!.length > 1 && (
                        <p className="col-span-2 text-xs text-slate-600">Mais {periodos!.length - 1} horário(s) neste dia, mantido(s).</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Secao>

        <Secao titulo="Transporte e alimentação">
          <div className="flex flex-col gap-3">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-bold text-slate-800">Como você vai até o local (marque todas)</legend>
              <div className="grid grid-cols-2 gap-2">
                {LOCOMOCAO_PRESTADOR.map(l => (
                  <Marcacao key={l} nome={`locomocao_${l}`} rotulo={NOME_LOCOMOCAO[l]} marcado={perfil.preferencias.locomocao.includes(l)}
                    aoMudar={m => mudar({ preferencias: { ...perfil.preferencias, locomocao: alternarLocomocao(perfil.preferencias.locomocao, l, m) } })} />
                ))}
              </div>
            </fieldset>
            <Selecao
              nome="alimentacao"
              rotulo="Alimentação"
              valor={perfil.preferencias.alimentacao}
              aoMudar={alimentacao => mudar({ preferencias: { ...perfil.preferencias, alimentacao } })}
              opcoes={[{ valor: '', rotulo: 'Escolha' }, ...ALIMENTACAO_PRESTADOR.map(a => ({ valor: a, rotulo: NOME_ALIMENTACAO[a] }))]}
            />
          </div>
        </Secao>

        <Secao titulo="Que serviços você prefere">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-slate-700">Ajuda a mostrar primeiro o que combina com você. Não esconde nenhum serviço.</p>
            <Selecao
              nome="turnoPreferido"
              rotulo="Turno"
              valor={perfil.preferencias.turno}
              aoMudar={turno => mudar({ preferencias: { ...perfil.preferencias, turno: turno as TurnoPreferido } })}
              opcoes={TURNO_PREFERIDO.map(t => ({ valor: t, rotulo: NOME_TURNO_PREFERIDO[t] }))}
            />
            <Selecao
              nome="duracaoPreferida"
              rotulo="Duração do serviço"
              valor={perfil.preferencias.duracao}
              aoMudar={duracao => mudar({ preferencias: { ...perfil.preferencias, duracao: duracao as DuracaoPreferida } })}
              opcoes={DURACAO_PREFERIDA.map(d => ({ valor: d, rotulo: NOME_DURACAO_PREFERIDA[d] }))}
            />
            <Marcacao nome="feriados" rotulo="Aceito trabalhar em feriados" marcado={perfil.preferencias.feriados}
              aoMudar={feriados => mudar({ preferencias: { ...perfil.preferencias, feriados } })} />
          </div>
        </Secao>

        <Secao titulo="Como você atua">
          <div className="flex flex-col gap-3">
            <Selecao
              nome="vinculo"
              rotulo="Atuação"
              valor={perfil.vinculo.tipo === 'organizacao' ? perfil.vinculo.organizacaoId : 'autonomo'}
              aoMudar={v => mudar({ vinculo: v === 'autonomo' ? { tipo: 'autonomo' } : { tipo: 'organizacao', organizacaoId: v } })}
              opcoes={[
                { valor: 'autonomo', rotulo: 'Por conta própria (autônomo)' },
                ...prestadoras.map(o => ({ valor: o.id, rotulo: `Pela empresa ${o.nome}` })),
              ]}
            />
            {prestadoras.length === 0 && (
              <p className="text-xs text-slate-600">Para atuar por uma empresa prestadora, peça a ela para incluir você na equipe.</p>
            )}
            <Campo
              rotulo="CPF (opcional)"
              name="cpf"
              inputMode="numeric"
              autoComplete="off"
              value={perfil.cpf}
              onChange={e => mudar({ cpf: e.target.value })}
              ajuda="Ajuda na análise do cadastro. Não aparece para empresas."
            />
          </div>
        </Secao>

        {problemas.length > 0 && (
          <div role="alert" className="rounded-xl border border-red-600/40 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-bold">Antes de salvar:</p>
            <ul className="mt-1 list-disc pl-5">{problemas.map(p => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        {salvo && <Aviso tom="ok">Perfil salvo.</Aviso>}
        <button type="submit" className={estiloBotao.principal} disabled={salvando}>
          {salvando ? 'Salvando…' : situacao.status === 'sem_perfil' ? 'Criar perfil' : 'Salvar perfil'}
        </button>
      </form>

      {podeEnviarDocumentos && (
        <Secao titulo="Documentos para análise">
          <EnvioDocumentos alvo={{ tipo: 'prestador', id: conta.uid || '' }} aoEnviar={recarregar} />
        </Secao>
      )}
    </Pagina>
  );
}

function CompletudePerfil({ itens }: { itens: ReturnType<typeof completudeDoPerfil> }) {
  const feitos = itens.filter(i => i.feito).length;
  return (
    <Secao titulo={`Seu perfil: ${feitos} de ${itens.length}`}>
      <div className="flex flex-col gap-2">
        <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Perfil completo" aria-valuemin={0} aria-valuemax={itens.length} aria-valuenow={feitos}>
          <div className="h-full rounded-full bg-marinho" style={{ width: `${Math.round((feitos / itens.length) * 100)}%` }} />
        </div>
        <ul className="flex flex-col gap-1 text-sm" aria-label="O que falta no perfil">
          {itens.map(i => (
            <li key={i.id} className={i.feito ? 'text-slate-600' : 'font-semibold text-tinta'}>
              <span aria-hidden="true">{i.feito ? '✓ ' : '○ '}</span>{i.texto}<span className="sr-only">{i.feito ? ': feito' : ': falta'}</span>
            </li>
          ))}
        </ul>
      </div>
    </Secao>
  );
}
