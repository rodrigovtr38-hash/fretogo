// @vitest-environment jsdom
// =========================================================
// E5-1: valores da contratação por período.
// - Cópia das regras (src/lib/financeiroServicos.ts × functions/lib/financeiro-servicos.js).
// - Simulações da E5-0 (docs/E5-0-especificacao.md, seção 3).
// - Telas: extrato do profissional (sem taxa) e da empresa; simulação na publicação.
// O servidor de verdade: tests/integracao/financeiro-servicos.test.ts.
// =========================================================

import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createRequire } from 'module';
import path from 'path';

import * as app from '../../src/lib/financeiroServicos';
import { ContratosContexto } from '../../src/context/contratosContexto';
import ExtratoContrato from '../../src/components/contratos/ExtratoContrato';
import SimulacaoValores from '../../src/components/oportunidades/SimulacaoValores';
import { VAGA_VAZIA, problemasDaVaga, vagaDoFormulario } from '../../src/lib/vagasMotorista';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/financeiro-servicos.js'));

afterEach(cleanup);

describe('cópia das regras (app × servidor)', () => {
  it('mesmas políticas, avisos e situações', () => {
    expect(JSON.parse(JSON.stringify(app.POLITICAS_SERVICOS))).toEqual(JSON.parse(JSON.stringify(servidor.POLITICAS_SERVICOS)));
    expect(app.AVISO_EXTRATO).toBe(servidor.AVISO_EXTRATO);
    expect(app.AVISO_TAXA).toBe(servidor.AVISO_TAXA);
    expect(app.SITUACOES_PAGAMENTO).toEqual(servidor.SITUACOES_PAGAMENTO);
  });

  it('mesmo cálculo em muitas combinações (inclusive centavos quebrados)', () => {
    for (const valorDiaria of [1, 99.99, 130, 150.55, 180, 200, 220.01, 250, 333.33, 10000]) {
      for (const dias of [0, 1, 5, 22, 365]) {
        for (const pessoas of [1, 2, 5, 10]) {
          const p = { valorDiaria, dias, pessoas };
          expect(app.calcularValores(p)).toEqual(servidor.calcularValores(p));
        }
      }
    }
    const promo = { ...app.politicaVigente(), promocaoAtiva: true };
    expect(app.calcularValores({ valorDiaria: 200, dias: 1, pessoas: 1 }, promo)).toEqual(servidor.calcularValores({ valorDiaria: 200, dias: 1, pessoas: 1 }, promo));
  });

  it('mesmo extrato para profissional e empresa', () => {
    for (const papel of ['profissional', 'empresa'] as const) {
      for (const politicaVersao of ['servicos-v1', null, 'inventada']) {
        for (const valorDiaria of [150, 180.5, null]) {
          const p = { valorDiaria, diasPrevistos: 7, diasCompletos: 9, politicaVersao, papel };
          expect(app.extratoDoContrato(p)).toEqual(servidor.extratoDoContrato(p));
        }
      }
    }
  });
});

