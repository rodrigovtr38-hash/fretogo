// =========================================================
// NOME DO ARQUIVO: src/lib/vagasMotorista.ts
// Fase E3 (T5): motorista sem veículo e vagas de motorista no app, sem Firebase.
// - Tipos lidos do Firestore (perfil, vaga, candidatura).
// - Cópia de motivoDeInelegibilidade (functions/lib/vagas-motorista.js), para a
//   tela explicar antes de a pessoa tentar. Quem decide é sempre o servidor;
//   tests/unit/vagas-motorista.test.tsx compara as duas.
// - Ajudas dos formulários (perfil e publicação da vaga).
// Sem valores nem taxas (fase E5).
// =========================================================

import { DIAS_SEMANA, UFS, type DiaSemana } from './prestador';
import type { ResumoContrato } from './contrato';
import {
  CATEGORIAS_VEICULO,
  cnhAtende,
  cnhExigida,
  letrasDaCnh,
  type CategoriaVeiculo,
  type Composicao,
  type LetraCnh,
} from './frota';

export const LIMITE_DIAS_VAGA = 366;
export const LIMITE_QUANTIDADE = 50;

export type StatusVerificacao = 'pendente' | 'aprovada' | 'recusada' | 'suspensa';
export type StatusVaga = 'rascunho' | 'aberta' | 'preenchida' | 'em_execucao' | 'concluida' | 'cancelada';
export type StatusCandidatura = 'enviada' | 'selecionada' | 'confirmada' | 'concluida' | 'recusada' | 'desistiu' | 'cancelada';

export interface PerfilMotoristaSemVeiculo {
  cnh: { categoria: string; validade: string; ear: boolean; conferida: boolean };
  experienciaAnos: number;
  categoriasExperiencia: CategoriaVeiculo[];
  regiao: { cidade: string; uf: string };
  raioKm: number;
  dias: DiaSemana[];
  apresentacao: string | null;
  verificacao: { status: StatusVerificacao; motivo: string | null };
}

export interface VeiculoDaVaga {
  veiculoId: string | null;
  categoria: CategoriaVeiculo;
  composicao: Composicao;
  carroceria: string | null;
  pbtKg: number | null;
}

export interface VagaMotorista {
  id: string;
  organizacaoId: string;
  organizacaoNome: string;
  titulo: string;
  descricao: string | null;
  cidade: string;
  uf: string;
  inicio: string;
  fim: string;
  dias: number;
  horario: { inicio: string; fim: string };
  quantidade: number;
  selecionados: number;
  candidatos: number;
  experienciaMinimaAnos: number;
  exigeEar: boolean;
  requisitos: string | null;
  veiculo: VeiculoDaVaga;
  cnhExigida: LetraCnh;
  exigeToxicologico: boolean;
  status: StatusVaga;
}

export interface CandidaturaMotorista {
  id: string;
  vagaId: string;
  organizacaoId: string;
  profissionalUid: string;
  status: StatusCandidatura;
  perfil: {
    nome: string | null;
    cnhCategoria: string;
    cnhValidade: string;
    ear: boolean;
    experienciaAnos: number;
    categoriasExperiencia: CategoriaVeiculo[];
    cidade: string | null;
    uf: string | null;
    apresentacao: string | null;
  };
  vaga: { titulo: string; organizacaoNome: string; cidade: string; uf: string; inicio: string; fim: string; horario: { inicio: string; fim: string }; cnhExigida: string };
  /** E4-1: presença e avaliações (zerados antes da confirmação). */
  contrato: ResumoContrato;
}

export const NOME_STATUS_VAGA: Record<StatusVaga, string> = {
  rascunho: 'Rascunho', aberta: 'Recebendo candidaturas', preenchida: 'Preenchida', em_execucao: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada',
};
export const NOME_STATUS_CANDIDATURA: Record<StatusCandidatura, string> = {
  enviada: 'Enviada', selecionada: 'Selecionado', confirmada: 'Confirmado', concluida: 'Concluído', recusada: 'Não selecionado', desistiu: 'Desistiu', cancelada: 'Vaga cancelada',
};
export const NOME_VERIFICACAO: Record<StatusVerificacao, string> = {
  pendente: 'Em análise', aprovada: 'Aprovado', recusada: 'Recusado', suspensa: 'Suspenso',
};
export const CANDIDATURA_ATIVA: StatusCandidatura[] = ['enviada', 'selecionada', 'confirmada'];

