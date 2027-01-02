// =========================================================
// NOME DO ARQUIVO: src/lib/vagasAjudante.ts
// Fase E3 (T9): vagas de ajudante no app (regras puras, sem Firebase).
// Cópia de functions/lib/vagas-ajudante.js (listas, dias de trabalho,
// remuneração e motivoDeInelegibilidadeAjudante); tests/unit/vagas-ajudante.test.tsx
// compara. Quem decide de verdade é o servidor.
// A remuneração por diária é só informativa: sem taxa nem cobrança (fase E5).
// =========================================================

import { DIAS_SEMANA, FUNCOES_PRESTADOR, NOME_FUNCAO, UFS, type DiaSemana, type FuncaoPrestador } from './prestador';
import type { StatusCandidatura, StatusVaga, StatusVerificacao } from './vagasMotorista';
import type { ResumoContrato } from './contrato';

export { CANDIDATURA_ATIVA, NOME_STATUS_CANDIDATURA, NOME_STATUS_VAGA, dataBr, periodo } from './vagasMotorista';

export const ALIMENTACAO_VAGA = ['fornecida', 'vale_refeicao', 'nao_fornecida'] as const;
export const TRANSPORTE_VAGA = ['fornecido', 'vale_transporte', 'nao_fornecido'] as const;
export const EPIS = ['bota', 'luva', 'capacete', 'colete', 'oculos', 'protetor_auricular', 'uniforme', 'mascara'] as const;
/** FEED-1: segmento da operação e esforço físico (opcionais no servidor; a tela pede os dois). */
export const SEGMENTOS = ['logistica', 'varejo', 'industria', 'alimentos', 'construcao', 'eventos', 'agronegocio', 'outro'] as const;
export const ESFORCOS = ['leve', 'moderado', 'intenso'] as const;
export const LIMITE_QUANTIDADE = 50;
export const DIARIA_MINIMA = 30;
export const DIARIA_MAXIMA = 3000;
const LIMITE_DIAS_VAGA = 366;

export type AlimentacaoVaga = typeof ALIMENTACAO_VAGA[number];
export type TransporteVaga = typeof TRANSPORTE_VAGA[number];
export type Epi = typeof EPIS[number];
export type Segmento = typeof SEGMENTOS[number];
export type Esforco = typeof ESFORCOS[number];

export const NOME_SEGMENTO: Record<Segmento, string> = {
  logistica: 'Logística e armazém', varejo: 'Varejo e supermercado', industria: 'Indústria', alimentos: 'Alimentos e bebidas',
  construcao: 'Construção', eventos: 'Eventos', agronegocio: 'Agronegócio', outro: 'Outro',
};
export const NOME_ESFORCO: Record<Esforco, string> = {
  leve: 'Esforço leve', moderado: 'Esforço moderado', intenso: 'Esforço intenso',
};
/** Explicação curta para a empresa e para o ajudante. */
export const DESCRICAO_ESFORCO: Record<Esforco, string> = {
  leve: 'Pouco peso, a maior parte do tempo em pé ou andando.',
  moderado: 'Volumes de até cerca de 20 kg, com pausas.',
  intenso: 'Volumes pesados ou carga e descarga contínua.',
};

