// =========================================================
// NOME DO ARQUIVO: src/hooks/useEmpresaDaPublicacao.ts
// Etapa 1.5: qual empresa publica o frete no /cliente.
// - Uma empresa: escolhida sozinha.
// - Várias: a pessoa escolhe ("Publicar como").
// - Link /cliente?org=<id> (painel da empresa e /inicio): já vem escolhida.
// - Nenhuma, ou cadastro único indisponível: fluxo antigo, dados digitados.
// =========================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { empresaInicial, type EmpresaDaPublicacao } from '../lib/publicacaoFrete';

export type EstadoEmpresas = 'carregando' | 'pronto';

export function lerEmpresaDoLink(search: string): string | null {
  const id = new URLSearchParams(search).get('org');
  return id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null;
}

export function useEmpresaDaPublicacao(
  uid: string | null,
  listar: (uid: string) => Promise<EmpresaDaPublicacao[]>,
  pedidaNoLink: string | null,
) {
  const [empresas, setEmpresas] = useState<EmpresaDaPublicacao[]>([]);
  const [estado, setEstado] = useState<EstadoEmpresas>('carregando');
  const [escolhidaId, setEscolhidaId] = useState<string | null>(null);
  // A leitura roda só quando muda a conta ou o link, mesmo que `listar` mude.
  const listarRef = useRef(listar);
  listarRef.current = listar;

  useEffect(() => {
    let ativo = true;
    if (!uid) {
      setEmpresas([]);
      setEscolhidaId(null);
      setEstado('pronto');
      return;
    }
    setEstado('carregando');
    listarRef.current(uid).then(
      lista => {
        if (!ativo) return;
        setEmpresas(lista);
        setEscolhidaId(empresaInicial(lista, pedidaNoLink));
        setEstado('pronto');
      },
      () => {
        if (!ativo) return;
        setEmpresas([]);
        setEscolhidaId(null);
        setEstado('pronto');
      },
    );
    return () => {
      ativo = false;
    };
  }, [uid, pedidaNoLink]);

  const escolher = useCallback((id: string | null) => {
    setEscolhidaId(id && empresas.some(e => e.id === id) ? id : null);
  }, [empresas]);

  const escolhida = useMemo(() => empresas.find(e => e.id === escolhidaId) || null, [empresas, escolhidaId]);

  return { estado, empresas, escolhida, escolher };
}
