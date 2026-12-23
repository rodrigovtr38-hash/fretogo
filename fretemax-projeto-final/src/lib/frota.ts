// =========================================================
// NOME DO ARQUIVO: src/lib/frota.ts
// Fase E3 (T4): frota da empresa e motoristas vinculados, sem Firebase.
// Cópia das listas e da regra da CNH do servidor (functions/lib/frota.js e
// functions/lib/habilitacao.js); tests/unit/frota.test.ts compara. A CNH
// mostrada aqui é só prévia: quem grava é sempre o servidor.
// =========================================================

export const CATEGORIAS_VEICULO = {
  moto: { composicoes: ['motocicleta'], eixos: [2, 2] },
  carro: { composicoes: ['automovel'], eixos: [2, 2] },
  utilitarios: { composicoes: ['automovel', 'rigido'], eixos: [2, 2] },
  toco: { composicoes: ['rigido'], eixos: [2, 2] },
  truck: { composicoes: ['rigido', 'caminhao_reboque'], eixos: [3, 6] },
  carreta: { composicoes: ['cavalo_semirreboque'], eixos: [3, 7] },
  bitrem: { composicoes: ['bitrem', 'rodotrem'], eixos: [7, 9] },
} as const satisfies Record<string, { composicoes: readonly string[]; eixos: readonly [number, number] }>;

export type CategoriaVeiculo = keyof typeof CATEGORIAS_VEICULO;
export const ORDEM_CATEGORIAS = Object.keys(CATEGORIAS_VEICULO) as CategoriaVeiculo[];

export const PLACAS_POR_COMPOSICAO = {
  motocicleta: 1, automovel: 1, rigido: 1, caminhao_reboque: 2, cavalo_semirreboque: 2, bitrem: 3, rodotrem: 3,
} as const;
export type Composicao = keyof typeof PLACAS_POR_COMPOSICAO;

export const CARROCERIAS = [
  'nenhuma', 'bau', 'sider', 'aberta', 'graneleira', 'cacamba', 'frigorifico', 'tanque', 'prancha', 'cegonha', 'porta_container', 'outra',
] as const;
export type Carroceria = typeof CARROCERIAS[number];

export const DOCUMENTOS_VEICULO = ['crlv', 'rntrc', 'outro'] as const;

export const COMPOSICOES_ARTICULADAS = ['cavalo_semirreboque', 'bitrem', 'rodotrem', 'caminhao_reboque'] as const;
export const CNH_ATENDE = {
  A: ['A'], B: ['B'], C: ['B', 'C'], D: ['B', 'D'], E: ['B', 'C', 'D', 'E'],
} as const;
export type LetraCnh = keyof typeof CNH_ATENDE;
const LETRAS: LetraCnh[] = ['A', 'B', 'C', 'D', 'E'];

export const NOME_CATEGORIA: Record<CategoriaVeiculo, string> = {
  moto: 'Moto', carro: 'Carro', utilitarios: 'Utilitário', toco: 'Toco', truck: 'Truck', carreta: 'Carreta', bitrem: 'Bitrem',
};
export const NOME_COMPOSICAO: Record<Composicao, string> = {
  motocicleta: 'Motocicleta',
  automovel: 'Automóvel ou furgão',
  rigido: 'Caminhão (chassi único)',
  caminhao_reboque: 'Caminhão com reboque',
  cavalo_semirreboque: 'Cavalo com semirreboque',
  bitrem: 'Bitrem (2 semirreboques)',
  rodotrem: 'Rodotrem',
};
export const NOME_CARROCERIA: Record<Carroceria, string> = {
  nenhuma: 'Sem carroceria (moto ou carro)',
  bau: 'Baú',
  sider: 'Sider',
  aberta: 'Aberta (grade baixa)',
  graneleira: 'Graneleira',
  cacamba: 'Caçamba',
  frigorifico: 'Frigorífico',
  tanque: 'Tanque',
  prancha: 'Prancha',
  cegonha: 'Cegonha',
  porta_container: 'Porta-contêiner',
  outra: 'Outra',
};

export interface DadosVeiculo {
  categoria: CategoriaVeiculo;
  composicao: Composicao;
  eixos: number;
  carroceria: Carroceria;
  pbtKg: number | null;
  pbtAcopladoKg: number | null;
  capacidadeKg: number;
  volumeM3: number | null;
  placas: string[];
  identificacao: string | null;
  modelo: string | null;
  rntrc: string | null;
}

export type StatusVeiculo = 'pendente' | 'aprovado' | 'recusado';

export interface VeiculoFrota extends DadosVeiculo {
  id: string;
  status: StatusVeiculo;
  ativo: boolean;
  cnhExigida: LetraCnh;
  motivoRecusa: string | null;
}

export type StatusVinculo = 'convidado' | 'ativo' | 'suspenso' | 'recusado' | 'removido';

export interface MotoristaDaFrota {
  uid: string;
  nome: string | null;
  email: string | null;
  status: StatusVinculo;
  cnh: { categoria: string; validade: string; conferida: boolean } | null;
}

