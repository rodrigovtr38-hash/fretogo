// =========================================================
// Fase E2 (T2): capacidades da empresa.
// - A cópia do app (src/lib/capacidades.ts) é igual à do servidor.
// - Empresas antigas (sem o campo) são lidas como antes.
// - O servidor valida e deriva papeis e modulos.
// - O painel e o início mostram só o que a empresa ativou.
// =========================================================

import { createRequire } from 'module';
import { describe, expect, it } from 'vitest';

import * as app from '../../src/lib/capacidades';
import { cartoesDoPainel, type DadosOrganizacao } from '../../src/lib/empresa';
import { opcoesDoInicio, type ResumoConta, CONTA_ANONIMA } from '../../src/lib/conta';

const require = createRequire(import.meta.url);
const servidor = require('../../functions/lib/capacidades.js');
const regras = require('../../functions/lib/cadastro-regras.js');

const BOOLS = [true, false];
const todasAsCapacidades = (): app.Capacidades[] => {
  const lista: app.Capacidades[] = [];
  const passo = (i: number, atual: Partial<app.Capacidades>) => {
    if (i === app.CAPACIDADES.length) { lista.push(atual as app.Capacidades); return; }
    for (const b of BOOLS) passo(i + 1, { ...atual, [app.CAPACIDADES[i]]: b });
  };
  passo(0, {});
  return lista;
};
const nenhuma: app.Capacidades = { contrataFrete: false, contrataMotorista: false, contrataAjudante: false, prestaFrete: false, prestaServico: false };

describe('cópia servidor × app', () => {
  it('mesmas chaves, na mesma ordem', () => {
    expect([...app.CAPACIDADES]).toEqual([...servidor.CAPACIDADES]);
    expect([...app.CAPACIDADES_LEGADAS]).toEqual([...servidor.CAPACIDADES_LEGADAS]);
  });

  it('empresas antigas: as 16 combinações de papeis × modulos e dados estranhos', () => {
    const casos: any[] = [null, undefined, {}, { papeis: 'x' }, { capacidades: [] }, { capacidades: 'sim' }];
    for (const contratante of BOOLS) for (const prestadora of BOOLS) for (const fretes of BOOLS) for (const servicos of BOOLS) {
      casos.push({ papeis: { contratante, prestadora }, modulos: { fretes, servicos } });
    }
    for (const org of casos) expect(app.capacidadesDaOrganizacao(org), JSON.stringify(org)).toEqual(servidor.capacidadesDaOrganizacao(org));
  });

  it('empresas novas: as 32 combinações, derivação e mescla iguais', () => {
    for (const c of todasAsCapacidades()) {
      const org = { capacidades: { ...c, intruso: true }, papeis: { contratante: true }, modulos: { fretes: true } };
      expect(app.capacidadesDaOrganizacao(org)).toEqual(c);
      expect(servidor.capacidadesDaOrganizacao(org)).toEqual(c);
      expect(app.papeisEModulos(c)).toEqual(servidor.papeisEModulos(c));
      for (const contratante of BOOLS) for (const prestadora of BOOLS) {
        const p = { contratante, prestadora };
        const m = { fretes: prestadora, servicos: contratante };
        expect(app.mesclarCapacidadesLegadas(c, p, m)).toEqual(servidor.mesclarCapacidadesLegadas(c, p, m));
      }
    }
  });
});

describe('empresas antigas são lidas como antes', () => {
  it('publicar frete segue modulos.fretes; ajudantes exige contratante e Serviços; prestadora segue papeis', () => {
    expect(app.capacidadesLegadas({ contratante: true, prestadora: false }, { fretes: true, servicos: false }))
      .toEqual({ ...nenhuma, contrataFrete: true });
    expect(app.capacidadesLegadas({ contratante: true, prestadora: true }, { fretes: true, servicos: true }))
      .toEqual({ ...nenhuma, contrataFrete: true, contrataAjudante: true, prestaServico: true });
    expect(app.capacidadesLegadas({ contratante: false, prestadora: true }, { fretes: false, servicos: true }))
      .toEqual({ ...nenhuma, prestaServico: true });
  });

  it('mescla de app antigo mantém motorista e frota', () => {
    const atuais = { ...nenhuma, contrataMotorista: true, prestaFrete: true, contrataAjudante: true };
    expect(app.mesclarCapacidadesLegadas(atuais, { contratante: true, prestadora: false }, { fretes: true, servicos: false }))
      .toEqual({ ...nenhuma, contrataFrete: true, contrataMotorista: true, prestaFrete: true });
  });
});

describe('validação no servidor (validarDadosOrganizacao)', () => {
  const base = { razaoSocial: 'Empresa A', telefone: '1133334444', tipoDocumento: 'CNPJ', documento: '11222333000181' };

  it('aceita capacidades e deriva papeis e modulos', () => {
    const dados = regras.validarDadosOrganizacao({ ...base, capacidades: { contrataMotorista: true, prestaFrete: true } }, { criacao: true });
    expect(dados.capacidades).toEqual({ ...nenhuma, contrataMotorista: true, prestaFrete: true });
    expect(dados.papeis).toEqual({ contratante: true, prestadora: true });
    expect(dados.modulos).toEqual({ fretes: true, servicos: true });
  });

  it('recusa nenhuma, chave desconhecida, valor não booleano e mistura com papeis/modulos', () => {
    const tenta = (extra: object) => () => regras.validarDadosOrganizacao({ ...base, ...extra }, { criacao: true });
    expect(tenta({ capacidades: nenhuma })).toThrow(/ao menos uma/);
    expect(tenta({ capacidades: { contrataFrete: true, admin: true } })).toThrow(/não permitido/);
    expect(tenta({ capacidades: { contrataFrete: 'sim' } })).toThrow(/inválido/);
    expect(tenta({ capacidades: { contrataFrete: true }, modulos: { fretes: true } })).toThrow(/não os dois/);
  });

  it('app antigo (papeis/modulos) continua aceito e já grava as capacidades equivalentes', () => {
    const dados = regras.validarDadosOrganizacao({ ...base, papeis: { contratante: true }, modulos: { fretes: true } }, { criacao: true });
    expect(dados.capacidades).toEqual({ ...nenhuma, contrataFrete: true });
    const edicao = regras.validarDadosOrganizacao({ nomeFantasia: 'X' }, { criacao: false });
    expect(edicao.capacidades).toBeUndefined();
  });
});

