// =========================================================
// NOME DO ARQUIVO: src/components/contratos/DocumentoFiscal.tsx
// CONT-4: documento fiscal do contrato concluído.
// - Profissional: vê a pendência, escolhe o tipo, informa o número (opcional)
//   e envia o PDF; depois de recusado, vê o motivo e envia outro.
// - Empresa: abre o PDF e marca "Conferido" ou "Recusar" com motivo.
// Quem decide é o servidor (functions/modulos/fiscal.js). Nada aqui emite
// nota, calcula tributo ou libera pagamento.
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileCheck2, FileText, Upload } from 'lucide-react';

import { useServicosContratos, type DocumentoFiscalLido } from '../../context/contratosContexto';
import {
  AVISO_CONFERENCIA, MOTIVO_MAX, MOTIVO_MIN, NUMERO_MAX, SELO_FISCAL, TIPOS_DOCUMENTO, TIPOS_POR_MODALIDADE,
  motivoArquivoInvalido, textoFiscal, type TipoDocumentoFiscal,
} from '../../lib/fiscal';
import { mensagemDeErro } from '../../lib/empresa';
import { estiloBotao } from '../../pages/empresa/ui';

const quando = (ms: number | null) => (ms ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms)) : '');
const COR_SELO = { neutro: 'bg-marinho-100 text-marinho', aviso: 'bg-amber-100 text-amber-900', ok: 'bg-emerald-100 text-emerald-900', erro: 'bg-red-100 text-red-900' } as const;

function usePdf(base64: string | null) {
  const url = useMemo(() => {
    if (!base64 || typeof URL.createObjectURL !== 'function') return null;
    const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  }, [base64]);
  useEffect(() => () => { if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url); }, [url]);
  return url;
}

