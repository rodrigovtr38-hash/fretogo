// Etapa 0.5 (A4): conferência do x-signature do webhook do Mercado Pago.
import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import { conferirAssinatura, lerCabecalhoAssinatura, montarManifesto } from '../../api/_lib/assinaturaMercadoPago.js';

const SEGREDO = 'segredo-ficticio';
const hmac = (texto: string, segredo = SEGREDO) => crypto.createHmac('sha256', segredo).update(texto).digest('hex');

describe('lerCabecalhoAssinatura', () => {
  it('lê ts e v1 em qualquer ordem e com espaços', () => {
    expect(lerCabecalhoAssinatura('ts=1704908010,v1=abc')).toEqual({ ts: '1704908010', v1: 'abc' });
    expect(lerCabecalhoAssinatura(' v1=abc , ts=1 ')).toEqual({ ts: '1', v1: 'abc' });
  });
  it('recusa cabeçalho vazio ou incompleto', () => {
    expect(lerCabecalhoAssinatura('')).toBeNull();
    expect(lerCabecalhoAssinatura(undefined)).toBeNull();
    expect(lerCabecalhoAssinatura('ts=1')).toBeNull();
    expect(lerCabecalhoAssinatura('lixo')).toBeNull();
  });
});

describe('montarManifesto', () => {
  it('monta id, request-id e ts na ordem da documentação', () => {
    expect(montarManifesto({ dataId: '123', requestId: 'req', ts: '9' })).toBe('id:123;request-id:req;ts:9;');
  });
  it('data.id alfanumérico vai em minúsculas', () => {
    expect(montarManifesto({ dataId: 'ABC123', requestId: 'r', ts: '1' })).toBe('id:abc123;request-id:r;ts:1;');
  });
  it('omite as partes ausentes', () => {
    expect(montarManifesto({ dataId: '', requestId: undefined, ts: '1' })).toBe('ts:1;');
    expect(montarManifesto({ dataId: '5', requestId: '', ts: '1' })).toBe('id:5;ts:1;');
  });
});

describe('conferirAssinatura', () => {
  const v1 = hmac('id:123;request-id:req;ts:9;');

  it('sem segredo configurado: sem_segredo (não bloqueia)', () => {
    expect(conferirAssinatura({ segredo: '', xSignature: `ts=9,v1=${v1}`, xRequestId: 'req', dataId: '123' }).situacao).toBe('sem_segredo');
  });
  it('sem cabeçalho: ausente', () => {
    expect(conferirAssinatura({ segredo: SEGREDO, xSignature: undefined, xRequestId: 'req', dataId: '123' }).situacao).toBe('ausente');
  });
  it('assinatura correta: valida (também em maiúsculas)', () => {
    expect(conferirAssinatura({ segredo: SEGREDO, xSignature: `ts=9,v1=${v1}`, xRequestId: 'req', dataId: '123' }).situacao).toBe('valida');
    expect(conferirAssinatura({ segredo: SEGREDO, xSignature: `ts=9,v1=${v1.toUpperCase()}`, xRequestId: 'req', dataId: '123' }).situacao).toBe('valida');
  });
  it('qualquer parte trocada: invalida', () => {
    const base = { segredo: SEGREDO, xSignature: `ts=9,v1=${v1}`, xRequestId: 'req', dataId: '123' };
    expect(conferirAssinatura({ ...base, segredo: 'outro' }).situacao).toBe('invalida');
    expect(conferirAssinatura({ ...base, dataId: '124' }).situacao).toBe('invalida');
    expect(conferirAssinatura({ ...base, xRequestId: 'outra' }).situacao).toBe('invalida');
    expect(conferirAssinatura({ ...base, xSignature: `ts=10,v1=${v1}` }).situacao).toBe('invalida');
  });
  it('v1 malformado: invalida, sem lançar erro', () => {
    for (const assinatura of ['ts=9,v1=xyz', 'ts=9,v1=abcd', 'ts=9', 'qualquer coisa']) {
      expect(conferirAssinatura({ segredo: SEGREDO, xSignature: assinatura, xRequestId: 'req', dataId: '123' }).situacao).toBe('invalida');
    }
  });
});
