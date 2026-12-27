// =========================================================
// NOME DO ARQUIVO: src/components/contratos/ContratoDigital.tsx
// CONT-1: o contrato digital, para o profissional ("Meu contrato") e para a
// empresa (cartão do contratado). Mostra número, versão, situação, quem já
// assinou, abre o PDF e, quando é a vez da pessoa, a declaração
// "Li o contrato completo…" + "Li, concordo e assino digitalmente".
// Também mostra e responde o aditivo pendente. Quem decide é o servidor
// (functions/modulos/contrato-digital.js): esta tela só pede.
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSignature, FileText, ShieldAlert } from 'lucide-react';

import { useServicosContratos, type ContratoDigitalLido, type VersaoContrato } from '../../context/contratosContexto';
import { NOME_ESTADO_CONTRATO } from '../../lib/contrato';
import { mensagemDeErro } from '../../lib/empresa';
import { estiloBotao } from '../../pages/empresa/ui';

type Papel = 'profissional' | 'empresa';

const quando = (ms: number | null) => (ms ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(new Date(ms)) : '');

/** URL temporária do PDF (blob), liberada quando a tela fecha. */
function usePdf(base64: string | null) {
  const url = useMemo(() => {
    if (!base64 || typeof URL.createObjectURL !== 'function') return null;
    const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  }, [base64]);
  useEffect(() => () => { if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url); }, [url]);
  return url;
}

function Assinaturas({ v }: { v: VersaoContrato }) {
  const linha = (rotulo: string, a: VersaoContrato['assinaturas']['empresa']) => (
    <li>{rotulo}: {a ? <strong className="text-tinta">assinou{a.nome ? ` (${a.nome})` : ''} em {quando(a.em)}</strong> : <span className="text-slate-500">ainda não assinou</span>}</li>
  );
  return (
    <ul className="flex flex-col gap-1 text-sm text-slate-700">
      {linha('Empresa', v.assinaturas.empresa)}
      {linha('Profissional', v.assinaturas.profissional)}
    </ul>
  );
}

/** Declaração + assinar (e, para o profissional, recusar com confirmação). */
function Assinar({ termo, rotuloAssinar, podeRecusar, ocupado, aoAssinar, aoRecusar }: {
  termo: string;
  rotuloAssinar: string;
  podeRecusar: boolean;
  ocupado: boolean;
  aoAssinar: () => void;
  aoRecusar: () => void;
}) {
  const [li, setLi] = useState(false);
  const [recusando, setRecusando] = useState(false);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-amarelo/70 bg-white p-3">
      <label className="flex items-start gap-3 text-sm text-tinta">
        <input type="checkbox" checked={li} onChange={e => setLi(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-marinho" />
        <span>{termo}</span>
      </label>
      <button type="button" disabled={!li || ocupado} onClick={aoAssinar} className={`${estiloBotao.principal} min-h-14 text-base`}>
        <FileSignature size={20} aria-hidden="true" /> {ocupado ? 'Registrando…' : rotuloAssinar}
      </button>
      {podeRecusar && (recusando ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" disabled={ocupado} onClick={aoRecusar} className={estiloBotao.perigo}>Confirmar recusa</button>
          <button type="button" disabled={ocupado} onClick={() => setRecusando(false)} className={estiloBotao.secundario}>Voltar</button>
        </div>
      ) : (
        <button type="button" disabled={ocupado} onClick={() => setRecusando(true)} className={estiloBotao.secundario}>Não aceito</button>
      ))}
    </div>
  );
}

