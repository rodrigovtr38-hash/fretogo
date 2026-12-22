// =========================================================
// NOME DO ARQUIVO: src/components/EnvioDocumentos.tsx
// Etapa 1.4: envio de documentos para análise da Torre (prestador e empresa).
// 1. A pessoa escolhe o tipo e o arquivo; cada arquivo vai para o servidor
//    (enviarDocumentoVerificacao), que devolve só o caminho interno.
// 2. "Enviar para análise" cria o pedido (solicitarVerificacao).
// Enviar não aprova: a decisão é sempre da Torre.
// =========================================================

import { useId, useRef, useState } from 'react';

import { useServicosCadastro, type AlvoVerificacao, type DocumentoEnviado } from '../context/cadastroContexto';
import {
  DOCUMENTOS_SUGERIDOS,
  NOME_DOCUMENTO,
  TIPOS_ARQUIVO_DOCUMENTO,
  TIPOS_DOCUMENTO_VERIFICACAO,
  mensagemDeErroCadastro,
  problemaDoArquivo,
  type TipoDocumento,
} from '../lib/prestador';
import { Aviso, Selecao, estiloBotao } from '../pages/empresa/ui';

const LIMITE_POR_PEDIDO = 10;
// Fase E3 (T5): a foto da CNH do motorista sem veículo vai pela tela dele.
const DOCUMENTOS_SO_DO_VEICULO: readonly TipoDocumento[] = ['crlv', 'rntrc', 'cnh'];

export default function EnvioDocumentos({ alvo, aoEnviar }: {
  alvo: AlvoVerificacao;
  /** Chamado depois que o pedido de análise foi criado. */
  aoEnviar?: () => void;
}) {
  const servicos = useServicosCadastro();
  const sugeridos = DOCUMENTOS_SUGERIDOS[alvo.tipo];
  // CRLV e RNTRC são documentos do veículo (tela da frota), não da pessoa ou da empresa.
  const ordem = [...sugeridos, ...TIPOS_DOCUMENTO_VERIFICACAO.filter(t => !sugeridos.includes(t) && !DOCUMENTOS_SO_DO_VEICULO.includes(t))];
  const [tipo, setTipo] = useState<TipoDocumento>(sugeridos[0]);
  const [enviados, setEnviados] = useState<DocumentoEnviado[]>([]);
  const [ocupado, setOcupado] = useState<'arquivo' | 'pedido' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [concluido, setConcluido] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const idArquivo = useId();

  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    const problema = problemaDoArquivo(arquivo);
    if (problema) {
      setErro(problema);
      return;
    }
    setOcupado('arquivo');
    try {
      const documento = await servicos.enviarDocumento(tipo, arquivo);
      setEnviados(lista => [...lista, documento]);
    } catch (e) {
      setErro(mensagemDeErroCadastro(e));
    } finally {
      setOcupado(null);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function pedirAnalise() {
    setErro(null);
    setOcupado('pedido');
    try {
      await servicos.solicitarVerificacao(alvo, enviados.map(d => ({ tipo: d.tipo, caminho: d.caminho })));
      setConcluido(true);
      setEnviados([]);
      aoEnviar?.();
    } catch (e) {
      setErro(mensagemDeErroCadastro(e));
    } finally {
      setOcupado(null);
    }
  }

  if (concluido) {
    return <Aviso tom="ok">Documentos enviados para análise. Avisaremos quando a Torre decidir.</Aviso>;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-300">
        Envie fotos legíveis (JPG ou PNG) ou PDF de até 4 MB. Os arquivos ficam privados: só a equipe de análise vê.
      </p>
      <Selecao
        nome="tipoDocumento"
        rotulo="Tipo de documento"
        valor={tipo}
        aoMudar={v => setTipo(v as TipoDocumento)}
        opcoes={ordem.map(t => ({ valor: t, rotulo: NOME_DOCUMENTO[t] }))}
      />
      <div className="flex flex-col gap-2">
        <label htmlFor={idArquivo} className="text-sm font-semibold text-slate-200">Arquivo</label>
        <input
          id={idArquivo}
          ref={entrada}
          type="file"
          accept={TIPOS_ARQUIVO_DOCUMENTO.join(',')}
          disabled={ocupado !== null || enviados.length >= LIMITE_POR_PEDIDO}
          onChange={e => escolherArquivo(e.target.files?.[0])}
          className="min-h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-600 file:px-3 file:py-2 file:font-bold file:text-white"
        />
        {ocupado === 'arquivo' && <p role="status" className="text-sm text-cyan-200">Enviando arquivo…</p>}
      </div>

      {enviados.length > 0 && (
        <ul aria-label="Documentos prontos para análise" className="flex flex-col gap-2">
          {enviados.map((d, i) => (
            <li key={d.caminho} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm">
              <span className="min-w-0">
                <span className="block font-semibold text-white">{NOME_DOCUMENTO[d.tipo]}</span>
                <span className="block truncate text-xs text-slate-400">{d.nomeArquivo}</span>
              </span>
              <button
                type="button"
                onClick={() => setEnviados(lista => lista.filter((_, j) => j !== i))}
                className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-bold text-slate-300 hover:text-white"
                aria-label={`Tirar ${NOME_DOCUMENTO[d.tipo]} da lista`}
              >
                Tirar
              </button>
            </li>
          ))}
        </ul>
      )}

      {erro && <Aviso tom="erro">{erro}</Aviso>}

      <button
        type="button"
        className={estiloBotao.principal}
        disabled={enviados.length === 0 || ocupado !== null}
        onClick={pedirAnalise}
      >
        {ocupado === 'pedido' ? 'Enviando…' : 'Enviar para análise'}
      </button>
    </div>
  );
}
