// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/FinanceiroEmpresa.tsx
// Fase E5 (E5-2): /empresa/:orgId/financeiro. Livro financeiro da empresa,
// com Serviços (ajudante e motorista sem veículo) e Fretes em abas separadas:
// os dois mercados nunca aparecem somados. Só leitura; nada é cobrado nem
// pago. O servidor confere o papel (dono e financeiro pelo cartão do painel;
// quem publica também lê) e devolve, em Fretes, só o valor pago pela empresa.
// =========================================================

import { useCallback, useEffect, useState } from 'react';

import { Aviso, Pagina, Selo, estiloBotao } from './ui';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Carregando } from '../../ui';
import { Abas, PainelAba } from '../../components/oportunidades/Feed';
import { useServicosFinanceiro } from '../../context/financeiroContexto';
import { capacidadesDaOrganizacao } from '../../lib/capacidades';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import {
  AVISO_LIVRO, AVISO_TAXA_PROPOSTA, mercadosDaEmpresa, reais, textoCobrancaFretes, textoCobrancaServicos,
  textoFiscalServicos, textoPendencia, textoRepasseFretes, textoRepasseServicos, totaisServicos,
  type ItemFretes, type ItemServicos, type Mercado,
} from '../../lib/livroFinanceiro';

type Leitura<T> = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; itens: T[]; proximo: string | null; maisCarregando: boolean };

