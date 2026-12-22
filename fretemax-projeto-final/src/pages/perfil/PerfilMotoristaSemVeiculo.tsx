// =========================================================
// NOME DO ARQUIVO: src/pages/perfil/PerfilMotoristaSemVeiculo.tsx
// Fase E3 (T5): /perfil/motorista-sem-veiculo ("Motorista para dirigir veículo
// de empresa"). Cadastro próprio desta atividade, separado do transportador
// com veículo (/motorista, motoristas_cadastros) e do motorista de frota (T4).
// - CNH (categoria, validade, EAR) com foto: a Torre confere antes da primeira
//   candidatura. Mudar a CNH pede foto nova e volta para análise.
// - Experiência, região, distância e dias disponíveis.
// Grava só por salvarPerfilMotoristaSemVeiculo; a foto vai pelo servidor
// (enviarDocumentoVerificacao) e o app guarda só o caminho interno.
// =========================================================

import { FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosCadastro, type DocumentoEnviado } from '../../context/cadastroContexto';
import { useServicosVagas } from '../../context/vagasContexto';
import { mensagemDeErro } from '../../lib/empresa';
import { NOME_CATEGORIA, ORDEM_CATEGORIAS, type CategoriaVeiculo } from '../../lib/frota';
import { DIAS_SEMANA, NOME_DIA, TIPOS_ARQUIVO_DOCUMENTO, UFS, problemaDoArquivo, type DiaSemana } from '../../lib/prestador';
import {
  NOME_VERIFICACAO,
  PERFIL_VAZIO,
  cnhMudou,
  formularioDoPerfil,
  perfilDoFormulario,
  problemasDoPerfil,
  type FormularioPerfil,
  type PerfilMotoristaSemVeiculo,
} from '../../lib/vagasMotorista';
import { Aviso, Campo, Marcacao, Pagina, Secao, Selecao, Selo, estiloBotao } from '../empresa/ui';

type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; perfil: PerfilMotoristaSemVeiculo | null };
const TOM = { pendente: 'atencao', aprovada: 'ok', recusada: 'erro', suspensa: 'erro' } as const;

function FotoCnh({ foto, aoMudar }: { foto: DocumentoEnviado | null; aoMudar: (d: DocumentoEnviado | null) => void }) {
  const servicos = useServicosCadastro();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const id = useId();
  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    const problema = problemaDoArquivo(arquivo);
    if (problema) { setErro(problema); return; }
    setEnviando(true);
    try {
      aoMudar(await servicos.enviarDocumento('cnh', arquivo));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível enviar a foto agora.'));
    } finally {
      setEnviando(false);
      if (entrada.current) entrada.current.value = '';
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-slate-200">Foto da CNH (frente e verso, ou o PDF da CNH digital)</label>
      <input id={id} ref={entrada} type="file" accept={TIPOS_ARQUIVO_DOCUMENTO.join(',')} disabled={enviando} onChange={e => void escolher(e.target.files?.[0])}
        className="min-h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-600 file:px-3 file:py-2 file:font-bold file:text-white" />
      <p className="text-xs text-slate-400">Só a equipe de análise vê. A empresa vê apenas a categoria e a validade.</p>
      {enviando && <p role="status" className="text-sm text-cyan-200">Enviando foto…</p>}
      {foto && (
        <p className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm">
          <span className="truncate text-white">{foto.nomeArquivo}</span>
          <button type="button" onClick={() => aoMudar(null)} className="min-h-11 shrink-0 px-3 text-xs font-bold text-slate-300">Tirar</button>
        </p>
      )}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </div>
  );
}

