// =========================================================
// NOME DO ARQUIVO: src/services/empresaService.ts
// Etapa 1.3: operações da área da empresa no Firebase.
// - Leituras: organizacoes/{id} e o próprio vínculo (regras: membro ativo).
// - Gravações: SEMPRE pelas Cloud Functions do cadastro único
//   (functions/modulos/cadastro.js). O app nunca grava essas coleções.
// =========================================================

import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import { lerDadosOrganizacao, type MembroOrganizacao } from '../lib/empresa';
import type { ServicosEmpresa } from '../context/empresaContexto';
import { listarFretesDaEmpresa } from './publicacaoFreteService';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

export const servicosEmpresaFirebase: ServicosEmpresa = {
  async lerOrganizacao(organizacaoId) {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    try {
      const [orgSnap, membroSnap] = await Promise.all([
        getDoc(doc(db, 'organizacoes', organizacaoId)),
        getDoc(doc(db, 'organizacoes', organizacaoId, 'membros', uid)),
      ]);
      return lerDadosOrganizacao(organizacaoId, orgSnap.exists() ? orgSnap.data() : null, membroSnap.exists() ? membroSnap.data() : null);
    } catch (erro: any) {
      // Sem vínculo ativo as regras negam a leitura: tratado como "sem acesso".
      if (erro?.code === 'permission-denied') return null;
      throw erro;
    }
  },

  async criarOrganizacao(dados) {
    const r = await chamar<{ organizacaoId: string }>('criarOrganizacao', { organizacao: dados });
    return r.organizacaoId;
  },

  async atualizarOrganizacao(organizacaoId, dados) {
    await chamar('atualizarOrganizacao', { organizacaoId, dados });
  },

  async listarMembros(organizacaoId) {
    const r = await chamar<{ membros: MembroOrganizacao[] }>('listarMembrosOrganizacao', { organizacaoId });
    return Array.isArray(r?.membros) ? r.membros : [];
  },

  async adicionarMembro(organizacaoId, email, papel) {
    await chamar('adicionarMembroOrganizacao', { organizacaoId, email, papel });
  },

  async alterarMembro(organizacaoId, uid, acao, papel) {
    await chamar('alterarMembroOrganizacao', { organizacaoId, uid, acao, ...(papel ? { papel } : {}) });
  },

  listarFretes: organizacaoId => listarFretesDaEmpresa(organizacaoId),
};