export const NOME_ALIMENTACAO_VAGA: Record<AlimentacaoVaga, string> = {
  fornecida: 'Alimentação no local', vale_refeicao: 'Vale-refeição', nao_fornecida: 'Sem alimentação (levar a sua)',
};
export const NOME_TRANSPORTE_VAGA: Record<TransporteVaga, string> = {
  fornecido: 'Transporte da empresa', vale_transporte: 'Vale-transporte', nao_fornecido: 'Transporte por conta própria',
};
export const NOME_EPI: Record<Epi, string> = {
  bota: 'Bota de segurança', luva: 'Luva', capacete: 'Capacete', colete: 'Colete refletivo', oculos: 'Óculos de proteção',
  protetor_auricular: 'Protetor auricular', uniforme: 'Uniforme', mascara: 'Máscara',
};
export const NOME_DIA_CURTO: Record<DiaSemana, string> = { seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' };

export interface Remuneracao {
  forma: 'diaria';
  valorDiaria: number;
  porProfissional: number;
  totalEstimado: number;
  cobranca: 'nenhuma';
}

export interface VagaAjudante {
  id: string;
  organizacaoId: string;
  organizacaoNome: string;
  titulo: string;
  descricao: string;
  funcoes: FuncaoPrestador[];
  quantidade: number;
  selecionados: number;
  candidatos: number;
  cidade: string;
  uf: string;
  localAproximado: { lat: number; lng: number } | null;
  inicio: string;
  fim: string;
  diasDaSemana: DiaSemana[];
  dias: number;
  turno: { inicio: string; fim: string };
  alimentacao: AlimentacaoVaga;
  transporte: TransporteVaga;
  epis: Epi[];
  episFornecidos: boolean;
  requisitos: string | null;
  segmento: Segmento | null;
  esforco: Esforco | null;
  remuneracao: Remuneracao;
  status: StatusVaga;
}

/** O que o app precisa do perfil de prestador (prestadores/{uid}) para o feed. */
export interface PerfilAjudante {
  funcoes: FuncaoPrestador[];
  regiao: { cidade: string; uf: string; lat: number | null; lng: number | null };
  raioKm: number;
  disponibilidade: Partial<Record<DiaSemana, Array<{ inicio: string; fim: string }>>>;
  verificacao: { status: StatusVerificacao };
  /** FEED-2: só para marcar "combina com você"; ausente = sem preferência. */
  preferencias?: { turno: string; duracao: string };
}

export interface CandidaturaAjudante {
  id: string;
  vagaId: string;
  organizacaoId: string;
  profissionalUid: string;
  status: StatusCandidatura;
  perfil: {
    nome: string | null;
    funcoes: FuncaoPrestador[];
    cidade: string | null;
    uf: string | null;
    distanciaKm: number | null;
    transporte: string | null;
    alimentacao: string | null;
    porEmpresa: boolean;
  };
  vaga: { titulo: string; organizacaoNome: string; cidade: string; uf: string; inicio: string; fim: string; turno: { inicio: string; fim: string }; diasDaSemana: DiaSemana[]; valorDiaria: number | null };
  /** E4-1: presença e avaliações (zerados antes da confirmação). */
  contrato: ResumoContrato;
}

// ---------------------------------------------------------
// Cópia das regras do servidor
// ---------------------------------------------------------
const DIA_POR_NUMERO: DiaSemana[] = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

export function diasDeTrabalho(inicio: string, fim: string, diasDaSemana: readonly string[]): string[] {
  const datas: string[] = [];
  const fimMs = Date.parse(`${fim}T12:00:00Z`);
  for (let t = Date.parse(`${inicio}T12:00:00Z`); t <= fimMs; t += 86400000) {
    if (diasDaSemana.includes(DIA_POR_NUMERO[new Date(t).getUTCDay()])) datas.push(new Date(t).toISOString().slice(0, 10));
  }
  return datas;
}

const centavos = (v: number) => Math.round(v * 100) / 100;

export function remuneracaoDaVaga(valorDiaria: number, dias: number, quantidade: number): Remuneracao {
  return {
    forma: 'diaria',
    valorDiaria: centavos(valorDiaria),
    porProfissional: centavos(valorDiaria * dias),
    totalEstimado: centavos(valorDiaria * dias * quantidade),
    cobranca: 'nenhuma',
  };
}

export function distanciaKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)));
}

export function diasSemDisponibilidade(disponibilidade: PerfilAjudante['disponibilidade'] | undefined, vaga: Pick<VagaAjudante, 'diasDaSemana' | 'turno'>): DiaSemana[] {
  return (vaga.diasDaSemana || []).filter(dia => {
    const faixas = disponibilidade?.[dia] || [];
    return !faixas.some(f => f && f.inicio <= vaga.turno.inicio && f.fim >= vaga.turno.fim);
  });
}

