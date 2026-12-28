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
    expect(dia.entrada).toEqual({ hora: '07:02', posicao: { lat: -22.9, lng: -47, precisao: 12 }, distanciaMetros: 40, comFoto: true, foraDoRaio: false, pinConferido: false });
    expect(dia.saida?.comFoto).toBe(false);
    // CONT-2: o deslocamento traz só estado e distância (nunca a posição exata).
    const comCaminho = app.lerPresencaDoDia('2027-03-10', { deslocamento: { ativo: true, expiraEmMs: 10, atualizadoEmMs: 5, distanciaMetros: 800, posicao: { lat: 1, lng: 2, precisao: 9 } } });
    expect(comCaminho.deslocamento).toEqual({ ativo: true, expiraEmMs: 10, atualizadoEmMs: 5, distanciaMetros: 800 });
    expect(app.deslocamentoAtivo(comCaminho.deslocamento, 9)).toBe(true);
    expect(app.deslocamentoAtivo(comCaminho.deslocamento, 11)).toBe(false);
    expect(JSON.stringify(dia)).not.toContain('contratos/');
    expect(app.lerResumoContrato({})).toEqual({ presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null, digital: null });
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
    // CONT-1: a conclusão saiu daqui (functions/lib/contrato-digital.js, testada em contrato-digital.test.ts).
    expect(servidor.motivoConclusaoRecusada).toBeUndefined();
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
    lerContratoDigital: vi.fn(),
    assinarContratoDigital: vi.fn(),
    gerarContratoDigital: vi.fn(),
    proporAditivo: vi.fn(),
    gerarPinPresenca: vi.fn(),
    deslocamento: vi.fn(),
    lerPontoChegada: vi.fn(),
    definirPontoChegada: vi.fn(),
    localizarEndereco: vi.fn(),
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
import PontoDeChegada from '../../src/components/contratos/PontoDeChegada';
import { ContratosContexto } from '../../src/context/contratosContexto';

const abrir = (caminho: string) => render(<MemoryRouter initialEntries={[caminho]}><AppRoutes /></MemoryRouter>);
const hoje = () => app.momentoLocal(Date.now()).data;
const SEM = { presenca: { dias: 0, completos: 0, ultimoDia: null }, avaliacaoDaEmpresa: null, avaliacaoDoProfissional: null, digital: null };

// CONT-1: contrato digital lido do servidor (simulado).
const HASH = 'a'.repeat(64);
const TERMO = 'Li o contrato completo, concordo com todas as condições e assino digitalmente.';
const versaoV = (versao: number, extra: Record<string, unknown> = {}) => ({
  versao, hash: versao === 1 ? HASH : 'b'.repeat(64), situacao: 'em_assinatura',
  assinaturas: { empresa: null, profissional: null }, aditivo: null, ...extra,
});
const lidoDigital = (status: string, extra: Record<string, unknown> = {}, versoes = [versaoV(1)]) => ({
  contrato: { numero: 'FG-2027-ABCDEF12', versao: 1, status, hash: HASH, termos: null, expiraEm: null, aditivoPendente: null, termoAceite: TERMO, ...extra },
  versoes,
  pdf: { versao: versoes[versoes.length - 1].versao, conteudoBase64: btoa('%PDF-1.4 teste'), integro: true },
});
const reg = (hora: string, extra: Partial<app.RegistroPresenca> = {}): app.RegistroPresenca => ({ hora, posicao: null, distanciaMetros: null, comFoto: false, foraDoRaio: false, pinConferido: false, ...extra });

