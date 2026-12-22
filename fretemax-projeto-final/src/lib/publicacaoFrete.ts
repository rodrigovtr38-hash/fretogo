// =========================================================
// NOME DO ARQUIVO: src/lib/publicacaoFrete.ts
// Etapa 1.5: regras puras da publicação de frete em nome de uma empresa e da
// lista de fretes da empresa. Sem Firebase (testes: tests/unit/publicacao-frete.test.tsx).
//
// O app só ESCOLHE a empresa. Quem decide se pode publicar, e com quais dados,
// é o servidor (criarFreteB2B + functions/lib/fretes-organizacao.js). A regra
// abaixo é uma cópia para esconder do formulário as empresas que o servidor
// recusaria; o teste compara as duas.
// =========================================================

import { temPermissaoOrganizacao } from './permissoesOrganizacao';
import { formatarDocumento, formatarTelefone, nomeDaEmpresa, type DadosOrganizacao } from './empresa';

/** Mesmo critério de motivoParaNaoPublicar (servidor). */
export function podePublicarFrete(org: Pick<DadosOrganizacao, 'meuStatus' | 'meuPapel' | 'capacidades' | 'verificacao'>): boolean {
  return org.meuStatus === 'ativo'
    && temPermissaoOrganizacao(org.meuPapel, 'operacoes.publicar')
    && org.capacidades.contrataFrete === true
    && org.verificacao.status !== 'suspensa';
}

export interface EmpresaDaPublicacao {
  id: string;
  nome: string;
  documento: string;
  telefone: string | null;
}

export function empresaDaPublicacao(org: DadosOrganizacao): EmpresaDaPublicacao {
  return {
    id: org.id,
    nome: nomeDaEmpresa(org),
    documento: formatarDocumento(org.tipoDocumento, org.documento),
    telefone: org.telefone ? formatarTelefone(org.telefone) : null,
  };
}

/** Empresas pelas quais a pessoa pode publicar, em ordem alfabética. */
export function empresasQuePublicam(orgs: Array<DadosOrganizacao | null>): EmpresaDaPublicacao[] {
  return orgs
    .filter((o): o is DadosOrganizacao => Boolean(o) && podePublicarFrete(o as DadosOrganizacao))
    .map(empresaDaPublicacao)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Empresa escolhida ao abrir o formulário:
 * - a do link (/cliente?org=<id>), se a pessoa puder publicar por ela;
 * - a única empresa, quando há só uma;
 * - nenhuma quando há várias: a pessoa escolhe.
 */
export function empresaInicial(empresas: EmpresaDaPublicacao[], pedida: string | null): string | null {
  if (pedida && empresas.some(e => e.id === pedida)) return pedida;
  if (empresas.length === 1) return empresas[0].id;
  return null;
}

// ---------------------------------------------------------
// Lista de fretes da empresa (/empresa/:orgId/fretes)
// ---------------------------------------------------------
export interface FreteDaEmpresa {
  id: string;
  status: string;
  categoria: string;
  origem: string;
  destino: string;
  valorTotal: number | null;
  criadoEmMs: number | null;
  publicadoPor: string | null;
}

const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

function emMs(valor: any): number | null {
  if (!valor) return null;
  if (typeof valor.toMillis === 'function') return valor.toMillis();
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
  if (typeof valor.seconds === 'number') return valor.seconds * 1000;
  return null;
}

/** Só o necessário para a lista: nada de PIN, telefone do motorista ou dados de pagamento. */
export function lerFreteDaEmpresa(id: string, d: Record<string, any>): FreteDaEmpresa {
  const valor = Number(d.valorTotal);
  return {
    id,
    status: texto(d.status) || 'desconhecido',
    categoria: texto(d.categoria) || texto(d.veiculo) || '',
    origem: texto(d.cidadeOrigem) || texto(d.enderecoColetaTexto) || texto(d.origem?.endereco) || 'Origem não informada',
    destino: texto(d.cidadeDestino) || texto(d.enderecoEntregaTexto) || texto(d.destino?.endereco) || 'Destino não informado',
    valorTotal: Number.isFinite(valor) ? valor : null,
    criadoEmMs: emMs(d.criadoEm) ?? emMs(d.createdAt),
    publicadoPor: texto(d.publicadoPor),
  };
}

export const ordenarFretes = (fretes: FreteDaEmpresa[]) =>
  [...fretes].sort((a, b) => (b.criadoEmMs || 0) - (a.criadoEmMs || 0));

const ROTULOS_STATUS: Record<string, { rotulo: string; tom: 'neutro' | 'ok' | 'atencao' | 'erro' }> = {
  aguardando_pagamento: { rotulo: 'Aguardando pagamento', tom: 'atencao' },
  pago: { rotulo: 'Pago', tom: 'ok' },
  agendado: { rotulo: 'Agendado', tom: 'neutro' },
  disponivel: { rotulo: 'Procurando motorista', tom: 'neutro' },
  buscando_motorista: { rotulo: 'Procurando motorista', tom: 'neutro' },
  reservado: { rotulo: 'Motorista reservado', tom: 'neutro' },
  aceito: { rotulo: 'Motorista a caminho', tom: 'ok' },
  indo_coleta: { rotulo: 'Motorista a caminho', tom: 'ok' },
  chegou_coleta: { rotulo: 'Na coleta', tom: 'ok' },
  coletando: { rotulo: 'Na coleta', tom: 'ok' },
  em_transporte: { rotulo: 'Em transporte', tom: 'ok' },
  chegou_entrega: { rotulo: 'Na entrega', tom: 'ok' },
  entregando: { rotulo: 'Na entrega', tom: 'ok' },
  entregue: { rotulo: 'Entregue', tom: 'ok' },
  finalizado: { rotulo: 'Concluído', tom: 'ok' },
  sem_motorista: { rotulo: 'Sem motorista', tom: 'erro' },
  expirado: { rotulo: 'Expirado', tom: 'erro' },
  cancelado: { rotulo: 'Cancelado', tom: 'erro' },
};

export const situacaoDoFrete = (status: string) => ROTULOS_STATUS[status] || { rotulo: 'Em andamento', tom: 'neutro' as const };

export function formatarValor(valor: number | null): string {
  if (valor === null) return '—';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