/** Cópia de functions/lib/vagas-ajudante.js: null quando pode se candidatar. */
export function motivoDeInelegibilidadeAjudante(
  perfil: PerfilAjudante | null,
  vaga: Pick<VagaAjudante, 'funcoes' | 'localAproximado' | 'diasDaSemana' | 'turno'>,
): string | null {
  if (!perfil) return 'Faça o cadastro de prestador para encontrar serviços.';
  const status = perfil.verificacao?.status;
  if (status !== 'aprovada') {
    if (status === 'recusada') return 'Seu cadastro de prestador foi recusado. Corrija e envie de novo.';
    if (status === 'suspensa') return 'Seu cadastro de prestador está suspenso. Fale com o suporte.';
    return 'Seu cadastro de prestador ainda está em análise pela Torre.';
  }
  if (!vaga.funcoes.some(f => perfil.funcoes.includes(f))) {
    return `Esta vaga pede: ${vaga.funcoes.map(f => NOME_FUNCAO[f] || f).join(', ')}. Inclua a atividade no seu perfil se você faz esse trabalho.`;
  }
  const { lat, lng } = perfil.regiao;
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return 'Confirme a localização da sua região no perfil.';
  if (vaga.localAproximado) {
    const km = distanciaKm({ lat, lng }, vaga.localAproximado);
    const raio = Number(perfil.raioKm) || 0;
    if (km > raio) return `Fica a ${km} km da sua região; você atende até ${raio} km.`;
  }
  const faltam = diasSemDisponibilidade(perfil.disponibilidade, vaga);
  if (faltam.length > 0) {
    return `Você não está disponível no turno (${vaga.turno.inicio}–${vaga.turno.fim}) em: ${faltam.map(d => NOME_DIA_CURTO[d]).join(', ')}. Ajuste sua disponibilidade se puder.`;
  }
  return null;
}

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ---------------------------------------------------------
// Formulário da vaga (empresa)
// ---------------------------------------------------------
export interface FormularioVagaAjudante {
  titulo: string;
  descricao: string;
  funcoes: FuncaoPrestador[];
  quantidade: string;
  cidade: string;
  uf: string;
  lat: number | null;
  lng: number | null;
  endereco: string;
  contato: string;
  inicio: string;
  fim: string;
  diasDaSemana: DiaSemana[];
  turnoInicio: string;
  turnoFim: string;
  alimentacao: AlimentacaoVaga | '';
  transporte: TransporteVaga | '';
  epis: Epi[];
  episFornecidos: boolean;
  requisitos: string;
  valorDiaria: string;
  segmento: Segmento | '';
  esforco: Esforco | '';
}

export const VAGA_AJUDANTE_VAZIA: FormularioVagaAjudante = {
  titulo: '', descricao: '', funcoes: [], quantidade: '1', cidade: '', uf: '', lat: null, lng: null, endereco: '', contato: '',
  inicio: '', fim: '', diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex'], turnoInicio: '07:00', turnoFim: '16:00',
  alimentacao: '', transporte: '', epis: [], episFornecidos: true, requisitos: '', valorDiaria: '',
  segmento: '', esforco: '',
};

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;
// Data de hoje no Brasil (igual ao servidor), nunca em UTC.
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const numeroDoTexto = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'));

/** Dias de trabalho e remuneração do formulário (null enquanto faltar dado). */
export function previaDaVaga(f: FormularioVagaAjudante): { dias: number; remuneracao: Remuneracao | null } | null {
  if (!DATA.test(f.inicio) || !DATA.test(f.fim) || f.fim < f.inicio) return null;
  const dias = diasDeTrabalho(f.inicio, f.fim, f.diasDaSemana).length;
  const diaria = numeroDoTexto(f.valorDiaria);
  const quantidade = Number(f.quantidade);
  const valida = Number.isFinite(diaria) && diaria >= DIARIA_MINIMA && diaria <= DIARIA_MAXIMA && Number.isInteger(quantidade) && quantidade >= 1;
  return { dias, remuneracao: valida && dias > 0 ? remuneracaoDaVaga(diaria, dias, quantidade) : null };
}

