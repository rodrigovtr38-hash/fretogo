// =========================================================
// NOME DO ARQUIVO: src/services/contratosService.ts
// Fase E4 (E4-1): implementação real de ServicosContratos. Leituras pelo
// Firestore (regras: a pessoa, a empresa da vaga e a Torre) e gravações só
// pelas Cloud Functions (functions/modulos/contratos.js).
// =========================================================

import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import type { DetalheContrato, ServicosContratos, TipoVagaContrato } from '../context/contratosContexto';
import { lerContratoDigital, lerItemContrato, lerPresencaDoDia, lerResumoContrato, vagaComTermos, type ItemContrato } from '../lib/contrato';
import { modoDemoAtivo } from '../lib/ambienteDemo';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

async function presencas(vagaId: string, uid: string) {
  const snap = await getDocs(query(collection(db, 'candidaturas', `${vagaId}_${uid}`, 'presencas'), limit(400)));
  return snap.docs.map(d => lerPresencaDoDia(d.id, d.data())).sort((a, b) => b.data.localeCompare(a.data));
}

export const servicosContratosFirebase: ServicosContratos = {
  async reputacaoDasEmpresas(organizacaoIds) {
    const ids = [...new Set(organizacaoIds.filter(Boolean))].slice(0, 30);
    if (ids.length === 0) return {};
    return (await chamar('resumoReputacao', { organizacoes: ids })).organizacoes || {};
  },
  async reputacaoDosCandidatos(vagaId, uids) {
    const ids = [...new Set(uids.filter(Boolean))].slice(0, 30);
    if (ids.length === 0) return {};
    return (await chamar('resumoReputacao', { vagaId, profissionais: ids })).profissionais || {};
  },
  async lerMeuContrato(vagaId) {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    const candSnap = await getDoc(doc(db, 'candidaturas', `${vagaId}_${uid}`));
    if (!candSnap.exists()) return null;
    const c = candSnap.data();
    const vagaSnap = await getDoc(doc(db, 'vagas', vagaId)).catch(() => null);
    const v = vagaSnap?.exists() ? vagaSnap.data() : (c.vaga || {});
    const tipo: TipoVagaContrato = c.tipo === 'motorista' || v.tipo === 'motorista' ? 'motorista' : 'ajudante';
    const horario = v.turno || v.horario || null;
    const [localSnap, lista] = await Promise.all([
      getDoc(doc(db, 'vagas', vagaId, 'privado', 'local')).catch(() => null),
      presencas(vagaId, uid).catch(() => []),
    ]);
    const contrato = lerResumoContrato(c);
    const vagaBase = {
      inicio: String(v.inicio || ''),
      fim: String(v.fim || ''),
      diasDaSemana: Array.isArray(v.diasDaSemana) ? v.diasDaSemana : [],
      horario: horario && typeof horario.inicio === 'string' ? { inicio: horario.inicio, fim: String(horario.fim || '') } : null,
      status: texto(v.status) || undefined,
    };
    const detalhe: DetalheContrato = {
      vagaId,
      tipo,
      status: String(c.status || ''),
      titulo: texto(v.titulo) || texto(c.vaga?.titulo) || 'Serviço',
      organizacaoNome: texto(v.organizacaoNome) || texto(c.vaga?.organizacaoNome) || 'Empresa',
      cidade: texto(v.cidade) || '',
      uf: texto(v.uf) || '',
      // CONT-1: dias e horário do contrato em vigor (aditivo muda o contrato, não a vaga).
      vaga: vagaComTermos(vagaBase, contrato.digital?.termos || null),
      local: localSnap?.exists() ? { endereco: texto(localSnap.data().endereco) || '', contato: texto(localSnap.data().contato) } : null,
      contrato,
      presencas: lista,
    };
    return detalhe;
  },

  registrarPresenca: (vagaId, tipo, evidencias) => chamar('registrarPresenca', { vagaId, tipo, ...evidencias }),
  gerarPinPresenca: (vagaId, uid) => chamar('gerarPinPresenca', { vagaId, uid }),
  lerPontoChegada: async vagaId => {
    const snap = await getDoc(doc(db, 'vagas', vagaId, 'privado', 'local'));
    const d: any = snap.exists() ? snap.data() : {};
    const p = d.ponto;
    const ponto = p && typeof p.lat === 'number' && typeof p.lng === 'number'
      ? { lat: p.lat, lng: p.lng, origem: p.origem === 'aparelho' ? 'aparelho' as const : 'endereco' as const, definidoEmMs: typeof p.definidoEmMs === 'number' ? p.definidoEmMs : null }
      : null;
    return { ponto, endereco: texto(d.endereco) };
  },
  definirPontoChegada: async (vagaId, ponto) => { await chamar('definirPontoChegada', { vagaId, ponto }); },
  localizarEndereco: async endereco => {
    // Com código: a tela mostra o próprio texto (mensagemDeErro).
    if (modoDemoAtivo()) throw Object.assign(new Error('No modo demo não há busca de endereço (sem chave do Maps). Use "Estou no local agora".'), { code: 'failed-precondition' });
    const { mapsLoader } = await import('./mapsLoader');
    const google = await mapsLoader.load();
    const { results } = await new google.maps.Geocoder().geocode({ address: `${endereco}, Brasil`, region: 'br' });
    const local = results?.[0]?.geometry?.location;
    if (!local) throw Object.assign(new Error('Endereço não encontrado. Confira o número e a rua, ou marque estando no local.'), { code: 'not-found' });
    return { lat: local.lat(), lng: local.lng() };
  },
  deslocamento: async (vagaId, acao, posicao) => {
    const r: any = await chamar('deslocamentoPresenca', { vagaId, acao, ...(posicao ? { posicao } : {}) });
    return { ignorado: Boolean(r && r.ignorado) };
  },
  listarPresencas: (vagaId, uid) => presencas(vagaId, uid),

  async lerFotoPresenca(vagaId, uid, data, tipo) {
    const r = await chamar<{ contentType: string; conteudoBase64: string }>('lerFotoPresenca', { vagaId, uid, data, tipo });
    return `data:${r.contentType};base64,${r.conteudoBase64}`;
  },

  concluir: async (vagaId, uid, excecao) => { await chamar('concluirContratacao', { vagaId, uid, ...(excecao ? { excecao } : {}) }); },

  async lerContratoDigital(vagaId, uid, versao) {
    const r = await chamar('lerContratoDigital', { vagaId, ...(uid ? { uid } : {}), ...(versao ? { versao } : {}) });
    const resumo = r.contrato ? lerContratoDigital(r.contrato) : null;
    return {
      contrato: resumo ? { ...resumo, termoAceite: String(r.contrato.termoAceite || '') } : null,
      versoes: (r.versoes || []).map((v: any) => ({
        versao: v.versao, hash: v.hash, situacao: v.situacao, assinaturas: v.assinaturas,
        aditivo: v.dados?.aditivo ? { diferencas: v.dados.aditivo.diferencas || [], justificativa: v.dados.aditivo.justificativa || '' } : null,
      })),
      pdf: r.pdf || null,
    };
  },
  async assinarContratoDigital({ vagaId, uid, versao, hash, decisao }) {
    const r = await chamar('assinarContratoDigital', { vagaId, versao, hash, decisao, ...(uid ? { uid } : {}), ...(decisao === 'assinar' ? { aceite: true } : {}) });
    return String(r.evento || '');
  },
  gerarContratoDigital: async (vagaId, uid) => { await chamar('gerarContratoDigital', { vagaId, uid }); },
  async proporAditivo(vagaId, uid, proposta) {
    return (await chamar('proporAditivoContrato', { vagaId, uid, ...proposta })).diferencas || [];
  },
  // CONT-4: documento fiscal. O arquivo vai em base64; o servidor confere tipo e tamanho.
  async enviarDocumentoFiscal({ vagaId, tipo, numero, arquivo }) {
    const conteudo = new Uint8Array(await arquivo.arrayBuffer());
    let binario = '';
    for (let i = 0; i < conteudo.length; i += 0x8000) binario += String.fromCharCode(...conteudo.subarray(i, i + 0x8000));
    await chamar('enviarDocumentoFiscal', { vagaId, tipo, ...(numero ? { numero } : {}), arquivo: btoa(binario) });
  },
  async lerDocumentoFiscal(vagaId, uid, conteudo = false) {
    const r = await chamar('lerDocumentoFiscal', { vagaId, ...(uid ? { uid } : {}), conteudo });
    return { situacao: r.situacao, versoes: r.versoes || [], pdf: r.pdf || null };
  },
  conferirDocumentoFiscal: async p => { await chamar('conferirDocumentoFiscal', { ...p }); },
  async lerExtrato(vagaId, uid) {
    const r = await chamar('lerExtratoContrato', { vagaId, ...(uid ? { uid } : {}) });
    return { papel: r.papel, origemDiaria: r.origemDiaria, status: r.status, extrato: r.extrato };
  },
  avaliar: async (vagaId, avaliacao, uid) => { await chamar('avaliarContratacao', { vagaId, ...avaliacao, ...(uid ? { uid } : {}) }); },

  // Sem filtro de status na consulta (evita índice composto); o filtro é feito aqui.
  async listarMeusContratos() {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    const snap = await getDocs(query(collection(db, 'candidaturas'), where('profissionalUid', '==', uid), limit(300)));
    return snap.docs.map(d => lerItemContrato(d.data())).filter((i): i is ItemContrato => i !== null);
  },

  async listarContratosDaEmpresa(organizacaoId) {
    const snap = await getDocs(query(collection(db, 'candidaturas'), where('organizacaoId', '==', organizacaoId), limit(500)));
    return snap.docs.map(d => lerItemContrato(d.data())).filter((i): i is ItemContrato => i !== null);
  },
};
