// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/ContratosEmpresa.tsx
// Fase E4 (E4-2): /empresa/:orgId/contratos. Todos os contratos de motoristas
// e de ajudantes da empresa, em andamento e concluídos, com filtro por
// modalidade. Cada um abre o painel do contrato (dias, foto, conclusão e
// avaliação). Qualquer membro ativo consulta; concluir e avaliar continuam
// com quem publica (operacoes.publicar) e na modalidade que a empresa contrata.
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';

import { Aviso, Pagina, Selo, estiloBotao } from './ui';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Carregando } from '../../ui';
import { Chips } from '../../components/oportunidades/Feed';
import ContratoNaEmpresa from '../../components/contratos/ContratoNaEmpresa';
import { useServicosContratos } from '../../context/contratosContexto';
import { capacidadesDaOrganizacao } from '../../lib/capacidades';
import { separarContratos, situacaoDoContrato, type ItemContrato, type TipoContrato } from '../../lib/contrato';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';

type Filtro = 'todos' | TipoContrato;
const FILTROS: Array<{ valor: Filtro; rotulo: string }> = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'ajudante', rotulo: 'Ajudantes' },
  { valor: 'motorista', rotulo: 'Motoristas' },
];

const dataBR = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

function Linha({ item, podeGerir, aoMudar }: { item: ItemContrato; podeGerir: boolean; aoMudar: () => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <li aria-label={`Contrato ${item.profissionalNome}`} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{item.profissionalNome}</p>
          <p className="text-xs text-slate-600">
            {item.tipo === 'motorista' ? 'Motorista' : 'Ajudante'} · {item.titulo} · {dataBR(item.inicio)} a {dataBR(item.fim)}
          </p>
        </div>
        <Selo tom={item.status === 'concluida' ? 'neutro' : 'ok'}>{item.status === 'concluida' ? 'Concluído' : 'Em andamento'}</Selo>
      </div>
      <p className="text-sm text-slate-700">{situacaoDoContrato(item, 'empresa')}</p>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(a => !a)} className={estiloBotao.secundario}>
        {aberto ? 'Fechar' : 'Ver presença e avaliação'}
      </button>
      {aberto && (
        <ContratoNaEmpresa vagaId={item.vagaId} uid={item.profissionalUid} nome={item.profissionalNome} status={item.status}
          contrato={item.contrato} podeGerir={podeGerir} aoMudar={aoMudar} />
      )}
    </li>
  );
}

type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; itens: ItemContrato[] };

function Conteudo({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosContratos();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const capacidades = capacidadesDaOrganizacao(org);
  const publica = temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar');
  const podeGerir = (tipo: TipoContrato) => publica && (tipo === 'motorista' ? capacidades.contrataMotorista : capacidades.contrataAjudante);

  const carregar = useCallback(async () => {
    try {
      setLeitura({ estado: 'ok', itens: await servicos.listarContratosDaEmpresa(org.id) });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível ler os contratos agora.') });
    }
  }, [servicos, org.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  const historico = useMemo(() => (leitura.estado === 'ok' ? separarContratos(leitura.itens, filtro === 'todos' ? undefined : filtro) : null), [leitura, filtro]);

  if (leitura.estado === 'carregando') return <Carregando texto="Lendo os contratos…" />;
  if (leitura.estado === 'erro') {
    return (
      <>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
      </>
    );
  }
  const h = historico!;
  return (
    <>
      <Chips<Filtro> rotulo="Modalidade" opcoes={FILTROS} valor={filtro} aoMudar={setFiltro} />
      {!publica && <Aviso>Você consulta os contratos. Concluir e avaliar é com quem publica vagas na empresa.</Aviso>}
      {h.andamento.length === 0 && h.concluidos.length === 0 ? (
        <Aviso>Nenhum contrato ainda. Eles aparecem aqui quando um motorista ou ajudante escolhido confirma a vaga.</Aviso>
      ) : (
        <>
          <section aria-labelledby="titulo-andamento" className="flex flex-col gap-3">
            <h2 id="titulo-andamento" className="text-lg font-black text-marinho">Em andamento ({h.andamento.length})</h2>
            {h.andamento.length === 0 ? <p className="text-sm text-slate-600">Nenhum contrato em andamento.</p> : (
              <ul className="flex flex-col gap-3">{h.andamento.map(i => <Linha key={`${i.vagaId}_${i.profissionalUid}`} item={i} podeGerir={podeGerir(i.tipo)} aoMudar={() => void carregar()} />)}</ul>
            )}
          </section>
          <section aria-labelledby="titulo-concluidos" className="flex flex-col gap-3">
            <h2 id="titulo-concluidos" className="text-lg font-black text-marinho">Concluídos ({h.concluidos.length})</h2>
            {h.concluidos.length === 0 ? <p className="text-sm text-slate-600">Nenhum contrato concluído ainda.</p> : (
              <ul className="flex flex-col gap-3">{h.concluidos.map(i => <Linha key={`${i.vagaId}_${i.profissionalUid}`} item={i} podeGerir={podeGerir(i.tipo)} aoMudar={() => void carregar()} />)}</ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

export default function ContratosEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  return (
    <Pagina titulo="Contratos" subtitulo="Motoristas e ajudantes contratados pela empresa." voltar={{ para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) }}>
      <Conteudo org={org} />
    </Pagina>
  );
}
