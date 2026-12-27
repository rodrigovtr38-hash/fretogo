// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/EquipeEmpresa.tsx
// Etapa 1.3: /empresa/:orgId/equipe ("Minha equipe").
// - Lista pela Cloud Function listarMembrosOrganizacao (só quem tem membros.ver).
// - Adicionar: pessoa que já tem conta no FRETOGO, pelo e-mail
//   (adicionarMembroOrganizacao). Ainda não há convite por e-mail para quem
//   não tem conta: a tela explica isso.
// - Mudar papel, suspender, reativar e remover (alterarMembroOrganizacao).
// O app só esconde o que o papel não permite; o servidor confere tudo,
// inclusive "pelo menos um dono ativo".
// =========================================================

import { FormEvent, useCallback, useEffect, useState } from 'react';

import { useConta } from '../../context/contaContexto';
import { useServicosEmpresa } from '../../context/empresaContexto';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import {
  acoesSobreMembro,
  mensagemDeErro,
  nomeDaEmpresa,
  nomePapel,
  papeisAtribuiveis,
  type AcaoMembro,
  type DadosOrganizacao,
  type MembroOrganizacao,
} from '../../lib/empresa';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Campo, Pagina, Secao, Selecao, Selo, estiloBotao } from './ui';

function LinhaMembro({ membro, org, uid, ocupado, aoAgir }: {
  membro: MembroOrganizacao;
  org: DadosOrganizacao;
  uid: string | null;
  ocupado: boolean;
  aoAgir: (membro: MembroOrganizacao, acao: AcaoMembro, papel?: string) => void;
}) {
  const acoes = acoesSobreMembro(org.meuPapel, uid, membro);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const nome = membro.nome || membro.email || 'Pessoa sem nome';
  const temAcoes = acoes.papeis.length > 0 || acoes.suspender || acoes.reativar || acoes.remover;

  return (
    <li aria-label={nome} className="flex flex-col gap-3 border-b border-slate-200 py-4 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-bold text-tinta">{nome}{membro.uid === uid ? ' (você)' : ''}</p>
          {membro.email && membro.nome && <p className="break-all text-xs text-slate-600">{membro.email}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Selo>{nomePapel(membro.papel)}</Selo>
          {membro.status !== 'ativo' && <Selo tom="atencao">Suspenso</Selo>}
        </div>
      </div>

      {temAcoes && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {acoes.papeis.length > 0 && (
            <Selecao
              nome={`papel-${membro.uid}`}
              rotulo="Mudar papel"
              valor=""
              aoMudar={papel => papel && aoAgir(membro, 'alterar_papel', papel)}
              opcoes={[{ valor: '', rotulo: 'Escolha o novo papel' }, ...acoes.papeis.map(p => ({ valor: p, rotulo: nomePapel(p) }))]}
            />
          )}
          {acoes.suspender && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir(membro, 'suspender')} className={estiloBotao.secundario}>Suspender acesso</button>
          )}
          {acoes.reativar && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir(membro, 'reativar')} className={estiloBotao.secundario}>Reativar acesso</button>
          )}
          {acoes.remover && !confirmarRemocao && (
            <button type="button" disabled={ocupado} onClick={() => setConfirmarRemocao(true)} className={estiloBotao.perigo}>Remover da empresa</button>
          )}
          {acoes.remover && confirmarRemocao && (
            <>
              <button type="button" disabled={ocupado} onClick={() => aoAgir(membro, 'remover')} className={estiloBotao.perigo}>Confirmar remoção</button>
              <button type="button" disabled={ocupado} onClick={() => setConfirmarRemocao(false)} className={estiloBotao.secundario}>Cancelar</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function AdicionarMembro({ org, aoAdicionar }: { org: DadosOrganizacao; aoAdicionar: (email: string, papel: string) => Promise<boolean> }) {
  const opcoes = papeisAtribuiveis(org.meuPapel);
  const [email, setEmail] = useState('');
  const [papel, setPapel] = useState<string>(opcoes.includes('operador') ? 'operador' : opcoes[0] || '');
  const [enviando, setEnviando] = useState(false);
  if (opcoes.length === 0) return null;

  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && opcoes.includes(papel as never);
  const aoEnviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!valido || enviando) return;
    setEnviando(true);
    try {
      if (await aoAdicionar(email.trim(), papel)) setEmail('');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Secao titulo="Adicionar pessoa">
      <form onSubmit={aoEnviar} noValidate className="flex flex-col gap-4">
        <Campo
          rotulo="E-mail da pessoa"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={e => setEmail(e.target.value)}
          maxLength={160}
          ajuda="A pessoa precisa já ter entrado no FRETOGO com este e-mail e concluído o cadastro."
        />
        <Selecao nome="papel" rotulo="Papel" valor={papel} aoMudar={setPapel} opcoes={opcoes.map(p => ({ valor: p, rotulo: nomePapel(p) }))} />
        <button type="submit" disabled={!valido || enviando} className={estiloBotao.principal}>
          {enviando ? 'Adicionando...' : 'Adicionar à equipe'}
        </button>
      </form>
    </Secao>
  );
}

type ListaEstado = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'ok'; membros: MembroOrganizacao[] };

