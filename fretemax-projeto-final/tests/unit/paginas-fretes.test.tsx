// @vitest-environment jsdom
// Etapa COM-3: páginas comerciais /fretes e /fretes/motoristas.
// Todo link leva a rota existente; o mural aparece "Em breve" sem link;
// as categorias batem com a tabela do servidor; nada inventado.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seloDe } from '../../src/publico/disponibilidade';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import FretesEmpresas from '../../src/publico/paginas/FretesEmpresas';
import FretesMotoristas from '../../src/publico/paginas/FretesMotoristas';
import { CATEGORIAS_VEICULO, formatarPeso } from '../../src/publico/conteudoHome';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';
import { PAGINAS_PUBLICAS } from '../../src/publico/seo';

const ROTAS = ['/', '/cookies', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/servicos/ajudantes', '/servicos/motoristas', '/empresas', '/ajuda', '/sobre', '/cliente', '/motorista', '/entrar', '/inicio', '/empresa/nova', '/perfil/prestador'];
const LEGADOS = ['/contratar', '/simular', '/frete', '/cargas', '/parceiros', '/motoristas', '/radar'];

function montar(caminho: string) {
  gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <ConsentimentoProvider>
        <Routes>
          <Route path="/fretes" element={<FretesEmpresas />} />
          <Route path="/fretes/motoristas" element={<FretesMotoristas />} />
        </Routes>
      </ConsentimentoProvider>
    </MemoryRouter>,
  );
}

function conferirLinks() {
  for (const link of screen.getAllByRole('link')) {
    const href = link.getAttribute('href') ?? '';
    if (/^https?:/.test(href)) {
      expect(link.getAttribute('rel')).toContain('noopener');
      continue;
    }
    const url = new URL(href, 'http://local');
    expect(ROTAS, href).toContain(url.pathname);
    expect(LEGADOS).not.toContain(url.pathname);
    const voltar = url.searchParams.get('voltar');
    if (voltar) expect(ROTAS).toContain(voltar);
  }
}

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('/fretes (empresas)', () => {
  it('título, h1 único e canônico no domínio oficial', () => {
    montar('/fretes');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Fretes para empresas | FRETOGO');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/fretes');
  });

  it('todos os links levam a rotas existentes; publicar frete vai para /cliente', () => {
    montar('/fretes');
    conferirLinks();
    expect(screen.getAllByRole('link', { name: /^Publicar frete/ }).every(l => l.getAttribute('href') === '/cliente')).toBe(true);
  });

  it('o frete rápido mostra o selo da matriz (hoje "Em homologação", nunca "Disponível" antes de P1); o mural aparece "Em breve" e sem botão', () => {
    montar('/fretes');
    const mural = screen.getByRole('heading', { name: /Mural de cargas/ }).closest('article')!;
    expect(within(mural).getByText('Em breve')).toBeTruthy();
    expect(within(mural).queryByRole('link')).toBeNull();
    const rapido = screen.getByRole('heading', { name: /Frete rápido/ }).closest('article')!;
    expect(within(rapido).getByText(seloDe('frete-publicar'))).toBeTruthy();
    expect(within(rapido).queryByText('Disponível')).toBeNull();
  });

  it('as sete categorias com o peso do servidor', () => {
    montar('/fretes');
    for (const c of CATEGORIAS_VEICULO) expect(screen.getAllByText(formatarPeso(c.pesoMaxKg)).length).toBeGreaterThan(0);
  });
});

describe('/fretes/motoristas', () => {
  it('título, h1 único e canônico', () => {
    montar('/fretes/motoristas');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/fretes/motoristas');
  });

  it('todos os links levam a rotas existentes; cadastro vai para /motorista (nunca /motoristas)', () => {
    montar('/fretes/motoristas');
    conferirLinks();
    expect(screen.getAllByRole('link', { name: /cadastro|dirigir/i }).every(l => l.getAttribute('href') === '/motorista')).toBe(true);
  });

  it('sem números inventados de motoristas, ganhos ou avaliações', () => {
    const { container } = montar('/fretes/motoristas');
    expect(container.textContent).not.toMatch(/\d[\d.]*\s*(mil\s+)?(motoristas|empresas|fretes por|avaliações)|R\$\s*\d|★/i);
  });
});

it('as duas páginas estão entre as páginas públicas (sitemap)', () => {
  expect(PAGINAS_PUBLICAS).toEqual(expect.arrayContaining(['/fretes', '/fretes/motoristas']));
});
