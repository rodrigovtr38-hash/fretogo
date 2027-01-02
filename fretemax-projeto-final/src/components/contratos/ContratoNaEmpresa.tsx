// =========================================================
// NOME DO ARQUIVO: src/components/contratos/ContratoNaEmpresa.tsx
// Fase E4 (E4-1): o contrato visto pela empresa, dentro do cartão de cada
// contratado (vagas de ajudante e de motorista sem veículo):
// dias registrados, hora, distância do local, "Ver foto", "Concluir serviço"
// (com confirmação) e a avaliação do profissional.
// CONT-1: o contrato digital (assinar a versão 1, PDF, aditivo). Na seleção,
// só o contrato aparece; a presença começa depois das duas assinaturas.
// Concluir pede todos os dias com entrada e saída ou uma justificativa.
// CONT-2: "PIN de entrada de hoje" (individual, mostrado uma vez, vale 2 h e
// uma entrada), aviso de "a caminho" com a distância e alertas de cada dia
// (fora do raio, sem PIN nos registros antigos).
// =========================================================

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';

import FormularioAvaliacao, { AvaliacaoFeita } from './FormularioAvaliacao';
import ContratoDigital from './ContratoDigital';
import { useServicosContratos, type PinPresenca } from '../../context/contratosContexto';
import {
  DISTANCIA_DE_ALERTA_M, deslocamentoAtivo, faltamParaConcluir, momentoLocal, rotuloDia, rotuloDistancia,
  type PresencaDoDia, type ResumoContrato, type TipoPresenca,
} from '../../lib/contrato';

import { mensagemDeErro } from '../../lib/empresa';
import { estiloBotao } from '../../pages/empresa/ui';
import DocumentoFiscal from './DocumentoFiscal';
import DiasDoContrato from '../repasses/DiasDoContrato';
import ExtratoContrato from './ExtratoContrato';


function Linha({ rotulo, r, aoVerFoto, entrada = false }: { rotulo: string; r: PresencaDoDia['entrada']; aoVerFoto: () => void; entrada?: boolean }) {
  if (!r) return <span className="text-slate-500">{rotulo}: —</span>;
  const distancia = rotuloDistancia(r.distanciaMetros);
  const longe = r.foraDoRaio || (r.distanciaMetros !== null && r.distanciaMetros > DISTANCIA_DE_ALERTA_M);
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{rotulo}: <strong className="text-tinta">{r.hora}</strong></span>
      {distancia && <span className={longe ? 'font-semibold text-red-700' : 'text-slate-600'}>{distancia}{longe ? ' (longe)' : ''}</span>}
      {!r.posicao && <span className="text-slate-500">sem localização</span>}
      {entrada && (r.pinConferido ? <span className="text-emerald-800">PIN conferido</span> : <span className="text-slate-500">sem PIN</span>)}
      {r.comFoto
        ? <button type="button" onClick={aoVerFoto} className="font-semibold text-marinho underline underline-offset-2">Ver foto</button>
        : <span className="text-slate-500">sem foto</span>}
    </span>
  );
}

