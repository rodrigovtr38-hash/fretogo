// @vitest-environment jsdom
// =========================================================
// UX-4c: perfil pessoal da conta (foto e contato de emergência) e locomoção
// do ajudante.
// - Cópias das regras do servidor (functions/lib/perfil-pessoal.js e
//   functions/lib/cadastro-regras.js) iguais às do app.
// - Tela /conta: enviar e remover foto, contato com consentimento obrigatório.
// - Cartão do candidato na empresa: foto pedida com a vaga; sem foto, iniciais.
// O servidor de verdade: tests/integracao/perfil-pessoal.test.ts.
// =========================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createRequire } from 'module';
import path from 'path';

import { CONTA_ANONIMA, resumirUsuario, type ResumoConta } from '../../src/lib/conta';
import * as pessoal from '../../src/lib/perfilPessoal';
import * as prestador from '../../src/lib/prestador';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/perfil-pessoal.js'));
const cadastro = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

describe('regras: cópias iguais às do servidor', () => {
  it('consentimento, versão e relações', () => {
    expect(pessoal.TEXTO_CONSENTIMENTO_EMERGENCIA).toBe(servidor.TEXTO_CONSENTIMENTO_EMERGENCIA);
    expect(pessoal.VERSAO_CONSENTIMENTO_EMERGENCIA).toBe(servidor.VERSAO_CONSENTIMENTO_EMERGENCIA);
    expect([...pessoal.RELACOES_EMERGENCIA]).toEqual([...servidor.RELACOES_EMERGENCIA]);
  });

  it('o app recusa o mesmo contato que o servidor recusa', () => {
    const casos = [
      { nome: 'Maria', telefone: '11977776666', relacao: 'familiar', consentimento: true },
      { nome: 'M', telefone: '11977776666', relacao: 'familiar', consentimento: true },
      { nome: 'Maria', telefone: '123', relacao: 'familiar', consentimento: true },
      { nome: 'Maria', telefone: '+55 11 97777-6666', relacao: 'amigo', consentimento: true },
      { nome: 'Maria', telefone: '11977776666', relacao: 'chefe', consentimento: true },
      { nome: 'Maria', telefone: '11977776666', relacao: 'familiar', consentimento: false },
    ];
    for (const c of casos) {
      let aceitoNoServidor = true;
      try { servidor.validarContatoEmergencia(c); } catch { aceitoNoServidor = false; }
      const { consentimento, ...contato } = c;
      expect(pessoal.problemasDoContato(contato as pessoal.ContatoEmergencia, consentimento).length === 0).toBe(aceitoNoServidor);
    }
  });

  it('locomoção: lista e derivação do transporte iguais', () => {
    expect([...prestador.LOCOMOCAO_PRESTADOR]).toEqual([...cadastro.LOCOMOCAO_PRESTADOR]);
    for (const l of prestador.LOCOMOCAO_PRESTADOR) expect(prestador.transporteDaLocomocao([l])).toBe(cadastro.transporteDaLocomocao([l]));
    expect(prestador.transporteDaLocomocao(['bicicleta', 'carro_proprio'])).toBe(cadastro.transporteDaLocomocao(['bicicleta', 'carro_proprio']));
    // "Só se a empresa levar" é exclusiva.
    expect(prestador.alternarLocomocao(['a_pe', 'bicicleta'], 'so_transporte_da_empresa', true)).toEqual(['so_transporte_da_empresa']);
    expect(prestador.alternarLocomocao(['so_transporte_da_empresa'], 'a_pe', true)).toEqual(['a_pe']);
    // Perfil antigo, só com transporte: vira a locomoção equivalente.
    expect(prestador.lerPerfilPrestador({ funcoes: ['carga_descarga'], preferencias: { transporte: 'fornecido_pela_empresa', alimentacao: 'propria' } }).perfil.preferencias.locomocao).toEqual(['so_transporte_da_empresa']);
  });

  it('iniciais, telefone legível e o resumo da conta', () => {
    expect(pessoal.iniciais('Caio da Silva Souza')).toBe('CS');
    expect(pessoal.iniciais('ana')).toBe('A');
    expect(pessoal.iniciais('')).toBe('?');
    expect(pessoal.telefoneLegivel('11977776666')).toBe('(11) 97777-6666');
    expect(resumirUsuario({ nome: 'A', foto: { versao: 'abc123abc123' }, temContatoEmergencia: true })).toMatchObject({ fotoVersao: 'abc123abc123', temContatoEmergencia: true });
    const semNada = resumirUsuario({ nome: 'A' });
    expect(semNada).not.toHaveProperty('fotoVersao');
    expect(semNada).not.toHaveProperty('temContatoEmergencia');
  });
});

