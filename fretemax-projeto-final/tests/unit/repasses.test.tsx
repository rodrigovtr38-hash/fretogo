// @vitest-environment jsdom
// =========================================================
// E5-3a: regras do repasse manual (functions/lib/repasses.js), a cópia do app
// (src/lib/repasses.ts) e as telas: chave Pix, dias do contrato (profissional e
// empresa) e a fila da Torre. Serviços simulados pelo contexto, sem Firebase.
// =========================================================

import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createRequire } from 'module';
import path from 'path';

import * as app from '../../src/lib/repasses';
import { RepassesContexto, type ServicosRepasses } from '../../src/context/repassesContexto';
import DadosPagamento from '../../src/components/repasses/DadosPagamento';
import DiasDoContrato from '../../src/components/repasses/DiasDoContrato';
import RepassesTorre from '../../src/pages/torre/RepassesTorre';

const require = createRequire(import.meta.url);
const rep = require(path.resolve(__dirname, '../../functions/lib/repasses.js'));

afterEach(cleanup);

const HORA = 3600000;
const BASE = Date.parse('2027-01-02T18:00:00-03:00');
const cand = { vagaId: 'v1', organizacaoId: 'o1', profissionalUid: 'aj1', perfil: { nome: 'Ana' }, tipo: 'ajudante', contratoDigital: { numero: 'FG-1' } };
const nova = (extra: Record<string, unknown> = {}) => ({ ...rep.novaObrigacao({ candidaturaId: 'v1_aj1', cand, vaga: { titulo: 'Descarga' }, dia: '2027-01-02', diariaCentavos: 20000, taxaBp: 1000, saidaEmMs: BASE, beneficiario: null }), ...extra });

describe('cópia do app igual à do servidor', () => {
  it('estados, textos, tipos de chave e prazo', () => {
    expect(app.ESTADOS).toEqual(rep.ESTADOS);
    expect(app.TEXTO_PROFISSIONAL).toEqual(rep.TEXTO_PROFISSIONAL);
    expect(app.TIPOS_CHAVE_PIX).toEqual(rep.TIPOS_CHAVE_PIX);
    expect(app.PRAZO_CONTESTACAO_MS).toBe(rep.PRAZO_CONTESTACAO_MS);
  });
  it('normalização e máscara da chave', () => {
    const casos: [string, string][] = [
      ['cpf', '529.982.247-25'], ['cpf', '111.111.111-11'], ['cnpj', '11.222.333/0001-81'], ['cnpj', '11222333000180'],
      ['email', ' Ana@Exemplo.Test '], ['email', 'sem-arroba'], ['telefone', '(11) 98888-7777'], ['telefone', '123'],
      ['aleatoria', '123e4567-e89b-12d3-a456-426614174000'], ['aleatoria', 'xyz'], ['bitcoin', 'abc'], ['cpf', ''],
    ];
    for (const [tipo, chave] of casos) {
      let servidor: unknown;
      try { servidor = { ok: true, chave: rep.normalizarChave(tipo, chave) }; } catch (e: any) { servidor = { ok: false, erro: e.message }; }
      expect(app.normalizarChave(tipo, chave)).toEqual(servidor);
      if ((servidor as any).ok) expect(app.mascararChave(tipo, (servidor as any).chave)).toBe(rep.mascararChave(tipo, (servidor as any).chave));
    }
  });
});