export default function PerfilMotoristaSemVeiculo() {
  const servicos = useServicosVagas();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [f, setF] = useState<FormularioPerfil>(PERFIL_VAZIO);
  const [foto, setFoto] = useState<DocumentoEnviado | null>(null);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    try {
      const perfil = await servicos.meuPerfilMotorista();
      setLeitura({ estado: 'ok', perfil });
      setF(perfil ? formularioDoPerfil(perfil) : PERFIL_VAZIO);
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar seu cadastro agora.') });
    }
  }, [servicos]);

  useEffect(() => { void carregar(); }, [carregar]);

  const voltar = { para: '/inicio', rotulo: 'Início' };
  if (leitura.estado === 'carregando') return <Pagina titulo="Motorista para dirigir veículo de empresa" voltar={voltar}><p role="status" className="text-sm text-slate-300">Carregando…</p></Pagina>;
  if (leitura.estado === 'erro') {
    return (
      <Pagina titulo="Motorista para dirigir veículo de empresa" voltar={voltar}>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
      </Pagina>
    );
  }

  const atual = leitura.perfil;
  const problemas = problemasDoPerfil(f);
  const precisaFoto = cnhMudou(f, atual) || atual?.verificacao.status === 'recusada';
  const mostrar = (campo: keyof FormularioPerfil) => (tentou ? problemas[campo] : undefined);
  const mudar = (campo: keyof FormularioPerfil) => (valor: string) => setF(a => ({ ...a, [campo]: valor }));
  const alternar = <T,>(listaAtual: T[], item: T, marcado: boolean) => (marcado ? [...listaAtual, item] : listaAtual.filter(x => x !== item));

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setTentou(true);
    setMensagem(null);
    if (Object.keys(problemas).length > 0 || (precisaFoto && !foto) || enviando) return;
    setEnviando(true);
    try {
      const r = await servicos.salvarPerfilMotorista(perfilDoFormulario(f), foto ? [{ tipo: foto.tipo, caminho: foto.caminho }] : []);
      setFoto(null);
      setTentou(false);
      setMensagem({ tom: 'ok', texto: r.status === 'pendente' ? 'Cadastro enviado. A Torre vai conferir sua CNH; avisaremos quando terminar.' : 'Cadastro atualizado.' });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e, 'Não foi possível salvar agora.') });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Pagina titulo="Motorista para dirigir veículo de empresa" subtitulo="Você dirige o veículo da empresa, por dia, viagem ou período. Não precisa ter veículo." voltar={voltar}>
      {atual && (
        <Secao titulo="Situação do cadastro">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Selo tom={TOM[atual.verificacao.status]}>{NOME_VERIFICACAO[atual.verificacao.status]}</Selo>
              <Selo tom={atual.cnh.conferida ? 'ok' : 'atencao'}>{atual.cnh.conferida ? `CNH ${atual.cnh.categoria} conferida` : 'CNH aguardando conferência'}</Selo>
            </div>
            {atual.verificacao.status === 'recusada' && atual.verificacao.motivo && <Aviso tom="erro">Motivo: {atual.verificacao.motivo}. Corrija e envie uma foto nova.</Aviso>}
            {atual.verificacao.status === 'aprovada' && <Link to="/vagas/motorista" className={estiloBotao.principal}>Ver vagas de motorista</Link>}
          </div>
        </Secao>
      )}
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4" aria-label="Cadastro de motorista sem veículo">
        <Secao titulo="Sua CNH">
          <div className="flex flex-col gap-4">
            <Campo rotulo="Categoria da CNH" name="cnhCategoria" value={f.cnhCategoria} maxLength={5} autoCapitalize="characters" onChange={e => mudar('cnhCategoria')(e.target.value)}
              ajuda={mostrar('cnhCategoria') || 'Como está na carteira: B, C, D, E ou AE, por exemplo.'} aria-invalid={Boolean(mostrar('cnhCategoria'))} />
            <Campo rotulo="Validade da CNH" name="cnhValidade" type="date" value={f.cnhValidade} onChange={e => mudar('cnhValidade')(e.target.value)} ajuda={mostrar('cnhValidade')} aria-invalid={Boolean(mostrar('cnhValidade'))} />
            <Selecao nome="ear" rotulo="A CNH tem a observação EAR (exerce atividade remunerada)?" valor={f.ear === null ? '' : f.ear ? 'sim' : 'nao'}
              aoMudar={v => setF(a => ({ ...a, ear: v === '' ? null : v === 'sim' }))}
              opcoes={[{ valor: '', rotulo: 'Escolha' }, { valor: 'sim', rotulo: 'Sim' }, { valor: 'nao', rotulo: 'Não' }]} />
            {mostrar('ear') && <Aviso tom="erro">{mostrar('ear')}</Aviso>}
            {(precisaFoto || foto) && <FotoCnh foto={foto} aoMudar={setFoto} />}
            {tentou && precisaFoto && !foto && <Aviso tom="erro">Envie a foto da CNH.</Aviso>}
          </div>
        </Secao>
        <Secao titulo="Experiência">
          <div className="flex flex-col gap-4">
            <Campo rotulo="Anos de experiência como motorista profissional" name="experienciaAnos" inputMode="numeric" value={f.experienciaAnos}
              onChange={e => mudar('experienciaAnos')(e.target.value)} ajuda={mostrar('experienciaAnos')} aria-invalid={Boolean(mostrar('experienciaAnos'))} />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold text-slate-200">Veículos que você já dirigiu</legend>
              {ORDEM_CATEGORIAS.map((c: CategoriaVeiculo) => (
                <Marcacao key={c} nome={`exp_${c}`} rotulo={NOME_CATEGORIA[c]} marcado={f.categoriasExperiencia.includes(c)}
                  aoMudar={m => setF(a => ({ ...a, categoriasExperiencia: alternar(a.categoriasExperiencia, c, m) }))} />
              ))}
              {mostrar('categoriasExperiencia') && <Aviso tom="erro">{mostrar('categoriasExperiencia')}</Aviso>}
            </fieldset>
            <Campo rotulo="Apresentação (opcional)" name="apresentacao" value={f.apresentacao} maxLength={500} onChange={e => mudar('apresentacao')(e.target.value)}
              ajuda={mostrar('apresentacao') || 'Rotas que conhece, tipos de carga, cursos (MOPP, por exemplo).'} />
          </div>
        </Secao>
        <Secao titulo="Onde e quando">
          <div className="flex flex-col gap-4">
            <Campo rotulo="Cidade" name="cidade" value={f.cidade} maxLength={120} onChange={e => mudar('cidade')(e.target.value)} ajuda={mostrar('cidade')} aria-invalid={Boolean(mostrar('cidade'))} />
            <Selecao nome="uf" rotulo="Estado" valor={f.uf} aoMudar={mudar('uf')} opcoes={[{ valor: '', rotulo: 'Escolha' }, ...UFS.map(u => ({ valor: u, rotulo: u }))]} />
            {mostrar('uf') && <Aviso tom="erro">{mostrar('uf')}</Aviso>}
            <Campo rotulo="Até quantos km aceita viajar" name="raioKm" inputMode="numeric" value={f.raioKm} onChange={e => mudar('raioKm')(e.target.value)} ajuda={mostrar('raioKm')} />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold text-slate-200">Dias em que pode trabalhar</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {DIAS_SEMANA.map((d: DiaSemana) => (
                  <Marcacao key={d} nome={`dia_${d}`} rotulo={NOME_DIA[d]} marcado={f.dias.includes(d)} aoMudar={m => setF(a => ({ ...a, dias: alternar(a.dias, d, m) }))} />
                ))}
              </div>
              {mostrar('dias') && <Aviso tom="erro">{mostrar('dias')}</Aviso>}
            </fieldset>
          </div>
        </Secao>
        <button type="submit" disabled={enviando} className={estiloBotao.principal}>
          {enviando ? 'Enviando…' : atual ? 'Salvar cadastro' : 'Enviar para análise'}
        </button>
      </form>
    </Pagina>
  );
}
