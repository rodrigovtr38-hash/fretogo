// =========================================================
// NOME DO ARQUIVO: src/services/ajudantesService.ts
// Fase E3 (T9): vagas de ajudante no Firebase.
// - Leituras pelas regras do Firestore: o próprio perfil de prestador, o feed
//   (status 'aberta' e atividadeExigida 'prestador', os dois filtros que as
//   regras exigem), vagas e candidaturas da empresa, as próprias candidaturas
//   e o local da vaga (só empresa e selecionado).
// - Gravações: SEMPRE pelas Cloud Functions de functions/modulos/vagas-ajudante.js.
// =========================================================

import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import { lerResumoContrato } from '../lib/contrato';
import type { ServicosAjudantes } from '../context/ajudantesContexto';
import { lerPerfilPrestador } from '../lib/prestador';
import type { CandidaturaAjudante, PerfilAjudante, VagaAjudante } from '../lib/vagasAjudante';
import { ESFORCOS, SEGMENTOS } from '../lib/vagasAjudante';
import type { StatusCandidatura, StatusVaga } from '../lib/vagasMotorista';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const numero = (v: unknown, padrao = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : padrao);
const lista = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);

export function lerVagaAjudante(id: string, d: Record<string, any>): VagaAjudante {
  const r = d.remuneracao || {};
  const local = d.localAproximado;
  return {
    id,
    organizacaoId: String(d.organizacaoId || ''),
    organizacaoNome: texto(d.organizacaoNome) || 'Empresa',
    titulo: texto(d.titulo) || 'Serviço de ajudante',
    descricao: texto(d.descricao) || '',
    funcoes: lista(d.funcoes),
    quantidade: numero(d.quantidade, 1),
    selecionados: numero(d.selecionados),
    candidatos: numero(d.candidatos),
    cidade: texto(d.cidade) || '',
    uf: texto(d.uf) || '',
    localAproximado: local && Number.isFinite(local.lat) && Number.isFinite(local.lng) ? { lat: local.lat, lng: local.lng } : null,
    inicio: String(d.inicio || ''),
    fim: String(d.fim || ''),
    diasDaSemana: lista(d.diasDaSemana),
    dias: numero(d.dias, 1),
    turno: { inicio: String(d.turno?.inicio || ''), fim: String(d.turno?.fim || '') },
    alimentacao: d.alimentacao,
    transporte: d.transporte,
    epis: lista(d.epis),
    episFornecidos: d.episFornecidos === true,
    requisitos: texto(d.requisitos),
    segmento: (SEGMENTOS as readonly string[]).includes(d.segmento) ? d.segmento : null,
    esforco: (ESFORCOS as readonly string[]).includes(d.esforco) ? d.esforco : null,
    remuneracao: {
      forma: 'diaria',
      valorDiaria: numero(r.valorDiaria),
      porProfissional: numero(r.porProfissional),
      totalEstimado: numero(r.totalEstimado),
      cobranca: 'nenhuma',
    },
    status: (d.status || 'aberta') as StatusVaga,
  };
}

export function lerCandidaturaAjudante(id: string, d: Record<string, any>): CandidaturaAjudante {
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
      funcoes: lista(p.funcoes),
      cidade: texto(p.cidade),
      uf: texto(p.uf),
      distanciaKm: typeof p.distanciaKm === 'number' ? p.distanciaKm : null,
      transporte: texto(p.transporte),
      alimentacao: texto(p.alimentacao),
      porEmpresa: p.porEmpresa === true,
    },
    vaga: {
      titulo: texto(v.titulo) || 'Serviço de ajudante',
      organizacaoNome: texto(v.organizacaoNome) || 'Empresa',
      cidade: texto(v.cidade) || '',
      uf: texto(v.uf) || '',
      inicio: String(v.inicio || ''),
      fim: String(v.fim || ''),
      turno: { inicio: String(v.turno?.inicio || ''), fim: String(v.turno?.fim || '') },
      diasDaSemana: lista(v.diasDaSemana),
      valorDiaria: typeof v.valorDiaria === 'number' ? v.valorDiaria : null,
    },
    contrato: lerResumoContrato(d),
  };
}

export const servicosAjudantesFirebase: ServicosAjudantes = {
  async meuPerfilAjudante() {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    const snap = await getDoc(doc(db, 'prestadores', uid));
    if (!snap.exists()) return null;
    const { perfil, situacao } = lerPerfilPrestador(snap.data());
    const resultado: PerfilAjudante = {
      funcoes: perfil.funcoes,
      regiao: perfil.regiao,
      raioKm: perfil.raioKm,
      disponibilidade: perfil.disponibilidade,
      verificacao: { status: situacao.status === 'sem_perfil' ? 'pendente' : situacao.status },
      preferencias: { turno: perfil.preferencias.turno, duracao: perfil.preferencias.duracao },
    };
    return resultado;
  },

  async feedVagasAjudante() {
    const snap = await getDocs(query(collection(db, 'vagas'), where('status', '==', 'aberta'), where('atividadeExigida', '==', 'prestador'), limit(200)));
    return snap.docs
      .filter(d => d.data().tipo === 'ajudante')
      .map(d => lerVagaAjudante(d.id, d.data()))
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  },

  async minhasCandidaturasAjudante() {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    const snap = await getDocs(query(collection(db, 'candidaturas'), where('profissionalUid', '==', uid), limit(200)));
    return snap.docs.filter(d => d.data().tipo === 'ajudante').map(d => lerCandidaturaAjudante(d.id, d.data()));
  },

  async lerLocalDaVagaAjudante(vagaId) {
    const snap = await getDoc(doc(db, 'vagas', vagaId, 'privado', 'local'));
    if (!snap.exists()) return null;
    return { endereco: texto(snap.data().endereco) || '', contato: texto(snap.data().contato) };
  },

  candidatar: async vagaId => { await chamar('candidatarVagaAjudante', { vagaId }); },
  responderCandidatura: async (vagaId, resposta) => { await chamar('responderCandidaturaAjudante', { vagaId, resposta }); },

  async listarVagasAjudanteDaEmpresa(organizacaoId) {
    const snap = await getDocs(query(collection(db, 'vagas'), where('organizacaoId', '==', organizacaoId), where('tipo', '==', 'ajudante'), limit(200)));
    return snap.docs.map(d => lerVagaAjudante(d.id, d.data())).sort((a, b) => b.inicio.localeCompare(a.inicio));
  },

  publicarVaga: (organizacaoId, vaga) => chamar('publicarVagaAjudante', { organizacaoId, vaga }),
  cancelarVaga: async vagaId => { await chamar('cancelarVagaAjudante', { vagaId }); },

  async listarCandidaturasDaVaga(organizacaoId, vagaId) {
    const snap = await getDocs(query(collection(db, 'candidaturas'), where('organizacaoId', '==', organizacaoId), where('vagaId', '==', vagaId), limit(300)));
    return snap.docs.map(d => lerCandidaturaAjudante(d.id, d.data()));
  },

  decidirCandidatura: async (vagaId, uid, decisao) => { await chamar('decidirCandidaturaAjudante', { vagaId, uid, decisao }); },
};
