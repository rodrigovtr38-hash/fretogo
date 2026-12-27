// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/FretesEmpresa.tsx
// Etapa 1.5: /empresa/:orgId/fretes ("Minhas oportunidades").
// Fretes publicados em nome da empresa (organizacaoId) por qualquer pessoa da
// equipe. Só leitura: situação, rota, veículo, valor e data. Acompanhar,
// pagar e cancelar continuam no /cliente, pela conta de quem publicou.
// Fretes antigos, sem organizacaoId, não aparecem aqui (não há migração).
// =========================================================

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useConta } from '../../context/contaContexto';
import { useServicosEmpresa } from '../../context/empresaContexto';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import { formatarValor, podePublicarFrete, situacaoDoFrete, type FreteDaEmpresa } from '../../lib/publicacaoFrete';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Pagina, Secao, Selo, estiloBotao } from './ui';

type ListaEstado = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; fretes: FreteDaEmpresa[] };

const formatarData = (ms: number | null) =>
  ms ? new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Data não informada';

function LinhaFrete({ frete, uid }: { frete: FreteDaEmpresa; uid: string | null }) {
  const situacao = situacaoDoFrete(frete.status);
  return (
    <li className="flex flex-col gap-2 border-b border-slate-200 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 break-words font-bold text-tinta">
          {frete.origem} <span aria-hidden="true">→</span><span className="sr-only">para</span> {frete.destino}
        </p>
        <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
      </div>
      <p className="text-sm text-slate-700">
        {formatarData(frete.criadoEmMs)}
        {frete.categoria && <> · {frete.categoria}</>}
        {' · '}{formatarValor(frete.valorTotal)}
        {frete.publicadoPor && frete.publicadoPor === uid && ' · publicado por você'}
      </p>
    </li>
  );
}

function Lista({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosEmpresa();
  const { conta } = useConta();
  const [lista, setLista] = useState<ListaEstado>({ estado: 'carregando' });

  const carregar = useCallback(async () => {
    setLista({ estado: 'carregando' });
    try {
      setLista({ estado: 'ok', fretes: await servicos.listarFretes(org.id) });
    } catch (e) {
      setLista({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar os fretes agora.') });
    }
  }, [servicos, org.id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <Secao titulo="Fretes da empresa">
      {lista.estado === 'carregando' && <p role="status" className="text-sm text-slate-700">Carregando fretes...</p>}
      {lista.estado === 'erro' && (
        <div className="flex flex-col gap-3">
          <Aviso tom="erro">{lista.mensagem}</Aviso>
          <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
        </div>
      )}
      {lista.estado === 'ok' && lista.fretes.length === 0 && (
        <p className="text-sm text-slate-700">Nenhum frete publicado em nome desta empresa ainda.</p>
      )}
      {lista.estado === 'ok' && lista.fretes.length > 0 && (
        <ul>
          {lista.fretes.map(f => <LinhaFrete key={f.id} frete={f} uid={conta.uid} />)}
        </ul>
      )}
    </Secao>
  );
}

export default function FretesEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const voltar = { para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) };

  if (!org.capacidades.contrataFrete) {
    return (
      <Pagina titulo="Minhas oportunidades" voltar={voltar}>
        <p className="text-sm text-slate-700">Esta empresa não está contratando fretes. Dá para ativar em Configurações.</p>
      </Pagina>
    );
  }

  return (
    <Pagina titulo="Minhas oportunidades" subtitulo="Fretes publicados em nome da empresa por toda a equipe." voltar={voltar}>
      {podePublicarFrete(org) && (
        <Link to={`/cliente?org=${org.id}`} className={estiloBotao.principal}>Publicar frete</Link>
      )}
      <Lista org={org} />
      <p className="text-xs text-slate-600">
        Para acompanhar, pagar ou cancelar um frete, use o “Publicar frete” com a conta de quem o publicou.
        Fretes publicados antes da ligação com a empresa continuam só na conta de quem publicou.
      </p>
    </Pagina>
  );
}