/** Cópia de functions/lib/vagas-motorista.js: null quando pode se candidatar. */
export function motivoDeInelegibilidade(
  perfil: Pick<PerfilMotoristaSemVeiculo, 'cnh' | 'experienciaAnos' | 'verificacao'> | null,
  vaga: Pick<VagaMotorista, 'fim' | 'cnhExigida' | 'exigeEar' | 'experienciaMinimaAnos'>,
): string | null {
  if (!perfil) return 'Faça o cadastro de motorista para dirigir veículo de empresa.';
  const status = perfil.verificacao?.status;
  if (status !== 'aprovada') {
    return status === 'recusada' ? 'Seu cadastro de motorista foi recusado. Corrija e envie de novo.' : 'Seu cadastro de motorista ainda está em análise.';
  }
  const cnh = perfil.cnh || ({} as PerfilMotoristaSemVeiculo['cnh']);
  if (cnh.conferida !== true) return 'A Torre ainda não conferiu a sua CNH.';
  if (typeof cnh.validade !== 'string' || cnh.validade < vaga.fim) return 'Sua CNH vence antes do fim da vaga. Atualize o cadastro.';
  if (!cnhAtende(cnh.categoria, vaga.cnhExigida)) return `Esta vaga exige CNH ${vaga.cnhExigida}.`;
  if (vaga.exigeEar && cnh.ear !== true) return 'Esta vaga exige a observação EAR na CNH.';
  if ((perfil.experienciaAnos || 0) < (vaga.experienciaMinimaAnos || 0)) return `Esta vaga pede ${vaga.experienciaMinimaAnos} ano(s) de experiência.`;
  return null;
}

export const dataBr = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso);
export const periodo = (v: { inicio: string; fim: string }) => (v.inicio === v.fim ? dataBr(v.inicio) : `${dataBr(v.inicio)} a ${dataBr(v.fim)}`);
// Data de hoje no Brasil (igual ao servidor), nunca em UTC.
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------------------------------------------------------
// Formulário do perfil
// ---------------------------------------------------------
export interface FormularioPerfil {
  cnhCategoria: string;
  cnhValidade: string;
  ear: boolean | null;
  experienciaAnos: string;
  categoriasExperiencia: CategoriaVeiculo[];
  cidade: string;
  uf: string;
  raioKm: string;
  dias: DiaSemana[];
  apresentacao: string;
}

export const PERFIL_VAZIO: FormularioPerfil = {
  cnhCategoria: '', cnhValidade: '', ear: null, experienciaAnos: '', categoriasExperiencia: [], cidade: '', uf: '', raioKm: '100', dias: [], apresentacao: '',
};

export function formularioDoPerfil(p: PerfilMotoristaSemVeiculo): FormularioPerfil {
  return {
    cnhCategoria: p.cnh.categoria, cnhValidade: p.cnh.validade, ear: p.cnh.ear, experienciaAnos: String(p.experienciaAnos),
    categoriasExperiencia: p.categoriasExperiencia, cidade: p.regiao.cidade, uf: p.regiao.uf, raioKm: String(p.raioKm), dias: p.dias,
    apresentacao: p.apresentacao || '',
  };
}

