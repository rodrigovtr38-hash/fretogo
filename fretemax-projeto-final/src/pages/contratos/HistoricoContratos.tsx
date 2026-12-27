// =========================================================
// NOME DO ARQUIVO: src/pages/contratos/HistoricoContratos.tsx
// Fase E4 (E4-2): histórico de contratos do profissional, separado por
// modalidade (as duas não se misturam):
//   /vagas/ajudante/contratos   e   /vagas/motorista/contratos
// Em andamento e concluídos, com a situação de cada um e o atalho para
// "Meu contrato" (registrar presença, avaliar).
// =========================================================

import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { Aviso, Pagina, Selo, estiloBotao } from '../empresa/ui';
import { Carregando } from '../../ui';
import { useServicosContratos } from '../../context/contratosContexto';
import { separarContratos, situacaoDoContrato, type HistoricoContratos as Historico, type ItemContrato } from '../../lib/contrato';
import { mensagemDeErro } from '../../lib/empresa';

const dataBR = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export function LinhaContrato({ item, eu, destino }: { item: ItemContrato; eu: 'empresa' | 'profissional'; destino: string | null }) {
  const corpo = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{eu === 'empresa' ? item.profissionalNome : item.titulo}</p>
          <p className="text-xs text-slate-600">
            {eu === 'empresa' ? `${item.titulo} · ` : `${item.organizacaoNome} · `}
            {item.cidade ? `${item.cidade}/${item.uf} · ` : ''}{dataBR(item.inicio)} a {dataBR(item.fim)}
          </p>
        </div>
        <Selo tom={item.status === 'concluida' ? 'neutro' : 'ok'}>{item.status === 'concluida' ? 'Concluído' : 'Em andamento'}</Selo>
      </div>
      <p className="text-sm text-slate-700">{situacaoDoContrato(item, eu)}</p>
    </>
  );
  return (
    <li aria-label={`Contrato ${eu === 'empresa' ? item.profissionalNome : item.titulo}`}>
      {destino
        ? <Link to={destino} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-marinho focus-visible:outline-2 focus-visible:outline-marinho">{corpo}</Link>
        : <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">{corpo}</div>}
    </li>
  );
}

export function ListaDeContratos({ historico, eu, destino, vazio }: {
  historico: Historico;
  eu: 'empresa' | 'profissional';
  destino: (i: ItemContrato) => string | null;
  vazio: string;
}) {
  if (historico.andamento.length === 0 && historico.concluidos.length === 0) return <Aviso>{vazio}</Aviso>;
  return (
    <>
      <section aria-labelledby="titulo-andamento" className="flex flex-col gap-3">
        <h2 id="titulo-andamento" className="text-lg font-black text-marinho">Em andamento ({historico.andamento.length})</h2>
        {historico.andamento.length === 0
          ? <p className="text-sm text-slate-600">Nenhum contrato em andamento.</p>
          : <ul className="flex flex-col gap-3">{historico.andamento.map(i => <LinhaContrato key={`${i.vagaId}_${i.profissionalUid}`} item={i} eu={eu} destino={destino(i)} />)}</ul>}
      </section>
      <section aria-labelledby="titulo-concluidos" className="flex flex-col gap-3">
        <h2 id="titulo-concluidos" className="text-lg font-black text-marinho">Concluídos ({historico.concluidos.length})</h2>
        {historico.concluidos.length === 0
          ? <p className="text-sm text-slate-600">Nenhum contrato concluído ainda.</p>
          : <ul className="flex flex-col gap-3">{historico.concluidos.map(i => <LinhaContrato key={`${i.vagaId}_${i.profissionalUid}`} item={i} eu={eu} destino={destino(i)} />)}</ul>}
      </section>
    </>
  );
}

type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; historico: Historico };

export default function HistoricoContratos() {
  const { pathname } = useLocation();
  const tipo = pathname.startsWith('/vagas/motorista') ? 'motorista' : 'ajudante';
  const servicos = useServicosContratos();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });

  const carregar = useCallback(async () => {
    try {
      setLeitura({ estado: 'ok', historico: separarContratos(await servicos.listarMeusContratos(), tipo) });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível ler os seus contratos agora.') });
    }
  }, [servicos, tipo]);
  useEffect(() => { void carregar(); }, [carregar]);

  const voltar = { para: `/vagas/${tipo}`, rotulo: tipo === 'motorista' ? 'Vagas' : 'Serviços' };
  return (
    <Pagina titulo="Meus contratos" subtitulo={tipo === 'motorista' ? 'Vagas de motorista que você confirmou.' : 'Serviços de ajudante que você confirmou.'} voltar={voltar}>
      {leitura.estado === 'carregando' && <Carregando texto="Lendo os contratos…" />}
      {leitura.estado === 'erro' && (
        <>
          <Aviso tom="erro">{leitura.mensagem}</Aviso>
          <button type="button" onClick={() => { setLeitura({ estado: 'carregando' }); void carregar(); }} className={estiloBotao.secundario}>Tentar de novo</button>
        </>
      )}
      {leitura.estado === 'ok' && (
        <ListaDeContratos historico={leitura.historico} eu="profissional" destino={i => `/vagas/${i.tipo}/contrato/${i.vagaId}`}
          vazio="Você ainda não tem contratos. Eles aparecem aqui depois que a empresa escolhe você e você confirma." />
      )}
    </Pagina>
  );
}