describe('regras de cálculo', () => {
  it('política vigente é proposta, sem cobrança e sem promoção ativa', () => {
    const p = app.politicaVigente();
    expect(p).toMatchObject({ versao: 'servicos-v1', status: 'proposta', taxaPadraoBp: 1500, taxaPromocionalBp: 1000, promocaoAtiva: false, cobrancaAtiva: false });
    expect(app.calcularValores({ valorDiaria: 200, dias: 1, pessoas: 1 }).cobranca).toBe('nenhuma');
  });

  it('as simulações da E5-0 batem centavo por centavo', () => {
    const tabela: Array<[number, number, number, number]> = [
      // diária, total com 15%, total com 10%, 5 pessoas × 5 dias com 15%
      [130, 14950, 14300, 373750],
      [150, 17250, 16500, 431250],
      [180, 20700, 19800, 517500],
      [200, 23000, 22000, 575000],
      [220, 25300, 24200, 632500],
      [250, 28750, 27500, 718750],
    ];
    const promo = { ...app.politicaVigente(), promocaoAtiva: true };
    for (const [d, c15, c10, equipe] of tabela) {
      expect(app.calcularValores({ valorDiaria: d, dias: 1, pessoas: 1 }).totalEmpresaCentavos).toBe(c15);
      expect(app.calcularValores({ valorDiaria: d, dias: 1, pessoas: 1 }, promo).totalEmpresaCentavos).toBe(c10);
      expect(app.calcularValores({ valorDiaria: d, dias: 5, pessoas: 5 }).totalEmpresaCentavos).toBe(equipe);
    }
    const grande = app.calcularValores({ valorDiaria: 200, dias: 22, pessoas: 10 });
    expect(grande).toMatchObject({ profissionaisCentavos: 4400000, taxaCentavos: 660000, totalEmpresaCentavos: 5060000 });
  });

  it('arredonda a taxa ao centavo (meio centavo para cima) e nunca soma com erro de ponto flutuante', () => {
    expect(app.taxaEmCentavos(1, 1500)).toBe(0); // 0,15 centavo
    expect(app.taxaEmCentavos(10, 1500)).toBe(2); // 1,5 centavo → 2
    expect(app.taxaEmCentavos(3333, 1500)).toBe(500); // 499,95 → 500
    const v = app.calcularValores({ valorDiaria: 0.1 + 0.2, dias: 3, pessoas: 1 });
    expect(v.diariaCentavos).toBe(30);
    expect(v.totalEmpresaCentavos).toBe(v.profissionaisCentavos + v.taxaCentavos);
  });

  it('recusa valores inválidos', () => {
    expect(() => app.calcularValores({ valorDiaria: -1, dias: 1, pessoas: 1 })).toThrow();
    expect(() => app.calcularValores({ valorDiaria: Number.NaN, dias: 1, pessoas: 1 })).toThrow();
    expect(() => app.calcularValores({ valorDiaria: 100, dias: 1.5, pessoas: 1 })).toThrow();
    expect(() => app.calcularValores({ valorDiaria: 100, dias: 1, pessoas: 0 })).toThrow();
  });

  it('extrato: profissional nunca recebe taxa; dias registrados limitados aos previstos; sem diária = indisponível', () => {
    const prof = app.extratoDoContrato({ valorDiaria: 150, diasPrevistos: 7, diasCompletos: 9, politicaVersao: 'servicos-v1', papel: 'profissional' });
    expect(prof).toMatchObject({ disponivel: true, previstoProfissionalCentavos: 105000, realizadoProfissionalCentavos: 105000 });
    expect(Object.keys(prof).some(k => /taxa|total|politica/i.test(k))).toBe(false);
    const emp = app.extratoDoContrato({ valorDiaria: 150, diasPrevistos: 7, diasCompletos: 2, politicaVersao: null, papel: 'empresa' });
    expect(emp).toMatchObject({ politicaOrigem: 'simulacao', previstoTaxaCentavos: 15750, realizadoTotalCentavos: 34500 });
    expect(app.extratoDoContrato({ valorDiaria: null, diasPrevistos: 5, diasCompletos: 0, politicaVersao: null, papel: 'empresa' }).disponivel).toBe(false);
  });

  it('formatação em reais e percentual', () => {
    expect(app.reaisDeCentavos(120750).replace(/\s/g, ' ')).toBe('R$ 1.207,50');
    expect(app.percentualDeBp(1500)).toBe('15%');
    expect(app.percentualDeBp(1250)).toBe('12,5%');
  });
});

describe('diária opcional na vaga de motorista', () => {
  it('vazia não vai no envio; inválida aparece como problema; válida vai como número', () => {
    const base = { ...VAGA_VAZIA };
    expect(vagaDoFormulario(base)).not.toHaveProperty('valorDiaria');
    expect(problemasDaVaga({ ...base, valorDiaria: '0' }).valorDiaria).toMatch(/Diária/);
    expect(problemasDaVaga({ ...base, valorDiaria: '250,50' }).valorDiaria).toBeUndefined();
    expect(vagaDoFormulario({ ...base, valorDiaria: '250,50' }).valorDiaria).toBe(250.5);
  });
});

function comExtrato(lido: any, ui: React.ReactElement) {
  const servicos: any = { lerExtrato: async () => lido };
  return render(<ContratosContexto.Provider value={servicos}>{ui}</ContratosContexto.Provider>);
}

