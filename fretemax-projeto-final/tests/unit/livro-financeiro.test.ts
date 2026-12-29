// E5-2: regras puras do livro financeiro dos dois mercados.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);
const servicos = require(path.resolve(__dirname, '../../functions/lib/livro-servicos.js'));
const fretes = require(path.resolve(__dirname, '../../functions/lib/livro-fretes.js'));

const vaga = { tipo: 'ajudante', titulo: 'Descarga', politicaServicos: 'servicos-v1' };
const base = (extra: Record<string, unknown> = {}) => ({
  vagaId: 'v1', organizacaoId: 'org1', profissionalUid: 'u1', tipo: 'ajudante',
  perfil: { nome: 'Ana' }, status: 'confirmada', presenca: { completos: 0 }, ...extra,
});
const plano = (cand: Record<string, unknown>, versoes = [{ versao: 1, valorDiaria: 140, dias: 3 }], extra = {}) =>
  servicos.planoServicos({ candidaturaId: 'v1_u1', cand, vaga, versoes, ...extra });

describe('E5-2: livro de Serviços', () => {
  it('sem contrato confirmado não há registro', () => {
    expect(plano(base({ status: 'selecionada' }))).toBeNull();
    expect(plano(base({ status: 'enviada' }))).toBeNull();
    expect(plano(base({ status: 'cancelada', statusAnterior: 'selecionada' }))).toBeNull();
    expect(plano(base(), [])).toBeNull();
  });

  it('contrato assinado: 3 × R$ 140 = R$ 420 ao profissional, R$ 63 de taxa proposta, R$ 483 da empresa', () => {
    const p = plano(base());
    expect(p.lancamentos).toEqual([
      expect.objectContaining({ id: 'contratado_v1', tipo: 'contratado', profissionalCentavos: 42000, taxaCentavos: 6300, totalCentavos: 48300 }),
    ]);
    expect(p.resumo.devido).toEqual({ profissionalCentavos: 42000, taxaCentavos: 6300, totalCentavos: 48300 });
    expect(p.resumo.cobranca).toBe('sem_cobranca');
    expect(p.resumo.repasse).toBe('fora_da_plataforma');
    expect(p.resumo.politicaVersao).toBe('servicos-v1');
    expect(p.resumo.politicaStatus).toBe('proposta');
  });

  it('centavos inteiros: diária quebrada não gera fração', () => {
    const p = plano(base(), [{ versao: 1, valorDiaria: 133.33, dias: 3 }]);
    const d = p.resumo.devido;
    expect([d.profissionalCentavos, d.taxaCentavos, d.totalCentavos].every(Number.isInteger)).toBe(true);
    expect(d.profissionalCentavos + d.taxaCentavos).toBe(d.totalCentavos);
  });

  it('aditivo: só a diferença entra como lançamento novo; o primeiro não muda', () => {
    const p = plano(base(), [{ versao: 1, valorDiaria: 140, dias: 3 }, { versao: 2, valorDiaria: 150, dias: 4 }]);
    expect(p.lancamentos.map((l: { id: string }) => l.id)).toEqual(['contratado_v1', 'aditivo_v2']);
    expect(p.lancamentos[0].profissionalCentavos).toBe(42000);
    expect(p.lancamentos[1].profissionalCentavos).toBe(60000 - 42000);
    expect(p.resumo.devido.profissionalCentavos).toBe(60000);
    expect(p.resumo.versaoContrato).toBe(2);
  });

  it('aditivo que reduz: diferença negativa, nunca apaga o lançamento anterior', () => {
    const p = plano(base(), [{ versao: 1, valorDiaria: 140, dias: 3 }, { versao: 2, valorDiaria: 140, dias: 2 }]);
    expect(p.lancamentos[1].profissionalCentavos).toBe(-14000);
    expect(p.resumo.devido.profissionalCentavos).toBe(28000);
  });

  it('cancelado depois de confirmado: registra o fato, não muda o devido e pede a Torre', () => {
    const p = plano(base({ status: 'cancelada', statusAnterior: 'confirmada', presenca: { completos: 1 } }));
    const c = p.lancamentos.find((l: { id: string }) => l.id === 'cancelamento');
    expect(c).toMatchObject({ profissionalCentavos: 0, totalCentavos: 0, dias: 1 });
    expect(c.sugerido.profissionalCentavos).toBe(14000);
    expect(p.resumo.devido.profissionalCentavos).toBe(42000);
    expect(p.resumo.pendencias).toContain('cancelado_apos_confirmar');
  });

  it('conclusão com dias faltando: pendência para a Torre; completa: sem divergência', () => {
    const faltando = plano(base({ status: 'concluida', presenca: { completos: 2 } }));
    expect(faltando.resumo.pendencias).toContain('dias_divergentes');
    expect(faltando.lancamentos.find((l: { id: string }) => l.id === 'conclusao').sugerido.profissionalCentavos).toBe(28000);
    const completa = plano(base({ status: 'concluida', presenca: { completos: 3 } }));
    expect(completa.resumo.pendencias).not.toContain('dias_divergentes');
  });

  it('documento fiscal: pendente, em conferência, conferido e recusado', () => {
    const f = (documentoFiscal?: unknown) => plano(base({ status: 'concluida', presenca: { completos: 3 }, documentoFiscal })).resumo;
    expect(f().fiscal).toBe('pendente');
    expect(f().pendencias).toContain('documento_fiscal');
    expect(f({ status: 'em_conferencia' }).fiscal).toBe('em_conferencia');
    expect(f({ status: 'recusado' }).pendencias).toContain('documento_fiscal');
    expect(f({ status: 'conferido' }).fiscal).toBe('conferido');
    expect(f({ status: 'conferido' }).pendencias).toEqual([]);
    expect(plano(base()).resumo.fiscal).toBe('nao_exigido_ainda');
  });

  it('cobrança e repasse são estados separados (caminhos preparados para a E5-3)', () => {
    const r = (o: Record<string, unknown>) => servicos.estadoDoRepasse({ diasPrevistos: 3, diasCompletos: 3, cancelado: false, status: 'confirmada', ...o });
    expect(r({ cobranca: 'sem_cobranca' })).toBe('fora_da_plataforma');
    expect(r({ cobranca: 'pendente' })).toBe('aguardando_execucao');
    expect(r({ cobranca: 'pendente', status: 'concluida' })).toBe('aguardando_pagamento');
    expect(r({ cobranca: 'recebida', status: 'concluida' })).toBe('a_repassar');
    expect(r({ cobranca: 'recebida', status: 'concluida', diasCompletos: 2 })).toBe('em_analise');
    expect(r({ cobranca: 'recebida', status: 'concluida', repasse: 'pago' })).toBe('pago');
    expect(r({ cobranca: 'estornada' })).toBe('nao_se_aplica');
  });

  it('vaga sem diária (motorista sem veículo): registro sem valores', () => {
    const p = plano(base({ tipo: 'motorista' }), [{ versao: 1, valorDiaria: null as unknown as number, dias: 2 }]);
    expect(p.resumo.semDiaria).toBe(true);
    expect(p.lancamentos).toEqual([]);
    expect(p.resumo.devido.totalCentavos).toBe(0);
  });

  it('a chave muda só quando algo financeiro muda (o servidor não regrava à toa)', () => {
    const a = plano(base()).resumo.chave;
    expect(plano(base()).resumo.chave).toBe(a);
    expect(plano(base({ presenca: { completos: 1 } })).resumo.chave).not.toBe(a);
    // Exclusão de conta: o nome anônimo muda a chave e o registro é regravado.
    expect(plano(base({ perfil: { nome: 'Conta excluída' } })).resumo.chave).not.toBe(a);
  });

  it('o profissional nunca vê taxa, total ou política', () => {
    const p = plano(base());
    const v = servicos.paraProfissional(p.resumo, p.lancamentos);
    const texto = JSON.stringify(v);
    expect(v.resumo.devidoCentavos).toBe(42000);
    expect(texto).not.toMatch(/taxa|total|politica|6300|48300/i);
    const e = servicos.paraEmpresa(p.resumo, p.lancamentos);
    expect(e.resumo.devido.taxaCentavos).toBe(6300);
    expect(e.resumo).not.toHaveProperty('chave');
  });
});