export default function ContratoDigital({ vagaId, uid, papel, podeAssinar = true, aoMudar }: {
  vagaId: string;
  /** Empresa: o contratado. Profissional: omitido (o próprio). */
  uid?: string;
  papel: Papel;
  /** Empresa: só quem publica vagas assina e gera. */
  podeAssinar?: boolean;
  aoMudar: (evento: string) => void;
}) {
  const servicos = useServicosContratos();
  const [lido, setLido] = useState<ContratoDigitalLido | null>(null);
  const [versaoAberta, setVersaoAberta] = useState<number | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async (versao?: number) => {
    setErro(null);
    try {
      setLido(await servicos.lerContratoDigital(vagaId, papel === 'empresa' ? uid : undefined, versao));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível abrir o contrato digital.'));
    }
  }, [servicos, vagaId, uid, papel]);
  useEffect(() => { void carregar(versaoAberta); }, [carregar, versaoAberta]);

  const urlPdf = usePdf(lido?.pdf?.conteudoBase64 || null);

  async function agir(acao: () => Promise<string | void>) {
    setErro(null);
    setOcupado(true);
    try {
      const evento = (await acao()) || '';
      setVersaoAberta(undefined);
      await carregar();
      aoMudar(evento);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  if (erro && !lido) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
        <p role="alert" className="text-sm font-semibold text-red-800">{erro}</p>
        <button type="button" onClick={() => void carregar(versaoAberta)} className={estiloBotao.secundario}>Tentar de novo</button>
      </div>
    );
  }
  if (!lido) return <p className="text-sm text-slate-600">Abrindo o contrato digital…</p>;

  const c = lido.contrato;
  if (!c) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
        <p>{papel === 'empresa' ? 'O contrato digital ainda não foi gerado para esta seleção.' : 'A empresa ainda está preparando o seu contrato.'}</p>
        {papel === 'empresa' && podeAssinar && (
          <button type="button" disabled={ocupado} onClick={() => void agir(() => servicos.gerarContratoDigital(vagaId, uid as string))} className={estiloBotao.secundario}>Gerar contrato</button>
        )}
      </div>
    );
  }

  const atual = lido.versoes.find(v => v.versao === c.versao) || null;
  const aditivo = c.aditivoPendente ? lido.versoes.find(v => v.versao === c.aditivoPendente?.versao) || null : null;
  const pdfIntegro = lido.pdf ? lido.pdf.integro : true;
  const vezDaEmpresa = papel === 'empresa' && podeAssinar && c.status === 'aguardando_empresa';
  const vezDoProfissional = papel === 'profissional' && c.status === 'aguardando_profissional';
  const assinar = (versao: number, hash: string, decisao: 'assinar' | 'recusar') =>
    agir(() => servicos.assinarContratoDigital({ vagaId, ...(papel === 'empresa' ? { uid } : {}), versao, hash, decisao }));

  return (
    <section aria-label="Contrato digital" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-base font-black text-marinho"><FileText size={20} aria-hidden="true" /> Contrato nº {c.numero}</h3>
        <p className="text-sm text-slate-700">Versão {c.versao} · <strong>{NOME_ESTADO_CONTRATO[c.status]}</strong></p>
        {c.status === 'aguardando_profissional' && c.expiraEm && (
          <p className="text-xs text-slate-600">{papel === 'profissional' ? 'Assine até' : 'O profissional tem até'} {quando(c.expiraEm)}. Depois disso, a vaga volta a receber candidaturas.</p>
        )}
      </div>

      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      {!pdfIntegro && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
          <ShieldAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" /> O arquivo desta versão não confere com o original registrado. Não assine e fale com o suporte.
        </p>
      )}

      {lido.pdf && urlPdf && (
        <a href={urlPdf} target="_blank" rel="noopener noreferrer" download={`contrato-${c.numero}-v${lido.pdf.versao}.pdf`} className={estiloBotao.secundario}>
          <FileText size={18} aria-hidden="true" /> Abrir o contrato (PDF, versão {lido.pdf.versao})
        </a>
      )}
      {lido.versoes.length > 1 && (
        <label className="flex flex-col gap-1 text-sm text-tinta">
          <span className="font-semibold">Ver outra versão</span>
          <select value={lido.pdf?.versao ?? ''} onChange={e => setVersaoAberta(Number(e.target.value))} className="min-h-12 rounded-xl border border-slate-300 bg-white px-3">
            {lido.versoes.map(v => <option key={v.versao} value={v.versao}>Versão {v.versao}{v.aditivo ? ' (aditivo)' : ''}</option>)}
          </select>
        </label>
      )}
      {atual && <Assinaturas v={atual} />}
      <p className="break-all text-xs text-slate-500">Código de integridade (SHA-256): {c.hash}</p>

      {vezDaEmpresa && atual && pdfIntegro && (
        <Assinar termo={c.termoAceite} rotuloAssinar="Li, concordo e assino digitalmente" podeRecusar={false} ocupado={ocupado}
          aoAssinar={() => void assinar(atual.versao, atual.hash, 'assinar')} aoRecusar={() => undefined} />
      )}
      {papel === 'empresa' && c.status === 'aguardando_empresa' && !podeAssinar && <p className="text-xs text-slate-600">Quem publica vagas na empresa assina o contrato.</p>}
      {vezDoProfissional && atual && pdfIntegro && (
        <>
          <p className="text-sm text-slate-700">Leia o PDF com atenção. Ao assinar, você confirma que vai trabalhar nesse serviço nas condições do contrato.</p>
          <Assinar termo={c.termoAceite} rotuloAssinar="Li, concordo e assino digitalmente" podeRecusar ocupado={ocupado}
            aoAssinar={() => void assinar(atual.versao, atual.hash, 'assinar')} aoRecusar={() => void assinar(atual.versao, atual.hash, 'recusar')} />
        </>
      )}

      {aditivo && aditivo.aditivo && (
        <div className="flex flex-col gap-2 rounded-xl border border-amarelo/70 bg-nevoa p-3">
          <p className="text-sm font-bold text-tinta">Aditivo proposto pela empresa (versão {aditivo.versao})</p>
          <ul className="flex flex-col gap-1 text-sm text-slate-700">
            {aditivo.aditivo.diferencas.map(d => <li key={d.campo}>{d.rotulo}: de <strong>{d.de}</strong> para <strong>{d.para}</strong></li>)}
          </ul>
          <p className="text-sm text-slate-700">Motivo: {aditivo.aditivo.justificativa}</p>
          <p className="text-xs text-slate-600">Até o aceite, continua valendo a versão {c.versao}.{lido.pdf?.versao !== aditivo.versao ? ' Abra a versão do aditivo acima para ler o PDF.' : ''}</p>
          {papel === 'profissional' && (lido.pdf?.versao === aditivo.versao ? (
            pdfIntegro && (
              <Assinar termo={c.termoAceite} rotuloAssinar="Li, concordo e assino o aditivo" podeRecusar ocupado={ocupado}
                aoAssinar={() => void assinar(aditivo.versao, aditivo.hash, 'assinar')} aoRecusar={() => void assinar(aditivo.versao, aditivo.hash, 'recusar')} />
            )
          ) : (
            <button type="button" onClick={() => setVersaoAberta(aditivo.versao)} className={estiloBotao.principal}>Ler o aditivo</button>
          ))}
          {papel === 'empresa' && <p className="text-xs text-slate-600">Aguardando a resposta do profissional.</p>}
        </div>
      )}
      <p className="text-xs text-slate-500">Modelo de contrato e forma de assinatura sujeitos a validação jurídica.</p>
    </section>
  );
}
