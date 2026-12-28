// =========================================================
// NOME DO ARQUIVO: src/pages/contratos/HistoricoContratos.tsx
// Fase E4 (E4-2): histórico de contratos do profissional, separado por
// modalidade (as duas não se misturam):
//   /vagas/ajudante/contratos   e   /vagas/motorista/contratos
// Em andamento, concluídos e cancelados, com a situação de cada um e o atalho para
// "Meu contrato" (registrar presença, avaliar).
// =========================================================

import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { Aviso, Pagina, Selo, estiloBotao } from '../empresa/ui';
import { Carregando } from '../../ui';
import { useServicosContratos } from '../../context/contratosContexto';
import { historicoVazio, secoesDoHistorico, separarContratos, seloDoContrato, situacaoDoContrato, type HistoricoContratos as Historico, type ItemContrato } from '../../lib/contrato';
import { mensagemDeErro } from '../../lib/empresa';
import { proximosCompromissos } from '../../lib/agenda';
import { dataLocalISO } from '../../lib/feedOportunidades';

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
        <Selo tom={seloDoContrato(item).tom}>{seloDoContrato(item).texto}</Selo>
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
  if (historicoVazio(historico)) return <Aviso>{vazio}</Aviso>;
  return (
    <>
      {secoesDoHistorico(historico).map(secao => (
        <section key={secao.id} aria-labelledby={`titulo-${secao.id}`} className="flex flex-col gap-3">
          <h2 id={`titulo-${secao.id}`} className="text-lg font-black text-marinho">{secao.titulo} ({secao.itens.length})</h2>
          {secao.itens.length === 0
            ? <p className="text-sm text-slate-600">{secao.vazio}</p>
            : <ul className="flex flex-col gap-3">{secao.itens.map(i => <LinhaContrato key={`${i.vagaId}_${i.profissionalUid}`} item={i} eu={eu} destino={destino(i)} />)}</ul>}
        </section>
      ))}
    </>
  );
}

type Leitura = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; historico: Historico; todos: ItemContrato[] };

const NOME_MODALIDADE = { ajudante: 'Ajudante', motorista: 'Motorista' } as const;
const dataCurta = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' });

/** CONT-3: próximos 7 dias de trabalho, das duas modalidades (a agenda é da pessoa). */
function ProximosDias({ itens }: { itens: ItemContrato[] }) {
  const lista = proximosCompromissos(itens, dataLocalISO(new Date()));
  if (!lista.length) return null;
  return (
    <section aria-label="Próximos dias de trabalho" className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-titulo text-base font-black text-tinta">Próximos dias de trabalho</h2>
      <ul className="mt-2 flex flex-col divide-y divide-slate-100">
        {lista.map(c => (
          <li key={`${c.vagaId}_${c.data}`} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>
              <span className="block font-semibold text-tinta">{c.titulo}</span>
              <span className="block text-xs text-slate-600">{NOME_MODALIDADE[c.tipo]} · {c.organizacaoNome}</span>
            </span>
            <span className="shrink-0 text-right font-semibold text-marinho">{dataCurta(c.data)}<br /><span className="text-xs font-normal text-slate-600">{c.horario.inicio} às {c.horario.fim}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HistoricoContratos() {
  const { pathname } = useLocation();
  const tipo = pathname.startsWith('/vagas/motorista') ? 'motorista' : 'ajudante';
  const servicos = useServicosContratos();
  const [leitura, setLeitura] = useState<Leitura>({ estado: 'carregando' });

  const carregar = useCallback(async () => {
    try {
      const todos = await servicos.listarMeusContratos();
      setLeitura({ estado: 'ok', historico: separarContratos(todos, tipo), todos });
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
      {leitura.estado === 'ok' && <ProximosDias itens={leitura.todos} />}
      {leitura.estado === 'ok' && (
        <ListaDeContratos historico={leitura.historico} eu="profissional" destino={i => (i.status === 'cancelado' ? null : `/vagas/${i.tipo}/contrato/${i.vagaId}`)}
          vazio="Você ainda não tem contratos. Eles aparecem aqui depois que a empresa escolhe você e você confirma." />
      )}
    </Pagina>
  );
}