export function problemasDoPerfil(f: FormularioPerfil): Partial<Record<keyof FormularioPerfil, string>> {
  const p: Partial<Record<keyof FormularioPerfil, string>> = {};
  const letras = letrasDaCnh(f.cnhCategoria);
  if (letras.length === 0) p.cnhCategoria = 'Informe a categoria da CNH (A, B, C, D ou E).';
  else if (!letras.some(l => l !== 'A')) p.cnhCategoria = 'Para dirigir veículo de empresa, a CNH precisa ter B, C, D ou E.';
  if (!DATA.test(f.cnhValidade)) p.cnhValidade = 'Informe a validade da CNH.';
  else if (f.cnhValidade < hoje()) p.cnhValidade = 'A CNH informada está vencida.';
  if (f.ear === null) p.ear = 'Diga se a CNH tem a observação EAR.';
  const exp = Number(f.experienciaAnos);
  if (f.experienciaAnos.trim() === '' || !Number.isInteger(exp) || exp < 0 || exp > 60) p.experienciaAnos = 'Anos de experiência: de 0 a 60.';
  if (f.categoriasExperiencia.length === 0) p.categoriasExperiencia = 'Escolha ao menos um tipo de veículo que você já dirigiu.';
  if (!f.cidade.trim()) p.cidade = 'Informe a cidade.';
  if (!(UFS as readonly string[]).includes(f.uf)) p.uf = 'Escolha o estado.';
  const raio = Number(f.raioKm);
  if (!Number.isInteger(raio) || raio < 1 || raio > 1000) p.raioKm = 'Distância: de 1 a 1.000 km.';
  if (f.dias.length === 0) p.dias = 'Escolha os dias em que pode trabalhar.';
  if (f.apresentacao.length > 500) p.apresentacao = 'Até 500 caracteres.';
  return p;
}

export function perfilDoFormulario(f: FormularioPerfil): Record<string, unknown> {
  return {
    cnh: { categoria: letrasDaCnh(f.cnhCategoria).join(''), validade: f.cnhValidade, ear: f.ear === true },
    experienciaAnos: Number(f.experienciaAnos),
    categoriasExperiencia: f.categoriasExperiencia,
    regiao: { cidade: f.cidade.trim(), uf: f.uf },
    raioKm: Number(f.raioKm),
    dias: DIAS_SEMANA.filter(d => f.dias.includes(d)),
    apresentacao: f.apresentacao.trim() || null,
  };
}

/** A CNH do formulário é diferente da gravada? Então precisa de foto nova. */
export function cnhMudou(f: FormularioPerfil, atual: PerfilMotoristaSemVeiculo | null): boolean {
  if (!atual) return true;
  return letrasDaCnh(f.cnhCategoria).join('') !== atual.cnh.categoria || f.cnhValidade !== atual.cnh.validade || f.ear !== atual.cnh.ear;
}

// ---------------------------------------------------------
// Formulário da vaga
// ---------------------------------------------------------
export interface FormularioVaga {
  titulo: string;
  descricao: string;
  origemVeiculo: 'frota' | 'descrito';
  veiculoId: string;
  categoria: CategoriaVeiculo | '';
  composicao: Composicao | '';
  pbtKg: string;
  pbtAcopladoKg: string;
  cidade: string;
  uf: string;
  endereco: string;
  contato: string;
  inicio: string;
  fim: string;
  horarioInicio: string;
  horarioFim: string;
  quantidade: string;
  experienciaMinimaAnos: string;
  exigeEar: boolean;
  requisitos: string;
  /** E5-1: diária opcional (informativa, sem cobrança). Vazio = valor combinado fora do FRETOGO. */
  valorDiaria: string;
}

export const VAGA_VAZIA: FormularioVaga = {
  titulo: '', descricao: '', origemVeiculo: 'descrito', veiculoId: '', categoria: '', composicao: '', pbtKg: '', pbtAcopladoKg: '',
  cidade: '', uf: '', endereco: '', contato: '', inicio: '', fim: '', horarioInicio: '07:00', horarioFim: '17:00', quantidade: '1',
  experienciaMinimaAnos: '0', exigeEar: true, requisitos: '', valorDiaria: '',
};