// ---------------------------------------------------------
// Telas
// ---------------------------------------------------------
const estado = vi.hoisted(() => ({
  conta: null as any,
  privacidade: {} as Record<string, any>,
}));

vi.mock('../../src/lib/fotoPresenca', () => ({
  prepararFotoPresenca: vi.fn(async () => ({ contentType: 'image/jpeg', conteudoBase64: 'QUJD' })),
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
  const { PrivacidadeContexto } = await import('../../src/context/privacidadeContexto');
  const nada = async () => undefined;
  return {
    default: function ContaLayoutSimulado() {
      return (
        <ContaContexto.Provider value={{ conta: estado.conta, entrar: nada, sair: nada, registrar: nada, recarregarOrganizacoes: nada }}>
          <PrivacidadeContexto.Provider value={estado.privacidade as any}>
            <Outlet />
          </PrivacidadeContexto.Provider>
        </ContaContexto.Provider>
      );
    },
  };
});

import AppRoutes from '../../src/routes/AppRoutes';
import FotoDoCandidato from '../../src/components/FotoDoCandidato';
import { PrivacidadeContexto } from '../../src/context/privacidadeContexto';

const abrir = (caminho: string) => render(<MemoryRouter initialEntries={[caminho]}><AppRoutes /></MemoryRouter>);

beforeEach(() => {
  estado.conta = {
    ...CONTA_ANONIMA, estado: 'pronto', uid: 'u_aj', email: 'caio@exemplo.test', nomeExibicao: 'Caio',
    usuario: { nome: 'Caio Souza', telefone: '11988887777', prestador: { habilitada: true, status: 'aprovado' } },
  } as ResumoConta;
  estado.privacidade = {
    lerMeuPedido: vi.fn().mockResolvedValue(null),
    lerPreferenciasAvisos: vi.fn().mockResolvedValue({ lembretes: true, assinaturas: true, pendencias: true, silencio: { ativo: false, inicio: '22:00', fim: '07:00' } }),
    lerFoto: vi.fn().mockResolvedValue(null),
    salvarFoto: vi.fn().mockResolvedValue(undefined),
    removerFoto: vi.fn().mockResolvedValue(undefined),
    lerContatoEmergencia: vi.fn().mockResolvedValue(null),
    salvarContatoEmergencia: vi.fn().mockResolvedValue(undefined),
    removerContatoEmergencia: vi.fn().mockResolvedValue(undefined),
  };
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('/conta: foto de perfil', () => {
  it('sem foto mostra as iniciais; enviar salva e mostra a foto; remover volta às iniciais', async () => {
    abrir('/conta');
    expect(await screen.findByText(/Sem foto/)).toBeTruthy();
    expect(screen.getByText('CS')).toBeTruthy();
    const arquivo = new File(['x'], 'eu.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Escolher foto de perfil'), { target: { files: [arquivo] } });
    expect(await screen.findByText('Foto salva.')).toBeTruthy();
    expect(estado.privacidade.salvarFoto).toHaveBeenCalledWith({ contentType: 'image/jpeg', conteudoBase64: 'QUJD' });
    expect((screen.getByAltText('Sua foto de perfil') as HTMLImageElement).src).toBe('data:image/jpeg;base64,QUJD');
    fireEvent.click(screen.getByRole('button', { name: 'Remover foto' }));
    expect(await screen.findByText('Foto removida.')).toBeTruthy();
    expect(screen.queryByAltText('Sua foto de perfil')).toBeNull();
  });

  it('erro do servidor aparece e a foto antiga continua', async () => {
    estado.privacidade.lerFoto.mockResolvedValue({ dataUrl: 'data:image/jpeg;base64,QU5U' });
    estado.privacidade.salvarFoto.mockRejectedValue(new Error('Arquivo de imagem inválido.'));
    abrir('/conta');
    expect(await screen.findByAltText('Sua foto de perfil')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Escolher foto de perfil'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByText(/Não foi possível salvar a foto|inválido/)).toBeTruthy();
    expect((screen.getByAltText('Sua foto de perfil') as HTMLImageElement).src).toBe('data:image/jpeg;base64,QU5U');
  });
});

describe('/conta: contato de emergência', () => {
  it('sem consentimento não envia; com consentimento salva e mostra; a empresa não vê', async () => {
    abrir('/conta');
    expect(await screen.findByText(/A empresa não vê este contato/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar contato' }));
    fireEvent.change(screen.getByLabelText('Nome do contato'), { target: { value: 'Maria Souza' } });
    fireEvent.change(screen.getByLabelText('Telefone com DDD'), { target: { value: '11977776666' } });
    fireEvent.change(screen.getByLabelText('Quem é a pessoa'), { target: { value: 'familiar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    expect(await screen.findByText('Confirme que o contato sabe e concorda.')).toBeTruthy();
    expect(estado.privacidade.salvarContatoEmergencia).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(pessoal.TEXTO_CONSENTIMENTO_EMERGENCIA));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    await waitFor(() => expect(estado.privacidade.salvarContatoEmergencia).toHaveBeenCalledWith({ nome: 'Maria Souza', telefone: '11977776666', relacao: 'familiar' }));
    const salvo = await screen.findByLabelText('Contato de emergência salvo');
    expect(salvo.textContent).toContain('(11) 97777-6666');
    expect(salvo.textContent).toContain('Familiar');
  });

  it('alterar pede o consentimento de novo; remover apaga', async () => {
    estado.privacidade.lerContatoEmergencia.mockResolvedValue({ nome: 'Maria', telefone: '11977776666', relacao: 'amigo' });
    abrir('/conta');
    fireEvent.click(await screen.findByRole('button', { name: 'Alterar contato' }));
    expect((screen.getByLabelText(pessoal.TEXTO_CONSENTIMENTO_EMERGENCIA) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover contato' }));
    expect(await screen.findByText('Nenhum contato de emergência cadastrado.')).toBeTruthy();
    expect(estado.privacidade.removerContatoEmergencia).toHaveBeenCalledTimes(1);
  });
});

describe('PWA: instalação opcional e avisos neste aparelho', () => {
  it('regra de instalação por aparelho', async () => {
    const { comoInstalar } = await import('../../src/pwa/instalacao');
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
    const ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36';
    expect(comoInstalar({ userAgent: IPHONE, instalado: true, temPedido: false })).toBe('instalado');
    expect(comoInstalar({ userAgent: ANDROID, instalado: false, temPedido: true })).toBe('botao');
    expect(comoInstalar({ userAgent: IPHONE, instalado: false, temPedido: false })).toBe('iphone');
    expect(comoInstalar({ userAgent: ANDROID, instalado: false, temPedido: false })).toBe('menu_navegador');
  });

  it('/conta oferece instalar (sem bloquear nada) e ativar avisos', async () => {
    estado.privacidade.ativarAvisosNoAparelho = vi.fn().mockResolvedValue('ativado');
    abrir('/conta');
    const instalar = await screen.findByLabelText('Instalar o app');
    expect(instalar.textContent).toMatch(/É opcional: tudo funciona pelo navegador/);
    const avisos = screen.getByLabelText('Avisos neste aparelho');
    // jsdom não tem Notification: a tela diz que este navegador não recebe avisos, sem quebrar.
    expect(avisos.textContent).toMatch(/não recebe avisos/);
  });

  it('com permissão pendente, o botão ativa e registra o aparelho; bloqueado, explica como liberar', async () => {
    const original = (globalThis as any).Notification;
    const falso: any = { permission: 'default' };
    (globalThis as any).Notification = falso;
    try {
      estado.privacidade.ativarAvisosNoAparelho = vi.fn(async () => { falso.permission = 'granted'; return 'ativado'; });
      abrir('/conta');
      fireEvent.click(await screen.findByRole('button', { name: 'Ativar avisos neste aparelho' }));
      expect(await screen.findByText('Avisos ativados neste aparelho.')).toBeTruthy();
      expect(estado.privacidade.ativarAvisosNoAparelho).toHaveBeenCalledTimes(1);
      cleanup();
      falso.permission = 'denied';
      abrir('/conta');
      expect(await screen.findByText(/bloqueados neste navegador/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Ativar avisos neste aparelho' })).toBeNull();
    } finally {
      (globalThis as any).Notification = original;
    }
  });
});

describe('cartão do candidato', () => {
  it('pede a foto com a vaga; sem foto ou com erro, mostra as iniciais', async () => {
    const lerFoto = vi.fn().mockResolvedValueOnce({ dataUrl: 'data:image/jpeg;base64,RlRP' }).mockRejectedValueOnce(new Error('permission-denied'));
    const { unmount } = render(<PrivacidadeContexto.Provider value={{ lerFoto } as any}><FotoDoCandidato uid="u1" vagaId="v1" nome="Ana Lima" /></PrivacidadeContexto.Provider>);
    expect(await screen.findByAltText('Foto de Ana Lima')).toBeTruthy();
    expect(lerFoto).toHaveBeenCalledWith({ uid: 'u1', vagaId: 'v1' });
    unmount();
    render(<PrivacidadeContexto.Provider value={{ lerFoto } as any}><FotoDoCandidato uid="u2" vagaId="v1" nome="Bruno Dias" /></PrivacidadeContexto.Provider>);
    expect(screen.getByText('BD')).toBeTruthy();
    await waitFor(() => expect(lerFoto).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('img')).toBeNull();
  });
});
