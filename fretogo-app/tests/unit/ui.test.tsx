// @vitest-environment jsdom
// =========================================================
// NOME DO ARQUIVO: tests/unit/ui.test.tsx
// Etapa UX-2: componentes visuais (src/ui). Confere contraste das cores,
// destinos dos botões, formulários acessíveis, modal (foco e Esc),
// perguntas frequentes e navegação.
// =========================================================

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  Alerta, Botao, BotaoExterno, BotaoLink, Cabecalho, Campo, CartaoLink, CORES, contraste, EmBreve,
  Marcacao, Modal, NavegacaoInferior, PARES_DE_TEXTO, Perguntas, Selecao,
} from '../../src/ui';

afterEach(cleanup);

const comRotas = (ui: JSX.Element, rota = '/') => render(<MemoryRouter initialEntries={[rota]}>{ui}</MemoryRouter>);

describe('tema', () => {
  it('usa as cores da logo oficial', () => {
    expect(CORES.marinho).toBe('#08294F');
    expect(CORES.amarelo).toBe('#FECE02');
  });

  it('as mesmas cores estão no @theme do CSS (que gera as classes do Tailwind)', () => {
    const css = readFileSync(path.resolve(__dirname, '../../src/index.css'), 'utf8').toLowerCase();
    expect(css).toContain(`--color-marinho: ${CORES.marinho.toLowerCase()};`);
    expect(css).toContain(`--color-amarelo: ${CORES.amarelo.toLowerCase()};`);
    expect(css).toContain(`--color-nevoa: ${CORES.nevoa.toLowerCase()};`);
    expect(css).toContain('prefers-reduced-motion');
  });

  it.each(PARES_DE_TEXTO)('%s tem contraste AA (4,5:1)', (_nome, texto, fundo) => {
    expect(contraste(texto, fundo)).toBeGreaterThanOrEqual(4.5);
  });

  it('amarelo sobre branco não passa: por isso nunca é usado como texto', () => {
    expect(contraste(CORES.amarelo, CORES.branco)).toBeLessThan(4.5);
  });
});

