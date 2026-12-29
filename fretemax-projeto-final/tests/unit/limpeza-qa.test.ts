// ADMIN-1: regra pura de quais fretes a limpeza de testes pode apagar.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);
const r = require(path.resolve(__dirname, '../../functions/lib/limpeza-qa.js'));

describe('decidirLimpeza', () => {
  it('frete sem a marca de teste nunca sai, pago ou não (o bug do antigo "Zerar QA")', () => {
    expect(r.decidirLimpeza({ status: 'aguardando_pagamento' })).toBe('nao_e_teste');
    expect(r.decidirLimpeza({ transactionId: '' })).toBe('nao_e_teste');
    expect(r.decidirLimpeza({ transactionId: 'QA_BYPASS_x' })).toBe('nao_e_teste');
    expect(r.decidirLimpeza({ isQA: 'true' })).toBe('nao_e_teste');
    expect(r.decidirLimpeza(null)).toBe('nao_e_teste');
  });
  it('teste sem pagamento ou com pagamento simulado sai', () => {
    expect(r.decidirLimpeza({ isQA: true })).toBe('apagar');
    expect(r.decidirLimpeza({ isQAFreight: true, transactionId: null })).toBe('apagar');
    expect(r.decidirLimpeza({ isQA: true, transactionId: 'QA_BYPASS_1', pagamentoId: 'QA_BYPASS_1' })).toBe('apagar');
  });
  it('teste com qualquer identificador de pagamento real fica', () => {
    expect(r.decidirLimpeza({ isQA: true, transactionId: '123' })).toBe('pagamento_real');
    expect(r.decidirLimpeza({ isQA: true, transactionId: 'QA_BYPASS_1', pagamentoId: '999' })).toBe('pagamento_real');
  });
});

import { textoDaSimulacao, textoDoResultado, PALAVRA_CONFIRMACAO } from '../../src/lib/limpezaTeste';

describe('textos da limpeza na Torre', () => {
  it('simulação diz quantos saem, que fretes reais nunca entram e os preservados', () => {
    const t = textoDaSimulacao({ simulacao: true, apagaveis: 3, preservados: [{ id: 'x', motivo: 'm' }], limite: 200 });
    expect(t).toMatch(/3 frete\(s\) de teste/);
    expect(t).toMatch(/Fretes reais nunca entram/);
    expect(t).toMatch(/1 frete\(s\) de teste com pagamento real/);
    expect(textoDaSimulacao({ simulacao: true, apagaveis: 200, preservados: [], limite: 200 })).toMatch(/no máximo 200/);
    expect(textoDaSimulacao({ simulacao: true, apagaveis: 0, preservados: [], limite: 200 })).toMatch(/^Nenhum frete de teste/);
  });
  it('resultado cita a auditoria; a palavra de confirmação é a mesma do servidor', () => {
    expect(textoDoResultado({ simulacao: false, apagados: 2, preservados: [], limite: 200 })).toMatch(/auditoria/);
    expect(PALAVRA_CONFIRMACAO).toBe('ZERAR');
  });
});