/** CONT-1: proposta de aditivo. Só os campos preenchidos mudam. */
function FormularioAditivo({ tipo, ocupado, aoEnviar, aoCancelar }: {
  tipo: 'ajudante' | 'motorista';
  ocupado: boolean;
  aoEnviar: (p: { valorDiaria?: number; fim?: string; horario?: { inicio: string; fim: string }; endereco?: string; justificativa: string }) => void;
  aoCancelar: () => void;
}) {
  const [f, setF] = useState({ valorDiaria: '', fim: '', inicio: '', termino: '', endereco: '', justificativa: '' });
  const mudar = (campo: keyof typeof f) => (valor: string) => setF(atual => ({ ...atual, [campo]: valor }));
  function enviar(e: FormEvent) {
    e.preventDefault();
    const valor = Number(f.valorDiaria.replace(',', '.'));
    aoEnviar({
      ...(tipo === 'ajudante' && f.valorDiaria.trim() ? { valorDiaria: valor } : {}),
      ...(f.fim ? { fim: f.fim } : {}),
      ...(f.inicio && f.termino ? { horario: { inicio: f.inicio, fim: f.termino } } : {}),
      ...(f.endereco.trim() ? { endereco: f.endereco.trim() } : {}),
      justificativa: f.justificativa.trim(),
    });
  }
  const campo = 'min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-tinta';
  return (
    <form aria-label="Propor aditivo" onSubmit={enviar} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <p className="font-bold text-tinta">Propor aditivo</p>
      <p className="text-xs text-slate-600">Preencha só o que muda. Ao enviar, a empresa assina a nova versão; ela passa a valer quando o profissional aceitar.</p>
      {tipo === 'ajudante' && (
        <label className="flex flex-col gap-1"><span className="font-semibold">Nova diária (R$)</span>
          <input inputMode="decimal" value={f.valorDiaria} onChange={e => mudar('valorDiaria')(e.target.value)} className={campo} /></label>
      )}
      <label className="flex flex-col gap-1"><span className="font-semibold">Novo último dia</span>
        <input type="date" value={f.fim} onChange={e => mudar('fim')(e.target.value)} className={campo} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1"><span className="font-semibold">Novo horário: início</span>
          <input type="time" value={f.inicio} onChange={e => mudar('inicio')(e.target.value)} className={campo} /></label>
        <label className="flex flex-col gap-1"><span className="font-semibold">Fim</span>
          <input type="time" value={f.termino} onChange={e => mudar('termino')(e.target.value)} className={campo} /></label>
      </div>
      <label className="flex flex-col gap-1"><span className="font-semibold">Novo endereço</span>
        <input value={f.endereco} onChange={e => mudar('endereco')(e.target.value)} className={campo} /></label>
      <label className="flex flex-col gap-1"><span className="font-semibold">Motivo do aditivo</span>
        <textarea required minLength={10} maxLength={500} value={f.justificativa} onChange={e => mudar('justificativa')(e.target.value)} rows={3} className={`${campo} py-2`} /></label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={ocupado} className={estiloBotao.principal}>{ocupado ? 'Enviando…' : 'Assinar e enviar o aditivo'}</button>
        <button type="button" disabled={ocupado} onClick={aoCancelar} className={estiloBotao.secundario}>Voltar</button>
      </div>
    </form>
  );
}