describe('E5-2: livro de Fretes (leitura dos campos atuais, sem recalcular)', () => {
  const frete = (extra: Record<string, unknown> = {}) => ({
    clienteId: 'c1', organizacaoId: 'org1', motoristaId: 'm1', status: 'em_transporte',
    valorTotal: 1000, valorPedagio: 50, taxaFreto: 20, valorComissao: 190, valorMotorista: 810,
    pagamentoStatus: 'aprovado', pagamentoId: 'mp123', pagoEm: new Date('2026-12-01T10:00:00Z'), ...extra,
  });

  it('usa exatamente os valores gravados no frete (em centavos)', () => {
    const { resumo } = fretes.projecaoFrete('f1', frete());
    expect(resumo).toMatchObject({ brutoCentavos: 100000, pedagioCentavos: 5000, taxaCentavos: 19000, motoristaCentavos: 81000, taxaPercentual: 20 });
    expect(resumo.tarifaMeioPagamentoCentavos).toBeNull();
  });

  it('cobrança: pendente, recusada, recebida, estorno em análise, estornada, cancelada', () => {
    const c = (o: Record<string, unknown>) => fretes.estadoDaCobranca(frete(o));
    expect(c({ pagamentoStatus: undefined, status: 'aguardando_pagamento' })).toBe('pendente');
    expect(c({ pagamentoStatus: 'recusado', status: 'aguardando_pagamento' })).toBe('recusada');
    expect(c({})).toBe('recebida');
    expect(c({ statusReembolso: 'manual_review', reembolsado: true })).toBe('em_analise');
    expect(c({ reembolsado: true, pagamentoStatus: 'reembolsado', status: 'cancelado' })).toBe('estornada');
    expect(c({ pagamentoStatus: undefined, status: 'cancelado' })).toBe('cancelada');
  });

  it('repasse: aguardando entrega, a repassar, repassado; independente da cobrança', () => {
    expect(fretes.projecaoFrete('f1', frete()).resumo.repasse).toBe('aguardando_execucao');
    expect(fretes.projecaoFrete('f1', frete({ status: 'entregue', liquidadoEm: new Date() })).resumo.repasse).toBe('a_repassar');
    const pago = fretes.projecaoFrete('f1', frete({ status: 'entregue', liquidadoEm: new Date(), repasseEfetuado: true, repasseData: new Date() }));
    expect(pago.resumo.repasse).toBe('pago');
    expect(pago.lancamentos.map((l: { tipo: string }) => l.tipo)).toEqual(['contratado', 'recebimento', 'entrega', 'repasse']);
    expect(fretes.projecaoFrete('f1', frete({ pagamentoStatus: undefined, status: 'aguardando_pagamento' })).resumo.repasse).toBe('aguardando_pagamento');
  });

  it('estorno vira lançamento negativo, sem apagar o recebimento', () => {
    const p = fretes.projecaoFrete('f1', frete({ reembolsado: true, pagamentoStatus: 'reembolsado', status: 'cancelado', statusReembolso: 'approved' }));
    expect(p.lancamentos.map((l: { tipo: string }) => l.tipo)).toEqual(['contratado', 'recebimento', 'estorno']);
    expect(p.lancamentos[2].brutoCentavos).toBe(-100000);
    expect(p.resumo.repasse).toBe('nao_se_aplica');
  });

  it('frete antigo sem campos: não quebra, mostra nulo', () => {
    const p = fretes.projecaoFrete('f0', { status: 'cancelado' });
    expect(p.resumo.brutoCentavos).toBeNull();
    expect(p.resumo.cobranca).toBe('cancelada');
    expect(p.lancamentos).toEqual([]);
  });

  it('empresa não vê a comissão nem o valor do motorista; motorista não vê o recebimento da empresa', () => {
    const p = fretes.projecaoFrete('f1', frete());
    const e = fretes.paraEmpresa(p);
    expect(JSON.stringify(e)).not.toMatch(/taxa|motoristaCentavos|clienteId|motoristaId/);
    expect(e.resumo.brutoCentavos).toBe(100000);
    const m = fretes.paraMotorista(p);
    expect(m.resumo.motoristaCentavos).toBe(81000);
    expect(JSON.stringify(m)).not.toMatch(/brutoCentavos|taxa|recebimento/);
  });

  it('os dois livros nunca se misturam: mercados e estados próprios', () => {
    expect(servicos.MERCADO).toBe('servicos');
    expect(fretes.MERCADO).toBe('fretes');
    expect(Object.keys(fretes.ESTADOS_COBRANCA)).not.toContain('sem_cobranca');
    expect(Object.keys(servicos.ESTADOS_COBRANCA)).not.toContain('recusada');
  });
});
