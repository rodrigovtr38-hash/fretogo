// @vitest-environment jsdom
// =========================================================
// Fase E4 (E4-1): "Meu contrato".
// - Cópia do app (src/lib/contrato.ts) × servidor (functions/lib/contratos.js):
//   fuso, dia de trabalho e motivos de recusa da presença, nos mesmos casos.
// - Regras puras do servidor: posição, foto, conclusão, avaliação, resumo.
// - Telas reais pelas rotas reais: o profissional registra entrada e saída
//   (foto e local opcionais) e avalia; a empresa vê os dias, abre a foto,
//   conclui com confirmação e avalia.
// O servidor de verdade é testado em tests/integracao/contratos.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, type ResumoConta } from '../../src/lib/conta';
import * as app from '../../src/lib/contrato';
import type { DetalheContrato } from '../../src/context/contratosContexto';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/contratos.js'));

// 10/03/2027 (quarta) 10:00 em São Paulo = 13:00 UTC.
const QUARTA_10H = Date.parse('2027-03-10T13:00:00Z');
const em = (horaSP: string, data = '2027-03-10') => Date.parse(`${data}T${horaSP}:00-03:00`);

describe('cópia das regras de presença (app × servidor)', () => {
  it('fuso de São Paulo nos dois lados, inclusive perto da meia-noite UTC', () => {
    for (const t of [QUARTA_10H, Date.parse('2027-03-11T02:30:00Z'), Date.parse('2027-12-31T23:59:00Z'), Date.parse('2028-01-01T03:00:00Z')]) {
      const s = servidor.momentoLocal(t);
      expect(app.momentoLocal(t)).toEqual({ data: s.data, hora: s.hora });
    }
    expect(app.momentoLocal(Date.parse('2027-03-11T02:30:00Z'))).toEqual({ data: '2027-03-10', hora: '23:30' });
  });

  it('mesmos motivos de recusa em todos os casos', () => {
    const ajudante = { tipo: 'ajudante', inicio: '2027-03-08', fim: '2027-03-14', diasDaSemana: ['seg', 'qua', 'sex'], turno: { inicio: '07:00', fim: '16:00' }, status: 'preenchida' };
    const motorista = { tipo: 'motorista', inicio: '2027-03-10', fim: '2027-03-10', horario: { inicio: '22:00', fim: '23:30' }, status: 'aberta' };
    const entrada = { data: '2027-03-10', entrada: { hora: '07:01' }, saida: null };
    const completo = { ...entrada, saida: { hora: '16:00' } };
    const casos = [
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: null, agora: QUARTA_10H },
      { tipo: 'entrada', vaga: ajudante, status: 'selecionada', dia: null, agora: QUARTA_10H },
      { tipo: 'entrada', vaga: ajudante, status: 'concluida', dia: null, agora: QUARTA_10H },
      { tipo: 'entrada', vaga: { ...ajudante, status: 'cancelada' }, status: 'confirmada', dia: null, agora: QUARTA_10H },
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: null, agora: em('10:00', '2027-03-09') }, // terça: fora dos dias
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: null, agora: em('10:00', '2027-03-15') }, // depois do fim
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: null, agora: em('04:59') }, // antes da tolerância
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: null, agora: em('05:00') }, // 2 h antes: vale
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: null, agora: em('16:01') }, // depois do fim do turno
      { tipo: 'entrada', vaga: ajudante, status: 'confirmada', dia: entrada, agora: QUARTA_10H },
      { tipo: 'saida', vaga: ajudante, status: 'confirmada', dia: null, agora: QUARTA_10H },
      { tipo: 'saida', vaga: ajudante, status: 'confirmada', dia: entrada, agora: em('18:30') }, // saída depois do turno vale
      { tipo: 'saida', vaga: ajudante, status: 'confirmada', dia: completo, agora: em('18:30') },
      { tipo: 'entrada', vaga: motorista, status: 'confirmada', dia: null, agora: em('20:00') },
      { tipo: 'entrada', vaga: motorista, status: 'confirmada', dia: null, agora: em('19:59') },
    ];
    const esperados: Array<string | null> = [];
    for (const c of casos) {
      const s = servidor.motivoPresencaRecusada({ tipo: c.tipo, vaga: c.vaga, candidatura: { status: c.status }, registroDoDia: c.dia, agora: c.agora });
      const vagaApp: app.VagaDoContrato = {
        inicio: c.vaga.inicio, fim: c.vaga.fim, diasDaSemana: (c.vaga as any).diasDaSemana || [],
        horario: (c.vaga as any).turno || (c.vaga as any).horario || null, status: c.vaga.status,
      };
      const dia = c.dia ? { data: c.dia.data, entrada: c.dia.entrada ? { hora: c.dia.entrada.hora, posicao: null, distanciaMetros: null, comFoto: false } : null, saida: c.dia.saida ? { hora: c.dia.saida.hora, posicao: null, distanciaMetros: null, comFoto: false } : null } : null;
      expect(app.motivoPresencaRecusada({ tipo: c.tipo as app.TipoPresenca, vaga: vagaApp, statusCandidatura: c.status, registroDoDia: dia, agora: c.agora })).toBe(s);
      esperados.push(s);
    }
    // O caso de referência e as fronteiras de horário dão o que se espera.
    expect(esperados[0]).toBeNull();
    expect(esperados[6]).toMatch(/2 horas antes/);
    expect(esperados[7]).toBeNull();
    expect(esperados[8]).toMatch(/já terminou/);
    expect(esperados[11]).toBeNull();
    expect(esperados[13]).toBeNull();
    expect(esperados[14]).toMatch(/2 horas antes/);
    expect(app.TOLERANCIA_ENTRADA_MIN).toBe(servidor.TOLERANCIA_ENTRADA_MIN);
  });

  it('o que a tela oferece hoje', () => {
    const vaga: app.VagaDoContrato = { inicio: '2027-03-10', fim: '2027-03-12', diasDaSemana: [], horario: { inicio: '07:00', fim: '16:00' } };
    const r = (hora: string) => ({ hora, posicao: null, distanciaMetros: null, comFoto: false });
    expect(app.situacaoDeHoje(vaga, 'confirmada', null, QUARTA_10H)).toEqual({ acao: 'entrada' });
    expect(app.situacaoDeHoje(vaga, 'confirmada', { data: '2027-03-10', entrada: r('07:00'), saida: null }, QUARTA_10H)).toEqual({ acao: 'saida' });
    expect(app.situacaoDeHoje(vaga, 'confirmada', { data: '2027-03-10', entrada: r('07:00'), saida: r('16:00') }, QUARTA_10H)).toMatchObject({ acao: 'nenhuma', texto: expect.stringMatching(/Dia completo/) });
    expect(app.situacaoDeHoje(vaga, 'concluida', null, QUARTA_10H)).toMatchObject({ acao: 'nenhuma', texto: expect.stringMatching(/concluído/) });
    expect(app.situacaoDeHoje(vaga, 'confirmada', null, em('10:00', '2027-03-13'))).toMatchObject({ acao: 'nenhuma', texto: expect.stringMatching(/não é um dia/) });
  });

  it('leitura dos campos gravados pelo servidor nunca expõe o caminho da foto', () => {
    const dia = app.lerPresencaDoDia('2027-03-10', { data: '2027-03-10', entrada: { hora: '07:02', posicao: { lat: -22.9, lng: -47, precisao: 12 }, distanciaMetros: 40, foto: 'contratos/v/u/2027-03-10_entrada.jpg' }, saida: { hora: '16:00', posicao: null, distanciaMetros: null, foto: null } });
    expect(dia.entrada).toEqual({ hora: '07:02', posicao: { lat: -22.9, lng: -47, precisao: 12 }, distanciaMetros: 40, comFoto: true });
    expect(dia.saida?.comFoto).toBe(false);
    expect(JSON.stringify(dia)).not.toContain('contratos/');
    expect(app.lerResumoContrato({})).toEqual({ presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null });
    expect(app.rotuloDistancia(120)).toBe('a 120 m do local');
    expect(app.rotuloDistancia(2340)).toBe('a 2,3 km do local');
    expect(app.rotuloDistancia(null)).toBeNull();
  });
});

