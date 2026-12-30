// =========================================================
// NOME DO ARQUIVO: src/services/privacidadeService.ts
// Fase E4 (E4-2): implementação real da exclusão de conta. Lê o próprio
// pedido em solicitacoes_exclusao/{uid} (as regras deixam só a pessoa e a
// Torre); todo o resto passa pelas Cloud Functions do módulo conta.
// =========================================================

import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import type { Impedimento, PedidoNaTorre, ServicosPrivacidade } from '../context/privacidadeContexto';
import { preferenciasDe } from '../lib/avisos';
import type { ContatoEmergencia } from '../lib/perfilPessoal';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const paraData = (v: any): Date | null => (v && typeof v.toDate === 'function' ? v.toDate() : null);
const impedimentos = (v: unknown): Impedimento[] => (Array.isArray(v) ? v.filter(i => i && typeof i.mensagem === 'string') : []);

export const servicosPrivacidadeFirebase: ServicosPrivacidade = {
  async lerMeuPedido() {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'solicitacoes_exclusao', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      status: d.status,
      motivoDecisao: typeof d.motivoDecisao === 'string' ? d.motivoDecisao : null,
      impedimentos: impedimentos(d.impedimentos),
      criadoEm: paraData(d.criadoEm),
    };
  },
  async solicitar(confirmacao, motivo) {
    const r = await chamar<{ impedimentos: Impedimento[] }>('solicitarExclusaoConta', { confirmacao, motivo });
    return impedimentos(r?.impedimentos);
  },
  cancelar: async () => { await chamar('cancelarExclusaoConta', {}); },
  async listarPedidos() {
    const r = await chamar<{ pedidos: Array<Omit<PedidoNaTorre, 'criadoEm'> & { criadoEm: number | null }> }>('listarSolicitacoesExclusao', {});
    return (r?.pedidos || []).map(p => ({ ...p, criadoEm: p.criadoEm ? new Date(p.criadoEm) : null, impedimentos: impedimentos(p.impedimentos) }));
  },
  decidir: async (uid, decisao, motivo) => { await chamar('decidirExclusaoConta', { uid, decisao, motivo }); },
  async lerPreferenciasAvisos() {
    const uid = auth.currentUser?.uid;
    if (!uid) return preferenciasDe(null);
    const snap = await getDoc(doc(db, 'usuarios', uid));
    return preferenciasDe(snap.exists() ? snap.data().preferenciasNotificacao : null);
  },
  salvarPreferenciasAvisos: async (preferencias) => { await chamar('salvarPreferenciasNotificacao', { preferencias }); },
  async lerFoto(alvo) {
    const r = await chamar<{ foto: { contentType: string; conteudoBase64: string } | null }>('lerFotoPerfil', alvo ? { uid: alvo.uid, ...(alvo.vagaId ? { vagaId: alvo.vagaId } : {}) } : {});
    return r?.foto ? { dataUrl: `data:${r.foto.contentType};base64,${r.foto.conteudoBase64}` } : null;
  },
  salvarFoto: async (foto) => { await chamar('salvarFotoPerfil', { foto }); },
  removerFoto: async () => { await chamar('salvarFotoPerfil', { remover: true }); },
  async lerContatoEmergencia() {
    const r = await chamar<{ contato: ContatoEmergencia | null }>('lerContatoEmergencia', {});
    return r?.contato || null;
  },
  salvarContatoEmergencia: async (c) => {
    await chamar('salvarContatoEmergencia', { contato: { nome: c.nome.trim(), telefone: c.telefone, relacao: c.relacao, consentimento: true } });
  },
  removerContatoEmergencia: async () => { await chamar('salvarContatoEmergencia', { remover: true }); },
  async ativarAvisosNoAparelho() {
    const uid = auth.currentUser?.uid;
    if (!uid) return 'falhou';
    // Perfil 'cliente' do aparelho = todos os avisos que não são do transportador
    // (o servidor manda os de Serviços e da empresa para esse perfil).
    const { NotificationService } = await import('./notificationService');
    const token = await NotificationService.solicitarPermissao(uid, 'cliente');
    if (token) return 'ativado';
    return typeof Notification !== 'undefined' && Notification.permission === 'denied' ? 'negado' : 'falhou';
  },
};