function Equipe({ org }: { org: DadosOrganizacao }) {
  const servicos = useServicosEmpresa();
  const { conta } = useConta();
  const [lista, setLista] = useState<ListaEstado>({ estado: 'carregando' });
  const [mensagem, setMensagem] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setLista({ estado: 'ok', membros: await servicos.listarMembros(org.id) });
    } catch (e) {
      setLista({ estado: 'erro', mensagem: mensagemDeErro(e, 'Não foi possível carregar a equipe agora.') });
    }
  }, [servicos, org.id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const aoAdicionar = async (email: string, papel: string) => {
    setMensagem(null);
    try {
      await servicos.adicionarMembro(org.id, email, papel);
      setMensagem({ tom: 'ok', texto: `${email} agora faz parte da equipe como ${nomePapel(papel).toLowerCase()}.` });
      await carregar();
      return true;
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e, 'Não foi possível adicionar agora.') });
      return false;
    }
  };

  const aoAgir = async (membro: MembroOrganizacao, acao: AcaoMembro, papel?: string) => {
    setMensagem(null);
    setOcupado(true);
    try {
      await servicos.alterarMembro(org.id, membro.uid, acao, papel);
      const nome = membro.nome || membro.email || 'A pessoa';
      const textos: Record<AcaoMembro, string> = {
        alterar_papel: `${nome} agora é ${nomePapel(papel || '').toLowerCase()}.`,
        suspender: `O acesso de ${nome} foi suspenso.`,
        reativar: `O acesso de ${nome} foi reativado.`,
        remover: `${nome} saiu da equipe.`,
      };
      setMensagem({ tom: 'ok', texto: textos[acao] });
      await carregar();
    } catch (e) {
      setMensagem({ tom: 'erro', texto: mensagemDeErro(e, 'Não foi possível concluir agora.') });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      {mensagem && <Aviso tom={mensagem.tom}>{mensagem.texto}</Aviso>}
      <AdicionarMembro org={org} aoAdicionar={aoAdicionar} />
      <Secao titulo="Pessoas na equipe">
        {lista.estado === 'carregando' && <p role="status" className="text-sm text-slate-700">Carregando equipe...</p>}
        {lista.estado === 'erro' && (
          <div className="flex flex-col gap-3">
            <Aviso tom="erro">{lista.mensagem}</Aviso>
            <button type="button" onClick={() => void carregar()} className={estiloBotao.secundario}>Tentar de novo</button>
          </div>
        )}
        {lista.estado === 'ok' && (
          <ul>
            {lista.membros.map(m => (
              <LinhaMembro key={m.uid} membro={m} org={org} uid={conta.uid} ocupado={ocupado} aoAgir={(...args) => void aoAgir(...args)} />
            ))}
          </ul>
        )}
      </Secao>
    </>
  );
}

export default function EquipeEmpresa() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const voltar = { para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) };

  if (!temPermissaoOrganizacao(org.meuPapel, 'membros.ver')) {
    return (
      <Pagina titulo="Minha equipe" voltar={voltar}>
        <p className="text-sm text-slate-700">Seu papel nesta empresa não permite ver a equipe. Fale com um dono ou gestor.</p>
      </Pagina>
    );
  }

  return (
    <Pagina titulo="Minha equipe" subtitulo="Dono gerencia todos. Gestor gerencia operadores e financeiro." voltar={voltar}>
      <Equipe org={org} />
    </Pagina>
  );
}
