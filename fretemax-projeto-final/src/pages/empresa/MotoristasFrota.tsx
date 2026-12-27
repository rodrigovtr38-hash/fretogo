// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/MotoristasFrota.tsx
// Fase E3 (T4): /empresa/:orgId/motoristas ("Motoristas da frota").
// - Lista os motoristas vinculados (qualquer membro ativo consulta).
// - Dono e gestor convidam pelo e-mail de uma conta já registrada, suspendem,
//   reativam e desvinculam (com confirmação). O motorista aceita o convite na
//   própria conta (/perfil/frotas), informando a CNH.
// - Mostra quais veículos aprovados a CNH declarada permite dirigir.
// O cadastro antigo de motorista (motoristas_cadastros) não é usado aqui.
// =========================================================

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useServicosFrota, type AcaoVinculo } from '../../context/frotaContexto';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import { mensagemDeErro, nomeDaEmpresa, type DadosOrganizacao } from '../../lib/empresa';
import { NOME_STATUS_VINCULO, nomeDoVeiculo, veiculosQueConduz, type MotoristaDaFrota, type VeiculoFrota } from '../../lib/frota';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Campo, Pagina, Secao, Selo, estiloBotao } from './ui';

const TOM = { convidado: 'atencao', ativo: 'ok', suspenso: 'atencao', recusado: 'erro', removido: 'neutro' } as const;
const dataBr = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso);

