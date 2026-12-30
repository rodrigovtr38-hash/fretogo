// =========================================================
// NOME DO ARQUIVO: src/services/torreService.ts
// Etapa 1.4: fila de cadastros da Torre no Firebase.
// - Leituras: verificacoes, prestadores, organizacoes, usuarios e
//   motoristas_cadastros (as regras liberam essas leituras só para a Torre).
// - Decisões e documentos: SEMPRE pelas Cloud Functions (decidirCadastroMotorista,
//   decidirVerificacao, lerDocumentoVerificacao), que conferem o claim admin
//   e gravam a auditoria. Consultas sem índice composto (um filtro ou uma ordem).
// =========================================================

import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, db } from '../firebase';
import { formatarDocumento } from '../lib/empresa';
import { NOME_ALIMENTACAO, NOME_FUNCAO, NOME_LOCOMOCAO, NOME_TRANSPORTE } from '../lib/prestador';
import { capacidadesDaOrganizacao, selosDasCapacidades } from '../lib/capacidades';
import { NOME_CARROCERIA, NOME_CATEGORIA, NOME_COMPOSICAO } from '../lib/frota';
import type { DecisaoNoHistorico, ServicosTorre, VerificacaoNaFila } from '../context/torreContexto';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const paraData = (v: any): Date | null => (v && typeof v.toDate === 'function' ? v.toDate() : null);
const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

const nomes = new Map<string, string>();
async function nomeDoUsuario(uid: string): Promise<string> {
  if (nomes.has(uid)) return nomes.get(uid)!;
  let nome = `conta …${uid.slice(-6)}`;
  try {
    const snap = await getDoc(doc(db, 'usuarios', uid));
    nome = texto(snap.data()?.nome) || texto(snap.data()?.email) || nome;
  } catch {
    // Sem leitura (ex.: conta sem cadastro novo): fica o identificador curto.
  }
  nomes.set(uid, nome);
  return nome;
}

async function descreverAlvo(alvo: { tipo: string; id: string; organizacaoId?: string }): Promise<{ nome: string; detalhes: VerificacaoNaFila['detalhes'] }> {
  // Fase E3 (T4): veículo da frota (a Torre lê organizacoes/{id}/veiculos pelas regras).
  if (alvo.tipo === 'veiculo' && alvo.organizacaoId) {
    const [v, org] = await Promise.all([
      getDoc(doc(db, 'organizacoes', alvo.organizacaoId, 'veiculos', alvo.id)).then(s => s.data() || {}),
      getDoc(doc(db, 'organizacoes', alvo.organizacaoId)).then(s => s.data() || {}),
    ]);
    const placas = Array.isArray(v.placas) ? v.placas.join(', ') : '—';
    const kg = (n: unknown) => (typeof n === 'number' ? `${n.toLocaleString('pt-BR')} kg` : '—');
    return {
      nome: `${(NOME_CATEGORIA as Record<string, string>)[v.categoria] || 'Veículo'} ${placas}`,
      detalhes: [
        { rotulo: 'Empresa', valor: texto(org.nomeFantasia) || texto(org.razaoSocial) || '—' },
        { rotulo: 'Composição', valor: `${(NOME_COMPOSICAO as Record<string, string>)[v.composicao] || '—'} · ${v.eixos || '—'} eixos` },
        { rotulo: 'Carroceria', valor: (NOME_CARROCERIA as Record<string, string>)[v.carroceria] || '—' },
        { rotulo: 'PBT / capacidade', valor: `${kg(v.pbtKg)} / ${kg(v.capacidadeKg)}` },
        { rotulo: 'CNH exigida (servidor)', valor: texto(v.cnhExigida) || '—' },
        { rotulo: 'RNTRC', valor: texto(v.rntrc) || 'Não informado' },
      ],
    };
  }
  // Fase E3 (T5): motorista sem veículo (a Torre lê motoristas_sem_veiculo pelas regras).
  if (alvo.tipo === 'motoristaSemVeiculo') {
    const m = (await getDoc(doc(db, 'motoristas_sem_veiculo', alvo.id))).data() || {};
    const cnh = m.cnh || {};
    const exp = (Array.isArray(m.categoriasExperiencia) ? m.categoriasExperiencia : []).map((c: string) => (NOME_CATEGORIA as Record<string, string>)[c] || c).join(', ');
    const validade = typeof cnh.validade === 'string' ? cnh.validade.split('-').reverse().join('/') : '—';
    return {
      nome: texto(m.nome) || await nomeDoUsuario(alvo.id),
      detalhes: [
        { rotulo: 'CNH declarada', valor: `${texto(cnh.categoria) || '—'} · validade ${validade} · EAR ${cnh.ear === true ? 'sim' : 'não'}` },
        { rotulo: 'Experiência', valor: `${Number(m.experienciaAnos) || 0} ano(s)${exp ? ` · ${exp}` : ''}` },
        { rotulo: 'Região', valor: m.regiao ? `${texto(m.regiao.cidade) || '—'}/${texto(m.regiao.uf) || '—'} · até ${Number(m.raioKm) || 0} km` : '—' },
      ],
    };
  }
  if (alvo.tipo === 'organizacao') {
    const org = (await getDoc(doc(db, 'organizacoes', alvo.id))).data() || {};
    const papeis = selosDasCapacidades(capacidadesDaOrganizacao(org)).join(', ');
    return {
      nome: texto(org.nomeFantasia) || texto(org.razaoSocial) || 'Empresa',
      detalhes: [
        { rotulo: String(org.tipoDocumento || 'Documento'), valor: formatarDocumento(String(org.tipoDocumento || ''), String(org.documento || '')) },
        { rotulo: 'Razão social', valor: texto(org.razaoSocial) || '—' },
        { rotulo: 'Atuação', valor: papeis || '—' },
      ],
    };
  }
  const [prest, usuario] = await Promise.all([
    getDoc(doc(db, 'prestadores', alvo.id)).then(s => s.data() || {}),
    getDoc(doc(db, 'usuarios', alvo.id)).then(s => s.data() || {}),
  ]);
  const funcoes = (Array.isArray(prest.funcoes) ? prest.funcoes : []).map((f: string) => (NOME_FUNCAO as Record<string, string>)[f] || f).join(', ');
  return {
    nome: texto(usuario.nome) || 'Prestador',
    detalhes: [
      { rotulo: 'CPF', valor: prest.cpf ? formatarDocumento('CPF', prest.cpf) : 'Não informado' },
      { rotulo: 'Telefone', valor: texto(usuario.telefone) || '—' },
      { rotulo: 'Funções', valor: funcoes || '—' },
      { rotulo: 'Região', valor: prest.regiao ? `${prest.regiao.cidade}/${prest.regiao.uf} · até ${prest.raioKm} km` : '—' },
      { rotulo: 'Transporte', valor: (NOME_TRANSPORTE as Record<string, string>)[prest.preferencias?.transporte] || '—' },
      ...(Array.isArray(prest.preferencias?.locomocao) && prest.preferencias.locomocao.length
        ? [{ rotulo: 'Locomoção', valor: prest.preferencias.locomocao.map((l: string) => (NOME_LOCOMOCAO as Record<string, string>)[l] || l).join(', ') }]
        : []),
      { rotulo: 'Alimentação', valor: (NOME_ALIMENTACAO as Record<string, string>)[prest.preferencias?.alimentacao] || '—' },
      { rotulo: 'Atuação', valor: prest.vinculo?.tipo === 'organizacao' ? 'Por empresa prestadora' : 'Autônomo' },
    ],
  };
}