export default function ContratoNaEmpresa({ tipo = 'ajudante', vagaId, uid, nome, status, contrato, podeGerir, podeConferirFiscal, aoMudar }: {
  /** Modalidade: a diária só existe no contrato de ajudante. */
  tipo?: 'ajudante' | 'motorista';
  vagaId: string;
  uid: string;
  nome: string;
  status: string;
  contrato: ResumoContrato;
  /** Concluir e avaliar: quem publica vagas na empresa. */
  podeGerir: boolean;
  /** CONT-4: conferir o documento fiscal (operacoes.publicar ou financeiro.ver). Sem a prop, vale `podeGerir`. */
  podeConferirFiscal?: boolean;
  aoMudar: () => void;
}) {
  const servicos = useServicosContratos();
  const { orgId } = useParams();
  // Valores: mesmo critério do servidor (operacoes.publicar ou financeiro.ver).
  const podeVerValores = podeConferirFiscal ?? podeGerir;
  const [dias, setDias] = useState<PresencaDoDia[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [foto, setFoto] = useState<{ rotulo: string; src: string | null } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [propondo, setPropondo] = useState(false);
  const [justificativa, setJustificativa] = useState('');
  const [pin, setPin] = useState<PinPresenca | null>(null);

  const carregar = useCallback(() => {
    servicos.listarPresencas(vagaId, uid).then(setDias).catch(e => setErro(mensagemDeErro(e, 'Não foi possível ler os dias registrados.')));
  }, [servicos, vagaId, uid]);
  useEffect(() => { if (status !== 'selecionada') carregar(); }, [carregar, status]);
  const faltam = faltamParaConcluir(contrato);
  const hojeIso = momentoLocal(Date.now()).data;
  const hoje = dias?.find(d => d.data === hojeIso) || null;
  // CONT-2: o dia só com "a caminho" ainda não é um dia registrado.
  const registrados = dias ? dias.filter(d => d.entrada || d.saida) : null;
  const aCaminho = hoje && !hoje.entrada && deslocamentoAtivo(hoje.deslocamento, Date.now()) ? hoje.deslocamento : null;

  async function gerarPin() {
    setErro(null);
    setOcupado(true);
    try {
      setPin(await servicos.gerarPinPresenca(vagaId, uid));
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível gerar o PIN agora.'));
    } finally {
      setOcupado(false);
    }
  }

  async function verFoto(data: string, tipo: TipoPresenca) {
    const rotulo = `Foto da ${tipo === 'entrada' ? 'entrada' : 'saída'} de ${rotuloDia(data)}`;
    setFoto({ rotulo, src: null });
    try {
      setFoto({ rotulo, src: await servicos.lerFotoPresenca(vagaId, uid, data, tipo) });
    } catch (e) {
      setFoto(null);
      setErro(mensagemDeErro(e, 'Não foi possível abrir a foto.'));
    }
  }

  async function agir(acao: () => Promise<void>, sucesso: string) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
      setAviso(sucesso);
      setConfirmando(false);
      setPropondo(false);
      aoMudar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setOcupado(false);
    }
  }

  const digital = (
    <ContratoDigital vagaId={vagaId} uid={uid} papel="empresa" podeAssinar={podeGerir} aoMudar={evento => {
      if (evento === 'empresa') setAviso(`Contrato assinado pela empresa. ${nome} foi avisado para ler e assinar.`);
      aoMudar();
    }} />
  );
  if (status === 'selecionada') {
    return (
      <div aria-label={`Contrato de ${nome}`} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        {aviso && <p role="status" className="text-sm font-semibold text-emerald-800">{aviso}</p>}
        {digital}
      </div>
    );
  }

  return (
    <div aria-label={`Contrato de ${nome}`} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      {contrato.digital && digital}
      <p className="text-sm font-bold text-tinta">
        Presença: {contrato.presenca.completos} dia(s) completo(s){contrato.presenca.dias > contrato.presenca.completos ? `, ${contrato.presenca.dias - contrato.presenca.completos} sem saída` : ''}
      </p>
      {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
      {aviso && <p role="status" className="text-sm font-semibold text-emerald-800">{aviso}</p>}
      {aCaminho && (
        <p role="status" className="rounded-xl border border-marinho/20 bg-white p-3 text-sm font-semibold text-marinho">
          {nome} está a caminho{rotuloDistancia(aCaminho.distanciaMetros) ? `, ${rotuloDistancia(aCaminho.distanciaMetros)}` : ''}
          {aCaminho.atualizadoEmMs ? ` (atualizado às ${momentoLocal(aCaminho.atualizadoEmMs).hora})` : ''}.
        </p>
      )}
      {status === 'confirmada' && podeGerir && !hoje?.entrada && (
        <div aria-label={`PIN de entrada de ${nome}`} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
          {pin && pin.dia === hojeIso ? (
            <>
              <p className="font-semibold text-tinta">PIN de entrada de hoje</p>
              <p aria-label="PIN" className="text-center text-4xl font-black tracking-[0.3em] text-marinho">{pin.pin}</p>
              <p className="text-xs text-slate-600">
                Mostre só para {nome}, no local. Vale até as {momentoLocal(pin.expiraEmMs).hora}, para uma entrada. Gerar outro cancela este.
              </p>
              <button type="button" disabled={ocupado} onClick={() => void gerarPin()} className={estiloBotao.secundario}>Gerar outro PIN</button>
            </>
          ) : (
            <>
              <button type="button" disabled={ocupado} onClick={() => void gerarPin()} className={estiloBotao.secundario}>Gerar PIN de entrada de hoje</button>
              <p className="text-xs text-slate-600">Na chegada, {nome} digita o PIN junto com a foto; a localização é conferida pelo servidor.</p>
            </>
          )}
        </div>
      )}
      {status === 'confirmada' && <button type="button" onClick={carregar} className="self-start text-sm font-semibold text-marinho underline underline-offset-2">Atualizar os registros</button>}
      {dias === null && !erro && <p className="text-sm text-slate-600">Lendo os dias…</p>}
      {registrados && registrados.length === 0 && <p className="text-sm text-slate-600">Nenhum dia registrado ainda.</p>}
      {registrados && registrados.length > 0 && (
        <ul className="flex flex-col divide-y divide-slate-200 text-sm text-slate-700">
          {registrados.map(d => (
            <li key={d.data} className="flex flex-col gap-1 py-2">
              <span className="font-semibold text-tinta">{rotuloDia(d.data)}</span>
              <Linha rotulo="Entrada" r={d.entrada} entrada aoVerFoto={() => void verFoto(d.data, 'entrada')} />
              <Linha rotulo="Saída" r={d.saida} aoVerFoto={() => void verFoto(d.data, 'saida')} />
            </li>
          ))}
        </ul>
      )}
      {foto && (
        <figure className="flex flex-col gap-2">
          {foto.src ? <img src={foto.src} alt={foto.rotulo} className="max-h-80 w-full rounded-xl object-contain bg-white" /> : <p className="text-sm text-slate-600">Abrindo a foto…</p>}
          <figcaption className="flex items-center justify-between gap-2 text-xs text-slate-600">
            {foto.rotulo}
            <button type="button" onClick={() => setFoto(null)} className="font-semibold text-marinho underline underline-offset-2">Fechar foto</button>
          </figcaption>
        </figure>
      )}

      {status === 'confirmada' && podeGerir && contrato.digital?.status === 'assinado' && !contrato.digital.aditivoPendente && (
        propondo
          ? <FormularioAditivo tipo={tipo} ocupado={ocupado} aoCancelar={() => setPropondo(false)}
              aoEnviar={p => void agir(async () => { await servicos.proporAditivo(vagaId, uid, p); }, `Aditivo enviado. ${nome} vai ler e responder.`)} />
          : <button type="button" onClick={() => setPropondo(true)} className={estiloBotao.secundario}>Propor aditivo</button>
      )}

      {status === 'confirmada' && podeGerir && (
        contrato.presenca.completos === 0
          ? <p className="text-xs text-slate-600">Para concluir, o profissional precisa ter registrado pelo menos um dia com entrada e saída. Se ninguém trabalhou, cancele a vaga.</p>
          : confirmando
            ? (
              <div className="flex flex-col gap-2 rounded-xl border border-amarelo/70 bg-white p-3">
                <p className="text-sm text-tinta">Concluir o serviço de <strong>{nome}</strong>? Ele não poderá registrar mais dias, e os dois lados poderão se avaliar.</p>
                {faltam > 0 && (
                  <label className="flex flex-col gap-1 text-sm text-tinta">
                    <span className="font-semibold">Faltam {faltam} dia(s) com entrada e saída. Explique por que concluir assim (exceção)</span>
                    <textarea value={justificativa} onChange={e => setJustificativa(e.target.value)} minLength={10} maxLength={500} rows={3}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2" />
                    <span className="text-xs text-slate-600">A justificativa fica registrada e é enviada ao profissional.</span>
                  </label>
                )}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" disabled={ocupado || (faltam > 0 && justificativa.trim().length < 10)}
                    onClick={() => void agir(() => servicos.concluir(vagaId, uid, faltam > 0 ? { justificativa: justificativa.trim() } : undefined), 'Serviço concluído. Avalie o profissional abaixo.')}
                    className={estiloBotao.principal}>{faltam > 0 ? 'Concluir com exceção' : 'Confirmar conclusão'}</button>
                  <button type="button" disabled={ocupado} onClick={() => setConfirmando(false)} className={estiloBotao.secundario}>Voltar</button>
                </div>
              </div>
            )
            : <button type="button" onClick={() => setConfirmando(true)} className={estiloBotao.secundario}>Concluir serviço</button>
      )}

      {status === 'concluida' && (
        contrato.avaliacaoDaEmpresa
          ? <AvaliacaoFeita rotulo="Sua avaliação" avaliacao={contrato.avaliacaoDaEmpresa} />
          : podeGerir && (
            <FormularioAvaliacao titulo={`Avaliar ${nome}`} ajuda="A nota fica no histórico do profissional na plataforma." ocupado={ocupado}
              aoEnviar={a => void agir(() => servicos.avaliar(vagaId, a, uid), 'Avaliação enviada.')} />
          )
      )}
      {status === 'concluida' && contrato.avaliacaoDoProfissional && <AvaliacaoFeita rotulo={`${nome} avaliou a empresa`} avaliacao={contrato.avaliacaoDoProfissional} />}
      {podeVerValores && ['confirmada', 'concluida'].includes(status) && <ExtratoContrato vagaId={vagaId} uid={uid} papel="empresa" />}
      {status === 'concluida' && <DocumentoFiscal vagaId={vagaId} uid={uid} papel="empresa" tipoVaga={tipo} podeConferir={podeConferirFiscal ?? podeGerir} aoMudar={aoMudar} />}
      {/* E5-3a: pagamento de cada dia (só aparece no contrato pré-pago). */}
      {podeVerValores && orgId && ['confirmada', 'concluida'].includes(status) && <DiasDoContrato vagaId={vagaId} papel="empresa" organizacaoId={orgId} profissionalUid={uid} podeDecidir={podeGerir} />}
    </div>
  );
}
