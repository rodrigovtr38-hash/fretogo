// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/FretesFrota.tsx
// Fase E3 (T6): /empresa/:orgId/fretes-frota ("Fretes para minha frota").
// - Lista os fretes pagos e abertos que algum veículo aprovado da frota atende
//   (listarFretesParaFrota; o servidor filtra e esconde contato e PIN do cliente).
// - Dono, gestor e operador escolhem o veículo e o motorista da frota e aceitam
//   (atenderFreteComFrota). O servidor confere tudo de novo; a viagem segue no
//   app do motorista (/motorista), com PIN e GPS como hoje.
// - Mercado de Fretes: nada de vagas, candidaturas ou ajudantes aqui. Preço,
//   comissão e pagamento não mudam.
// =========================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosFrota } from '../../context/frotaContexto';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import {
  NOME_CATEGORIA, motoristasParaVeiculo, nomeDoVeiculo, reais,
  type CategoriaVeiculo, type FreteParaFrota, type MotoristaDaFrota, type VeiculoFrota,
} from '../../lib/frota';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Pagina, Secao, Selecao, Selo, estiloBotao } from './ui';

type Dados = { fretes: FreteParaFrota[]; veiculosAprovados: number; veiculos: VeiculoFrota[]; motoristas: MotoristaDaFrota[] };
type Lista = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | ({ estado: 'ok' } & Dados);

