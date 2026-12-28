// =========================================================
// NOME DO ARQUIVO: src/components/contratos/PontoDeChegada.tsx
// CONT-2: ponto de chegada da vaga, marcado pela empresa. É dele que o
// servidor mede o raio da entrada (o ponto da cidade, usado no feed, fica
// longe da portaria). Duas formas: pelo endereço (busca no Maps) ou estando
// no local, com o GPS do aparelho. Usado nos cartões de vaga de ajudante e de
// motorista sem veículo.
// =========================================================

import { useCallback, useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';

import { useServicosContratos, type PontoChegada } from '../../context/contratosContexto';
import { RAIO_CHEGADA_M, motivoPosicaoRecusada } from '../../lib/contrato';
import { TEXTO_FALHA_POSICAO, obterPosicao } from '../../lib/fotoPresenca';
import { mensagemDeErro } from '../../lib/empresa';
import { estiloBotao } from '../../pages/empresa/ui';

/** Erro com texto pronto para a tela (sem código do Firebase). */
class AvisoDaTela extends Error {}

export default function PontoDeChegada({ vagaId, podeGerir }: { vagaId: string; podeGerir: boolean }) {
  const servicos = useServicosContratos();
  const [estado, setEstado] = useState<{ ponto: PontoChegada | null; endereco: string | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(() => {
    servicos.lerPontoChegada(vagaId).then(setEstado).catch(e => setErro(mensagemDeErro(e, 'Não foi possível ler o ponto de chegada.')));
  }, [servicos, vagaId]);
  useEffect(() => { carregar(); }, [carregar]);

  async function marcar(como: 'endereco' | 'aparelho') {
    setErro(null);
    setAviso(null);
    setOcupado(true);
    try {
      if (como === 'endereco') {
        if (!estado?.endereco) throw new AvisoDaTela('A vaga não tem endereço de apresentação.');
        const { lat, lng } = await servicos.localizarEndereco(estado.endereco);
        await servicos.definirPontoChegada(vagaId, { lat, lng, origem: 'endereco' });
        setAviso('Ponto marcado pelo endereço. Se a portaria fica em outra rua, marque estando no local.');
      } else {
        const leitura = await obterPosicao();
        if ('falha' in leitura) throw new AvisoDaTela(TEXTO_FALHA_POSICAO[leitura.falha]);
        const fraco = motivoPosicaoRecusada({ tipo: 'saida', posicao: leitura.posicao, distanciaMetros: null });
        if (fraco) throw new AvisoDaTela(fraco);
        await servicos.definirPontoChegada(vagaId, { ...leitura.posicao, origem: 'aparelho' });
        setAviso('Ponto marcado onde você está agora.');
      }
      carregar();
    } catch (e) {
      setErro(e instanceof AvisoDaTela ? e.message : mensagemDeErro(e, 'Não foi possível marcar o ponto agora. Tente de novo ou marque estando no local.'));
    } finally {
      setOcupado(false);
    }
  }

  if (!estado && !erro) return null;
  const ponto = estado?.ponto || null;
  return (
    <div aria-label="Ponto de chegada" className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <p className="flex items-start gap-2 font-semibold text-tinta">
        <MapPin size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-marinho" />
        {ponto
          ? `Ponto de chegada marcado ${ponto.origem === 'aparelho' ? 'no local, pelo GPS' : 'pelo endereço'}.`
          : 'Marque o ponto de chegada: sem ele, ninguém consegue registrar a entrada.'}
      </p>
      <p className="text-xs text-slate-600">A entrada só vale a até {RAIO_CHEGADA_M} m deste ponto. Marque na portaria ou onde as pessoas se apresentam.</p>
      {podeGerir && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" disabled={ocupado || !estado?.endereco} onClick={() => void marcar('endereco')} className={estiloBotao.secundario}>
            {ponto?.origem === 'endereco' ? 'Marcar de novo pelo endereço' : 'Usar o endereço da vaga'}
          </button>
          <button type="button" disabled={ocupado} onClick={() => void marcar('aparelho')} className={estiloBotao.secundario}>
            {ocupado ? 'Marcando…' : 'Estou no local agora'}
          </button>
        </div>
      )}
      {aviso && <p role="status" className="font-semibold text-emerald-800">{aviso}</p>}
      {erro && <p role="alert" className="font-semibold text-red-700">{erro}</p>}
    </div>
  );
}
