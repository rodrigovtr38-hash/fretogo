// =========================================================
// NOME DO ARQUIVO: src/services/publicacaoFreteService.ts
// Etapa 1.5: empresas pelas quais a pessoa pode publicar frete (/cliente) e
// fretes de uma empresa (/empresa/:orgId/fretes).
// Só leituras permitidas pelas regras: usuarios/{uid} (o próprio),
// organizacoes/{id} e o próprio vínculo (membro ativo), e fretes com
// organizacaoId da empresa (membro ativo). A gravação do frete continua em
// criarFreteB2B, que confere tudo de novo.
// =========================================================

import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';

import { db } from '../firebase';
import { servicosEmpresaFirebase } from './empresaService';
import { empresasQuePublicam, lerFreteDaEmpresa, ordenarFretes, type EmpresaDaPublicacao, type FreteDaEmpresa } from '../lib/publicacaoFrete';

const LIMITE_EMPRESAS = 20;
export const LIMITE_FRETES_DA_LISTA = 100;

/**
 * Empresas em que a pessoa pode publicar. Se o cadastro único ainda não puder
 * ser lido (regras da etapa 1.1 não publicadas, sem internet), devolve lista
 * vazia: o formulário segue o fluxo antigo, com os dados digitados.
 */
export async function listarEmpresasParaPublicar(uid: string): Promise<EmpresaDaPublicacao[]> {
  try {
    const usuario = await getDoc(doc(db, 'usuarios', uid));
    const ids = usuario.exists() && Array.isArray(usuario.data().organizacoesIds)
      ? (usuario.data().organizacoesIds as unknown[]).filter((id): id is string => typeof id === 'string').slice(0, LIMITE_EMPRESAS)
      : [];
    const orgs = await Promise.all(ids.map(id => servicosEmpresaFirebase.lerOrganizacao(id).catch(() => null)));
    return empresasQuePublicam(orgs);
  } catch {
    return [];
  }
}

/** Fretes publicados em nome da empresa, mais recentes primeiro (sem índice composto). */
export async function listarFretesDaEmpresa(organizacaoId: string): Promise<FreteDaEmpresa[]> {
  const snap = await getDocs(query(
    collection(db, 'fretes'),
    where('organizacaoId', '==', organizacaoId),
    limit(LIMITE_FRETES_DA_LISTA),
  ));
  return ordenarFretes(snap.docs.map(d => lerFreteDaEmpresa(d.id, d.data())));
}
