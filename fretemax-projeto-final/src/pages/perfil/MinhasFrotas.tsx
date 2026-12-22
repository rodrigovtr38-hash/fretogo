// =========================================================
// NOME DO ARQUIVO: src/pages/perfil/MinhasFrotas.tsx
// Fase E3 (T4): /perfil/frotas ("Frotas em que dirijo").
// O motorista vê os convites e os vínculos com empresas de frota, todos na
// mesma conta. Aceitar pede a categoria e a validade da CNH (informadas pelo
// motorista e ainda não conferidas pela Torre). Também recusa, atualiza a CNH
// ou sai da frota. Tudo pela Cloud Function responderVinculoFrota.
// =========================================================

import { FormEvent, useCallback, useEffect, useState } from 'react';

import { useServicosFrota, type RespostaVinculo } from '../../context/frotaContexto';
import { mensagemDeErro } from '../../lib/empresa';
import { NOME_STATUS_VINCULO, letrasDaCnh, type MinhaFrota } from '../../lib/frota';
import { Aviso, Campo, Pagina, Secao, Selo, estiloBotao } from '../empresa/ui';

function FormularioCnh({ inicial, rotuloBotao, ocupado, aoEnviar, aoCancelar }: {
  inicial: { categoria: string; validade: string } | null;
  rotuloBotao: string;
  ocupado: boolean;
  aoEnviar: (cnh: { categoria: string; validade: string }) => void;
  aoCancelar?: () => void;
}) {
  const [categoria, setCategoria] = useState(inicial?.categoria || '');
  const [validade, setValidade] = useState(inicial?.validade || '');
  const [tentou, setTentou] = useState(false);
  const letras = letrasDaCnh(categoria).join('');
  const hoje = new Date().toISOString().slice(0, 10);
  const problemaCategoria = letras ? null : 'Informe a categoria (ex.: B, C, D, E ou AE).';
  const problemaValidade = !/^\d{4}-\d{2}-\d{2}$/.test(validade) ? 'Informe a validade.' : validade < hoje ? 'A CNH está vencida.' : null;

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setTentou(true);
    if (problemaCategoria || problemaValidade || ocupado) return;
    aoEnviar({ categoria: letras, validade });
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-3">
      <Campo rotulo="Categoria da CNH" name="cnhCategoria" value={categoria} maxLength={5} autoCapitalize="characters"
        onChange={e => setCategoria(e.target.value)} ajuda={tentou && problemaCategoria ? problemaCategoria : 'Como está na sua carteira.'} aria-invalid={tentou && Boolean(problemaCategoria)} />
      <Campo rotulo="Validade da CNH" name="cnhValidade" type="date" value={validade} min={hoje}
        onChange={e => setValidade(e.target.value)} ajuda={tentou && problemaValidade ? problemaValidade : undefined} aria-invalid={tentou && Boolean(problemaValidade)} />
      <p className="text-xs text-slate-400">A empresa vê a categoria e a validade. A conferência do documento pela Torre vem em uma etapa seguinte.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={ocupado} className={estiloBotao.principal}>{ocupado ? 'Enviando…' : rotuloBotao}</button>
        {aoCancelar && <button type="button" disabled={ocupado} onClick={aoCancelar} className={estiloBotao.secundario}>Cancelar</button>}
      </div>
    </form>
  );
}