describe('tela do extrato', () => {
  it('profissional: vê o valor dele e "Sem cobrança nesta fase", sem taxa', async () => {
    const extrato = app.extratoDoContrato({ valorDiaria: 150, diasPrevistos: 7, diasCompletos: 2, politicaVersao: 'servicos-v1', papel: 'profissional' });
    comExtrato({ papel: 'profissional', origemDiaria: 'contrato', status: 'confirmada', extrato }, <ExtratoContrato vagaId="v1" papel="profissional" />);
    expect(await screen.findByText('Você recebe (previsto)')).toBeTruthy();
    expect(screen.getByText(/1\.050,00/)).toBeTruthy();
    expect(screen.getByText('Sem cobrança nesta fase')).toBeTruthy();
    expect(screen.queryByText(/Taxa FRETOGO/)).toBeNull();
  });

  it('empresa: vê taxa proposta e total', async () => {
    const extrato = app.extratoDoContrato({ valorDiaria: 150, diasPrevistos: 7, diasCompletos: 0, politicaVersao: 'servicos-v1', papel: 'empresa' });
    comExtrato({ papel: 'empresa', origemDiaria: 'contrato', status: 'confirmada', extrato }, <ExtratoContrato vagaId="v1" uid="aj1" papel="empresa" />);
    expect(await screen.findByText('Taxa FRETOGO (15%, proposta)')).toBeTruthy();
    expect(screen.getByText(/157,50/)).toBeTruthy();
    expect(screen.getByText(/1\.207,50/)).toBeTruthy();
    expect(screen.getByText(/ainda não cobrada/)).toBeTruthy();
  });

  it('E5-3a: contrato pré-pago não diz "não cobra nem paga" e aponta o pagamento por dia', async () => {
    const extrato = app.extratoDoContrato({ valorDiaria: 150, diasPrevistos: 7, diasCompletos: 1, politicaVersao: 'servicos-v1', papel: 'empresa' });
    comExtrato({ papel: 'empresa', origemDiaria: 'contrato', status: 'confirmada', extrato, pagoAntecipado: true }, <ExtratoContrato vagaId="v1" uid="aj1" papel="empresa" />);
    expect(await screen.findByText('Taxa FRETOGO (15%)')).toBeTruthy();
    expect(screen.getByText('Pago antecipadamente pela empresa')).toBeTruthy();
    expect(screen.getByText(app.AVISO_PRE_PAGO)).toBeTruthy();
    expect(screen.queryByText(/não cobra nem paga/)).toBeNull();
    expect(screen.queryByText(/ainda não cobrada/)).toBeNull();
  });

  it('sem diária registrada mostra o motivo; falha do servidor mostra erro sem quebrar', async () => {
    comExtrato({ papel: 'empresa', origemDiaria: 'vaga', status: 'confirmada', extrato: { disponivel: false, motivo: 'Esta contratação não tem diária registrada no FRETOGO.' } }, <ExtratoContrato vagaId="v1" uid="m1" papel="empresa" />);
    expect(await screen.findByText(/não tem diária registrada/)).toBeTruthy();
    cleanup();
    render(<ContratosContexto.Provider value={{ lerExtrato: () => Promise.reject(new Error('x')) } as any}><ExtratoContrato vagaId="v1" papel="profissional" /></ContratosContexto.Provider>);
    expect(await screen.findByText(/Não foi possível carregar os valores/)).toBeTruthy();
  });
});

describe('simulação na publicação', () => {
  it('mostra valor por pessoa, taxa proposta e total', () => {
    render(<SimulacaoValores valorDiaria={200} dias={5} pessoas={5} rotuloPessoa="ajudante" />);
    expect(screen.getByText('Cada ajudante recebe')).toBeTruthy();
    expect(screen.getByText(/1\.000,00/)).toBeTruthy();
    expect(screen.getByText(/5\.000,00/)).toBeTruthy();
    expect(screen.getByText(/^R\$\s750,00$/)).toBeTruthy();
    expect(screen.getByText(/5\.750,00/)).toBeTruthy();
    expect(screen.getByText(/não é cobrada nesta fase/)).toBeTruthy();
  });

  it('não aparece com dados incompletos', () => {
    const { container } = render(<SimulacaoValores valorDiaria={0} dias={5} pessoas={1} rotuloPessoa="motorista" />);
    expect(container.textContent).toBe('');
  });
});