describe('regras puras do servidor', () => {
  it('posição: opcional, faixas válidas, 5 casas', () => {
    expect(servidor.validarPosicao(undefined)).toBeNull();
    expect(servidor.validarPosicao({ lat: -22.123456789, lng: -47.987654321, precisao: 14.6 })).toEqual({ lat: -22.12346, lng: -47.98765, precisao: 15 });
    for (const ruim of [{ lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: 'x', lng: 0 }, { lat: 0, lng: 0, extra: 1 }, 'texto']) {
      expect(() => servidor.validarPosicao(ruim)).toThrow(servidor.ErroContrato);
    }
    expect(servidor.distanciaMetros({ lat: -22.9071, lng: -47.0632 }, { lat: -22.9071, lng: -47.0632 })).toBe(0);
    const d = servidor.distanciaMetros({ lat: -22.9071, lng: -47.0632 }, { lat: -22.9161, lng: -47.0632 });
    expect(d).toBeGreaterThan(990);
    expect(d).toBeLessThan(1010);
  });

  it('foto: opcional, JPEG ou PNG de verdade, até 2 MB', () => {
    expect(servidor.validarFoto(undefined)).toBeNull();
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
    expect(servidor.validarFoto({ contentType: 'image/jpeg', conteudoBase64: jpeg.toString('base64') })).toMatchObject({ contentType: 'image/jpeg', extensao: 'jpg' });
    expect(servidor.validarFoto({ contentType: 'image/png', conteudoBase64: png.toString('base64') })).toMatchObject({ extensao: 'png' });
    expect(() => servidor.validarFoto({ contentType: 'image/png', conteudoBase64: jpeg.toString('base64') })).toThrow(/não é uma foto válida/);
    expect(() => servidor.validarFoto({ contentType: 'application/pdf', conteudoBase64: jpeg.toString('base64') })).toThrow(servidor.ErroContrato);
    const grande = Buffer.concat([jpeg, Buffer.alloc(servidor.TAMANHO_MAXIMO_FOTO)]);
    expect(() => servidor.validarFoto({ contentType: 'image/jpeg', conteudoBase64: grande.toString('base64') })).toThrow(/2 MB/);
  });

  it('resumo, conclusão e avaliação', () => {
    let r = servidor.resumoDepoisDoRegistro(undefined, 'entrada', '2027-03-10');
    expect(r).toEqual({ dias: 1, completos: 0, ultimoDia: '2027-03-10' });
    r = servidor.resumoDepoisDoRegistro(r, 'saida', '2027-03-10');
    expect(r).toEqual({ dias: 1, completos: 1, ultimoDia: '2027-03-10' });
    expect(servidor.motivoConclusaoRecusada({ status: 'confirmada' })).toMatch(/entrada e saída/);
    expect(servidor.motivoConclusaoRecusada({ status: 'selecionada', presenca: r })).toMatch(/confirmou o serviço/);
    expect(servidor.motivoConclusaoRecusada({ status: 'confirmada', presenca: r })).toBeNull();
    expect(servidor.validarAvaliacao({ nota: 4, comentario: '  bom  ' })).toEqual({ nota: 4, comentario: 'bom' });
    // Comentário longo é cortado em 500 (a tela já limita); tipo errado é recusado.
    expect(servidor.validarAvaliacao({ nota: 3, comentario: 'x'.repeat(501) }).comentario).toHaveLength(500);
    for (const ruim of [{ nota: 0 }, { nota: 6 }, { nota: 3.5 }, { nota: 3, comentario: 12 }]) {
      expect(() => servidor.validarAvaliacao(ruim)).toThrow(servidor.ErroContrato);
    }
    expect(servidor.mediaDaReputacao({ soma: 14, quantidade: 3 })).toBe(4.7);
    expect(servidor.mediaDaReputacao(undefined)).toBeNull();
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
const estado = vi.hoisted(() => ({
  conta: null as any,
  contratos: {
    lerMeuContrato: vi.fn(),
    registrarPresenca: vi.fn(),
    listarPresencas: vi.fn(),
    lerFotoPresenca: vi.fn(),
    concluir: vi.fn(),
    avaliar: vi.fn(),
  } as Record<string, any>,
}));

function marcador(nome: string) {
  return function Marcador() { return <div data-testid="pagina">{nome}</div>; };
}
vi.mock('../../src/pages/Home', () => ({ default: marcador('home') }));
vi.mock('../../src/pages/Cliente', () => ({ default: marcador('cliente') }));
vi.mock('../../src/pages/Motorista', () => ({ default: marcador('motorista') }));
vi.mock('../../src/pages/Admin', () => ({ default: marcador('admin') }));
vi.mock('../../src/context/ContaLayout', async () => {
  const { Outlet } = await import('react-router-dom');
  const { ContaContexto } = await import('../../src/context/contaContexto');
  const { ContratosContexto } = await import('../../src/context/contratosContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <ContratosContexto.Provider value={estado.contratos as any}>
            <Outlet />
          </ContratosContexto.Provider>
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes from '../../src/routes/AppRoutes';
import ContratoNaEmpresa from '../../src/components/contratos/ContratoNaEmpresa';
import { ContratosContexto } from '../../src/context/contratosContexto';

const abrir = (caminho: string) => render(<MemoryRouter initialEntries={[caminho]}><AppRoutes /></MemoryRouter>);
const hoje = () => app.momentoLocal(Date.now()).data;
const SEM = { presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null };
const reg = (hora: string, extra: Partial<app.RegistroPresenca> = {}): app.RegistroPresenca => ({ hora, posicao: null, distanciaMetros: null, comFoto: false, ...extra });

const contrato = (extra: Partial<DetalheContrato> = {}): DetalheContrato => ({
  vagaId: 'vaga_1', tipo: 'ajudante', status: 'confirmada', titulo: 'Descarga no CD', organizacaoNome: 'Logística A', cidade: 'Campinas', uf: 'SP',
  vaga: { inicio: hoje(), fim: hoje(), diasDaSemana: [], horario: { inicio: '00:00', fim: '23:59' } },
  local: { endereco: 'Rua do Centro de Distribuição, 100', contato: 'Portaria' },
  contrato: SEM, presencas: [], ...extra,
});

beforeEach(() => {
  estado.conta = {
    ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_aj', email: 'aj@exemplo.test', nomeExibicao: 'Caio',
    usuario: { nome: 'Caio', telefone: '11988887777', prestador: { habilitada: true, status: 'aprovado' } },
  } as ResumoConta;
  for (const f of Object.values(estado.contratos)) f.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Meu contrato (profissional)', () => {
  it('registra a entrada sem foto e sem local, depois a saída; mostra endereço e dias', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato());
    estado.contratos.registrarPresenca.mockResolvedValueOnce({ hora: '07:02', distanciaMetros: null });
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ presencas: [{ data: hoje(), entrada: reg('07:02'), saida: null }], contrato: { ...SEM, presenca: { dias: 1, completos: 0, ultimoDia: hoje() } } }));
    abrir('/vagas/ajudante/contrato/vaga_1');

    expect(await screen.findByText('Rua do Centro de Distribuição, 100')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Meu contrato' })).toBeTruthy();
    expect(screen.getByText('Portaria')).toBeTruthy();
    expect(screen.getByText(/Nenhum dia registrado/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar entrada' }));
    const form = screen.getByRole('form', { name: 'Registrar entrada' });
    fireEvent.click(within(form).getByRole('checkbox', { name: /localização/ }));
    fireEvent.click(within(form).getByRole('button', { name: 'Confirmar entrada' }));

    await waitFor(() => expect(estado.contratos.registrarPresenca).toHaveBeenCalledWith('vaga_1', 'entrada', {}));
    expect(await screen.findByText(/Entrada registrada às 07:02/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Registrar saída' })).toBeTruthy();
    expect(screen.getAllByText('07:02').length).toBeGreaterThan(0);
  });

  it('foto escolhida aparece pelo nome, pode ser removida e vai junto com a entrada', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValue(contrato());
    estado.contratos.registrarPresenca.mockResolvedValueOnce({ hora: '07:05', distanciaMetros: 25 });
    abrir('/vagas/ajudante/contrato/vaga_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar entrada' }));
    const form = screen.getByRole('form', { name: 'Registrar entrada' });
    expect(within(form).queryByText(/Choose File/)).toBeNull();
    const campo = within(form).getByLabelText('Tirar ou escolher foto') as HTMLInputElement;
    const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'local.jpg', { type: 'image/jpeg' });
    fireEvent.change(campo, { target: { files: [jpeg] } });
    expect(within(form).getByText('local.jpg')).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Remover' }));
    expect(within(form).queryByText('local.jpg')).toBeNull();
    fireEvent.change(within(form).getByLabelText('Tirar ou escolher foto'), { target: { files: [jpeg] } });
    fireEvent.click(within(form).getByRole('checkbox', { name: /localização/ }));
    fireEvent.click(within(form).getByRole('button', { name: 'Confirmar entrada' }));
    await waitFor(() => expect(estado.contratos.registrarPresenca).toHaveBeenCalled());
    const [, tipo, evidencias] = estado.contratos.registrarPresenca.mock.calls[0];
    expect(tipo).toBe('entrada');
    expect(evidencias.foto.contentType).toBe('image/jpeg');
    expect(Buffer.from(evidencias.foto.conteudoBase64, 'base64')[0]).toBe(0xff);
    expect(await screen.findByText(/Entrada registrada às 07:05, a 25 m do local/)).toBeTruthy();
  });

  it('quem ainda não confirmou vê a orientação, não o registro', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ status: 'selecionada' }));
    abrir('/vagas/motorista/contrato/vaga_1');
    expect(await screen.findByText(/depois que a empresa escolhe você/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar entrada' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ver minhas candidaturas' }).getAttribute('href')).toBe('/vagas/motorista');
  });

  it('erro do servidor aparece com texto claro; tentar de novo recarrega', async () => {
    estado.contratos.lerMeuContrato.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'functions/unavailable' }));
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato());
    abrir('/vagas/ajudante/contrato/vaga_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('button', { name: 'Registrar entrada' })).toBeTruthy();
  });

  it('dia completo: sem botão; concluído: avalia a empresa uma vez', async () => {
    const completo = { data: hoje(), entrada: reg('07:00', { comFoto: true, posicao: { lat: 1, lng: 1, precisao: 10 }, distanciaMetros: 30 }), saida: reg('16:00') };
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ status: 'concluida', presencas: [completo], contrato: { ...SEM, presenca: { dias: 1, completos: 1, ultimoDia: hoje() } } }));
    estado.contratos.avaliar.mockResolvedValueOnce(undefined);
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ status: 'concluida', presencas: [completo], contrato: { ...SEM, avaliacaoDoProfissional: { nota: 5, comentario: 'Ótima' } } }));
    abrir('/vagas/ajudante/contrato/vaga_1');

    expect(await screen.findByText('Serviço concluído pela empresa.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Registrar/ })).toBeNull();
    expect(screen.getAllByText(/com foto · a 30 m do local/).length).toBeGreaterThan(0);

    const form = screen.getByRole('form', { name: 'Como foi trabalhar com esta empresa?' });
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar avaliação' }));
    expect(within(form).getByRole('alert').textContent).toMatch(/Escolha uma nota/);
    fireEvent.click(within(form).getByLabelText('5 – Excelente'));
    fireEvent.change(within(form).getByLabelText(/Comentário/), { target: { value: 'Ótima' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar avaliação' }));
    await waitFor(() => expect(estado.contratos.avaliar).toHaveBeenCalledWith('vaga_1', { nota: 5, comentario: 'Ótima' }));
    expect(await screen.findByText('Sua avaliação da empresa')).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Como foi trabalhar com esta empresa?' })).toBeNull();
  });
});

describe('contrato na área da empresa', () => {
  const montar = (props: Partial<Parameters<typeof ContratoNaEmpresa>[0]> = {}) => {
    const aoMudar = vi.fn();
    render(
      <ContratosContexto.Provider value={estado.contratos as any}>
        <ContratoNaEmpresa vagaId="vaga_1" uid="u_aj" nome="Caio" status="confirmada" contrato={{ ...SEM, presenca: { dias: 1, completos: 1, ultimoDia: hoje() } }} podeGerir aoMudar={aoMudar} {...props} />
      </ContratosContexto.Provider>,
    );
    return aoMudar;
  };

  it('mostra os dias, alerta distância grande, abre a foto e conclui com confirmação', async () => {
    estado.contratos.listarPresencas.mockResolvedValue([
      { data: '2027-03-10', entrada: reg('07:02', { comFoto: true, posicao: { lat: 1, lng: 1, precisao: 10 }, distanciaMetros: 1800 }), saida: reg('16:05') },
    ]);
    estado.contratos.lerFotoPresenca.mockResolvedValueOnce('data:image/jpeg;base64,AAAA');
    estado.contratos.concluir.mockResolvedValueOnce(undefined);
    const aoMudar = montar();

    expect(await screen.findByText('a 1,8 km do local (longe)')).toBeTruthy();
    expect(screen.getByText('sem foto')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto' }));
    await waitFor(() => expect(estado.contratos.lerFotoPresenca).toHaveBeenCalledWith('vaga_1', 'u_aj', '2027-03-10', 'entrada'));
    expect((await screen.findByRole('img', { name: /Foto da entrada/ })).getAttribute('src')).toBe('data:image/jpeg;base64,AAAA');

    fireEvent.click(screen.getByRole('button', { name: 'Concluir serviço' }));
    expect(screen.getByText(/não poderá registrar mais dias/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar conclusão' }));
    await waitFor(() => expect(estado.contratos.concluir).toHaveBeenCalledWith('vaga_1', 'u_aj'));
    expect(aoMudar).toHaveBeenCalled();
  });

  it('sem dia completo não oferece concluir; sem permissão não conclui nem avalia', async () => {
    estado.contratos.listarPresencas.mockResolvedValue([]);
    montar({ contrato: SEM });
    expect(await screen.findByText('Nenhum dia registrado ainda.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Concluir serviço' })).toBeNull();
    expect(screen.getByText(/cancele a vaga/)).toBeTruthy();
    cleanup();
    montar({ status: 'concluida', podeGerir: false });
    await screen.findByText(/Presença/);
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Concluir serviço' })).toBeNull();
  });

  it('concluído: a empresa avalia o profissional', async () => {
    estado.contratos.listarPresencas.mockResolvedValue([]);
    estado.contratos.avaliar.mockResolvedValueOnce(undefined);
    montar({ status: 'concluida', contrato: { ...SEM, avaliacaoDoProfissional: { nota: 4, comentario: null } } });
    expect(await screen.findByText('Caio avaliou a empresa')).toBeTruthy();
    const form = screen.getByRole('form', { name: 'Avaliar Caio' });
    fireEvent.click(within(form).getByLabelText('3 – Bom'));
    fireEvent.click(within(form).getByRole('button', { name: 'Enviar avaliação' }));
    await waitFor(() => expect(estado.contratos.avaliar).toHaveBeenCalledWith('vaga_1', { nota: 3, comentario: '' }, 'u_aj'));
  });
});
