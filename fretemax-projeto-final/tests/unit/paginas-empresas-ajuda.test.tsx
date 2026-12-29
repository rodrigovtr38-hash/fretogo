// @vitest-environment jsdom
// Etapa COM-5: /empresas (conta única) e /ajuda (central de ajuda).
// Links só para rotas existentes; papéis iguais aos da área da empresa;
// Serviços "Em breve" sem link; busca da ajuda; suporte pelo link oficial.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import Empresas from '../../src/publico/paginas/Empresas';
import Ajuda, { normalizarBusca } from '../../src/publico/paginas/Ajuda';
import { ASSUNTOS_AJUDA } from '../../src/publico/conteudoAjuda';
import { PERGUNTAS_EMPRESA, PERGUNTAS_MOTORISTA } from '../../src/publico/conteudoFretes';
import { PERGUNTAS_EMPRESA_SERVICOS, PERGUNTAS_PRESTADOR } from '../../src/publico/conteudoServicos';
import { DESTINOS } from '../../src/publico/conteudoHome';
import { oQuePodeFazer } from '../../src/lib/empresa';
import { PAPEIS_ORGANIZACAO } from '../../src/lib/permissoesOrganizacao';
import { PLATFORM_LINKS } from '../../src/config/platformLinks';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';
import { PAGINAS_PUBLICAS } from '../../src/publico/seo';

const ROTAS = ['/', '/cookies', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/servicos/ajudantes', '/servicos/motoristas', '/empresas', '/ajuda', '/sobre', '/cliente', '/motorista', '/entrar', '/inicio', '/empresa/nova', '/perfil/prestador'];
const LEGADOS = ['/contratar', '/simular', '/frete', '/cargas', '/parceiros', '/motoristas', '/radar'];
const INVENTADO = /R\$\s*\d|\d+\s*%|\d[\d.]*\s*(mil\s+)?(clientes|empresas|motoristas|prestadores|avaliações)|★/i;

function montar(caminho: string) {
  gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <ConsentimentoProvider>
        <Routes>
          <Route path="/empresas" element={<Empresas />} />
          <Route path="/ajuda" element={<Ajuda />} />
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

describe('/empresas', () => {
  it('título, h1 único e canônico', () => {
    montar('/empresas');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/empresas');
  });

  it('todos os links levam a rotas existentes; o cadastro vai para /entrar?voltar=/empresa/nova', () => {
    montar('/empresas');
    conferirLinks();
    expect(screen.getAllByRole('link', { name: /Cadastrar minha empresa/ }).every(l => l.getAttribute('href') === DESTINOS.cadastrarEmpresa)).toBe(true);
  });

  it('Fretes e Serviços com o selo da matriz; Serviços sem link de contratação', () => {
    montar('/empresas');
    const fretes = screen.getByRole('heading', { name: 'FRETOGO Fretes' }).closest('article')!;
    expect(within(fretes).getByText('Em homologação')).toBeTruthy(); // regras oficiais ainda bloqueadas (COM-7)
    expect(within(fretes).queryByText('Disponível')).toBeNull();
    const servicos = screen.getByRole('heading', { name: 'FRETOGO Serviços' }).closest('article')!;
    expect(within(servicos).getByText('Em homologação')).toBeTruthy();
    expect(within(servicos).getAllByRole('link').every(l => l.getAttribute('href') === DESTINOS.paginaServicos)).toBe(true);
  });

  it('os papéis mostram exatamente o que a área da empresa permite', () => {
    montar('/empresas');
    for (const papel of PAPEIS_ORGANIZACAO) {
      const nome = papel.charAt(0).toUpperCase() + papel.slice(1);
      const cartao = screen.getByRole('heading', { name: nome }).closest('article')!;
      const itens = within(cartao).getAllByRole('listitem').map(li => li.textContent?.replace('•', '').trim());
      expect(itens).toEqual(oQuePodeFazer(papel));
    }
  });

  it('sem números, clientes ou avaliações inventados', () => {
    const { container } = montar('/empresas');
    expect(container.textContent).not.toMatch(INVENTADO);
  });
});

describe('/ajuda', () => {
  it('título, h1 único e canônico', () => {
    montar('/ajuda');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/ajuda');
  });

  it('reaproveita as perguntas das páginas comerciais (uma só fonte)', () => {
    const porId = Object.fromEntries(ASSUNTOS_AJUDA.map(a => [a.id, a.perguntas]));
    expect(porId['fretes-empresas']).toBe(PERGUNTAS_EMPRESA);
    expect(porId.motoristas).toBe(PERGUNTAS_MOTORISTA);
    expect(porId['servicos-empresas']).toBe(PERGUNTAS_EMPRESA_SERVICOS);
    expect(porId.prestadores).toBe(PERGUNTAS_PRESTADOR);
  });

  it('todos os links levam a rotas existentes ou a âncoras da própria página', () => {
    montar('/ajuda');
    const assuntos = within(screen.getByRole('navigation', { name: 'Assuntos' })).getAllByRole('link');
    expect(assuntos.map(l => l.getAttribute('href'))).toEqual(ASSUNTOS_AJUDA.map(a => `#${a.id}`));
    const ancoras = screen.getAllByRole('link').filter(l => l.getAttribute('href')?.startsWith('#'));
    for (const a of ancoras) expect(document.getElementById(a.getAttribute('href')!.slice(1)), a.getAttribute('href')!).not.toBeNull();
    for (const l of ancoras) l.remove();
    conferirLinks();
  });

  it('a busca filtra sem acento e avisa quando não encontra', () => {
    expect(normalizarBusca('  Câmera ')).toBe('camera');
    montar('/ajuda');
    const campo = screen.getByRole('searchbox', { name: 'Buscar nas perguntas' });
    fireEvent.change(campo, { target: { value: 'cnpj' } });
    expect(screen.getByText(/respostas? encontradas?/)).toBeTruthy();
    expect(screen.getByText('Preciso ter CNPJ?')).toBeTruthy();
    expect(screen.queryByText('Como entro no FRETOGO?')).toBeNull();
    fireEvent.change(campo, { target: { value: 'xyzabc' } });
    expect(screen.getByText('Nenhuma resposta encontrada.')).toBeTruthy();
  });

  it('o suporte humano usa o link oficial já configurado (nenhum telefone novo)', () => {
    montar('/ajuda');
    const suporte = screen.getByRole('link', { name: 'Falar com o suporte' });
    expect(suporte.getAttribute('href')).toBe(PLATFORM_LINKS.SUPPORT_WHATSAPP);
    expect(suporte.getAttribute('rel')).toContain('noopener');
  });
});

it('as duas páginas estão entre as páginas públicas (sitemap)', () => {
  expect(PAGINAS_PUBLICAS).toEqual(expect.arrayContaining(['/empresas', '/ajuda']));
});
