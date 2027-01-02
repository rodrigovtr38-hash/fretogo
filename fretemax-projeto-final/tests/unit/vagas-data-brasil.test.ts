// Correção: a data de "hoje" das vagas é a do Brasil, não a do UTC.
// Às 22h16 de 01/01 em São Paulo o UTC já é 02/01: a vaga de hoje era recusada.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

import * as appAj from '../../src/lib/vagasAjudante';
import * as appMo from '../../src/lib/vagasMotorista';

const require = createRequire(import.meta.url);
const aj = require(path.resolve(__dirname, '../../functions/lib/vagas-ajudante.js'));
const mo = require(path.resolve(__dirname, '../../functions/lib/vagas-motorista.js'));

const NOITE = new Date('2027-01-02T01:16:00Z');
const HOJE_SP = '2027-01-01';
const ONTEM_SP = '2026-12-31';
const TODOS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'] as const;
const erroDe = (fn: () => unknown) => { try { fn(); return null; } catch (e: any) { return String(e.message); } };

describe('vagas: hoje no fuso do Brasil', () => {
  it('ajudante: vaga de hoje às 22 h é aceita; a de ontem é recusada', () => {
    const f = (d: string): appAj.FormularioVagaAjudante => ({
      ...appAj.VAGA_AJUDANTE_VAZIA, titulo: 'Descarga', descricao: 'Caixas', funcoes: ['carga_descarga'], quantidade: '1',
      cidade: 'Campinas', uf: 'SP', lat: -22.9071, lng: -47.0632, endereco: 'Rua A, 1', inicio: d, fim: d,
      diasDaSemana: [...TODOS], alimentacao: 'fornecida', transporte: 'nao_fornecido', epis: [], valorDiaria: '150',
      segmento: 'industria', esforco: 'intenso',
    });
    expect(erroDe(() => aj.validarVagaAjudante(appAj.vagaAjudanteDoFormulario(f(HOJE_SP)), NOITE))).toBeNull();
    expect(erroDe(() => aj.validarVagaAjudante(appAj.vagaAjudanteDoFormulario(f(ONTEM_SP)), NOITE))).toMatch(/já passou/);
  });
  it('motorista sem veículo: mesma regra', () => {
    const f = (d: string): appMo.FormularioVaga => ({
      ...appMo.VAGA_VAZIA, titulo: 'Vaga', categoria: 'truck', composicao: 'rigido', pbtKg: '23000', cidade: 'Guarulhos', uf: 'SP',
      endereco: 'Rua A, 1', inicio: d, fim: d, quantidade: '1', experienciaMinimaAnos: '0',
    });
    expect(erroDe(() => mo.validarVagaMotorista(appMo.vagaDoFormulario(f(HOJE_SP)), NOITE))).toBeNull();
    expect(erroDe(() => mo.validarVagaMotorista(appMo.vagaDoFormulario(f(ONTEM_SP)), NOITE))).toMatch(/já passou/);
  });
});