// CONT-2: GPS simulado. `ok` com a precisão dada; `negada` = permissão negada (código 1).
function gps(resposta: { precisao: number } | 'negada' | 'indisponivel') {
  const geolocation = {
    getCurrentPosition: vi.fn((ok: PositionCallback, erro: PositionErrorCallback) => {
      if (typeof resposta === 'object') ok({ coords: { latitude: -22.9075, longitude: -47.0632, accuracy: resposta.precisao } } as GeolocationPosition);
      else erro({ code: resposta === 'negada' ? 1 : 2 } as GeolocationPositionError);
    }),
    watchPosition: vi.fn(() => 7),
    clearWatch: vi.fn(),
  };
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
  return geolocation;
}
const JPEG = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'local.jpg', { type: 'image/jpeg' });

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
  it('entrada exige foto e PIN; vai com a localização; depois a saída; mostra endereço e dias', async () => {
    gps({ precisao: 12 });
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato());
    estado.contratos.registrarPresenca.mockResolvedValueOnce({ hora: '07:02', distanciaMetros: 40, foraDoRaio: false });
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ presencas: [{ data: hoje(), entrada: reg('07:02', { pinConferido: true, comFoto: true }), saida: null }], contrato: { ...SEM, presenca: { dias: 1, completos: 0, ultimoDia: hoje() } } }));
    abrir('/vagas/ajudante/contrato/vaga_1');

    expect(await screen.findByText('Rua do Centro de Distribuição, 100')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Meu contrato' })).toBeTruthy();
    expect(screen.getByText('Portaria')).toBeTruthy();
    expect(screen.getByText(/Nenhum dia registrado/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar entrada' }));
    const form = screen.getByRole('form', { name: 'Registrar entrada' });
    // A localização não é mais opcional: não existe a caixa de marcar.
    expect(within(form).queryByRole('checkbox')).toBeNull();
    const confirmar = within(form).getByRole('button', { name: 'Confirmar entrada' }) as HTMLButtonElement;
    expect(confirmar.disabled).toBe(true);
    expect(within(form).queryByText(/Choose File/)).toBeNull();
    const campo = within(form).getByLabelText('Tirar ou escolher foto') as HTMLInputElement;
    fireEvent.change(campo, { target: { files: [JPEG()] } });
    expect(within(form).getByText('local.jpg')).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Remover' }));
    expect(within(form).queryByText('local.jpg')).toBeNull();
    fireEvent.change(within(form).getByLabelText('Tirar ou escolher foto'), { target: { files: [JPEG()] } });
    expect(confirmar.disabled).toBe(true); // falta o PIN
    const pin = within(form).getByLabelText('PIN de entrada') as HTMLInputElement;
    fireEvent.change(pin, { target: { value: '12a-34 56 7' } });
    expect(pin.value).toBe('123456'); // só números, 6 dígitos
    expect(confirmar.disabled).toBe(false);
    fireEvent.click(confirmar);

    await waitFor(() => expect(estado.contratos.registrarPresenca).toHaveBeenCalled());
    const [, tipo, evidencias] = estado.contratos.registrarPresenca.mock.calls[0];
    expect(tipo).toBe('entrada');
    expect(evidencias).toMatchObject({ pin: '123456', posicao: { lat: -22.9075, lng: -47.0632, precisao: 12 } });
    expect(evidencias.foto.contentType).toBe('image/jpeg');
    expect(Buffer.from(evidencias.foto.conteudoBase64, 'base64')[0]).toBe(0xff);
    expect(await screen.findByText(/Entrada registrada às 07:02, a 40 m do local\./)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Registrar saída' })).toBeTruthy();
    expect(screen.getAllByText(/PIN conferido/).length).toBeGreaterThan(0);
  });

  it('localização negada, indisponível ou com sinal fraco: explica e não envia', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValue(contrato());
    const preencherEConfirmar = async () => {
      const form = screen.getByRole('form', { name: 'Registrar entrada' });
      fireEvent.change(within(form).getByLabelText(/^(Tirar ou escolher|Trocar) foto$/), { target: { files: [JPEG()] } });
      fireEvent.change(within(form).getByLabelText('PIN de entrada'), { target: { value: '123456' } });
      fireEvent.click(within(form).getByRole('button', { name: 'Confirmar entrada' }));
    };
    abrir('/vagas/ajudante/contrato/vaga_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar entrada' }));

    gps('negada');
    await preencherEConfirmar();
    expect(await screen.findByText(/localização está bloqueada para o FRETOGO/)).toBeTruthy();
    gps('indisponivel');
    await preencherEConfirmar();
    expect(await screen.findByText(/não conseguiu a localização/)).toBeTruthy();
    gps({ precisao: 400 });
    await preencherEConfirmar();
    expect(await screen.findByText(/sinal do GPS está fraco \(precisão de 400 m\)/)).toBeTruthy();
    expect(estado.contratos.registrarPresenca).not.toHaveBeenCalled();
  });

  it('erro do servidor (fora do raio, PIN incorreto) aparece; saída longe registra com alerta', async () => {
    gps({ precisao: 10 });
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato());
    estado.contratos.registrarPresenca.mockRejectedValueOnce(Object.assign(new Error('Você está a 2 km do local do serviço. A entrada só é registrada a até 300 m.'), { code: 'functions/failed-precondition' }));
    abrir('/vagas/ajudante/contrato/vaga_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar entrada' }));
    const form = screen.getByRole('form', { name: 'Registrar entrada' });
    fireEvent.change(within(form).getByLabelText('Tirar ou escolher foto'), { target: { files: [JPEG()] } });
    fireEvent.change(within(form).getByLabelText('PIN de entrada'), { target: { value: '123456' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Confirmar entrada' }));
    expect(await screen.findByText(/a 2 km do local do serviço/)).toBeTruthy();
    cleanup();

    estado.contratos.lerMeuContrato.mockReset();
    estado.contratos.lerMeuContrato.mockResolvedValue(contrato({ presencas: [{ data: hoje(), entrada: reg('07:02'), saida: null }] }));
    estado.contratos.registrarPresenca.mockResolvedValueOnce({ hora: '16:10', distanciaMetros: 2100, foraDoRaio: true });
    abrir('/vagas/ajudante/contrato/vaga_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Registrar saída' }));
    const saida = screen.getByRole('form', { name: 'Registrar saída' });
    expect(within(saida).queryByLabelText('PIN de entrada')).toBeNull();
    fireEvent.click(within(saida).getByRole('button', { name: 'Confirmar saída' }));
    await waitFor(() => expect(estado.contratos.registrarPresenca).toHaveBeenCalledWith('vaga_1', 'saida', { posicao: { lat: -22.9075, lng: -47.0632, precisao: 10 } }));
    expect(await screen.findByText(/Saída registrada às 16:10, a 2,1 km do local\. Você estava longe do local/)).toBeTruthy();
  });

  it('"Estou a caminho": começa com a posição, acompanha com a tela aberta e para', async () => {
    const geo = gps({ precisao: 20 });
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato());
    estado.contratos.deslocamento.mockResolvedValue({ ignorado: false });
    const ativo = { ativo: true, expiraEmMs: Date.now() + 3600000, atualizadoEmMs: Date.now(), distanciaMetros: 2300 };
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ presencas: [{ data: hoje(), entrada: null, saida: null, deslocamento: ativo }] }));
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ presencas: [{ data: hoje(), entrada: null, saida: null, deslocamento: { ...ativo, ativo: false } }] }));
    abrir('/vagas/ajudante/contrato/vaga_1');

    fireEvent.click(await screen.findByRole('button', { name: 'Estou a caminho' }));
    await waitFor(() => expect(estado.contratos.deslocamento).toHaveBeenCalledWith('vaga_1', 'iniciar', { lat: -22.9075, lng: -47.0632, precisao: 20 }));
    expect(await screen.findByText(/A empresa está vendo o seu trajeto\. Você está a 2,3 km do local\./)).toBeTruthy();
    expect(geo.watchPosition).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Parar de compartilhar' }));
    await waitFor(() => expect(estado.contratos.deslocamento).toHaveBeenCalledWith('vaga_1', 'parar'));
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    expect(await screen.findByRole('button', { name: 'Estou a caminho' })).toBeTruthy();
  });

  it('quem ainda não foi escolhido vê a orientação, não o registro', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ status: 'enviada' }));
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
    await waitFor(() => expect(estado.contratos.concluir).toHaveBeenCalledWith('vaga_1', 'u_aj', undefined));
    expect(aoMudar).toHaveBeenCalled();
  });

  it('CONT-2: gera o PIN de hoje, vê quem está a caminho e os alertas de cada registro', async () => {
    estado.contratos.listarPresencas.mockResolvedValue([
      { data: hoje(), entrada: null, saida: null, deslocamento: { ativo: true, expiraEmMs: Date.now() + 3600000, atualizadoEmMs: Date.now(), distanciaMetros: 900 } },
      { data: '2027-03-10', entrada: reg('07:02', { pinConferido: true, comFoto: true, posicao: { lat: 1, lng: 1, precisao: 10 }, distanciaMetros: 40 }), saida: reg('16:05', { posicao: { lat: 1, lng: 1, precisao: 10 }, distanciaMetros: 2100, foraDoRaio: true }) },
    ]);
    estado.contratos.gerarPinPresenca.mockResolvedValueOnce({ pin: '482913', dia: hoje(), expiraEmMs: Date.now() + 7200000, validadeMinutos: 120 });
    montar();
    expect(await screen.findByText(/Caio está a caminho, a 900 m do local/)).toBeTruthy();
    expect(screen.getByText('PIN conferido')).toBeTruthy();
    expect(screen.getByText('a 2,1 km do local (longe)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Gerar PIN de entrada de hoje' }));
    await waitFor(() => expect(estado.contratos.gerarPinPresenca).toHaveBeenCalledWith('vaga_1', 'u_aj'));
    expect((await screen.findByLabelText('PIN')).textContent).toBe('482913');
    expect(screen.getByText(/Mostre só para Caio, no local/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gerar outro PIN' })).toBeTruthy();
  });

  it('CONT-2: sem permissão não gera PIN; com a entrada de hoje feita, o PIN some', async () => {
    estado.contratos.listarPresencas.mockResolvedValue([{ data: hoje(), entrada: reg('07:00', { pinConferido: true }), saida: null }]);
    montar({ podeGerir: false });
    await screen.findByText('PIN conferido');
    expect(screen.queryByRole('button', { name: 'Gerar PIN de entrada de hoje' })).toBeNull();
    cleanup();
    montar();
    await screen.findByText('PIN conferido');
    expect(screen.queryByRole('button', { name: 'Gerar PIN de entrada de hoje' })).toBeNull();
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


describe('ponto de chegada (CONT-2)', () => {
  const montar = (podeGerir = true) => render(
    <ContratosContexto.Provider value={estado.contratos as any}><PontoDeChegada vagaId="vaga_1" podeGerir={podeGerir} /></ContratosContexto.Provider>,
  );
  it('sem ponto: avisa que ninguém registra a entrada; marca no local com GPS preciso ou pelo endereço', async () => {
    gps({ precisao: 9 });
    estado.contratos.lerPontoChegada.mockResolvedValueOnce({ ponto: null, endereco: 'Rua do CD, 100' });
    estado.contratos.lerPontoChegada.mockResolvedValue({ ponto: { lat: -22.9, lng: -47, origem: 'aparelho', definidoEmMs: 1 }, endereco: 'Rua do CD, 100' });
    estado.contratos.definirPontoChegada.mockResolvedValue(undefined);
    estado.contratos.localizarEndereco.mockResolvedValueOnce({ lat: -22.91, lng: -47.01 });
    montar();
    expect(await screen.findByText(/sem ele, ninguém consegue registrar a entrada/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Estou no local agora' }));
    await waitFor(() => expect(estado.contratos.definirPontoChegada).toHaveBeenCalledWith('vaga_1', { lat: -22.9075, lng: -47.0632, precisao: 9, origem: 'aparelho' }));
    expect(await screen.findByText('Ponto de chegada marcado no local, pelo GPS.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Usar o endereço da vaga' }));
    await waitFor(() => expect(estado.contratos.localizarEndereco).toHaveBeenCalledWith('Rua do CD, 100'));
    expect(estado.contratos.definirPontoChegada).toHaveBeenLastCalledWith('vaga_1', { lat: -22.91, lng: -47.01, origem: 'endereco' });
  });
  it('GPS fraco não marca; sem permissão de publicar, só consulta', async () => {
    gps({ precisao: 600 });
    estado.contratos.lerPontoChegada.mockResolvedValue({ ponto: null, endereco: 'Rua do CD, 100' });
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Estou no local agora' }));
    expect(await screen.findByText(/sinal do GPS está fraco \(precisão de 600 m\)/)).toBeTruthy();
    expect(estado.contratos.definirPontoChegada).not.toHaveBeenCalled();
    cleanup();
    montar(false);
    await screen.findByText(/ninguém consegue registrar a entrada/);
    expect(screen.queryByRole('button', { name: 'Estou no local agora' })).toBeNull();
  });
});

describe('contrato digital (CONT-1)', () => {
  it('selecionado: lê o PDF, só assina depois de marcar a declaração; a assinatura confirma', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValueOnce(contrato({ status: 'selecionada' }));
    estado.contratos.lerContratoDigital.mockResolvedValueOnce(lidoDigital('aguardando_profissional', { expiraEm: Date.now() + 3600000 }, [versaoV(1, { assinaturas: { empresa: { papel: 'empresa', nome: 'Ana', em: Date.now(), hash: HASH, termo: TERMO }, profissional: null } })]));
    estado.contratos.assinarContratoDigital.mockResolvedValueOnce('confirmado');
    estado.contratos.lerContratoDigital.mockResolvedValue(lidoDigital('assinado'));
    estado.contratos.lerMeuContrato.mockResolvedValue(contrato());
    abrir('/vagas/ajudante/contrato/vaga_1');

    expect(await screen.findByText(/só vale depois que as duas partes assinarem/)).toBeTruthy();
    expect(await screen.findByText('Contrato nº FG-2027-ABCDEF12')).toBeTruthy();
    expect(screen.getByText(/Empresa:/).textContent).toMatch(/assinou \(Ana\)/);
    expect(screen.queryByRole('button', { name: 'Registrar entrada' })).toBeNull();
    const assinar = screen.getByRole('button', { name: /Li, concordo e assino digitalmente/ }) as HTMLButtonElement;
    expect(assinar.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: TERMO }));
    expect(assinar.disabled).toBe(false);
    fireEvent.click(assinar);
    await waitFor(() => expect(estado.contratos.assinarContratoDigital).toHaveBeenCalledWith({ vagaId: 'vaga_1', versao: 1, hash: HASH, decisao: 'assinar' }));
    expect(await screen.findByText(/Contrato assinado pelas duas partes/)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Registrar entrada' })).toBeTruthy();
  });

  it('recusar pede confirmação; arquivo que não confere não deixa assinar', async () => {
    estado.contratos.lerMeuContrato.mockResolvedValue(contrato({ status: 'selecionada' }));
    estado.contratos.lerContratoDigital.mockResolvedValueOnce(lidoDigital('aguardando_profissional'));
    estado.contratos.assinarContratoDigital.mockResolvedValueOnce('recusado');
    estado.contratos.lerContratoDigital.mockResolvedValue(lidoDigital('recusado'));
    abrir('/vagas/ajudante/contrato/vaga_1');
    fireEvent.click(await screen.findByRole('button', { name: 'Não aceito' }));
    expect(estado.contratos.assinarContratoDigital).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(estado.contratos.assinarContratoDigital).toHaveBeenCalledWith({ vagaId: 'vaga_1', versao: 1, hash: HASH, decisao: 'recusar' }));
    cleanup();

    estado.contratos.lerContratoDigital.mockReset();
    estado.contratos.lerContratoDigital.mockResolvedValue({ ...lidoDigital('aguardando_profissional'), pdf: { versao: 1, conteudoBase64: btoa('x'), integro: false } });
    abrir('/vagas/ajudante/contrato/vaga_1');
    expect(await screen.findByText(/não confere com o original/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /assino digitalmente/ })).toBeNull();
  });

  it('aditivo pendente: o profissional lê a versão nova e assina', async () => {
    const aditivo = versaoV(2, { aditivo: { diferencas: [{ campo: 'valorDiaria', rotulo: 'Diária', de: 'R$ 150,00', para: 'R$ 180,00' }], justificativa: 'Reajuste combinado.' } });
    const comAditivo = (pdfVersao: number) => ({ ...lidoDigital('assinado', { aditivoPendente: { versao: 2, hash: aditivo.hash } }, [versaoV(1, { situacao: 'assinada' }), aditivo]), pdf: { versao: pdfVersao, conteudoBase64: btoa('%PDF'), integro: true } });
    estado.contratos.lerMeuContrato.mockResolvedValue(contrato());
    estado.contratos.lerContratoDigital.mockImplementation((_v: string, _u: string, versao?: number) => Promise.resolve(comAditivo(versao || 1)));
    estado.contratos.assinarContratoDigital.mockResolvedValueOnce('aditivo_assinado');
    abrir('/vagas/ajudante/contrato/vaga_1');
    expect(await screen.findByText(/Aditivo proposto pela empresa/)).toBeTruthy();
    expect(screen.getByText(/Reajuste combinado/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ler o aditivo' }));
    await waitFor(() => expect(estado.contratos.lerContratoDigital).toHaveBeenLastCalledWith('vaga_1', undefined, 2));
    fireEvent.click(await screen.findByRole('checkbox', { name: TERMO }));
    fireEvent.click(screen.getByRole('button', { name: /assino o aditivo/ }));
    await waitFor(() => expect(estado.contratos.assinarContratoDigital).toHaveBeenCalledWith({ vagaId: 'vaga_1', versao: 2, hash: aditivo.hash, decisao: 'assinar' }));
  });

  it('empresa: assina a versão 1 na seleção; financeiro não assina', async () => {
    estado.contratos.lerContratoDigital.mockResolvedValueOnce(lidoDigital('aguardando_empresa'));
    estado.contratos.assinarContratoDigital.mockResolvedValueOnce('empresa');
    estado.contratos.lerContratoDigital.mockResolvedValue(lidoDigital('aguardando_profissional'));
    const aoMudar = vi.fn();
    render(
      <ContratosContexto.Provider value={estado.contratos as any}>
        <ContratoNaEmpresa vagaId="vaga_1" uid="u_aj" nome="Caio" status="selecionada" contrato={SEM} podeGerir aoMudar={aoMudar} />
      </ContratosContexto.Provider>,
    );
    fireEvent.click(await screen.findByRole('checkbox', { name: TERMO }));
    fireEvent.click(screen.getByRole('button', { name: /Li, concordo e assino digitalmente/ }));
    await waitFor(() => expect(estado.contratos.assinarContratoDigital).toHaveBeenCalledWith({ vagaId: 'vaga_1', uid: 'u_aj', versao: 1, hash: HASH, decisao: 'assinar' }));
    expect(await screen.findByText(/Caio foi avisado para ler e assinar/)).toBeTruthy();
    expect(estado.contratos.listarPresencas).not.toHaveBeenCalled();
    cleanup();

    estado.contratos.lerContratoDigital.mockReset();
    estado.contratos.lerContratoDigital.mockResolvedValue(lidoDigital('aguardando_empresa'));
    render(
      <ContratosContexto.Provider value={estado.contratos as any}>
        <ContratoNaEmpresa vagaId="vaga_1" uid="u_aj" nome="Caio" status="selecionada" contrato={SEM} podeGerir={false} aoMudar={() => undefined} />
      </ContratosContexto.Provider>,
    );
    expect(await screen.findByText(/Quem publica vagas na empresa assina/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /assino digitalmente/ })).toBeNull();
  });

  it('empresa: concluir com dias faltando exige justificativa; aditivo vai com os campos que mudam', async () => {
    const digital = { numero: 'FG-2027-ABCDEF12', versao: 1, status: 'assinado' as const, hash: HASH, expiraEm: null, aditivoPendente: null,
      termos: { inicio: '2027-03-10', fim: '2027-03-12', diasDaSemana: null, horario: { inicio: '07:00', fim: '16:00' }, dias: 3 } };
    estado.contratos.listarPresencas.mockResolvedValue([]);
    estado.contratos.lerContratoDigital.mockResolvedValue(lidoDigital('assinado'));
    estado.contratos.concluir.mockResolvedValue(undefined);
    estado.contratos.proporAditivo.mockResolvedValue([]);
    render(
      <ContratosContexto.Provider value={estado.contratos as any}>
        <ContratoNaEmpresa vagaId="vaga_1" uid="u_aj" nome="Caio" status="confirmada" podeGerir aoMudar={() => undefined}
          contrato={{ ...SEM, presenca: { dias: 1, completos: 1, ultimoDia: '2027-03-10' }, digital }} />
      </ContratosContexto.Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Concluir serviço' }));
    expect(screen.getByText(/Faltam 2 dia\(s\)/)).toBeTruthy();
    const concluir = screen.getByRole('button', { name: 'Concluir com exceção' }) as HTMLButtonElement;
    expect(concluir.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: /Explique por que concluir/ }), { target: { value: 'Chuva suspendeu dois dias.' } });
    fireEvent.click(concluir);
    await waitFor(() => expect(estado.contratos.concluir).toHaveBeenCalledWith('vaga_1', 'u_aj', { justificativa: 'Chuva suspendeu dois dias.' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Propor aditivo' }));
    const form = screen.getByRole('form', { name: 'Propor aditivo' });
    fireEvent.change(within(form).getByLabelText(/Nova diária/), { target: { value: '180' } });
    fireEvent.change(within(form).getByLabelText(/Motivo do aditivo/), { target: { value: 'Reajuste combinado com a equipe.' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Assinar e enviar o aditivo' }));
    await waitFor(() => expect(estado.contratos.proporAditivo).toHaveBeenCalledWith('vaga_1', 'u_aj', { valorDiaria: 180, justificativa: 'Reajuste combinado com a equipe.' }));
  });
});