const nomeCategoria = (c: string) => NOME_CATEGORIA[c as CategoriaVeiculo] || c;
const quando = (f: FreteParaFrota) => {
  if (f.tipoFrete !== 'agendado' || !f.agendadoPara) return 'Coleta imediata';
  const d = new Date(f.agendadoPara);
  return `Agendado para ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};

function CartaoFrete({ orgId, frete, veiculos, motoristas, podeAceitar, aoAceitar }: {
  orgId: string;
  frete: FreteParaFrota;
  veiculos: VeiculoFrota[];
  motoristas: MotoristaDaFrota[];
  podeAceitar: boolean;
  aoAceitar: (veiculoId: string, motoristaUid: string) => Promise<boolean>;
}) {
  const opcoesVeiculo = veiculos.filter(v => frete.veiculosCompativeis.includes(v.id));
  const [veiculoId, setVeiculoId] = useState(opcoesVeiculo[0]?.id || '');
  const veiculo = opcoesVeiculo.find(v => v.id === veiculoId) || null;
  const aptos = useMemo(() => (veiculo ? motoristasParaVeiculo(motoristas, veiculo) : []), [motoristas, veiculo]);
  const [motoristaUid, setMotoristaUid] = useState('');
  const [aberto, setAberto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!aptos.some(m => m.uid === motoristaUid)) setMotoristaUid(aptos[0]?.uid || '');
  }, [aptos, motoristaUid]);

  const rota = `${frete.cidadeOrigem || 'Origem'} → ${frete.cidadeDestino || 'Destino'}`;
  const motorista = aptos.find(m => m.uid === motoristaUid) || null;

  async function aceitar() {
    if (!veiculo || !motorista || enviando) return;
    setEnviando(true);
    try {
      if (await aoAceitar(veiculo.id, motorista.uid)) setAberto(false);
    } finally {
      setEnviando(false);
      setConfirmar(false);
    }
  }

  return (
    <li aria-label={rota} className="flex flex-col gap-3 border-b border-slate-200 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{rota}</p>
          <p className="text-xs text-slate-600">
            {nomeCategoria(frete.categoria)}
            {frete.pesoKg !== null && ` · ${frete.pesoKg.toLocaleString('pt-BR')} kg`}
            {frete.distanciaKm !== null && ` · ${Math.round(frete.distanciaKm).toLocaleString('pt-BR')} km`}
            {frete.quantidadeEntregas > 1 && ` · ${frete.quantidadeEntregas} entregas`}
          </p>
          {(frete.tipoCarga || frete.tipoMaterial) && <p className="text-xs text-slate-600">{[frete.tipoCarga, frete.tipoMaterial].filter(Boolean).join(' · ')}</p>}
          <p className="text-xs text-slate-600">{quando(frete)}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-black text-tinta">{reais(frete.valorTransportador)}</p>
          <p className="text-xs text-slate-600">valor do transportador</p>
        </div>
      </div>
      <p className="text-sm text-slate-700">Serve para: {opcoesVeiculo.map(nomeDoVeiculo).join(', ')}.</p>

      {podeAceitar && !aberto && (
        <button type="button" onClick={() => setAberto(true)} className={estiloBotao.principal}>Atender com minha frota</button>
      )}
      {podeAceitar && aberto && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3">
          <Selecao rotulo="Veículo" nome={`veiculo-${frete.id}`} valor={veiculoId} aoMudar={v => { setVeiculoId(v); setConfirmar(false); }}
            opcoes={opcoesVeiculo.map(v => ({ valor: v.id, rotulo: `${nomeDoVeiculo(v)} (CNH ${v.cnhExigida})` }))} />
          {aptos.length === 0 ? (
            <Aviso tom="atencao">
              Nenhum motorista ativo da frota tem CNH {veiculo?.cnhExigida} válida para este veículo.{' '}
              <Link to={`/empresa/${orgId}/motoristas`} className="underline">Ver motoristas da frota</Link>
            </Aviso>
          ) : (
            <>
              <Selecao rotulo="Motorista" nome={`motorista-${frete.id}`} valor={motoristaUid} aoMudar={v => { setMotoristaUid(v); setConfirmar(false); }}
                opcoes={aptos.map(m => ({ valor: m.uid, rotulo: `${m.nome || m.email || 'Motorista'} (CNH ${m.cnh?.categoria})` }))} />
              <p className="text-xs text-slate-600">A viagem é feita pelo app do motorista (coleta com PIN, GPS e entrega). Ele precisa ter o cadastro de motorista aprovado no FRETOGO.</p>
            </>
          )}
          {!confirmar && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" disabled={!motorista} onClick={() => setConfirmar(true)} className={estiloBotao.principal}>Aceitar frete</button>
              <button type="button" onClick={() => setAberto(false)} className={estiloBotao.secundario}>Cancelar</button>
            </div>
          )}
          {confirmar && motorista && veiculo && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-slate-800">
                Confirmar o frete {rota} com {nomeDoVeiculo(veiculo)} e {motorista.nome || motorista.email}? O motorista recebe a viagem no app na hora.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" disabled={enviando} onClick={() => void aceitar()} className={estiloBotao.principal}>{enviando ? 'Confirmando…' : 'Confirmar aceite'}</button>
                <button type="button" disabled={enviando} onClick={() => setConfirmar(false)} className={estiloBotao.secundario}>Voltar</button>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Fretes({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosFrota();
  const podeAceitar = temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar') && org.verificacao.status === 'aprovada';
  const [lista, setLista] = useState<Lista>({ estado: 'carregando' });
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    setLista({ estado: 'carregando' });
    try {
      const [r, veiculos, motoristas] = await Promise.all([
        servicos.listarFretesParaFrota(org.id), servicos.listarVeiculos(org.id), servicos.listarMotoristas(org.id),
      ]);
      setLista({ estado: 'ok', ...r, veiculos, motoristas });
    } catch (e) {
      setLista({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar os fretes agora.') });
    }
  }, [servicos, org.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function aceitar(frete: FreteParaFrota, veiculoId: string, motoristaUid: string) {
    setMensagem(null);
    try {
      await servicos.atenderFreteComFrota(org.id, frete.id, veiculoId, motoristaUid);
      setMensagem({ tom: 'ok', texto: `Frete aceito. O motorista já recebeu a viagem ${frete.cidadeOrigem || ''} → ${frete.cidadeDestino || ''} no app.` });
      await carregar();
      return true;
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e, 'Não foi possível aceitar este frete agora.') });
      return false;
    }
  }

  return (
    <>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {!podeAceitar && temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar') && (
        <Aviso tom="atencao">A empresa precisa estar aprovada pela Torre para aceitar fretes. Você já pode consultar a lista.</Aviso>
      )}
      <Secao titulo="Fretes disponíveis">
        {lista.estado === 'carregando' && <p role="status" className="text-sm text-slate-700">Procurando fretes para a sua frota…</p>}
        {lista.estado === 'erro' && (
          <div className="flex flex-col gap-3">
            <Aviso tom="erro">{lista.mensagem}</Aviso>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
          </div>
        )}
        {lista.estado === 'ok' && lista.veiculosAprovados === 0 && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-slate-700">Ainda não há veículo aprovado na frota. Os fretes aparecem aqui quando a Torre aprovar um veículo.</p>
            <Link to={`/empresa/${org.id}/frota`} className={estiloBotao.secundario}>Ir para Minha frota</Link>
          </div>
        )}
        {lista.estado === 'ok' && lista.veiculosAprovados > 0 && lista.fretes.length === 0 && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-slate-700">Nenhum frete aberto serve para os seus veículos agora.</p>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Atualizar</button>
          </div>
        )}
        {lista.estado === 'ok' && lista.fretes.length > 0 && (
          <>
            <div className="flex items-center justify-between gap-2">
              <Selo tom="ok">{lista.fretes.length} {lista.fretes.length === 1 ? 'frete' : 'fretes'}</Selo>
              <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Atualizar</button>
            </div>
            <ul>
              {lista.fretes.map(f => (
                <CartaoFrete key={f.id} orgId={org.id} frete={f} veiculos={lista.veiculos} motoristas={lista.motoristas} podeAceitar={podeAceitar}
                  aoAceitar={(v, m) => aceitar(f, v, m)} />
              ))}
            </ul>
          </>
        )}
      </Secao>
    </>
  );
}

export default function FretesFrota() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const voltar = { para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) };
  if (!org.capacidades.prestaFrete) {
    return (
      <Pagina titulo="Fretes para minha frota" voltar={voltar}>
        <p className="text-sm text-slate-700">Esta área é para empresas com frota própria que fazem fretes.</p>
        {temPermissaoOrganizacao(org.meuPapel, 'org.editar') && (
          <Link to={`/empresa/${orgId}/configuracoes`} className={estiloBotao.secundario}>Ativar "Minha frota faz fretes"</Link>
        )}
      </Pagina>
    );
  }
  return (
    <Pagina titulo="Fretes para minha frota" subtitulo="Fretes pagos que os seus veículos aprovados podem fazer." voltar={voltar}>
      <Fretes org={org} />
    </Pagina>
  );
}