describe('regras do repasse', () => {
  it('uma obrigação por dia, com taxa separada e prazo de 24 h', () => {
    const o = nova();
    expect(o).toMatchObject({ id: 'v1_aj1_2027-01-02', valorCentavos: 20000, taxaCentavos: 2000, estado: 'aberta', liberaEmMs: BASE + 24 * HORA });
  });
  it('estado efetivo: pagamento, 24 h, aprovação e chave Pix', () => {
    const o = nova();
    const ef = (x: any, pago: boolean, agora: number) => rep.estadoEfetivo(x, { pagamentoConfirmado: pago, agoraMs: agora });
    expect(ef(o, false, BASE + 30 * HORA)).toBe('aguardando_pagamento_empresa');
    expect(ef(o, true, BASE + HORA)).toBe('aguardando_confirmacao');
    expect(ef(o, true, BASE + 25 * HORA)).toBe('aguardando_dados_pagamento');
    expect(ef({ ...o, aprovadoEmMs: BASE + HORA, beneficiario: { versao: 1 } }, true, BASE + 2 * HORA)).toBe('pronto_para_repasse');
    expect(ef({ ...o, beneficiario: { versao: 1 } }, true, BASE + 24 * HORA)).toBe('pronto_para_repasse');
    for (const e of ['contestado', 'em_processamento', 'pago', 'falha', 'cancelado']) expect(ef({ ...o, estado: e }, true, BASE + 99 * HORA)).toBe(e);
  });
  it('empresa só contesta dentro das 24 h e antes de aprovar', () => {
    const o = nova();
    expect(rep.motivoDecisaoEmpresaRecusada('contestar', o, 'aguardando_confirmacao', BASE + HORA)).toBeNull();
    expect(rep.motivoDecisaoEmpresaRecusada('contestar', o, 'pronto_para_repasse', BASE + 24 * HORA)).toMatch(/prazo de 24 horas/);
    expect(rep.motivoDecisaoEmpresaRecusada('aprovar', { ...o, aprovadoEmMs: 1 }, 'x', BASE)).toMatch(/já foi aprovado/);
    expect(rep.motivoDecisaoEmpresaRecusada('aprovar', { ...o, estado: 'pago' }, 'pago', BASE)).toMatch(/já foi decidido/);
    expect(rep.motivoDecisaoEmpresaRecusada('pagar', o, 'x', BASE)).toMatch(/inválida/);
  });
  it('registro manual: valor igual ao devido, data válida, comprovante pela função', () => {
    const o = nova();
    const ok = { valorCentavos: 20000, dataHora: new Date(BASE + HORA).toISOString(), idTransacao: 'e123 4567 89ab', provedor: 'Banco X' };
    expect(rep.validarRegistroManual(ok, o, BASE + 2 * HORA)).toMatchObject({ valorCentavos: 20000, idTransacao: 'E123456789AB' });
    expect(() => rep.validarRegistroManual({ ...ok, valorCentavos: 19999 }, o, BASE + 2 * HORA)).toThrow(/igual ao devido/);
    expect(() => rep.validarRegistroManual({ ...ok, dataHora: new Date(BASE + 10 * HORA).toISOString() }, o, BASE + 2 * HORA)).toThrow(/futuro/);
    expect(() => rep.validarRegistroManual({ ...ok, dataHora: new Date(BASE - HORA).toISOString() }, o, BASE + 2 * HORA)).toThrow(/anterior/);
    expect(() => rep.validarRegistroManual({ ...ok, idTransacao: '12' }, o, BASE + 2 * HORA)).toThrow(/Identificação/);
    expect(rep.motivoRegistroRecusado('pronto_para_repasse')).toBeNull();
    expect(rep.motivoRegistroRecusado('falha')).toBeNull();
    expect(rep.motivoRegistroRecusado('pago')).toMatch(/já foi pago/);
    expect(rep.motivoRegistroRecusado('em_processamento')).toMatch(/aguardando conferência/);
    expect(rep.motivoRegistroRecusado('contestado')).toMatch(/ainda não está pronto/);
  });
  it('chave Pix CPF precisa ser do titular; dados nunca saem inteiros no resumo', () => {
    expect(() => rep.validarDadosPagamento({ tipoChave: 'cpf', chave: '52998224725', nomeTitular: 'Ana Souza', documentoTitular: '11144477735' })).toThrow(/mesmo titular/);
    const d = rep.validarDadosPagamento({ tipoChave: 'cpf', chave: '529.982.247-25', nomeTitular: ' Ana   Souza ', documentoTitular: '529.982.247-25' });
    expect(d).toMatchObject({ chave: '52998224725', nomeTitular: 'Ana Souza', tipoDocumento: 'CPF' });
    expect(JSON.stringify(rep.resumoDosDados(d, 1))).not.toContain('52998224725');
  });
  it('visões: profissional sem taxa, empresa sem chave, Torre com tudo menos a chave inteira', () => {
    const o = { ...nova(), beneficiario: rep.resumoDosDados({ tipoChave: 'cpf', chave: '52998224725', nomeTitular: 'Ana', documentoTitular: '52998224725' }, 1) };
    const prof = rep.paraProfissional(o, 'pronto_para_repasse');
    expect(prof).not.toHaveProperty('taxaCentavos');
    expect(prof.texto).toMatch(/encaminhado à Torre/);
    expect(prof.texto).not.toMatch(/caiu|recebido/i);
    expect(JSON.stringify(rep.paraEmpresa(o, 'x'))).not.toMatch(/beneficiario|chave/);
    const torre = rep.paraTorre(o, 'pronto_para_repasse', BASE + 30 * HORA);
    expect(torre.aguardandoHa).toBe(6 * HORA);
    expect(JSON.stringify(torre)).not.toContain('52998224725');
  });
  it('resumo da fila', () => {
    expect(rep.resumoDaFila([
      { efetivo: 'pronto_para_repasse', valorCentavos: 20000 }, { efetivo: 'pronto_para_repasse', valorCentavos: 25000 },
      { efetivo: 'pago', valorCentavos: 20000 }, { efetivo: 'contestado', valorCentavos: 1 }, { efetivo: 'aguardando_confirmacao', valorCentavos: 1 },
    ])).toMatchObject({ pendentes: 2, valorPendenteCentavos: 45000, pagos: 1, valorPagoCentavos: 20000, contestados: 1, aguardando: 1 });
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
const servicosBase = (extra: Partial<ServicosRepasses> = {}): ServicosRepasses => ({
  lerMeusDados: vi.fn(async () => null),
  salvarMeusDados: vi.fn(async () => undefined),
  listar: vi.fn(async () => ({ itens: [], resumo: null, proximoCursor: null })),
  decidirDia: vi.fn(async () => 'pronto_para_repasse'),
  lerChaveDoRepasse: vi.fn(async () => ({ versao: 1, tipoChave: 'cpf' as const, chave: '52998224725', nomeTitular: 'Ana', documentoTitular: '52998224725', tipoDocumento: 'CPF' })),
  registrarPix: vi.fn(async () => undefined),
  conferirPix: vi.fn(async () => undefined),
  lerComprovante: vi.fn(async () => ({ contentType: 'application/pdf', conteudoBase64: '' })),
  simularPagamentoEmpresa: vi.fn(async () => ({ totalCentavos: 0, diasCriados: 0 })),
  ...extra,
});
const comServicos = (s: ServicosRepasses, el: JSX.Element) => render(<RepassesContexto.Provider value={s}>{el}</RepassesContexto.Provider>);
const item = (extra: Partial<app.ItemRepasse> = {}): app.ItemRepasse => ({
  id: 'v1_aj1_2027-01-02', vagaId: 'v1', dia: '2027-01-02', tituloVaga: 'Descarga', modalidade: 'ajudante', valorCentavos: 20000,
  estado: 'aguardando_confirmacao', liberaEmMs: Date.now() + 5 * HORA, taxaCentavos: 2000, profissionalUid: 'aj1', profissionalNome: 'Ana', ...extra,
});

describe('tela: chave Pix em Minha conta', () => {
  it('sem chave avisa; valida antes de enviar; envia normalizado pelo servidor', async () => {
    const s = servicosBase();
    comServicos(s, <DadosPagamento />);
    expect(await screen.findByText(/ainda não cadastrou uma chave Pix/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar chave Pix' }));
    fireEvent.change(screen.getByLabelText('Chave Pix'), { target: { value: '111.111.111-11' } });
    fireEvent.change(screen.getByLabelText('Nome do titular da conta'), { target: { value: 'Ana Souza' } });
    fireEvent.change(screen.getByLabelText('CPF ou CNPJ do titular'), { target: { value: '52998224725' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar chave Pix' }));
    expect(await screen.findByText('CPF da chave Pix inválido.')).toBeTruthy();
    expect(s.salvarMeusDados).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Chave Pix'), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar chave Pix' }));
    await waitFor(() => expect(s.salvarMeusDados).toHaveBeenCalledWith({ tipoChave: 'cpf', chave: '529.982.247-25', nomeTitular: 'Ana Souza', documentoTitular: '52998224725' }));
  });
});

describe('tela: dias do contrato', () => {
  it('sem contrato pré-pago, não mostra nada', async () => {
    const { container } = comServicos(servicosBase(), <DiasDoContrato vagaId="v1" papel="profissional" />);
    await waitFor(() => expect(container.textContent).toBe(''));
  });
  it('profissional vê o valor e o texto, nunca "pago" antes da conferência', async () => {
    const s = servicosBase({ listar: vi.fn(async () => ({ itens: [
      item({ estado: 'pronto_para_repasse', texto: app.TEXTO_PROFISSIONAL.pronto_para_repasse, taxaCentavos: undefined }),
      item({ id: 'b', dia: '2027-01-01', estado: 'pago', texto: app.TEXTO_PROFISSIONAL.pago, taxaCentavos: undefined }),
    ], resumo: null, proximoCursor: null })) });
    comServicos(s, <DiasDoContrato vagaId="v1" papel="profissional" />);
    expect(await screen.findByText(/encaminhado à Torre/)).toBeTruthy();
    expect(screen.getByText(/Total já pago ao profissional/).textContent).toMatch(/200,00/);
    expect(screen.queryByText(/Taxa FRETOGO/)).toBeNull();
  });
  it('empresa aprova ou contesta (com motivo) dentro do prazo', async () => {
    const s = servicosBase({ listar: vi.fn(async () => ({ itens: [item()], resumo: null, proximoCursor: null })) });
    comServicos(s, <DiasDoContrato vagaId="v1" papel="empresa" organizacaoId="o1" profissionalUid="aj1" podeDecidir />);
    expect(await screen.findByText(/Taxa FRETOGO/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Contestar' }));
    const enviar = screen.getByRole('button', { name: 'Enviar contestação' }) as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('O que aconteceu neste dia?'), { target: { value: 'Saiu mais cedo.' } });
    fireEvent.click(enviar);
    await waitFor(() => expect(s.decidirDia).toHaveBeenCalledWith('v1_aj1_2027-01-02', 'contestar', 'Saiu mais cedo.'));
    fireEvent.click(await screen.findByRole('button', { name: 'Aprovar dia' }));
    await waitFor(() => expect(s.decidirDia).toHaveBeenCalledWith('v1_aj1_2027-01-02', 'aprovar', undefined));
  });
  it('empresa sem permissão não vê os botões', async () => {
    const s = servicosBase({ listar: vi.fn(async () => ({ itens: [item()], resumo: null, proximoCursor: null })) });
    comServicos(s, <DiasDoContrato vagaId="v1" papel="empresa" organizacaoId="o1" profissionalUid="aj1" />);
    await screen.findByText(/Taxa FRETOGO/);
    expect(screen.queryByRole('button', { name: 'Aprovar dia' })).toBeNull();
  });
});

describe('tela: Financeiro e Repasses da Torre', () => {
  const resumo = { pendentes: 1, valorPendenteCentavos: 20000, emProcessamento: 0, pagos: 3, valorPagoCentavos: 60000, contestados: 1, falhas: 0, aguardando: 2 };
  it('mostra os números, registra o Pix com comprovante e confere', async () => {
    const pronto = item({ estado: 'pronto_para_repasse', beneficiario: { versao: 1, tipoChave: 'cpf', chaveMascarada: '529******25', nomeTitular: 'Ana', documentoMascarado: '529******25' }, pagamentoEmpresa: 'confirmado', aguardandoHa: 3 * HORA });
    const s = servicosBase({ listar: vi.fn(async () => ({ itens: [pronto], resumo, proximoCursor: null })) });
    comServicos(s, <RepassesTorre />);
    expect(await screen.findByText('Pagamentos pendentes')).toBeTruthy();
    expect(screen.getByText('Valor a repassar').parentElement!.textContent).toMatch(/200,00/);
    const cartao = screen.getByRole('listitem', { name: /Repasse Ana/ });
    expect(within(cartao).getByText(/aguardando há 3 h/)).toBeTruthy();
    expect(cartao.textContent).not.toContain('52998224725');
    fireEvent.click(within(cartao).getByRole('button', { name: 'Registrar pagamento manual' }));
    fireEvent.click(within(cartao).getByRole('button', { name: /Ver chave Pix/ }));
    expect(await within(cartao).findByText('52998224725')).toBeTruthy();
    expect(s.lerChaveDoRepasse).toHaveBeenCalledWith(pronto.id, expect.stringMatching(/Pix manual/));
    fireEvent.click(within(cartao).getByRole('button', { name: 'Registrar Pix feito' }));
    expect(await within(cartao).findByText('Anexe o comprovante do Pix.')).toBeTruthy();
    fireEvent.change(within(cartao).getByLabelText('Data e hora do Pix'), { target: { value: '2027-01-02T10:00' } });
    fireEvent.change(within(cartao).getByLabelText(/Identificação da transação/), { target: { value: 'E1234567890' } });
    fireEvent.change(within(cartao).getByLabelText(/Banco ou provedor/), { target: { value: 'Banco X' } });
    const pdf = new File(['%PDF-1.4'], 'comprovante.pdf', { type: 'application/pdf' });
    fireEvent.change(within(cartao).getByLabelText(/Comprovante/), { target: { files: [pdf] } });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Registrar Pix feito' }));
    await waitFor(() => expect(s.registrarPix).toHaveBeenCalledWith(pronto.id, expect.objectContaining({
      valorCentavos: 20000, idTransacao: 'E1234567890', provedor: 'Banco X', comprovante: expect.objectContaining({ contentType: 'application/pdf' }),
    })));
  });
  it('em conferência: marcar pago ou falha (com motivo); contestado: liberar ou cancelar', async () => {
    const s = servicosBase({ listar: vi.fn(async () => ({ itens: [
      item({ id: 'a', estado: 'em_processamento', tentativas: [{ numero: 1, valorCentavos: 20000, dataHoraMs: 1, idTransacao: 'E1', provedor: 'Banco X', conferencia: null }] }),
      item({ id: 'b', dia: '2027-01-03', estado: 'contestado', contestacao: { motivo: 'Faltou', emMs: 1, resolucao: null } }),
    ], resumo, proximoCursor: null })) });
    comServicos(s, <RepassesTorre />);
    const a = await screen.findByRole('listitem', { name: /Repasse Ana 2027-01-02/ });
    fireEvent.click(within(a).getByRole('button', { name: 'Conferido: marcar pago' }));
    await waitFor(() => expect(s.conferirPix).toHaveBeenCalledWith('a', 'confirmar'));
    const b = screen.getByRole('listitem', { name: /Repasse Ana 2027-01-03/ });
    expect((within(b).getByRole('button', { name: 'Liberar para pagamento' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(b).getByLabelText(/Motivo/), { target: { value: 'Empresa confirmou.' } });
    fireEvent.click(within(b).getByRole('button', { name: 'Liberar para pagamento' }));
    await waitFor(() => expect(s.decidirDia).toHaveBeenCalledWith('b', 'liberar', 'Empresa confirmou.'));
  });
});