describe('o que a empresa vê', () => {
  const org = (capacidades: Partial<app.Capacidades>, meuPapel = 'dono'): DadosOrganizacao => ({
    id: 'org_a', razaoSocial: 'A', nomeFantasia: null, tipoDocumento: 'CNPJ', documento: '', telefone: null, email: null, endereco: null,
    papeis: { contratante: true, prestadora: true }, modulos: { fretes: true, servicos: true },
    capacidades: { ...nenhuma, ...capacidades }, verificacao: { status: 'aprovada', motivo: null }, meuPapel, meuStatus: 'ativo',
  });
  const ids = (o: DadosOrganizacao) => cartoesDoPainel(o).map(c => c.id);

  it('as três contratações e a frota ao mesmo tempo, na mesma conta', () => {
    const cartoes = cartoesDoPainel(org({ contrataFrete: true, contrataMotorista: true, contrataAjudante: true, prestaFrete: true }));
    expect(cartoes.map(c => [c.id, c.destino])).toEqual([
      // Fase E3 (T9): entrada única para as três modalidades.
      ['publicar_oportunidade', '/empresa/org_a/publicar'],
      ['publicar_frete', '/cliente?org=org_a'],
      // Fase E3 (T5): vagas de motorista sem veículo já funcionam.
      ['contratar_motorista', '/empresa/org_a/vagas'],
      // Fase E3 (T9): vagas de ajudante já funcionam.
      ['solicitar_ajudantes', '/empresa/org_a/ajudantes'],
      ['oportunidades', '/empresa/org_a/fretes'],
      // Fase E4 (E4-2): histórico dos contratos de motoristas e ajudantes.
      ['contratos', '/empresa/org_a/contratos'],
      // Fase E3 (T4): frota e motoristas da frota já funcionam.
      ['minha_frota', '/empresa/org_a/frota'],
      ['motoristas_frota', '/empresa/org_a/motoristas'],
      // Fase E3 (T6): fretes para a frota já funcionam.
      ['fretes_frota', '/empresa/org_a/fretes-frota'],
      ['equipe', '/empresa/org_a/equipe'],
      ['financeiro', '/empresa/org_a/financeiro'],
      ['minha_empresa', '/empresa/org_a/dados'],
      ['configuracoes', '/empresa/org_a/configuracoes'],
    ]);
  });

  it('sem frota não aparece "Minha frota"; só frota não aparece "Publicar frete"', () => {
    expect(ids(org({ contrataFrete: true }))).not.toContain('minha_frota');
    expect(ids(org({ contrataFrete: true }))).not.toContain('motoristas_frota');
    const soFrota = ids(org({ prestaFrete: true }));
    expect(soFrota).toContain('minha_frota');
    expect(soFrota).toContain('fretes_frota');
    expect(soFrota).not.toContain('publicar_frete');
    expect(soFrota).not.toContain('oportunidades');
  });

  it('só motorista: oportunidades em breve; financeiro não publica', () => {
    expect(cartoesDoPainel(org({ contrataMotorista: true })).find(c => c.id === 'oportunidades')?.destino).toBeNull();
    expect(ids(org({ contrataMotorista: true, contrataAjudante: true }, 'financeiro'))).toEqual(['contratos', 'financeiro', 'minha_empresa']);
  });

  it('início da conta: atalhos por capacidade, o que não existe em breve', () => {
    const conta: ResumoConta = {
      ...CONTA_ANONIMA, estado: 'pronto', uid: 'u', email: 'u@exemplo.test', nomeExibicao: 'U',
      usuario: { nome: 'U', telefone: null, prestador: null },
      organizacoes: [{
        id: 'org_a', nome: 'A', papel: 'dono', statusMembro: 'ativo', verificacao: 'aprovada',
        papeis: { contratante: true, prestadora: true }, modulos: { fretes: true, servicos: true },
        capacidades: { ...nenhuma, contrataMotorista: true, prestaFrete: true },
      }],
    };
    const grupo = opcoesDoInicio(conta).find(g => g.id === 'empresa:org_a')!;
    expect(grupo.acoes.map(a => [a.id, a.situacao])).toEqual([
      ['contratar_motorista:org_a', 'disponivel'],
      ['fretes_frota:org_a', 'disponivel'],
      ['area_empresa:org_a', 'disponivel'],
    ]);
  });
});

describe('atividades no link do cadastro (CAD-1)', () => {
  it('aceita só capacidades conhecidas e monta o link pelo login', () => {
    expect(app.capacidadesDoLink('prestaServico, prestaFrete,admin')).toEqual({ prestaServico: true, prestaFrete: true });
    expect(app.capacidadesDoLink(null)).toEqual({});
    expect(app.linkCadastroEmpresa()).toBe('/entrar?voltar=%2Fempresa%2Fnova');
    expect(app.linkCadastroEmpresa('prestaServico')).toBe('/entrar?voltar=%2Fempresa%2Fnova%3Fatividade%3DprestaServico');
  });
});