/** Vínculo visto pelo próprio motorista (usuarios/{uid}.frotasIds). */
export interface MinhaFrota {
  organizacaoId: string;
  organizacaoNome: string;
  status: StatusVinculo;
  cnh: { categoria: string; validade: string } | null;
}

// ---------------------------------------------------------
// CNH (cópia de functions/lib/habilitacao.js)
// ---------------------------------------------------------
export function cnhExigida(v: Pick<DadosVeiculo, 'composicao' | 'pbtKg' | 'pbtAcopladoKg'>): LetraCnh {
  if (v.composicao === 'motocicleta') return 'A';
  if ((COMPOSICOES_ARTICULADAS as readonly string[]).includes(v.composicao)) {
    const acoplado = Number(v.pbtAcopladoKg);
    if (Number.isFinite(acoplado) && acoplado > 0 && acoplado < 6000) return 'C';
    return 'E';
  }
  const pbt = Number(v.pbtKg);
  return Number.isFinite(pbt) && pbt > 3500 ? 'C' : 'B';
}

export function letrasDaCnh(valor: string | null | undefined): LetraCnh[] {
  if (typeof valor !== 'string') return [];
  const letras = valor.toUpperCase().replace(/[^A-E]/g, '').split('');
  return LETRAS.filter(l => letras.includes(l));
}

export function cnhAtende(cnhMotorista: string | null | undefined, exigida: string): boolean {
  if (!LETRAS.includes(exigida as LetraCnh)) return false;
  return letrasDaCnh(cnhMotorista).some(l => (CNH_ATENDE[l] as readonly string[]).includes(exigida));
}

/** Veículos ativos e aprovados que a CNH declarada do motorista permite conduzir. */
export function veiculosQueConduz(motorista: MotoristaDaFrota, veiculos: VeiculoFrota[]): VeiculoFrota[] {
  if (motorista.status !== 'ativo' || !motorista.cnh) return [];
  return veiculos.filter(v => v.ativo && v.status === 'aprovado' && cnhAtende(motorista.cnh!.categoria, v.cnhExigida));
}

// ---------------------------------------------------------
// Formulário
// ---------------------------------------------------------
export const normalizarPlaca = (valor: string) => valor.toUpperCase().replace(/[^A-Z0-9]/g, '');
const PLACA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

export interface FormularioVeiculo {
  categoria: CategoriaVeiculo | '';
  composicao: Composicao | '';
  eixos: string;
  carroceria: Carroceria | '';
  pbtKg: string;
  pbtAcopladoKg: string;
  capacidadeKg: string;
  volumeM3: string;
  placas: string[];
  identificacao: string;
  modelo: string;
  rntrc: string;
}

export const FORMULARIO_VAZIO: FormularioVeiculo = {
  categoria: '', composicao: '', eixos: '', carroceria: '', pbtKg: '', pbtAcopladoKg: '', capacidadeKg: '', volumeM3: '',
  placas: [''], identificacao: '', modelo: '', rntrc: '',
};

export function formularioDoVeiculo(v: VeiculoFrota): FormularioVeiculo {
  const s = (n: number | null) => (n === null || n === undefined ? '' : String(n));
  return {
    categoria: v.categoria, composicao: v.composicao, eixos: String(v.eixos), carroceria: v.carroceria,
    pbtKg: s(v.pbtKg), pbtAcopladoKg: s(v.pbtAcopladoKg), capacidadeKg: String(v.capacidadeKg), volumeM3: s(v.volumeM3),
    placas: [...v.placas], identificacao: v.identificacao || '', modelo: v.modelo || '', rntrc: v.rntrc || '',
  };
}

/** Ao trocar a categoria, sugere a primeira composição e o número de eixos. */
export function aplicarCategoria(f: FormularioVeiculo, categoria: CategoriaVeiculo): FormularioVeiculo {
  const regra = CATEGORIAS_VEICULO[categoria];
  const composicao = (regra.composicoes as readonly string[]).includes(f.composicao) ? f.composicao as Composicao : regra.composicoes[0];
  return aplicarComposicao({
    ...f,
    categoria,
    eixos: regra.eixos[0] === regra.eixos[1] ? String(regra.eixos[0]) : f.eixos,
    carroceria: categoria === 'moto' || categoria === 'carro' ? (f.carroceria || 'nenhuma') : f.carroceria,
  }, composicao);
}

export function aplicarComposicao(f: FormularioVeiculo, composicao: Composicao): FormularioVeiculo {
  const n = PLACAS_POR_COMPOSICAO[composicao];
  const placas = Array.from({ length: n }, (_, i) => f.placas[i] || '');
  return { ...f, composicao, placas, pbtAcopladoKg: n > 1 ? f.pbtAcopladoKg : '' };
}

const numero = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.')));