export const servicosTorreFirebase: ServicosTorre = {
  async listarVerificacoesPendentes() {
    const snap = await getDocs(query(collection(db, 'verificacoes'), where('status', '==', 'pendente'), limit(100)));
    const itens = await Promise.all(snap.docs.map(async d => {
      const v = d.data();
      const descricao = await descreverAlvo(v.alvo).catch(() => ({ nome: 'Cadastro', detalhes: [] }));
      return {
        id: d.id,
        alvo: v.alvo,
        ...descricao,
        documentos: (Array.isArray(v.documentos) ? v.documentos : []).map((doc: any, indice: number) => ({ tipo: String(doc.tipo), indice })),
        criadoEm: paraData(v.criadoEm),
      } as VerificacaoNaFila;
    }));
    return itens.sort((a, b) => (a.criadoEm?.getTime() || 0) - (b.criadoEm?.getTime() || 0));
  },

  async listarHistorico() {
    const [verificacoes, motoristas] = await Promise.all([
      getDocs(query(collection(db, 'verificacoes'), orderBy('decididoEm', 'desc'), limit(30))),
      getDocs(query(collection(db, 'motoristas_cadastros'), orderBy('decididoEm', 'desc'), limit(30))),
    ]);
    const lista: DecisaoNoHistorico[] = [];
    for (const d of verificacoes.docs) {
      const v = d.data();
      if (v.status !== 'aprovada' && v.status !== 'recusada') continue;
      const { nome } = await descreverAlvo(v.alvo).catch(() => ({ nome: 'Cadastro' }));
      lista.push({
        chave: `v_${d.id}`, tipo: v.alvo.tipo, nome, decisao: v.status === 'aprovada' ? 'aprovado' : 'recusado',
        motivo: texto(v.motivo), decididoPor: await nomeDoUsuario(String(v.decididoPor || '')), decididoEm: paraData(v.decididoEm),
      });
    }
    for (const d of motoristas.docs) {
      const m = d.data();
      if (m.status !== 'aprovado' && m.status !== 'rejeitado') continue;
      lista.push({
        chave: `m_${d.id}`, tipo: 'motorista', nome: texto(m.nome) || 'Motorista', decisao: m.status === 'aprovado' ? 'aprovado' : 'recusado',
        motivo: texto(m.motivoDecisao), decididoPor: await nomeDoUsuario(String(m.decididoPor || '')), decididoEm: paraData(m.decididoEm),
      });
    }
    return lista.sort((a, b) => (b.decididoEm?.getTime() || 0) - (a.decididoEm?.getTime() || 0));
  },

  async decidirMotorista(uid, decisao, motivo) {
    await chamar('decidirCadastroMotorista', { uid, decisao, motivo });
  },

  async decidirVerificacao(verificacaoId, decisao, motivo) {
    await chamar('decidirVerificacao', { verificacaoId, decisao, motivo });
  },

  async abrirDocumento(verificacaoId, indice) {
    const r = await chamar<{ contentType: string; conteudoBase64: string }>('lerDocumentoVerificacao', { verificacaoId, indice });
    const binario = atob(r.conteudoBase64);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return new Blob([bytes], { type: r.contentType });
  },
};
