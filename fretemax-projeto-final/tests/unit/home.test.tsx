// @vitest-environment jsdom
// Etapa COM-2: Home pública. Todo botão ou link leva a uma rota que existe;
// o que não existe aparece como "Em breve", sem link; nenhum número ou
// depoimento inventado; dados conferidos contra o servidor.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomePage from '../../src/pages/Home';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import { CATEGORIAS_VEICULO, DESTAQUES, DESTINOS, formatarPeso } from '../../src/publico/conteudoHome';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';

// Mesma lista de REDIRECIONAMENTOS_LEGADOS (AppRoutes.tsx), fixada em
// tests/unit/navegacao.test.tsx. Copiada aqui para não carregar o Firebase.
const LEGADOS = ['/contratar', '/simular', '/frete', '/cargas', '/parceiros', '/motoristas', '/radar'];

/** Rotas que existem no app (AppRoutes.tsx). */
const ROTAS = ['/', '/cookies', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/servicos/ajudantes', '/servicos/motoristas', '/empresas', '/ajuda', '/sobre', '/cliente', '/motorista', '/admin', '/entrar', '/inicio', '/empresa', '/empresa/nova', '/perfil/prestador'];

function rotaExiste(href: string): boolean {
  const url = new URL(href, 'http://local');
  if (url.origin !== 'http://local') return true; // externo: conferido à parte
  const caminho = url.pathname;
  if (!ROTAS.includes(caminho)) return false;
  const voltar = url.searchParams.get('voltar');
  return voltar === null || ROTAS.includes(voltar);
}

function montar() {
  // Escolha registrada para o aviso de cookies não cobrir a página.
  gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
  return render(
    <MemoryRouter initialEntries={['/']}>
      <ConsentimentoProvider><HomePage /></ConsentimentoProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Home pública', () => {
  it('tem um único h1 com a mensagem principal', () => {
    montar();
    const h1 = screen.getAllByRole('heading', { level: 1 });
    expect(h1).toHaveLength(1);
    expect(h1[0].textContent).toBe(DESTAQUES[0].titulo);
  });

  it('todo link interno leva a uma rota existente; externos abrem em nova aba com segurança', () => {
    montar();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(10);
    for (const link of links) {
      const href = link.getAttribute('href') ?? '';
      expect(href, link.textContent ?? '').not.toBe('');
      expect(href).not.toBe('#');
      if (/^https?:/.test(href)) {
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toContain('noopener');
        expect(href).toMatch(/^https:\/\/(wa\.me|chat\.whatsapp\.com)\//);
      } else {
        expect(rotaExiste(href), href).toBe(true);
      }
    }
  });

  it('não usa a rota /motoristas (redirecionamento antigo)', () => {
    montar();
    for (const link of screen.getAllByRole('link')) {
      const caminho = new URL(link.getAttribute('href') ?? '', 'http://local').pathname;
      expect(LEGADOS).not.toContain(caminho);
    }
  });

  it('chamadas principais apontam para os fluxos reais', () => {
    montar();
    expect(screen.getAllByRole('link', { name: 'Publicar frete' }).every(l => l.getAttribute('href') === '/cliente')).toBe(true);
    expect(screen.getAllByRole('link', { name: /Encontrar fretes/ }).every(l => l.getAttribute('href') === '/motorista')).toBe(true);
    expect(screen.getAllByRole('link', { name: /Criar meu perfil/ }).every(l => l.getAttribute('href') === DESTINOS.perfilPrestador)).toBe(true);
    expect(screen.getAllByRole('link', { name: 'Entrar' })[0].getAttribute('href')).toBe('/inicio');
  });

  it('o que ainda não existe aparece como "Em breve", sem link', () => {
    montar();
    for (const texto of ['Solicitar ajudantes', 'Aviso de privacidade', 'Termos de uso']) {
      const el = screen.getByText(texto, { selector: 'span' });
      expect(el.closest('a')).toBeNull();
      expect(el.textContent).toContain('Em breve');
    }
  });

  it('as sete categorias, com o peso máximo do servidor', () => {
    const servidor = readFileSync(resolve(__dirname, '../../functions/index.js'), 'utf8');
    const tabela = servidor.slice(servidor.indexOf('const VEHICLE_WEIGHT_LIMITS'), servidor.indexOf('};', servidor.indexOf('const VEHICLE_WEIGHT_LIMITS')));
    expect(CATEGORIAS_VEICULO.map(c => c.id)).toEqual(['moto', 'carro', 'utilitarios', 'toco', 'truck', 'carreta', 'bitrem']);
    for (const c of CATEGORIAS_VEICULO) {
      expect(tabela, c.id).toMatch(new RegExp(`\\b${c.id}: ${c.pesoMaxKg}\\b`));
    }
    montar();
    for (const c of CATEGORIAS_VEICULO) {
      const item = screen.getByText(c.nome, { selector: 'li > span' }).closest('li')!;
      expect(within(item).getByText(formatarPeso(c.pesoMaxKg))).toBeTruthy();
    }
  });

  it('sem números de clientes, avaliações ou depoimentos inventados', () => {
    const { container } = montar();
    const texto = container.textContent ?? '';
    expect(texto).not.toMatch(/\d[\d.]*\s*(mil\s+)?(empresas|clientes|motoristas|usuários|avaliações)/i);
    expect(texto).not.toMatch(/depoimento|★|estrelas/i);
  });

  it('perguntas frequentes abrem e fecham (details)', () => {
    const { container } = montar();
    const perguntas = container.querySelectorAll('#perguntas ~ div details, details');
    expect(perguntas.length).toBeGreaterThanOrEqual(5);
  });

  it('rodapé: "Preferências de cookies" abre o painel', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Preferências de cookies' }));
    expect(screen.getByRole('dialog', { name: 'Preferências de cookies' })).toBeTruthy();
  });

  it('suporte pelo WhatsApp continua disponível (botão flutuante e rodapé)', () => {
    montar();
    expect(screen.getByRole('button', { name: 'Falar com o suporte pelo WhatsApp' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Suporte pelo WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\//);
  });
});

describe('banner rotativo', () => {
  it('troca a cada 6 s e para quando a pessoa pausa', () => {
    vi.useFakeTimers();
    montar();
    const banner = screen.getByRole('region', { name: 'Destaques do FRETOGO' });
    expect(within(banner).getByRole('group', { name: '1 de 3' })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(6000); });
    expect(within(banner).getByRole('group', { name: '2 de 3' })).toBeTruthy();
    fireEvent.click(within(banner).getByRole('button', { name: /Pausar troca automática/ }));
    act(() => { vi.advanceTimersByTime(20000); });
    expect(within(banner).getByRole('group', { name: '2 de 3' })).toBeTruthy();
    expect(within(banner).getByRole('button', { name: /Retomar troca automática/ })).toBeTruthy();
  });

  it('com "reduzir movimento" no aparelho, não troca sozinho', () => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
    montar();
    act(() => { vi.advanceTimersByTime(30000); });
    expect(screen.getByRole('group', { name: '1 de 3' })).toBeTruthy();
  });

  it('os pontos levam direto a um destaque e cada destaque tem botões com destino', () => {
    montar();
    const banner = screen.getByRole('region', { name: 'Destaques do FRETOGO' });
    fireEvent.click(within(banner).getByRole('button', { name: /Mostrar destaque 3 de 3/ }));
    const grupo = within(banner).getByRole('group', { name: '3 de 3' });
    expect(within(grupo).getByRole('link', { name: 'Encontrar fretes' }).getAttribute('href')).toBe('/motorista');
    expect(within(grupo).getByRole('link', { name: 'Como funciona' }).getAttribute('href')).toBe('/fretes/motoristas');
  });
});