function CartaoFrota({ frota, ocupado, aoResponder }: {
  frota: MinhaFrota;
  ocupado: boolean;
  aoResponder: (resposta: RespostaVinculo, cnh?: { categoria: string; validade: string }) => void;
}) {
  const [modo, setModo] = useState<'nada' | 'aceitar' | 'cnh' | 'sair'>('nada');
  return (
    <Secao titulo={frota.organizacaoNome} id={`frota-${frota.organizacaoId}`}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Selo tom={frota.status === 'ativo' ? 'ok' : 'atencao'}>{frota.status === 'convidado' ? 'Convite recebido' : NOME_STATUS_VINCULO[frota.status]}</Selo>
          {frota.cnh && <Selo>CNH {frota.cnh.categoria}</Selo>}
        </div>
        {frota.status === 'suspenso' && <Aviso>A empresa suspendeu seu vínculo. Fale com ela para voltar.</Aviso>}

        {frota.status === 'convidado' && modo === 'nada' && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={ocupado} onClick={() => setModo('aceitar')} className={estiloBotao.principal}>Aceitar convite</button>
            <button type="button" disabled={ocupado} onClick={() => aoResponder('recusar')} className={estiloBotao.secundario}>Recusar</button>
          </div>
        )}
        {modo === 'aceitar' && (
          <FormularioCnh inicial={null} rotuloBotao="Confirmar e entrar na frota" ocupado={ocupado} aoEnviar={cnh => aoResponder('aceitar', cnh)} aoCancelar={() => setModo('nada')} />
        )}

        {(frota.status === 'ativo' || frota.status === 'suspenso') && modo === 'nada' && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={ocupado} onClick={() => setModo('cnh')} className={estiloBotao.secundario}>Atualizar CNH</button>
            <button type="button" disabled={ocupado} onClick={() => setModo('sair')} className={estiloBotao.perigo}>Sair da frota</button>
          </div>
        )}
        {modo === 'cnh' && (
          <FormularioCnh inicial={frota.cnh} rotuloBotao="Salvar CNH" ocupado={ocupado} aoEnviar={cnh => aoResponder('atualizar_cnh', cnh)} aoCancelar={() => setModo('nada')} />
        )}
        {modo === 'sair' && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={ocupado} onClick={() => aoResponder('sair')} className={estiloBotao.perigo}>Confirmar: sair da frota</button>
            <button type="button" disabled={ocupado} onClick={() => setModo('nada')} className={estiloBotao.secundario}>Voltar</button>
          </div>
        )}
      </div>
    </Secao>
  );
}

type Lista = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; frotas: MinhaFrota[] };

export default function MinhasFrotas() {
  const servicos = useServicosFrota();
  const [lista, setLista] = useState<Lista>({ estado: 'carregando' });
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setLista({ estado: 'ok', frotas: await servicos.minhasFrotas() });
    } catch (e) {
      setLista({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar suas frotas agora.') });
    }
  }, [servicos]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function responder(frota: MinhaFrota, resposta: RespostaVinculo, cnh?: { categoria: string; validade: string }) {
    setMensagem(null);
    setOcupado(true);
    try {
      await servicos.responderVinculo(frota.organizacaoId, resposta, cnh);
      const textos: Record<RespostaVinculo, string> = {
        aceitar: `Você agora faz parte da frota de ${frota.organizacaoNome}.`,
        recusar: `Convite de ${frota.organizacaoNome} recusado.`,
        sair: `Você saiu da frota de ${frota.organizacaoNome}.`,
        atualizar_cnh: 'CNH atualizada.',
      };
      setMensagem({ tom: 'ok', texto: textos[resposta] });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Pagina titulo="Frotas em que dirijo" subtitulo="Empresas que convidaram você para dirigir os veículos delas. Tudo na mesma conta." voltar={{ para: '/inicio', rotulo: 'Início' }}>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {lista.estado === 'carregando' && <p role="status" className="text-sm text-slate-300">Carregando…</p>}
      {lista.estado === 'erro' && (
        <>
          <Aviso tom="erro">{lista.mensagem}</Aviso>
          <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
        </>
      )}
      {lista.estado === 'ok' && lista.frotas.length === 0 && (
        <p className="text-sm text-slate-300">Nenhum convite no momento. Quando uma empresa convidar você pelo seu e-mail, o convite aparece aqui.</p>
      )}
      {lista.estado === 'ok' && lista.frotas.map(f => (
        <CartaoFrota key={f.organizacaoId} frota={f} ocupado={ocupado} aoResponder={(r, cnh) => void responder(f, r, cnh)} />
      ))}
    </Pagina>
  );
}