/** Problemas por campo (as mesmas regras do servidor, para avisar antes de enviar). */
export function problemasDoVeiculo(f: FormularioVeiculo): Partial<Record<keyof FormularioVeiculo, string>> {
  const p: Partial<Record<keyof FormularioVeiculo, string>> = {};
  if (!f.categoria) { p.categoria = 'Escolha a categoria.'; return p; }
  const regra = CATEGORIAS_VEICULO[f.categoria];
  if (!f.composicao || !(regra.composicoes as readonly string[]).includes(f.composicao)) p.composicao = 'Escolha a composição.';
  const eixos = numero(f.eixos);
  if (eixos === null || !Number.isInteger(eixos) || eixos < regra.eixos[0] || eixos > regra.eixos[1]) {
    p.eixos = regra.eixos[0] === regra.eixos[1] ? `Esta categoria tem ${regra.eixos[0]} eixos.` : `De ${regra.eixos[0]} a ${regra.eixos[1]} eixos (total da composição).`;
  }
  if (!f.carroceria) p.carroceria = 'Escolha a carroceria.';
  const pbt = numero(f.pbtKg);
  if (f.composicao !== 'motocicleta' && (pbt === null || !Number.isInteger(pbt) || pbt < 100 || pbt > 100000)) p.pbtKg = 'Informe o PBT em kg (está no CRLV).';
  const cap = numero(f.capacidadeKg);
  if (cap === null || !Number.isInteger(cap) || cap < 1 || cap > 80000) p.capacidadeKg = 'Informe a capacidade de carga em kg.';
  else if (pbt !== null && cap >= pbt) p.capacidadeKg = 'A capacidade precisa ser menor que o PBT.';
  const acoplado = numero(f.pbtAcopladoKg);
  if (acoplado !== null && (!Number.isInteger(acoplado) || acoplado < 100 || acoplado > 90000)) p.pbtAcopladoKg = 'PBT da unidade acoplada inválido.';
  const placas = f.placas.map(normalizarPlaca);
  if (placas.some(pl => !PLACA.test(pl))) p.placas = 'Placa no formato ABC1D23 ou ABC1234.';
  else if (new Set(placas).size !== placas.length) p.placas = 'As placas não podem se repetir.';
  const vol = numero(f.volumeM3);
  if (vol !== null && (!Number.isFinite(vol) || vol <= 0 || vol > 300)) p.volumeM3 = 'Volume inválido.';
  if (f.rntrc.trim() && !/^\d{8,12}$/.test(f.rntrc.replace(/\D/g, ''))) p.rntrc = 'RNTRC tem de 8 a 12 números.';
  return p;
}

/** Converte o formulário no que o servidor recebe (salvarVeiculoFrota). */
export function dadosDoFormulario(f: FormularioVeiculo): Record<string, unknown> {
  return {
    categoria: f.categoria,
    composicao: f.composicao,
    eixos: numero(f.eixos),
    carroceria: f.carroceria,
    pbtKg: numero(f.pbtKg),
    pbtAcopladoKg: numero(f.pbtAcopladoKg),
    capacidadeKg: numero(f.capacidadeKg),
    volumeM3: numero(f.volumeM3),
    placas: f.placas.map(normalizarPlaca),
    identificacao: f.identificacao.trim() || null,
    modelo: f.modelo.trim() || null,
    rntrc: f.rntrc.replace(/\D/g, '') || null,
  };
}

export function nomeDoVeiculo(v: Pick<VeiculoFrota, 'identificacao' | 'categoria' | 'placas'>): string {
  return v.identificacao || `${NOME_CATEGORIA[v.categoria] || 'Veículo'} ${v.placas[0] || ''}`.trim();
}

export const NOME_STATUS_VEICULO: Record<StatusVeiculo, string> = { pendente: 'Em análise', aprovado: 'Aprovado', recusado: 'Recusado' };
export const NOME_STATUS_VINCULO: Record<StatusVinculo, string> = {
  convidado: 'Convite enviado', ativo: 'Ativo', suspenso: 'Suspenso', recusado: 'Recusou o convite', removido: 'Desvinculado',
};

// ---------------------------------------------------------
// Fase E3 (T6): fretes para a frota (resumo devolvido por listarFretesParaFrota).
// Sem contato, documento ou PIN do cliente. O valor é o mesmo que o
// transportador autônomo vê hoje (preço e comissão não mudaram).
// ---------------------------------------------------------
export interface FreteParaFrota {
  id: string;
  categoria: string;
  pesoKg: number | null;
  tipoCarga: string | null;
  tipoMaterial: string | null;
  qtdVolumes: number | null;
  cidadeOrigem: string | null;
  cidadeDestino: string | null;
  distanciaKm: number | null;
  quantidadeEntregas: number;
  valorTransportador: number | null;
  tipoFrete: 'imediato' | 'agendado';
  agendadoPara: string | null;
  veiculosCompativeis: string[];
}

/** Motoristas ativos da frota que podem dirigir o veículo (CNH declarada e não vencida). */
export function motoristasParaVeiculo(motoristas: MotoristaDaFrota[], veiculo: VeiculoFrota, hoje = new Date().toISOString().slice(0, 10)): MotoristaDaFrota[] {
  return motoristas.filter(m => m.status === 'ativo' && m.cnh && m.cnh.validade >= hoje && cnhAtende(m.cnh.categoria, veiculo.cnhExigida));
}

export const reais = (valor: number | null) =>
  valor === null ? 'A combinar' : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
