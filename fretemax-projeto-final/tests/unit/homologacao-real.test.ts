// =========================================================
// scripts/homologacao-real.mjs: travas do roteiro que roda na homologação real.
// =========================================================
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
// @ts-expect-error script .mjs sem tipos
import * as r from '../../scripts/homologacao-real.mjs';

const TEXTO = fs.readFileSync(path.resolve(__dirname, '../../scripts/homologacao-real.mjs'), 'utf8');

describe('homologacao-real.mjs', () => {
  it('só aceita o projeto de homologação', () => {
    expect(r.conferirDestino()).toBe(true);
    expect(() => r.conferirDestino('fretemax-4b257')).toThrow(/recusado/);
    expect(() => r.conferirDestino('outro-projeto')).toThrow(/recusado/);
    expect(() => r.conferirDestino(r.PROJETO, 'chave-ruim')).toThrow(/Chave/);
    expect(TEXTO).not.toMatch(/fretemax-4b257\.cloudfunctions|projects\/fretemax-4b257/);
  });

  it('contas fictícias, uma por perfil, no domínio reservado para testes', () => {
    expect(r.PERFIS).toEqual(['torre', 'empresa', 'transportador', 'motorista', 'ajudante']);
    for (const p of r.PERFIS) expect(r.email(p)).toMatch(/^[a-z]+-hml@exemplo\.test$/);
  });

  it('nenhuma senha no código e nenhum acesso de administrador', () => {
    expect(TEXTO).toMatch(/HML_SENHA/);
    expect(TEXTO).not.toMatch(/firebase-admin|setCustomUserClaims|GOOGLE_APPLICATION_CREDENTIALS/);
  });

  it('converte valores para o Firestore e lê as permissões do token', () => {
    expect(r.campo({ a: 1, b: 'x', c: [true], d: null, e: 1.5 })).toEqual({ mapValue: { fields: {
      a: { integerValue: '1' }, b: { stringValue: 'x' }, c: { arrayValue: { values: [{ booleanValue: true }] } }, d: { nullValue: null }, e: { doubleValue: 1.5 },
    } } });
    const token = ['x', Buffer.from(JSON.stringify({ admin: true })).toString('base64url'), 'y'].join('.');
    expect(r.claimsDoToken(token)).toEqual({ admin: true });
    expect(r.claimsDoToken('lixo')).toEqual({});
  });

  it('data de hoje no fuso de São Paulo, no formato do servidor', () => {
    expect(r.hojeSP()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
