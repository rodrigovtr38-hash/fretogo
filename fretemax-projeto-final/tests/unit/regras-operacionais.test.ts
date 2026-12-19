// =========================================================
// Etapa 0.3: testes das regras operacionais puras
// (functions/lib/regras-operacionais.js) e da cópia usada pelo app
// (src/lib/categoriasVeiculo.ts). Não acessa Firebase nem rede.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';
import * as app from '../../src/lib/categoriasVeiculo';

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));
const regras = requireFn('./lib/regras-operacionais.js');

// Mesma tabela de capacidade do servidor (VEHICLE_WEIGHT_LIMITS em functions/index.js).
const LIMITES = {
  moto: 30,
  carro: 250, carro_pequeno: 250,
  utilitarios: 800, utilitario: 800,
  toco: 4000,
  truck: 12000,
  carreta: 30000, carreta_ls: 30000,
  bitrem: 45000, bi_trem_cegonha: 45000,
};

const SETE_CATEGORIAS = ['moto', 'carro', 'utilitarios', 'toco', 'truck', 'carreta', 'bitrem'];

describe('gerarPin (correção 1: PIN de coleta)', () => {
  it('gera PIN numérico de 4 dígitos entre 1000 e 9999', () => {
    for (let i = 0; i < 500; i++) {
      const pin = regras.gerarPin();
      expect(pin).toMatch(/^\d{4}$/);
      expect(Number(pin)).toBeGreaterThanOrEqual(1000);
      expect(Number(pin)).toBeLessThanOrEqual(9999);
    }
  });

  it('não repete sempre o mesmo valor', () => {
    const pins = new Set(Array.from({ length: 200 }, () => regras.gerarPin()));
    expect(pins.size).toBeGreaterThan(50);
  });
});

describe('compatibilidade de categoria (correção 5)', () => {
  it('cada uma das sete categorias aceita apenas a própria categoria', () => {
    for (const frete of SETE_CATEGORIAS) {
      for (const motorista of SETE_CATEGORIAS) {
        expect(regras.categoriasCompativeis(frete, motorista)).toBe(frete === motorista);
      }
    }
  });

  it('aceita nomes equivalentes da mesma categoria e ignora caixa e acento', () => {
    expect(regras.categoriasCompativeis('carreta_ls', 'carreta')).toBe(true);
    expect(regras.categoriasCompativeis('utilitario', 'Utilitarios')).toBe(true);
    expect(regras.categoriasCompativeis(' CARRO ', 'carro_pequeno')).toBe(true);
    expect(regras.categoriasCompativeis('utilitários', 'utilitarios')).toBe(true);
  });

  it('recusa categoria vazia ou desconhecida', () => {
    expect(regras.categoriasCompativeis('', 'carro')).toBe(false);
    expect(regras.categoriasCompativeis('carro', undefined)).toBe(false);
    expect(regras.categoriasCompativeis('caminhao', 'truck')).toBe(false);
  });
});

describe('validarCompatibilidadeAceite (correção 5)', () => {
  it('aprova categoria igual com peso dentro da capacidade', () => {
    expect(regras.validarCompatibilidadeAceite({ categoria: 'truck', pesoKg: 8000 }, { categoria: 'truck' }, LIMITES))
      .toEqual({ ok: true });
  });

  it('recusa categoria diferente, mesmo de veículo maior', () => {
    const r = regras.validarCompatibilidadeAceite({ categoria: 'toco', pesoKg: 1000 }, { categoria: 'carreta' }, LIMITES);
    expect(r).toMatchObject({ ok: false, motivo: 'categoria_incompativel' });
  });

  it('recusa peso acima da capacidade da categoria do motorista', () => {
    const r = regras.validarCompatibilidadeAceite({ categoria: 'carro', peso: '300' }, { categoria: 'carro' }, LIMITES);
    expect(r).toMatchObject({ ok: false, motivo: 'peso_excedido' });
  });

  it('lê peso em formato brasileiro', () => {
    expect(regras.lerPesoKg({ peso: '1.250,5 kg' })).toBe(1250.5);
    expect(regras.lerPesoKg({ pesoKg: 30 })).toBe(30);
    expect(regras.lerPesoKg({})).toBeNull();
  });

  it('recusa motorista sem categoria cadastrada e frete sem categoria válida', () => {
    expect(regras.validarCompatibilidadeAceite({ categoria: 'moto' }, {}, LIMITES))
      .toMatchObject({ ok: false, motivo: 'categoria_motorista_invalida' });
    expect(regras.validarCompatibilidadeAceite({ categoria: 'jato' }, { categoria: 'moto' }, LIMITES))
      .toMatchObject({ ok: false, motivo: 'categoria_frete_invalida' });
  });

  it('usa a categoria do frete antes do campo veiculo (que no aceite recebe o modelo do carro)', () => {
    expect(regras.validarCompatibilidadeAceite({ categoria: 'moto', veiculo: 'Honda CG 160' }, { categoria: 'moto' }, LIMITES))
      .toEqual({ ok: true });
  });
});

describe('app e servidor usam a mesma tabela de categorias', () => {
  it('src/lib/categoriasVeiculo.ts é igual a functions/lib/regras-operacionais.js', () => {
    expect(JSON.parse(JSON.stringify(app.CATEGORIAS_EQUIVALENTES)))
      .toEqual(JSON.parse(JSON.stringify(regras.CATEGORIAS_EQUIVALENTES)));
  });

  it('a função do app dá o mesmo resultado do servidor', () => {
    const nomes = [...Object.keys(regras.CATEGORIAS_EQUIVALENTES), 'Carro', 'utilitários', '', 'caminhao'];
    for (const f of nomes) {
      for (const m of nomes) {
        expect(app.categoriasCompativeis(f, m)).toBe(regras.categoriasCompativeis(f, m));
      }
    }
  });
});
