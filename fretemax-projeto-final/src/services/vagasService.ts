// =========================================================
// NOME DO ARQUIVO: src/services/vagasService.ts
// Fase E3 (T5): motorista sem veículo e vagas de motorista no Firebase.
// - Leituras (regras do Firestore): o próprio perfil em motoristas_sem_veiculo,
//   vagas abertas da atividade (feed), vagas e candidaturas da empresa, as
//   próprias candidaturas e o local da vaga (só empresa e selecionado).
// - Gravações: SEMPRE pelas Cloud Functions de functions/modulos/vagas.js.
// =========================================================

import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import { lerResumoContrato } from '../lib/contrato';
import type { ServicosVagas } from '../context/vagasContexto';
import type { CandidaturaMotorista, PerfilMotoristaSemVeiculo, StatusCandidatura, StatusVaga, VagaMotorista } from '../lib/vagasMotorista';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const numero = (v: unknown, padrao = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : padrao);
const lista = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);

function lerVaga(id: string, d: Record<string, any>): VagaMotorista {
  return {
    id,
    organizacaoId: String(d.organizacaoId || ''),
    organizacaoNome: texto(d.organizacaoNome) || 'Empresa',
    titulo: texto(d.titulo) || 'Vaga de motorista',
    descricao: texto(d.descricao),
    cidade: texto(d.cidade) || '',
    uf: texto(d.uf) || '',
    inicio: String(d.inicio || ''),
    fim: String(d.fim || ''),
    dias: numero(d.dias, 1),
    horario: { inicio: String(d.horario?.inicio || ''), fim: String(d.horario?.fim || '') },
    quantidade: numero(d.quantidade, 1),
    selecionados: numero(d.selecionados),
    candidatos: numero(d.candidatos),
    experienciaMinimaAnos: numero(d.experienciaMinimaAnos),
    exigeEar: d.exigeEar !== false,
    requisitos: texto(d.requisitos),
    veiculo: {
      veiculoId: texto(d.veiculo?.veiculoId),
      categoria: d.veiculo?.categoria,
      composicao: d.veiculo?.composicao,
      carroceria: texto(d.veiculo?.carroceria),
      pbtKg: typeof d.veiculo?.pbtKg === 'number' ? d.veiculo.pbtKg : null,
    },
    cnhExigida: d.cnhExigida,
    exigeToxicologico: d.exigeToxicologico === true,
    status: (d.status || 'aberta') as StatusVaga,
  };
}

function lerCandidatura(id: string, d: Record<string, any>): CandidaturaMotorista {
  const p = d.perfil || {};
  const v = d.vaga || {};
  return {
    id,
    vagaId: String(d.vagaId || ''),
    organizacaoId: String(d.organizacaoId || ''),
    profissionalUid: String(d.profissionalUid || ''),
    status: (d.status || 'enviada') as StatusCandidatura,
    perfil: {
      nome: texto(p.nome),
      cnhCategoria: String(p.cnhCategoria || ''),
      cnhValidade: String(p.cnhValidade || ''),
      ear: p.ear === true,
      experienciaAnos: numero(p.experienciaAnos),
      categoriasExperiencia: lista(p.categoriasExperiencia),
      cidade: texto(p.cidade),
      uf: texto(p.uf),
      apresentacao: texto(p.apresentacao),
    },
    vaga: {
      titulo: texto(v.titulo) || 'Vaga de motorista',
      organizacaoNome: texto(v.organizacaoNome) || 'Empresa',
      cidade: texto(v.cidade) || '',
      uf: texto(v.uf) || '',
      inicio: String(v.inicio || ''),
      fim: String(v.fim || ''),
      horario: { inicio: String(v.horario?.inicio || ''), fim: String(v.horario?.fim || '') },
      cnhExigida: String(v.cnhExigida || ''),
    },
    contrato: lerResumoContrato(d),
  };
}

const porInicio = (a: VagaMotorista, b: VagaMotorista) => a.inicio.localeCompare(b.inicio);

export const servicosVagasFirebase: ServicosVagas = {
  async meuPerfilMotorista() {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'motoristas_sem_veiculo', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const perfil: PerfilMotoristaSemVeiculo = {
      cnh: { categoria: String(d.cnh?.categoria || ''), validade: String(d.cnh?.validade || ''), ear: d.cnh?.ear === true, conferida: d.cnh?.conferida === true },
      experienciaAnos: numero(d.experienciaAnos),
      categoriasExperiencia: lista(d.categoriasExperiencia),
      regiao: { cidade: texto(d.regiao?.cidade) || '', uf: texto(d.regiao?.uf) || '' },
      raioKm: numero(d.raioKm, 100),
      dias: lista(d.dias),
      apresentacao: texto(d.apresentacao),
      verificacao: { status: d.verificacao?.status || 'pendente', motivo: texto(d.verificacao?.motivo) },
    };
    return perfil;
  },

  salvarPerfilMotorista: (perfil, documentos) => chamar('salvarPerfilMotoristaSemVeiculo', { perfil, documentos }),

  async feedVagasMotorista() {
    // As regras exigem os dois filtros (status e atividade da pessoa).
    const snap = await getDocs(query(collection(db, 'vagas'), where('status', '==', 'aberta'), where('atividadeExigida', '==', 'motoristaSemVeiculo'), limit(200)));
    return snap.docs.map(d => lerVaga(d.id, d.data())).sort(porInicio);
  },

  async minhasCandidaturas() {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    const snap = await getDocs(query(collection(db, 'candidaturas'), where('profissionalUid', '==', uid), limit(200)));
    return snap.docs.filter(d => d.data().tipo === 'motorista').map(d => lerCandidatura(d.id, d.data()));
  },

  async lerLocalDaVaga(vagaId) {
    const snap = await getDoc(doc(db, 'vagas', vagaId, 'privado', 'local'));
    if (!snap.exists()) return null;
    return { endereco: texto(snap.data().endereco) || '', contato: texto(snap.data().contato) };
  },

  candidatar: async vagaId => { await chamar('candidatarVagaMotorista', { vagaId }); },
  responderCandidatura: async (vagaId, resposta) => { await chamar('responderCandidaturaMotorista', { vagaId, resposta }); },

  async listarVagasDaEmpresa(organizacaoId) {
    const snap = await getDocs(query(collection(db, 'vagas'), where('organizacaoId', '==', organizacaoId), where('tipo', '==', 'motorista'), limit(200)));
    return snap.docs.map(d => lerVaga(d.id, d.data())).sort((a, b) => b.inicio.localeCompare(a.inicio));
  },

  publicarVaga: (organizacaoId, vaga) => chamar('publicarVagaMotorista', { organizacaoId, vaga }),
  cancelarVaga: async vagaId => { await chamar('cancelarVagaMotorista', { vagaId }); },

  async listarCandidaturasDaVaga(organizacaoId, vagaId) {
    const snap = await getDocs(query(collection(db, 'candidaturas'), where('organizacaoId', '==', organizacaoId), where('vagaId', '==', vagaId), limit(300)));
    return snap.docs.map(d => lerCandidatura(d.id, d.data()));
  },

  decidirCandidatura: async (vagaId, uid, decisao) => { await chamar('decidirCandidaturaMotorista', { vagaId, uid, decisao }); },
};