function LinhaMotorista({ motorista, veiculos, podeGerir, ocupado, aoAgir }: {
  motorista: MotoristaDaFrota;
  veiculos: VeiculoFrota[];
  podeGerir: boolean;
  ocupado: boolean;
  aoAgir: (acao: AcaoVinculo) => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const nome = motorista.nome || motorista.email || 'Motorista';
  const conduz = veiculosQueConduz(motorista, veiculos);
  const emUso = motorista.status === 'convidado' || motorista.status === 'ativo' || motorista.status === 'suspenso';
  return (
    <li aria-label={nome} className="flex flex-col gap-3 border-b border-slate-200 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{nome}</p>
          {motorista.email && motorista.nome && <p className="break-all text-xs text-slate-600">{motorista.email}</p>}
          {motorista.cnh && (
            <p className="text-xs text-slate-600">
              CNH {motorista.cnh.categoria}, válida até {dataBr(motorista.cnh.validade)} · {motorista.cnh.conferida ? 'conferida' : 'informada pelo motorista, ainda não conferida'}
            </p>
          )}
        </div>
        <Selo tom={TOM[motorista.status]}>{NOME_STATUS_VINCULO[motorista.status]}</Selo>
      </div>
      {motorista.status === 'ativo' && (
        <p className="text-sm text-slate-700">
          {conduz.length > 0 ? `Pode dirigir: ${conduz.map(nomeDoVeiculo).join(', ')}.` : 'A CNH informada não atende nenhum veículo aprovado da frota.'}
        </p>
      )}
      {motorista.status === 'convidado' && <p className="text-sm text-slate-700">Aguardando o motorista aceitar na conta dele.</p>}
      {podeGerir && emUso && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {motorista.status === 'ativo' && <button type="button" disabled={ocupado} onClick={() => aoAgir('suspender')} className={estiloBotao.secundario}>Suspender</button>}
          {motorista.status === 'suspenso' && <button type="button" disabled={ocupado} onClick={() => aoAgir('reativar')} className={estiloBotao.secundario}>Reativar</button>}
          {!confirmar && (
            <button type="button" disabled={ocupado} onClick={() => setConfirmar(true)} className={estiloBotao.perigo}>
              {motorista.status === 'convidado' ? 'Cancelar convite' : 'Desvincular'}
            </button>
          )}
          {confirmar && (
            <>
              <button type="button" disabled={ocupado} onClick={() => aoAgir('remover')} className={estiloBotao.perigo}>Confirmar</button>
              <button type="button" disabled={ocupado} onClick={() => setConfirmar(false)} className={estiloBotao.secundario}>Voltar</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function Convidar({ aoConvidar }: { aoConvidar: (email: string) => Promise<boolean> }) {
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!valido || enviando) return;
    setEnviando(true);
    try {
      if (await aoConvidar(email.trim())) setEmail('');
    } finally {
      setEnviando(false);
    }
  }
  return (
    <Secao titulo="Convidar motorista">
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
        <Campo rotulo="E-mail do motorista" name="email" type="email" inputMode="email" autoComplete="off" value={email} maxLength={160}
          onChange={e => setEmail(e.target.value)}
          ajuda="O motorista precisa ter conta no FRETOGO. Ele aceita o convite na conta dele e informa a CNH. Pode estar em outras frotas ao mesmo tempo." />
        <button type="submit" disabled={!valido || enviando} className={estiloBotao.principal}>{enviando ? 'Enviando…' : 'Enviar convite'}</button>
      </form>
    </Secao>
  );
}

type Lista = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; motoristas: MotoristaDaFrota[]; veiculos: VeiculoFrota[] };

function Motoristas({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosFrota();
  const podeGerir = temPermissaoOrganizacao(org.meuPapel, 'org.editar');
  const [lista, setLista] = useState<Lista>({ estado: 'carregando' });
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [motoristas, veiculos] = await Promise.all([servicos.listarMotoristas(org.id), servicos.listarVeiculos(org.id)]);
      setLista({ estado: 'ok', motoristas, veiculos });
    } catch (e) {
      setLista({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar os motoristas agora.') });
    }
  }, [servicos, org.id]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function convidar(email: string) {
    setMensagem(null);
    try {
      await servicos.vincularMotorista(org.id, email);
      setMensagem({ tom: 'ok', texto: `Convite enviado para ${email}.` });
      await carregar();
      return true;
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e, 'Não foi possível enviar o convite agora.') });
      return false;
    }
  }

  async function agir(motorista: MotoristaDaFrota, acao: AcaoVinculo) {
    setMensagem(null);
    setOcupado(true);
    const nome = motorista.nome || motorista.email || 'O motorista';
    try {
      await servicos.alterarVinculo(org.id, motorista.uid, acao);
      const textos: Record<AcaoVinculo, string> = {
        suspender: `${nome} foi suspenso da frota.`,
        reativar: `${nome} voltou para a frota.`,
        remover: `${nome} foi desvinculado da frota.`,
      };
      setMensagem({ tom: 'ok', texto: textos[acao] });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e) });
    } finally {
      setOcupado(false);
    }
  }

  const visiveis = lista.estado === 'ok' ? lista.motoristas.filter(m => m.status !== 'removido') : [];
  return (
    <>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      {podeGerir && <Convidar aoConvidar={convidar} />}
      <Secao titulo="Motoristas vinculados">
        {lista.estado === 'carregando' && <p role="status" className="text-sm text-slate-700">Carregando motoristas…</p>}
        {lista.estado === 'erro' && (
          <div className="flex flex-col gap-3">
            <Aviso tom="erro">{lista.mensagem}</Aviso>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
          </div>
        )}
        {lista.estado === 'ok' && visiveis.length === 0 && <p className="text-sm text-slate-700">Nenhum motorista vinculado ainda.</p>}
        {lista.estado === 'ok' && visiveis.length > 0 && (
          <ul>
            {visiveis.map(m => (
              <LinhaMotorista key={m.uid} motorista={m} veiculos={lista.veiculos} podeGerir={podeGerir} ocupado={ocupado} aoAgir={acao => void agir(m, acao)} />
            ))}
          </ul>
        )}
      </Secao>
    </>
  );
}

export default function MotoristasFrota() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const voltar = { para: `/empresa/${orgId}/frota`, rotulo: 'Minha frota' };
  if (!org.capacidades.prestaFrete) {
    return (
      <Pagina titulo="Motoristas da frota" voltar={{ para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) }}>
        <p className="text-sm text-slate-700">Motoristas vinculados são para empresas com frota própria.</p>
        {temPermissaoOrganizacao(org.meuPapel, 'org.editar') && (
          <Link to={`/empresa/${orgId}/configuracoes`} className={estiloBotao.secundario}>Ativar "Minha frota faz fretes"</Link>
        )}
      </Pagina>
    );
  }
  return (
    <Pagina titulo="Motoristas da frota" subtitulo="Quem dirige os veículos da empresa." voltar={voltar}>
      <Motoristas org={org} />
    </Pagina>
  );
}