function Envio({ tipoVaga, ocupado, aoEnviar }: {
  tipoVaga: 'ajudante' | 'motorista';
  ocupado: boolean;
  aoEnviar: (p: { tipo: TipoDocumentoFiscal; numero: string; arquivo: File }) => void;
}) {
  const tipos = TIPOS_POR_MODALIDADE[tipoVaga];
  const [tipo, setTipo] = useState<TipoDocumentoFiscal | ''>('');
  const [numero, setNumero] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  function enviar() {
    if (!tipo) { setErro('Escolha o tipo do documento.'); return; }
    const motivo = motivoArquivoInvalido(arquivo);
    if (motivo) { setErro(motivo); return; }
    setErro(null);
    aoEnviar({ tipo, numero: numero.trim(), arquivo: arquivo as File });
  }
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold text-tinta">Tipo do documento</legend>
        {tipos.map(t => (
          <label key={t} className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 text-sm text-tinta">
            <input type="radio" name="tipo-fiscal" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="h-5 w-5 accent-marinho" />
            {TIPOS_DOCUMENTO[t]}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-semibold text-tinta">
        Número do documento (se tiver)
        <input value={numero} maxLength={NUMERO_MAX} onChange={e => setNumero(e.target.value)} inputMode="text" className="min-h-11 rounded-xl border border-slate-300 px-3 font-normal" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-tinta">
        Arquivo PDF (até 5 MB)
        <input type="file" accept="application/pdf,.pdf" onChange={e => setArquivo(e.target.files?.[0] || null)} className="text-sm font-normal" />
      </label>
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      <button type="button" disabled={ocupado} onClick={enviar} className={`${estiloBotao.principal} w-full`}>
        <Upload size={18} aria-hidden="true" /> Enviar documento fiscal
      </button>
    </div>
  );
}

export default function DocumentoFiscal({ vagaId, uid, papel, tipoVaga, podeConferir = false, aoMudar }: {
  vagaId: string;
  /** Profissional do contrato (a empresa informa; o profissional, não). */
  uid?: string;
  papel: 'profissional' | 'empresa';
  tipoVaga: 'ajudante' | 'motorista';
  /** Empresa: papel com operacoes.publicar ou financeiro.ver (o servidor confere de novo). */
  podeConferir?: boolean;
  aoMudar?: () => void;
}) {
  const servicos = useServicosContratos();
  const [lido, setLido] = useState<DocumentoFiscalLido | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [abrirPdf, setAbrirPdf] = useState(false);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const carregar = useCallback(async (conteudo: boolean) => {
    try {
      setLido(await servicos.lerDocumentoFiscal(vagaId, uid, conteudo));
    } catch (e) {
      setErro(mensagemDeErro(e));
    }
  }, [servicos, vagaId, uid]);
  useEffect(() => { void carregar(false); }, [carregar]);
  const urlPdf = usePdf(lido?.pdf?.conteudoBase64 || null);

  async function agir(acao: () => Promise<void>, sucesso: string) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
      setAviso(sucesso);
      setRecusando(false);
      setMotivo('');
      setAbrirPdf(false);
      await carregar(false);
      aoMudar?.();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  if (!lido) {
    return (
      <section aria-label="Documento fiscal" className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-sm">
        {erro ? <p role="alert" className="font-semibold text-red-700">{erro}</p> : 'Carregando documento fiscal…'}
      </section>
    );
  }
  if (lido.situacao === 'nao_se_aplica') return null;

  const atual = lido.versoes[lido.versoes.length - 1] || null;
  const selo = SELO_FISCAL[lido.situacao];
  const podeEnviar = papel === 'profissional' && (lido.situacao === 'aguardando_envio' || lido.situacao === 'recusado');
  const podeDecidir = papel === 'empresa' && podeConferir && lido.situacao === 'em_conferencia' && atual;

  return (
    <section aria-label="Documento fiscal" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-titulo text-base font-bold text-tinta">
          <FileCheck2 size={18} aria-hidden="true" /> Documento fiscal
        </h2>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${COR_SELO[selo.tom]}`}>{selo.texto}</span>
      </div>
      <p className="text-sm text-tinta">{textoFiscal(lido.situacao, papel)}</p>
      {atual && (
        <p className="text-sm text-slate-700">
          {TIPOS_DOCUMENTO[atual.tipo as TipoDocumentoFiscal] || 'Documento'}{atual.numero ? ` nº ${atual.numero}` : ''} · versão {atual.versao} · enviado em {quando(atual.enviadoEm)}
        </p>
      )}
      {lido.situacao === 'recusado' && atual?.motivo && (
        <p role="status" className="rounded-xl border border-red-600/30 bg-red-50 p-3 text-sm text-red-900"><strong>Motivo da recusa:</strong> {atual.motivo}</p>
      )}
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      {aviso && <p role="status" className="text-sm font-semibold text-emerald-800">{aviso}</p>}

      {atual && (
        abrirPdf && urlPdf ? (
          <div className="flex flex-col gap-2">
            {lido.pdf && !lido.pdf.integro && <p role="alert" className="text-sm font-semibold text-red-700">O arquivo guardado não confere com o enviado. Avise o suporte.</p>}
            <a href={urlPdf} target="_blank" rel="noopener noreferrer" className={estiloBotao.secundario}><FileText size={18} aria-hidden="true" /> Abrir PDF em outra aba</a>
          </div>
        ) : (
          <button type="button" disabled={ocupado} className={estiloBotao.secundario} onClick={() => { setAbrirPdf(true); void carregar(true); }}>
            <FileText size={18} aria-hidden="true" /> Ver documento enviado
          </button>
        )
      )}

      {podeEnviar && (
        <Envio tipoVaga={tipoVaga} ocupado={ocupado} aoEnviar={p => void agir(
          () => servicos.enviarDocumentoFiscal({ vagaId, ...p }),
          'Documento enviado. A empresa foi avisada para conferir.',
        )} />
      )}

      {podeDecidir && atual && (
        recusando ? (
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-sm font-semibold text-tinta">
              Motivo da recusa (o profissional vê)
              <textarea value={motivo} maxLength={MOTIVO_MAX} rows={3} onChange={e => setMotivo(e.target.value)} className="rounded-xl border border-slate-300 p-3 font-normal" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={ocupado || motivo.trim().length < MOTIVO_MIN} className={estiloBotao.perigo}
                onClick={() => void agir(() => servicos.conferirDocumentoFiscal({ vagaId, uid: uid as string, versao: atual.versao, decisao: 'recusar', motivo: motivo.trim() }), 'Documento recusado. O profissional foi avisado.')}>
                Confirmar recusa
              </button>
              <button type="button" disabled={ocupado} className={estiloBotao.secundario} onClick={() => setRecusando(false)}>Voltar</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} className={estiloBotao.principal}
              onClick={() => void agir(() => servicos.conferirDocumentoFiscal({ vagaId, uid: uid as string, versao: atual.versao, decisao: 'conferir' }), 'Documento marcado como conferido.')}>
              Marcar como conferido
            </button>
            <button type="button" disabled={ocupado} className={estiloBotao.secundario} onClick={() => setRecusando(true)}>Recusar</button>
          </div>
        )
      )}

      <p className="text-xs text-slate-600">{AVISO_CONFERENCIA}</p>
    </section>
  );
}
