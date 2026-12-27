// =========================================================
// NOME DO ARQUIVO: src/hooks/useReputacao.ts
// FEED-2: nota média das empresas (feeds) e dos candidatos (empresa).
// A nota é complemento: se a função falhar, a tela segue sem ela.
// =========================================================

import { useEffect, useState } from 'react';

import { useServicosContratos, type ResumoReputacao } from '../context/contratosContexto';

type Mapa = Record<string, ResumoReputacao | null>;

export function useReputacaoDasEmpresas(organizacaoIds: string[]): Mapa {
  const servicos = useServicosContratos();
  const [mapa, setMapa] = useState<Mapa>({});
  const chave = [...new Set(organizacaoIds.filter(Boolean))].sort().join(',');
  useEffect(() => {
    if (!chave) return;
    let vivo = true;
    servicos.reputacaoDasEmpresas(chave.split(',')).then(r => { if (vivo) setMapa(r || {}); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [servicos, chave]);
  return mapa;
}

export function useReputacaoDosCandidatos(vagaId: string, uids: string[] | null): Mapa {
  const servicos = useServicosContratos();
  const [mapa, setMapa] = useState<Mapa>({});
  const chave = uids ? [...new Set(uids.filter(Boolean))].sort().join(',') : '';
  useEffect(() => {
    if (!chave) return;
    let vivo = true;
    servicos.reputacaoDosCandidatos(vagaId, chave.split(',')).then(r => { if (vivo) setMapa(r || {}); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [servicos, vagaId, chave]);
  return mapa;
}
