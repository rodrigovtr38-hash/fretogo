// =========================================================
// NOME DO ARQUIVO: src/context/ContaProvider.tsx
// Etapa 1.2: lê a conta única do Firebase e expõe pelo ContaContexto.
//
// Fontes (todas só leitura no app; quem grava é o servidor):
// - Firebase Auth: login e claims (Torre).
// - usuarios/{uid}: identidade e atividades (etapa 1.1).
// - motoristas_cadastros/{uid}: cadastro legado, fonte da aprovação.
// - organizacoes/{id} + organizacoes/{id}/membros/{uid}: empresas da pessoa.
//
// Se usuarios/{uid} não puder ser lido (regras ou funções da etapa 1.1 ainda
// não publicadas), a conta fica "indisponivel" e a área inicial mostra só os
// caminhos antigos. Os fluxos /cliente e /motorista não usam este provedor.
// =========================================================

import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db, provider } from '../firebase';
import { isAdminUsuario, lerClaims } from '../lib/autorizacao';
import {
  CONTA_ANONIMA,
  resumirMotorista,
  resumirOrganizacao,
  resumirUsuario,
  type MotoristaResumo,
  type OrganizacaoResumo,
  type ResumoConta,
  type UsuarioResumo,
} from '../lib/conta';
import { ContaContexto, type ContaContextoValor, type DadosRegistro } from './contaContexto';

interface Leituras {
  usuario: UsuarioResumo | null | undefined; // undefined = ainda lendo
  usuarioErro: boolean;
  motorista: MotoristaResumo | null | undefined;
  organizacoesIds: string[];
  organizacoes: OrganizacaoResumo[];
  isAdmin: boolean;
  /** UX-4b: claims já lidas e de qual lista de empresas veio `organizacoes` (null = ainda não leu). */
  claimsLidas: boolean;
  organizacoesDaChave: string | null;
}

const LEITURAS_INICIAIS: Leituras = {
  usuario: undefined,
  usuarioErro: false,
  motorista: undefined,
  organizacoesIds: [],
  organizacoes: [],
  isAdmin: false,
  claimsLidas: false,
  organizacoesDaChave: null,
};

