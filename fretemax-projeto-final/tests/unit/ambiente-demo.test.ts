// O modo de demonstração só liga com a variável E em localhost: nunca na Vercel.
import { describe, it, expect } from 'vitest';
import { modoDemoAtivo, CONTAS_DEMO, cidadeDemo } from '../../src/lib/ambienteDemo';

describe('ambiente de demonstração', () => {
  it('desligado sem a variável, mesmo em localhost', () => {
    expect(modoDemoAtivo({}, 'localhost')).toBe(false);
    expect(modoDemoAtivo({ VITE_USE_EMULATORS: 'false' }, '127.0.0.1')).toBe(false);
  });
  it('desligado fora de localhost, mesmo com a variável', () => {
    for (const host of ['www.fretogo.com.br', 'fretogo.com.br', 'fretogo-git-x.vercel.app', '192.168.0.10']) {
      expect(modoDemoAtivo({ VITE_USE_EMULATORS: 'true' }, host)).toBe(false);
    }
  });
  it('ligado só com a variável em localhost', () => {
    expect(modoDemoAtivo({ VITE_USE_EMULATORS: 'true' }, 'localhost')).toBe(true);
    expect(modoDemoAtivo({ VITE_USE_EMULATORS: 'true' }, '127.0.0.1')).toBe(true);
  });
  it('contas fictícias usam só o domínio reservado exemplo.test', () => {
    expect(CONTAS_DEMO.length).toBe(5);
    for (const c of CONTAS_DEMO) expect(c.email.endsWith('@exemplo.test')).toBe(true);
  });

  it('cidades fixas do demo (sem Google Maps): acento e caixa não importam; cidade fora da tabela não inventa coordenada', () => {
    expect(cidadeDemo('São Paulo', 'sp')).toEqual({ lat: -23.5505, lng: -46.6333 });
    expect(cidadeDemo(' campinas ', 'SP')).toEqual({ lat: -22.9071, lng: -47.0632 });
    expect(cidadeDemo('Campinas', 'MG')).toBeNull();
    expect(cidadeDemo('Manaus', 'AM')).toBeNull();
  });
});
