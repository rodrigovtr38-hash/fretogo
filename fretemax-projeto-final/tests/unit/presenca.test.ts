// =========================================================
// CONT-2: regras puras da presença comprovada (functions/lib/presenca.js) e a
// cópia do app (src/lib/contrato.ts): raio de chegada, precisão mínima do GPS,
// PIN de entrada (hash, validade, uso único, tentativas) e "Estou a caminho".
// O servidor de verdade é testado em tests/integracao/presenca.test.ts.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import * as app from '../../src/lib/contrato';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/presenca.js'));

const BOA = { lat: -22.9, lng: -47.06, precisao: 15 };

describe('cópia das regras de presença CONT-2 (app × servidor)', () => {
  it('mesmos números provisórios', () => {
    expect(app.RAIO_CHEGADA_M).toBe(servidor.RAIO_CHEGADA_M);
    expect(app.PRECISAO_MAXIMA_M).toBe(servidor.PRECISAO_MAXIMA_M);
    expect(app.PIN_DIGITOS).toBe(servidor.PIN_DIGITOS);
    expect(app.DISTANCIA_DE_ALERTA_M).toBe(servidor.RAIO_CHEGADA_M);
  });

  it('mesmo motivo de recusa da posição em todos os casos', () => {
    const casos = [];
    for (const tipo of ['entrada', 'saida'] as const) {
      for (const posicao of [null, BOA, { ...BOA, precisao: null }, { ...BOA, precisao: 150 }, { ...BOA, precisao: 151 }, { ...BOA, precisao: 1500 }]) {
        for (const distanciaMetros of [null, 0, 300, 301, 2000, 12500]) casos.push({ tipo, posicao, distanciaMetros });
      }
    }
    for (const c of casos) expect(app.motivoPosicaoRecusada(c as any)).toBe(servidor.motivoPosicaoRecusada(c));
  });
});

describe('posição (servidor)', () => {
  it('entrada: exige posição precisa dentro do raio; saída: só posição precisa', () => {
    expect(servidor.motivoPosicaoRecusada({ tipo: 'entrada', posicao: BOA, distanciaMetros: 300 })).toBeNull();
    expect(servidor.motivoPosicaoRecusada({ tipo: 'entrada', posicao: BOA, distanciaMetros: 301 })).toMatch(/301 m do local/);
    expect(servidor.motivoPosicaoRecusada({ tipo: 'entrada', posicao: BOA, distanciaMetros: 12500 })).toMatch(/12,5 km/);
    expect(servidor.motivoPosicaoRecusada({ tipo: 'entrada', posicao: BOA, distanciaMetros: null })).toMatch(/ainda não marcou o ponto de chegada/);
    expect(servidor.motivoPosicaoRecusada({ tipo: 'entrada', posicao: null, distanciaMetros: null })).toMatch(/permita a localização/);
    expect(servidor.motivoPosicaoRecusada({ tipo: 'saida', posicao: { ...BOA, precisao: 151 }, distanciaMetros: 10 })).toMatch(/precisão de 151 m/);
    expect(servidor.motivoPosicaoRecusada({ tipo: 'saida', posicao: BOA, distanciaMetros: 5000 })).toBeNull();
    expect(servidor.foraDoRaio(5000)).toBe(true);
    expect(servidor.foraDoRaio(300)).toBe(false);
    expect(servidor.foraDoRaio(null)).toBe(false);
  });
});

describe('ponto de chegada (servidor)', () => {
  const contratos = require(path.resolve(__dirname, '../../functions/lib/contratos.js'));
  const validar = (ponto: unknown, referencia: any = null) => servidor.validarPontoChegada(ponto, { referencia, distanciaMetros: contratos.distanciaMetros });
  it('endereço ou aparelho; no Brasil; aparelho só com GPS preciso; perto da cidade da vaga', () => {
    expect(validar({ lat: -23.123456, lng: -46.654321, origem: 'endereco' })).toEqual({ lat: -23.12346, lng: -46.65432, precisao: null, origem: 'endereco' });
    expect(validar({ lat: -23.1, lng: -46.6, origem: 'aparelho', precisao: 150 }).precisao).toBe(150);
    expect(() => validar({ lat: -23.1, lng: -46.6, origem: 'aparelho', precisao: 151 })).toThrow(/GPS está fraco/);
    expect(() => validar({ lat: -23.1, lng: -46.6, origem: 'aparelho' })).toThrow(/GPS está fraco/);
    expect(() => validar({ lat: 48.85, lng: 2.35, origem: 'endereco' })).toThrow(/no Brasil/);
    expect(() => validar({ lat: -23.1, lng: -46.6 })).toThrow(/como o ponto foi marcado/);
    expect(() => validar(null)).toThrow(servidor.ErroPresenca);
    expect(() => validar({ lat: -23.1, lng: -46.6, origem: 'endereco', nome: 'x' })).toThrow(/inválido/);
    expect(() => validar({ lat: -25.43, lng: -49.27, origem: 'endereco' }, { lat: -23.55, lng: -46.63 })).toThrow(/mais de 100 km/);
    expect(validar({ lat: -23.5, lng: -46.7, origem: 'endereco' }, { lat: -23.55, lng: -46.63 }).origem).toBe('endereco');
  });
});

