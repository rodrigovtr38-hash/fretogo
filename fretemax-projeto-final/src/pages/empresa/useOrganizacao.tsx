// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/useOrganizacao.tsx
// Etapa 1.3: lê a empresa da rota (/empresa/:orgId) e o vínculo da pessoa.
// Sem vínculo ativo, a tela mostra "sem acesso" sem revelar se a empresa existe.
// =========================================================

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import { useServicosEmpresa } from '../../context/empresaContexto';
import type { DadosOrganizacao } from '../../lib/empresa';
import { TelaCarregando } from '../../components/RotaProtegida';
import { Aviso, Pagina, estiloBotao } from './ui';

export type LeituraOrganizacao =
  | { estado: 'carregando' }
  | { estado: 'sem_acesso' }
  | { estado: 'erro' }
  | { estado: 'ok'; org: DadosOrganizacao };

export function useOrganizacao() {
  const { orgId = '' } = useParams();
  const servicos = useServicosEmpresa();
  const [leitura, setLeitura] = useState<LeituraOrganizacao>({ estado: 'carregando' });
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let ativo = true;
    setLeitura(atual => (atual.estado === 'ok' && atual.org.id === orgId ? atual : { estado: 'carregando' }));
    servicos.lerOrganizacao(orgId).then(
      org => {
        if (!ativo) return;
        setLeitura(org && org.meuStatus === 'ativo' ? { estado: 'ok', org } : { estado: 'sem_acesso' });
      },
      () => {
        if (ativo) setLeitura({ estado: 'erro' });
      },
    );
    return () => {
      ativo = false;
    };
  }, [orgId, servicos, versao]);

  const recarregar = useCallback(() => setVersao(v => v + 1), []);
  return { orgId, leitura, recarregar };
}

/** Telas comuns de carregando, sem acesso e erro. Devolve null quando está ok. */
export function EstadoDaLeitura({ leitura, aoTentarDeNovo }: { leitura: LeituraOrganizacao; aoTentarDeNovo: () => void }) {
  if (leitura.estado === 'carregando') return <TelaCarregando texto="Carregando empresa..." />;
  if (leitura.estado === 'sem_acesso') {
    return (
      <Pagina titulo="Empresa não encontrada" voltar={{ para: '/empresa', rotulo: 'Minha empresa' }}>
        <p className="text-sm text-slate-300">Você não tem acesso a esta empresa. Se deveria ter, peça a um dono ou gestor para adicionar você à equipe.</p>
      </Pagina>
    );
  }
  if (leitura.estado === 'erro') {
    return (
      <Pagina titulo="Não foi possível abrir a empresa" voltar={{ para: '/empresa', rotulo: 'Minha empresa' }}>
        <Aviso tom="erro">Verifique sua conexão e tente de novo.</Aviso>
        <button type="button" onClick={aoTentarDeNovo} className={estiloBotao.secundario}>Tentar de novo</button>
      </Pagina>
    );
  }
  return null;
}
