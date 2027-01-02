// =========================================================
// E5-3a: cópia, no app, das regras do repasse manual que as telas usam.
// Original: functions/lib/repasses.js (comparada em tests/unit/repasses.test.ts).
// O app nunca faz Pix: a Torre faz fora do app e registra.
// =========================================================

export const PRAZO_CONTESTACAO_MS = 24 * 60 * 60 * 1000;

export const ESTADOS = {
  aguardando_pagamento_empresa: 'Aguardando o pagamento da empresa',
  aguardando_confirmacao: 'Aguardando a confirmação da empresa',
  contestado: 'Contestado pela empresa',
  aguardando_dados_pagamento: 'Aguardando a chave Pix do profissional',
  pronto_para_repasse: 'Pronto para o Pix manual',
  em_processamento: 'Pix registrado, em conferência',
  pago: 'Pago e conferido',
  falha: 'Repasse com falha',
  cancelado: 'Cancelado (reembolso pendente)',
} as const;
export type EstadoRepasse = keyof typeof ESTADOS;

export const TEXTO_PROFISSIONAL: Record<EstadoRepasse, string> = {
  aguardando_pagamento_empresa: 'Dia registrado. O pagamento da empresa ainda não foi confirmado.',
  aguardando_confirmacao: 'Dia concluído. A empresa tem até 24 horas para confirmar.',
  contestado: 'A empresa contestou este dia. A Torre vai analisar.',
  aguardando_dados_pagamento: 'Cadastre sua chave Pix em Minha conta para receber.',
  pronto_para_repasse: 'Serviço concluído. O valor foi encaminhado à Torre para o Pix.',
  em_processamento: 'O Pix foi registrado e está em conferência.',
  pago: 'Pagamento feito e conferido.',
  falha: 'O Pix não foi concluído. A Torre vai refazer.',
  cancelado: 'Este dia foi cancelado pela Torre.',
};

export const TIPOS_CHAVE_PIX = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Celular',
  aleatoria: 'Chave aleatória',
} as const;
export type TipoChavePix = keyof typeof TIPOS_CHAVE_PIX;

/** Tom do selo de cada estado nas telas. */
export function tomDoEstado(estado: string): 'ok' | 'alerta' | 'erro' | 'neutro' {
  if (estado === 'pago') return 'ok';
  if (estado === 'contestado' || estado === 'falha' || estado === 'cancelado') return 'erro';
  if (estado === 'pronto_para_repasse' || estado === 'em_processamento' || estado === 'aguardando_dados_pagamento') return 'alerta';
  return 'neutro';
}

const soDigitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');

export function cpfValido(valor: unknown): boolean {
  const d = soDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(d.slice(0, 9), 10) === Number(d[9]) && digito(d.slice(0, 10), 11) === Number(d[10]);
}

export function cnpjValido(valor: unknown): boolean {
  const d = soDigitos(valor);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = base.split('').reduce((acc, n, i) => acc + Number(n) * pesos[i], 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(d.slice(0, 12)) === Number(d[12]) && digito(d.slice(0, 13)) === Number(d[13]);
}

/** Mesma normalização do servidor. Devolve a chave normalizada ou a mensagem de erro. */
export function normalizarChave(tipo: string, chave: string): { ok: true; chave: string } | { ok: false; erro: string } {
  const bruto = String(chave || '').trim();
  if (!bruto) return { ok: false, erro: 'Informe a chave Pix.' };
  switch (tipo) {
    case 'cpf': {
      const d = soDigitos(bruto);
      return cpfValido(d) ? { ok: true, chave: d } : { ok: false, erro: 'CPF da chave Pix inválido.' };
    }
    case 'cnpj': {
      const d = soDigitos(bruto);
      return cnpjValido(d) ? { ok: true, chave: d } : { ok: false, erro: 'CNPJ da chave Pix inválido.' };
    }
    case 'email': {
      const e = bruto.toLowerCase();
      return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? { ok: true, chave: e } : { ok: false, erro: 'E-mail da chave Pix inválido.' };
    }
    case 'telefone': {
      let d = soDigitos(bruto);
      if (d.length === 10 || d.length === 11) d = `55${d}`;
      return /^55\d{10,11}$/.test(d) ? { ok: true, chave: `+${d}` } : { ok: false, erro: 'Celular da chave Pix inválido. Use DDD e número.' };
    }
    case 'aleatoria': {
      const a = bruto.toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(a) ? { ok: true, chave: a } : { ok: false, erro: 'Chave aleatória inválida.' };
    }
    default:
      return { ok: false, erro: 'Escolha o tipo da chave Pix.' };
  }
}

function mascarar(texto: string, inicio: number, fim: number): string {
  const s = String(texto || '');
  if (s.length <= inicio + fim) return '*'.repeat(s.length);
  return s.slice(0, inicio) + '*'.repeat(Math.min(6, s.length - inicio - fim)) + s.slice(s.length - fim);
}

export function mascararChave(tipoChave: string, chave: string): string {
  const c = String(chave || '');
  if (tipoChave === 'email') {
    const [usuario, dominio] = c.split('@');
    return `${mascarar(usuario, 1, 1)}@${dominio || ''}`;
  }
  if (tipoChave === 'telefone') return mascarar(c, 3, 4);
  if (tipoChave === 'aleatoria') return mascarar(c, 4, 4);
  return mascarar(c, 3, 2);
}

/** "há 3 h", "há 2 dias" (tempo aguardando na fila). */
export function tempoAguardando(ms: number | null | undefined): string {
  if (!ms || ms < 0) return '';
  const horas = Math.floor(ms / 3600000);
  if (horas < 1) return 'há menos de 1 h';
  if (horas < 48) return `há ${horas} h`;
  return `há ${Math.floor(horas / 24)} dias`;
}

/** "02/01/2027" a partir de "2027-01-02". */
export function diaCurto(dia: string): string {
  const [a, m, d] = String(dia).split('-');
  return d && m && a ? `${d}/${m}/${a}` : String(dia);
}

export interface ItemRepasse {
  id: string;
  vagaId: string;
  dia: string;
  tituloVaga: string | null;
  modalidade: string | null;
  valorCentavos: number;
  estado: EstadoRepasse;
  texto?: string;
  rotulo?: string;
  taxaCentavos?: number;
  profissionalUid?: string;
  profissionalNome?: string | null;
  numeroContrato?: string | null;
  liberaEmMs: number;
  aprovadoEmMs?: number | null;
  contestacao?: { motivo: string; emMs: number; resolucao: unknown } | null;
  pagoEmMs?: number | null;
  // Só a Torre:
  concluidoEmMs?: number;
  aguardandoHa?: number | null;
  beneficiario?: { versao: number; tipoChave: string; chaveMascarada: string; nomeTitular: string; documentoMascarado: string } | null;
  tentativas?: { numero: number; valorCentavos: number; dataHoraMs: number; idTransacao: string; provedor: string; conferencia: { decisao: string; motivo: string | null } | null }[];
  pagamentoEmpresa?: 'confirmado' | 'pendente';
}

export interface ResumoFila {
  pendentes: number;
  valorPendenteCentavos: number;
  emProcessamento: number;
  pagos: number;
  valorPagoCentavos: number;
  contestados: number;
  falhas: number;
  aguardando: number;
}