export function ContaProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [leituras, setLeituras] = useState<Leituras>(LEITURAS_INICIAIS);
  const [versaoOrganizacoes, setVersaoOrganizacoes] = useState(0);

  useEffect(() => onAuthStateChanged(auth, novoUser => {
    setLeituras(LEITURAS_INICIAIS);
    setUser(novoUser);
  }), []);

  // usuarios/{uid}, motoristas_cadastros/{uid} e claims.
  useEffect(() => {
    if (!user) return undefined;
    let ativo = true;

    const pararUsuario = onSnapshot(
      doc(db, 'usuarios', user.uid),
      // includeMetadataChanges: avisa quando o servidor confirma o "não existe".
      { includeMetadataChanges: true },
      snap => {
        if (!ativo) return;
        // "Não existe" vindo só do cache local não basta: espera o servidor,
        // para não mostrar o formulário de cadastro a quem já tem conta.
        const soDoCache = snap.metadata.fromCache;
        const dados = snap.exists() ? snap.data() : null;
        if (!dados && soDoCache) return;
        const ids = Array.isArray(dados?.organizacoesIds) ? dados.organizacoesIds.filter((id: unknown) => typeof id === 'string') : [];
        setLeituras(atual => ({ ...atual, usuario: resumirUsuario(dados), usuarioErro: false, organizacoesIds: ids }));
      },
      erro => {
        console.warn('[Conta] usuarios indisponível:', erro?.code || erro);
        if (ativo) setLeituras(atual => ({ ...atual, usuario: null, usuarioErro: true }));
      },
    );

    const pararMotorista = onSnapshot(
      doc(db, 'motoristas_cadastros', user.uid),
      snap => {
        if (ativo) setLeituras(atual => ({ ...atual, motorista: resumirMotorista(snap.exists() ? snap.data() : null) }));
      },
      () => {
        if (ativo) setLeituras(atual => ({ ...atual, motorista: null }));
      },
    );

    void lerClaims(user).then(claims => {
      if (ativo) setLeituras(atual => ({ ...atual, isAdmin: isAdminUsuario(user, claims), claimsLidas: true }));
    }, () => {
      if (ativo) setLeituras(atual => ({ ...atual, claimsLidas: true }));
    });

    return () => {
      ativo = false;
      pararUsuario();
      pararMotorista();
    };
  }, [user]);

  // Empresas: relidas quando a lista de organizacoesIds muda.
  const chaveOrganizacoes = leituras.organizacoesIds.join('|');
  useEffect(() => {
    if (!user || leituras.organizacoesIds.length === 0) {
      setLeituras(atual => (atual.organizacoes.length || atual.organizacoesDaChave !== ''
        ? { ...atual, organizacoes: [], organizacoesDaChave: '' } : atual));
      return undefined;
    }
    let ativo = true;
    void Promise.all(leituras.organizacoesIds.map(async id => {
      try {
        const [orgSnap, membroSnap] = await Promise.all([
          getDoc(doc(db, 'organizacoes', id)),
          getDoc(doc(db, 'organizacoes', id, 'membros', user.uid)),
        ]);
        return resumirOrganizacao(id, orgSnap.exists() ? orgSnap.data() : null, membroSnap.exists() ? membroSnap.data() : null);
      } catch {
        // Sem vínculo ativo as regras negam a leitura: a empresa não aparece.
        return null;
      }
    })).then(lista => {
      if (ativo) setLeituras(atual => ({ ...atual, organizacoes: lista.filter((o): o is OrganizacaoResumo => o !== null), organizacoesDaChave: chaveOrganizacoes }));
    });
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, chaveOrganizacoes, versaoOrganizacoes]);

  const recarregarOrganizacoes = useCallback(() => setVersaoOrganizacoes(v => v + 1), []);

  const conta = useMemo<ResumoConta>(() => {
    if (user === undefined) return { ...CONTA_ANONIMA, estado: 'carregando' };
    if (user === null) return CONTA_ANONIMA;
    const base = {
      uid: user.uid,
      email: user.email,
      nomeExibicao: leituras.usuario?.nome || user.displayName || null,
      usuario: leituras.usuario ?? null,
      motorista: leituras.motorista ?? null,
      organizacoes: leituras.organizacoes,
      isAdmin: leituras.isAdmin,
      carregandoDetalhes: !leituras.claimsLidas || leituras.organizacoesDaChave !== leituras.organizacoesIds.join('|'),
    };
    if (leituras.usuarioErro) return { ...base, estado: 'indisponivel' };
    if (leituras.usuario === undefined || leituras.motorista === undefined) return { ...base, estado: 'carregando' };
    return { ...base, estado: leituras.usuario ? 'pronto' : 'sem_registro' };
  }, [user, leituras]);

  const entrar = useCallback(async () => {
    await signInWithPopup(auth, provider);
  }, []);

  const sair = useCallback(async () => {
    // Etapa 1.5: este aparelho deixa de receber as notificações da conta.
    // Import sob demanda: o Messaging só é carregado quando a pessoa sai.
    await import('../services/notificationService')
      .then(({ NotificationService }) => NotificationService.desvincularAparelho())
      .catch(() => undefined);
    await signOut(auth);
  }, []);

  const registrar = useCallback(async (dados: DadosRegistro) => {
    const registrarUsuario = httpsCallable(getFunctions(app), 'registrarUsuario');
    await registrarUsuario(dados);
    // O onSnapshot de usuarios/{uid} atualiza a conta sozinho.
  }, []);

  const valor = useMemo<ContaContextoValor>(
    () => ({ conta, entrar, sair, registrar, recarregarOrganizacoes }),
    [conta, entrar, sair, registrar, recarregarOrganizacoes],
  );

  return <ContaContexto.Provider value={valor}>{children}</ContaContexto.Provider>;
}

export default ContaProvider;