describe('PIN de entrada (servidor)', () => {
  const agora = Date.parse('2027-03-10T13:00:00Z');
  const novo = (pin = '482913') => servidor.novoRegistroDePin({ pin, dia: '2027-03-10', agora, geradoPor: 'dono' });

  it('gera 6 dígitos e guarda só o hash com sal (dois registros do mesmo PIN não coincidem)', () => {
    for (let i = 0; i < 50; i += 1) expect(servidor.gerarPin()).toMatch(/^\d{6}$/);
    const a = novo();
    const b = novo();
    expect(JSON.stringify(a)).not.toContain('482913');
    expect(a.hash).not.toBe(b.hash);
    expect(a).toMatchObject({ dia: '2027-03-10', tentativas: 0, usadoEmMs: null, expiraEmMs: agora + 2 * 3600 * 1000, geradoPor: 'dono' });
  });

  it('confere: certo, errado (conta tentativa), formato, outro dia, usado, vencido, bloqueado', () => {
    const r = novo();
    const conferir = (registro: any, pin: unknown, momento = agora + 1000) => servidor.conferirPin(registro, pin, { dia: '2027-03-10', agora: momento });
    expect(conferir(r, '482913')).toEqual({ motivo: null, contarTentativa: false });
    expect(conferir(r, '482914')).toEqual({ motivo: 'PIN incorreto. Restam 4 tentativa(s).', contarTentativa: true });
    expect(conferir({ ...r, tentativas: 4 }, '000000').motivo).toMatch(/bloqueado/);
    expect(conferir({ ...r, tentativas: 5 }, '482913')).toEqual({ motivo: 'Muitas tentativas erradas. Peça um novo PIN à empresa.', contarTentativa: false });
    expect(conferir(r, '48291').contarTentativa).toBe(false);
    expect(conferir(r, 482913).motivo).toMatch(/6 números/);
    expect(conferir(null, '482913').motivo).toMatch(/ainda não gerou/);
    expect(conferir({ ...r, dia: '2027-03-09' }, '482913').motivo).toMatch(/não vale para hoje/);
    expect(conferir({ ...r, usadoEmMs: agora }, '482913').motivo).toMatch(/já foi usado/);
    expect(conferir(r, '482913', agora + 2 * 3600 * 1000 + 1).motivo).toMatch(/venceu/);
    expect(conferir(r, '482913', agora + 2 * 3600 * 1000).motivo).toBeNull();
  });
});

describe('"Estou a caminho" (servidor)', () => {
  const agora = 1_000_000;
  const ativo = { ativo: true, iniciadoEmMs: agora, expiraEmMs: agora + servidor.DESLOCAMENTO_DURACAO_MS, atualizadoEmMs: agora };
  it('começa a qualquer hora antes da entrada; atualizar e parar só com acompanhamento ativo', () => {
    const m = (acao: string, deslocamento: any, registroDoDia: any = null, momento = agora) => servidor.motivoDeslocamentoRecusado({ acao, deslocamento, registroDoDia, agora: momento });
    expect(m('iniciar', null)).toBeNull();
    expect(m('iniciar', null, { entrada: { hora: '07:00' } })).toMatch(/já foi registrada/);
    expect(m('atualizar', null)).toMatch(/não está ativo/);
    expect(m('parar', { ...ativo, ativo: false })).toMatch(/não está ativo/);
    expect(m('atualizar', ativo)).toBeNull();
    expect(m('atualizar', ativo, null, ativo.expiraEmMs + 1)).toMatch(/terminou/);
    expect(m('parar', ativo, null, ativo.expiraEmMs + 1)).toBeNull();
    expect(m('voar', ativo)).toBe('Ação inválida.');
  });
  it('limite de 4 h e uma gravação por minuto', () => {
    expect(servidor.DESLOCAMENTO_DURACAO_MS).toBe(4 * 3600 * 1000);
    expect(servidor.atualizacaoCedoDemais(ativo, agora + 59_999)).toBe(true);
    expect(servidor.atualizacaoCedoDemais(ativo, agora + 60_000)).toBe(false);
    expect(servidor.atualizacaoCedoDemais(null, agora)).toBe(false);
  });

  it('limpeza do trajeto vencido (CONT-2b): tira posição e distância, guarda horários; repetir não muda nada', () => {
    const agora = 1_700_000_000_000;
    const ativo = { ativo: true, iniciadoEmMs: agora - 5 * 3600_000, expiraEmMs: agora - 3600_000, atualizadoEmMs: agora - 3700_000, posicao: { lat: -23, lng: -46, precisao: 10 }, distanciaMetros: 800, encerradoPor: null, encerradoEmMs: null };
    const limpo = servidor.deslocamentoEncerradoPorPrazo(ativo, agora);
    expect(limpo).toEqual({ ...ativo, ativo: false, posicao: null, distanciaMetros: null, encerradoPor: 'prazo', encerradoEmMs: agora });
    expect(servidor.deslocamentoEncerradoPorPrazo(limpo, agora + 1)).toBeNull();
    // Ainda no prazo, sem trajeto ou já encerrado sem posição: nada a fazer.
    expect(servidor.deslocamentoEncerradoPorPrazo({ ...ativo, expiraEmMs: agora + 1 }, agora)).toBeNull();
    expect(servidor.deslocamentoEncerradoPorPrazo(null, agora)).toBeNull();
    expect(servidor.deslocamentoEncerradoPorPrazo({ ativo: false, posicao: null, distanciaMetros: null, encerradoPor: 'chegada' }, agora)).toBeNull();
    // Encerrado mas com posição esquecida (dado antigo): a posição sai e o motivo original fica.
    expect(servidor.deslocamentoEncerradoPorPrazo({ ativo: false, posicao: { lat: 1, lng: 1 }, encerradoPor: 'profissional', encerradoEmMs: 5, expiraEmMs: agora + 10 }, agora))
      .toMatchObject({ posicao: null, encerradoPor: 'profissional', encerradoEmMs: 5 });
    expect(servidor.idDeslocamentoAtivo('vaga_uid', '2027-01-04')).toBe('vaga_uid_2027-01-04');
  });
});
