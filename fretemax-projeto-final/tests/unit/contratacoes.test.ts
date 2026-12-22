// =========================================================
// Fase E3 (T3): modelo das contratações por período (functions/lib/contratacoes.js).
// =========================================================

import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const c = require('../../functions/lib/contratacoes.js');
const capacidades = require('../../functions/lib/capacidades.js');

describe('tipos de vaga', () => {
  it('cada tipo exige uma atividade da pessoa e uma capacidade da empresa que existem', () => {
    expect(Object.keys(c.TIPOS_VAGA)).toEqual(['motorista', 'ajudante']);
    for (const tipo of Object.values(c.TIPOS_VAGA) as Array<{ capacidade: string }>) {
      expect(capacidades.CAPACIDADES).toContain(tipo.capacidade);
    }
    expect(c.TIPOS_VAGA.ajudante.atividadeExigida).toBe('prestador');
    expect(c.TIPOS_VAGA.motorista.atividadeExigida).toBe('motoristaSemVeiculo');
  });
});

describe('estados', () => {
  it('toda transição aponta para um estado conhecido; estados finais não saem', () => {
    for (const [de, paras] of Object.entries(c.TRANSICOES_VAGA) as Array<[string, string[]]>) {
      expect(c.ESTADOS_VAGA).toContain(de);
      for (const para of paras) expect(c.ESTADOS_VAGA).toContain(para);
    }
    for (const [de, paras] of Object.entries(c.TRANSICOES_CANDIDATURA) as Array<[string, string[]]>) {
      expect(c.ESTADOS_CANDIDATURA).toContain(de);
      for (const para of paras) expect(c.ESTADOS_CANDIDATURA).toContain(para);
    }
    for (const final of ['concluida', 'cancelada']) expect(c.TRANSICOES_VAGA[final]).toEqual([]);
    for (const final of ['recusada', 'desistiu', 'cancelada']) expect(c.TRANSICOES_CANDIDATURA[final]).toEqual([]);
  });

  it('ciclo da vaga e da candidatura', () => {
    expect(c.podeMudarVaga('rascunho', 'aberta')).toBe(true);
    expect(c.podeMudarVaga('aberta', 'em_execucao')).toBe(false);
    expect(c.podeMudarVaga('preenchida', 'aberta')).toBe(true);
    expect(c.podeMudarVaga('concluida', 'aberta')).toBe(false);
    expect(c.podeMudarVaga('inventado', 'aberta')).toBe(false);
    expect(c.podeMudarCandidatura('enviada', 'selecionada')).toBe(true);
    expect(c.podeMudarCandidatura('enviada', 'confirmada')).toBe(false);
    expect(c.podeMudarCandidatura('recusada', 'selecionada')).toBe(false);
  });

  it('só selecionado e confirmado veem o endereço (igual às regras do Firestore)', () => {
    expect([...c.CANDIDATURA_COM_ENDERECO]).toEqual(['selecionada', 'confirmada']);
  });
});

describe('id da candidatura', () => {
  it('uma por pessoa por vaga; recusa ids com barra ou vazios', () => {
    expect(c.idCandidatura('vaga1', 'uid9')).toBe('vaga1_uid9');
    for (const [v, u] of [['', 'u'], ['v', ''], ['a/b', 'u'], ['v', 'u/x'], ['v', '../x']]) {
      expect(() => c.idCandidatura(v, u)).toThrow();
    }
  });
});