function useLista<T>(mercado: Mercado, orgId: string) {
  const servicos = useServicosFinanceiro();
  const [leitura, setLeitura] = useState<Leitura<T>>({ estado: 'carregando' });
  const carregar = useCallback(async () => {
    setLeitura({ estado: 'carregando' });
    try {
      const p = await servicos.listar(mercado, orgId);
      setLeitura({ estado: 'ok', itens: p.itens as T[], proximo: p.proximoCursor, maisCarregando: false });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível ler o financeiro agora.') });
    }
  }, [servicos, mercado, orgId]);
  const carregarMais = useCallback(async () => {
    if (leitura.estado !== 'ok' || !leitura.proximo) return;
    setLeitura({ ...leitura, maisCarregando: true });
    try {
      const p = await servicos.listar(mercado, orgId, leitura.proximo);
      setLeitura({ estado: 'ok', itens: [...leitura.itens, ...(p.itens as T[])], proximo: p.proximoCursor, maisCarregando: false });
    } catch (e) {
      setLeitura({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível ler o financeiro agora.') });
    }
  }, [servicos, mercado, orgId, leitura]);
  useEffect(() => { void carregar(); }, [carregar]);
  return { leitura, carregar, carregarMais };
}

function Valor({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-sm text-slate-600">{rotulo}</dt>
      <dd className={destaque ? 'font-black text-marinho' : 'font-semibold text-tinta'}>{valor}</dd>
    </div>
  );
}

function CartaoServicos({ item }: { item: ItemServicos }) {
  const tom = item.pendencias.length ? 'atencao' : item.status === 'concluida' ? 'ok' : 'neutro';
  return (
    <li aria-label={`Financeiro ${item.profissionalNome || 'profissional'}`} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{item.profissionalNome || 'Profissional'}</p>
          <p className="text-xs text-slate-600">
            {item.tipoVaga === 'motorista' ? 'Motorista sem veículo' : 'Ajudante'} · {item.tituloVaga || 'Vaga'} · contrato v{item.versaoContrato ?? ''}
          </p>
        </div>
        <Selo tom={tom}>{textoRepasseServicos(item.repasse)}</Selo>
      </div>
      {item.semDiaria ? (
        <p className="text-sm text-slate-700">Vaga sem diária informada: não há valor registrado.</p>
      ) : (
        <dl className="flex flex-col gap-1">
          <Valor rotulo={`Profissional (${reais(item.diariaCentavos)} × ${item.diasPrevistos} dias)`} valor={reais(item.devido.profissionalCentavos)} />
          <Valor rotulo={`Taxa FRETOGO (${(item.taxaBp / 100).toLocaleString('pt-BR')}%, ${item.politicaStatus === 'proposta' ? 'proposta' : item.politicaVersao})`} valor={reais(item.devido.taxaCentavos)} />
          <Valor rotulo="Total da empresa" valor={reais(item.devido.totalCentavos)} destaque />
        </dl>
      )}
      <ul className="flex flex-col gap-1 text-sm text-slate-700">
        <li>Dias comprovados: {item.diasCompletos} de {item.diasPrevistos}</li>
        <li>Cobrança: {textoCobrancaServicos(item.cobranca)}</li>
        <li>{textoFiscalServicos(item.fiscal)}</li>
      </ul>
      {item.pendencias.length > 0 && (
        <ul aria-label="Pendências" className="flex flex-col gap-1 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          {item.pendencias.map(p => <li key={p}>{textoPendencia(p)}</li>)}
        </ul>
      )}
    </li>
  );
}

function CartaoFretes({ item }: { item: ItemFretes }) {
  const tom = item.cobranca === 'recebida' ? 'ok' : item.cobranca === 'em_analise' || item.cobranca === 'recusada' ? 'atencao' : 'neutro';
  return (
    <li aria-label={`Frete ${item.origem || ''} ${item.destino || ''}`} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{item.origem || 'Origem'} → {item.destino || 'Destino'}</p>
          <p className="text-xs text-slate-600">{item.categoria || 'Frete'}{item.teste ? ' · frete de teste' : ''}</p>
        </div>
        <Selo tom={tom}>{textoCobrancaFretes(item.cobranca)}</Selo>
      </div>
      <dl className="flex flex-col gap-1">
        <Valor rotulo="Valor do frete" valor={reais(item.brutoCentavos)} destaque />
        {item.pedagioCentavos ? <Valor rotulo="Pedágio incluído" valor={reais(item.pedagioCentavos)} /> : null}
      </dl>
      <p className="text-sm text-slate-700">Motorista: {textoRepasseFretes(item.repasse)}</p>
    </li>
  );
}

function Lista<T>({ mercado, orgId, render, vazio, cabecalho }: {
  mercado: Mercado; orgId: string; vazio: string;
  render: (item: T) => JSX.Element; cabecalho?: (itens: T[]) => JSX.Element | null;
}) {
  const { leitura, carregar, carregarMais } = useLista<T>(mercado, orgId);
  if (leitura.estado === 'carregando') return <Carregando texto="Lendo o financeiro…" />;
  if (leitura.estado === 'erro') {
    return (
      <>
        <Aviso tom="erro">{leitura.mensagem}</Aviso>
        <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
      </>
    );
  }
  if (leitura.itens.length === 0) return <Aviso>{vazio}</Aviso>;
  return (
    <>
      {cabecalho && cabecalho(leitura.itens)}
      <ul className="flex flex-col gap-3">{leitura.itens.map(render)}</ul>
      {leitura.proximo && (
        <button type="button" disabled={leitura.maisCarregando} onClick={() => void carregarMais()} className={estiloBotao.secundario}>
          {leitura.maisCarregando ? 'Carregando…' : 'Carregar mais'}
        </button>
      )}
    </>
  );
}

function ResumoServicos({ itens }: { itens: ItemServicos[] }) {
  const t = totaisServicos(itens);
  return (
    <section aria-label="Resumo de Serviços" className="flex flex-col gap-2 rounded-2xl bg-marinho p-4 text-white">
      <p className="text-sm font-semibold text-white/80">Contratos carregados: {itens.length}</p>
      <dl className="flex flex-col gap-1">
        <div className="flex justify-between gap-3"><dt>Para os profissionais</dt><dd className="font-bold">{reais(t.profissionalCentavos)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Taxa FRETOGO (proposta)</dt><dd className="font-bold">{reais(t.taxaCentavos)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Total da empresa</dt><dd className="font-black text-amarelo">{reais(t.totalCentavos)}</dd></div>
      </dl>
      {t.pendencias > 0 && <p className="text-sm text-white/90">{t.pendencias} {t.pendencias === 1 ? 'contrato com pendência' : 'contratos com pendência'}.</p>}
    </section>
  );
}

function Conteudo({ org }: { org: DadosOrganizacao }) {
  const mercados = mercadosDaEmpresa(capacidadesDaOrganizacao(org));
  const [ativa, setAtiva] = useState<Mercado>(mercados[0] || 'servicos');
  if (mercados.length === 0) return <Aviso>A empresa ainda não contrata fretes, motoristas nem ajudantes. Ative em Configurações.</Aviso>;
  const abas = mercados.map(m => ({ id: m, rotulo: m === 'servicos' ? 'Serviços' : 'Fretes' }));
  return (
    <>
      <Aviso>{AVISO_LIVRO}</Aviso>
      {mercados.length > 1 && <Abas<Mercado> rotulo="Mercado" abas={abas} ativa={ativa} aoTrocar={setAtiva} />}
      {ativa === 'servicos' ? (
        <PainelAba id="servicos">
          <p className="text-sm text-slate-600">Ajudantes e motoristas sem veículo, por diária. {AVISO_TAXA_PROPOSTA}</p>
          <Lista<ItemServicos> mercado="servicos" orgId={org.id}
            vazio="Nenhum contrato assinado ainda. O registro começa quando o profissional assina o contrato."
            cabecalho={itens => <ResumoServicos itens={itens} />}
            render={i => <CartaoServicos key={i.candidaturaId} item={i} />} />
        </PainelAba>
      ) : (
        <PainelAba id="fretes">
          <p className="text-sm text-slate-600">Fretes por viagem, com os valores que já estão em cada frete. Comissão e repasse do motorista seguem as regras atuais de Fretes.</p>
          <Lista<ItemFretes> mercado="fretes" orgId={org.id}
            vazio="Nenhum frete publicado em nome da empresa ainda."
            render={i => <CartaoFretes key={i.freteId} item={i} />} />
        </PainelAba>
      )}
    </>
  );
}

export default function FinanceiroEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  return (
    <Pagina titulo="Financeiro" subtitulo="Valores combinados de cada mercado, separados." voltar={{ para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) }}>
      <Conteudo org={org} />
    </Pagina>
  );
}