describe('botões', () => {
  it('Botao chama a ação e, carregando, fica desativado e avisa', () => {
    const acao = vi.fn();
    const { rerender } = render(<Botao onClick={acao}>Salvar</Botao>);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(acao).toHaveBeenCalledTimes(1);
    rerender(<Botao onClick={acao} carregando textoCarregando="Salvando…">Salvar</Botao>);
    const botao = screen.getByRole('button', { name: 'Salvando…' });
    expect(botao).toHaveProperty('disabled', true);
    expect(botao.getAttribute('aria-busy')).toBe('true');
  });

  it('BotaoLink leva à rota informada e BotaoExterno abre em nova aba sem acesso à origem', () => {
    comRotas(<><BotaoLink to="/entrar">Entrar</BotaoLink><BotaoExterno href="https://exemplo.com.br">Ajuda</BotaoExterno></>);
    expect(screen.getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/entrar');
    const externo = screen.getByRole('link', { name: 'Ajuda' });
    expect(externo.getAttribute('target')).toBe('_blank');
    expect(externo.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('CartaoLink é um link inteiro com o destino certo', () => {
    comRotas(<CartaoLink para="/cliente" titulo="Publicar frete" descricao="Texto" rotuloAcao="Começar" />);
    expect(screen.getByRole('link', { name: /Publicar frete/ }).getAttribute('href')).toBe('/cliente');
  });

  it('EmBreve não é link nem botão', () => {
    comRotas(<EmBreve>Solicitar ajudantes</EmBreve>);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Em breve')).toBeTruthy();
  });
});

describe('formulários', () => {
  it('Campo liga rótulo, ajuda e erro ao campo', () => {
    render(<Campo rotulo="E-mail" ajuda="Use o da empresa" erro="E-mail inválido" obrigatorio />);
    const campo = screen.getByLabelText(/E-mail/);
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect(campo.hasAttribute('required')).toBe(true);
    const descritos = (campo.getAttribute('aria-describedby') || '').split(' ').map(id => document.getElementById(id)?.textContent);
    expect(descritos).toEqual(['Use o da empresa', 'E-mail inválido']);
    expect(screen.getByRole('alert').textContent).toBe('E-mail inválido');
  });

  it('Selecao mostra as opções e Marcacao avisa a mudança', () => {
    const aoMudar = vi.fn();
    render(<>
      <Selecao rotulo="UF" opcoes={[{ valor: 'SP', rotulo: 'São Paulo' }, { valor: 'PR', rotulo: 'Paraná' }]} />
      <Marcacao rotulo="Publicidade" nome="publicidade" marcado={false} aoMudar={aoMudar} />
    </>);
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['São Paulo', 'Paraná']);
    fireEvent.click(screen.getByLabelText('Publicidade'));
    expect(aoMudar).toHaveBeenCalledWith(true);
  });

  it('Alerta de erro é anunciado como alerta; os outros como status', () => {
    render(<><Alerta tom="erro">Falhou</Alerta><Alerta tom="ok">Salvo</Alerta></>);
    expect(screen.getByRole('alert').textContent).toContain('Falhou');
    expect(screen.getByRole('status').textContent).toContain('Salvo');
  });
});

describe('modal', () => {
  it('abre com foco dentro, fecha com Esc e devolve o foco', () => {
    const aoFechar = vi.fn();
    function Teste({ aberto }: { aberto: boolean }) {
      return (<>
        <button type="button">Abrir</button>
        <Modal aberto={aberto} titulo="Cookies" aoFechar={aoFechar} rodape={<button type="button">Confirmar</button>}>
          <p>Conteúdo</p>
        </Modal>
      </>);
    }
    const { rerender } = render(<Teste aberto={false} />);
    const abrir = screen.getByRole('button', { name: 'Abrir' });
    abrir.focus();
    rerender(<Teste aberto />);
    const dialogo = screen.getByRole('dialog', { name: 'Cookies' });
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Confirmar' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(aoFechar).toHaveBeenCalledTimes(1);
    rerender(<Teste aberto={false} />);
    expect(document.activeElement).toBe(abrir);
  });

  it('sem fecharComEsc, o Esc não fecha', () => {
    const aoFechar = vi.fn();
    render(<Modal aberto titulo="Escolha" aoFechar={aoFechar} fecharComEsc={false}><button type="button">Ok</button></Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(aoFechar).not.toHaveBeenCalled();
  });
});

describe('perguntas e navegação', () => {
  it('Perguntas usa details/summary (abre com teclado e sem JavaScript)', () => {
    const { container } = render(<Perguntas itens={[{ pergunta: 'É grátis?', resposta: 'Resposta' }]} />);
    expect(container.querySelectorAll('details summary')).toHaveLength(1);
    expect(screen.getByText('É grátis?')).toBeTruthy();
  });

  it('Cabecalho tem link para o conteúdo, menu do celular acessível e os destinos informados', () => {
    comRotas(<Cabecalho itens={[{ rotulo: 'Como funciona', para: '/#como-funciona' }]} acoes={<BotaoLink to="/inicio">Entrar</BotaoLink>} />);
    expect(screen.getByRole('link', { name: 'Ir para o conteúdo' }).getAttribute('href')).toBe('#conteudo');
    const menu = screen.getByRole('button', { name: 'Abrir menu' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(menu);
    expect(screen.getByRole('button', { name: 'Fechar menu' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('link', { name: 'Como funciona' }).every(l => l.getAttribute('href') === '/#como-funciona')).toBe(true);
  });

  it('NavegacaoInferior marca a aba atual', () => {
    comRotas(
      <NavegacaoInferior rotulo="Motorista" itens={[
        { rotulo: 'Fretes', para: '/motorista', icone: '•' },
        { rotulo: 'Perfil', para: '/perfil', icone: '•' },
      ]} />,
      '/perfil',
    );
    expect(screen.getByRole('navigation', { name: 'Motorista' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Perfil/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /Fretes/ }).getAttribute('aria-current')).toBeNull();
  });
});