export function problemasDaVaga(f: FormularioVaga): Partial<Record<keyof FormularioVaga, string>> {
  const p: Partial<Record<keyof FormularioVaga, string>> = {};
  if (!f.titulo.trim()) p.titulo = 'Dê um título à vaga.';
  else if (f.titulo.trim().length > 80) p.titulo = 'Até 80 caracteres.';
  if (f.origemVeiculo === 'frota') {
    if (!f.veiculoId) p.veiculoId = 'Escolha o veículo da frota.';
  } else {
    const regra = f.categoria ? CATEGORIAS_VEICULO[f.categoria] : null;
    if (!regra) p.categoria = 'Escolha a categoria do veículo.';
    else if (!f.composicao || !(regra.composicoes as readonly string[]).includes(f.composicao)) p.composicao = 'Escolha a composição.';
    const pbt = Number(f.pbtKg);
    if (f.composicao !== 'motocicleta' && (!Number.isInteger(pbt) || pbt < 100 || pbt > 100000)) p.pbtKg = 'PBT: de 100 a 100.000 kg (está no CRLV).';
  }
  if (!f.cidade.trim()) p.cidade = 'Informe a cidade.';
  if (!(UFS as readonly string[]).includes(f.uf)) p.uf = 'Escolha o estado.';
  if (!f.endereco.trim()) p.endereco = 'Informe o endereço de apresentação.';
  if (!DATA.test(f.inicio)) p.inicio = 'Informe a data de início.';
  else if (f.inicio < hoje()) p.inicio = 'A data de início já passou.';
  if (!DATA.test(f.fim)) p.fim = 'Informe a data de fim.';
  else if (DATA.test(f.inicio) && f.fim < f.inicio) p.fim = 'O fim precisa ser no dia do início ou depois.';
  else if (DATA.test(f.inicio) && duracaoEmDias(f.inicio, f.fim) > LIMITE_DIAS_VAGA) p.fim = 'A vaga pode durar até 1 ano.';
  if (!HORARIO.test(f.horarioInicio) || !HORARIO.test(f.horarioFim)) p.horarioInicio = 'Horário: use HH:MM.';
  const q = Number(f.quantidade);
  if (!Number.isInteger(q) || q < 1 || q > LIMITE_QUANTIDADE) p.quantidade = `De 1 a ${LIMITE_QUANTIDADE} motoristas.`;
  const exp = Number(f.experienciaMinimaAnos);
  if (!Number.isInteger(exp) || exp < 0 || exp > 40) p.experienciaMinimaAnos = 'De 0 a 40 anos.';
  if (f.valorDiaria.trim()) {
    const v = Number(f.valorDiaria.replace(',', '.'));
    if (!Number.isFinite(v) || v < 1 || v > 10000) p.valorDiaria = 'Diária: de R$ 1 a R$ 10.000.';
  }
  return p;
}

export function duracaoEmDias(inicio: string, fim: string): number {
  return Math.round((Date.parse(`${fim}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / 86400000) + 1;
}

/** Prévia da CNH exigida no formulário (quem calcula de verdade é o servidor). */
export function previaCnhDaVaga(f: FormularioVaga, veiculosFrota: Array<{ id: string; cnhExigida: LetraCnh }>): LetraCnh | null {
  if (f.origemVeiculo === 'frota') return veiculosFrota.find(v => v.id === f.veiculoId)?.cnhExigida || null;
  if (!f.composicao) return null;
  return cnhExigida({ composicao: f.composicao, pbtKg: Number(f.pbtKg) || null, pbtAcopladoKg: Number(f.pbtAcopladoKg) || null });
}

export function vagaDoFormulario(f: FormularioVaga): Record<string, unknown> {
  const veiculo = f.origemVeiculo === 'frota'
    ? { veiculoId: f.veiculoId }
    : {
      categoria: f.categoria,
      composicao: f.composicao,
      ...(f.pbtKg.trim() ? { pbtKg: Number(f.pbtKg) } : {}),
      ...(f.pbtAcopladoKg.trim() ? { pbtAcopladoKg: Number(f.pbtAcopladoKg) } : {}),
    };
  return {
    titulo: f.titulo.trim(),
    ...(f.descricao.trim() ? { descricao: f.descricao.trim() } : {}),
    veiculo,
    cidade: f.cidade.trim(),
    uf: f.uf,
    endereco: f.endereco.trim(),
    ...(f.contato.trim() ? { contato: f.contato.trim() } : {}),
    inicio: f.inicio,
    fim: f.fim,
    horario: { inicio: f.horarioInicio, fim: f.horarioFim },
    quantidade: Number(f.quantidade),
    experienciaMinimaAnos: Number(f.experienciaMinimaAnos),
    exigeEar: f.exigeEar,
    ...(f.requisitos.trim() ? { requisitos: f.requisitos.trim() } : {}),
    ...(f.valorDiaria.trim() ? { valorDiaria: Number(f.valorDiaria.replace(',', '.')) } : {}),
  };
}