export function problemasDaVagaAjudante(f: FormularioVagaAjudante): Partial<Record<keyof FormularioVagaAjudante, string>> {
  const p: Partial<Record<keyof FormularioVagaAjudante, string>> = {};
  if (!f.titulo.trim()) p.titulo = 'Dê um título ao serviço.';
  else if (f.titulo.trim().length > 80) p.titulo = 'Até 80 caracteres.';
  if (!f.descricao.trim()) p.descricao = 'Descreva as atividades.';
  if (f.funcoes.length === 0) p.funcoes = 'Escolha ao menos uma atividade.';
  const q = Number(f.quantidade);
  if (!Number.isInteger(q) || q < 1 || q > LIMITE_QUANTIDADE) p.quantidade = `De 1 a ${LIMITE_QUANTIDADE} ajudantes.`;
  if (!f.cidade.trim()) p.cidade = 'Informe a cidade.';
  if (!(UFS as readonly string[]).includes(f.uf)) p.uf = 'Escolha o estado.';
  if (f.lat === null || f.lng === null) p.lat = 'Confirme a localização do serviço.';
  if (!f.endereco.trim()) p.endereco = 'Informe o endereço de apresentação.';
  if (!DATA.test(f.inicio)) p.inicio = 'Informe a data de início.';
  else if (f.inicio < hoje()) p.inicio = 'A data de início já passou.';
  if (!DATA.test(f.fim)) p.fim = 'Informe a data de fim.';
  else if (DATA.test(f.inicio) && f.fim < f.inicio) p.fim = 'O fim precisa ser no dia do início ou depois.';
  else if (DATA.test(f.inicio) && diasDeTrabalho(f.inicio, f.fim, DIAS_SEMANA).length > LIMITE_DIAS_VAGA) p.fim = 'O serviço pode durar até 1 ano.';
  if (f.diasDaSemana.length === 0) p.diasDaSemana = 'Escolha ao menos um dia da semana.';
  else if (!p.inicio && !p.fim && diasDeTrabalho(f.inicio, f.fim, f.diasDaSemana).length === 0) p.diasDaSemana = 'Nenhum dia de trabalho entre as datas escolhidas.';
  if (!HORARIO.test(f.turnoInicio) || !HORARIO.test(f.turnoFim)) p.turnoInicio = 'Turno: use HH:MM.';
  else if (f.turnoInicio >= f.turnoFim) p.turnoInicio = 'O turno precisa terminar depois de começar, no mesmo dia.';
  if (!f.alimentacao) p.alimentacao = 'Diga se a alimentação é fornecida.';
  if (!f.transporte) p.transporte = 'Diga se o transporte é fornecido.';
  if (!f.segmento) p.segmento = 'Escolha o segmento da operação.';
  if (!f.esforco) p.esforco = 'Diga qual é o esforço físico.';
  const diaria = numeroDoTexto(f.valorDiaria);
  if (!Number.isFinite(diaria) || diaria < DIARIA_MINIMA || diaria > DIARIA_MAXIMA) p.valorDiaria = `De R$ ${DIARIA_MINIMA} a R$ ${DIARIA_MAXIMA} por ajudante.`;
  return p;
}

export function vagaAjudanteDoFormulario(f: FormularioVagaAjudante): Record<string, unknown> {
  return {
    titulo: f.titulo.trim(),
    descricao: f.descricao.trim(),
    funcoes: FUNCOES_PRESTADOR.filter(x => f.funcoes.includes(x)),
    quantidade: Number(f.quantidade),
    cidade: f.cidade.trim(),
    uf: f.uf,
    local: { lat: f.lat, lng: f.lng },
    endereco: f.endereco.trim(),
    ...(f.contato.trim() ? { contato: f.contato.trim() } : {}),
    inicio: f.inicio,
    fim: f.fim,
    diasDaSemana: DIAS_SEMANA.filter(d => f.diasDaSemana.includes(d)),
    turno: { inicio: f.turnoInicio, fim: f.turnoFim },
    alimentacao: f.alimentacao,
    transporte: f.transporte,
    epis: EPIS.filter(e => f.epis.includes(e)),
    episFornecidos: f.epis.length > 0 && f.episFornecidos,
    ...(f.requisitos.trim() ? { requisitos: f.requisitos.trim() } : {}),
    valorDiaria: numeroDoTexto(f.valorDiaria),
    ...(f.segmento ? { segmento: f.segmento } : {}),
    ...(f.esforco ? { esforco: f.esforco } : {}),
  };
}
