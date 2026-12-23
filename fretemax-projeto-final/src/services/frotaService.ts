// =========================================================
// NOME DO ARQUIVO: src/services/frotaService.ts
// Fase E3 (T4): frota da empresa no Firebase.
// - Leituras: organizacoes/{id}/veiculos e /motoristas (regras: membro ativo;
//   o próprio motorista lê o seu vínculo) e usuarios/{uid}.frotasIds.
// - Gravações: SEMPRE pelas Cloud Functions de functions/modulos/frota.js.
// - Fase E3 (T6): fretes para a frota por functions/modulos/fretes-frota.js.
// =========================================================

import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import type { ServicosFrota } from '../context/frotaContexto';
import type { FreteParaFrota, MinhaFrota, MotoristaDaFrota, StatusVinculo, VeiculoFrota } from '../lib/frota';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function lerVeiculo(id: string, d: Record<string, any>): VeiculoFrota {
  return {
    id,
    categoria: d.categoria,
    composicao: d.composicao,
    eixos: Number(d.eixos) || 0,
    carroceria: d.carroceria,
    pbtKg: numero(d.pbtKg),
    pbtAcopladoKg: numero(d.pbtAcopladoKg),
    capacidadeKg: Number(d.capacidadeKg) || 0,
    volumeM3: numero(d.volumeM3),
    placas: Array.isArray(d.placas) ? d.placas.filter((p: unknown) => typeof p === 'string') : [],
    identificacao: texto(d.identificacao),
    modelo: texto(d.modelo),
    rntrc: texto(d.rntrc),
    status: d.status === 'aprovado' || d.status === 'recusado' ? d.status : 'pendente',
    ativo: d.ativo !== false,
    cnhExigida: d.cnhExigida,
    motivoRecusa: d.status === 'recusado' ? texto(d.verificacao?.motivo) : null,
  };
}

const STATUS: StatusVinculo[] = ['convidado', 'ativo', 'suspenso', 'recusado', 'removido'];
const lerStatus = (v: unknown): StatusVinculo => (STATUS.includes(v as StatusVinculo) ? v as StatusVinculo : 'removido');

function lerMotorista(uid: string, d: Record<string, any>): MotoristaDaFrota {
  return {
    uid,
    nome: texto(d.nome),
    email: texto(d.email),
    status: lerStatus(d.status),
    cnh: d.cnh && texto(d.cnh.categoria) ? { categoria: d.cnh.categoria, validade: String(d.cnh.validade || ''), conferida: d.cnh.conferida === true } : null,
  };
}

export const servicosFrotaFirebase: ServicosFrota = {
  async listarVeiculos(organizacaoId) {
    const snap = await getDocs(query(collection(db, 'organizacoes', organizacaoId, 'veiculos'), limit(300)));
    return snap.docs.map(d => lerVeiculo(d.id, d.data()))
      .sort((a, b) => Number(b.ativo) - Number(a.ativo) || (a.identificacao || a.placas[0] || '').localeCompare(b.identificacao || b.placas[0] || '', 'pt-BR'));
  },

  async salvarVeiculo(organizacaoId, veiculoId, veiculo, documentos) {
    return chamar('salvarVeiculoFrota', { organizacaoId, veiculoId, veiculo, documentos });
  },

  async alterarVeiculo(organizacaoId, veiculoId, acao) {
    await chamar('alterarVeiculoFrota', { organizacaoId, veiculoId, acao });
  },

  async listarMotoristas(organizacaoId) {
    const snap = await getDocs(query(collection(db, 'organizacoes', organizacaoId, 'motoristas'), limit(300)));
    return snap.docs.map(d => lerMotorista(d.id, d.data()))
      .sort((a, b) => (a.nome || a.email || '').localeCompare(b.nome || b.email || '', 'pt-BR'));
  },

  async vincularMotorista(organizacaoId, email) {
    await chamar('vincularMotoristaFrota', { organizacaoId, email });
  },

  async alterarVinculo(organizacaoId, uid, acao) {
    await chamar('alterarVinculoMotoristaFrota', { organizacaoId, uid, acao });
  },

  async minhasFrotas() {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    const usuario = (await getDoc(doc(db, 'usuarios', uid))).data() || {};
    const ids: string[] = Array.isArray(usuario.frotasIds) ? usuario.frotasIds.filter((id: unknown) => typeof id === 'string') : [];
    const vinculos = await Promise.all(ids.slice(0, 30).map(async organizacaoId => {
      const snap = await getDoc(doc(db, 'organizacoes', organizacaoId, 'motoristas', uid));
      if (!snap.exists()) return null;
      const d = snap.data();
      const frota: MinhaFrota = {
        organizacaoId,
        organizacaoNome: texto(d.organizacaoNome) || 'Empresa',
        status: lerStatus(d.status),
        cnh: d.cnh && texto(d.cnh.categoria) ? { categoria: d.cnh.categoria, validade: String(d.cnh.validade || '') } : null,
      };
      return frota;
    }));
    return vinculos.filter((v): v is MinhaFrota => v !== null && (v.status === 'convidado' || v.status === 'ativo' || v.status === 'suspenso'));
  },

  async responderVinculo(organizacaoId, resposta, cnh) {
    await chamar('responderVinculoFrota', { organizacaoId, resposta, cnh: cnh || null });
  },
  // Fase E3 (T6): a empresa não lê o feed de fretes pelas regras; o servidor
  // filtra e devolve só o resumo (sem contato, documento ou PIN do cliente).
  async listarFretesParaFrota(organizacaoId) {
    const r = await chamar<{ fretes: FreteParaFrota[]; veiculosAprovados: number }>('listarFretesParaFrota', { organizacaoId });
    return { fretes: Array.isArray(r?.fretes) ? r.fretes : [], veiculosAprovados: Number(r?.veiculosAprovados) || 0 };
  },
  async atenderFreteComFrota(organizacaoId, freteId, veiculoId, motoristaUid) {
    await chamar('atenderFreteComFrota', { organizacaoId, freteId, veiculoId, motoristaUid });
  },
};
