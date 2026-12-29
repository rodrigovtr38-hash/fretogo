// @vitest-environment jsdom
// Etapa UX-4a: páginas dos três profissionais no mesmo formato (referência
// PX), página Sobre, menu por público e entrada por perfil na Home.
// Confere: o formato completo em cada página, links só para rotas existentes,
// cada perfil levando ao seu próprio cadastro (sem misturar modalidades),
// selos vindos da matriz, nada inventado e os endereços públicos fora dos
// prefixos bloqueados no robots.txt.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import ServicosAjudantes from '../../src/publico/paginas/ServicosAjudantes';
import ServicosMotoristas from '../../src/publico/paginas/ServicosMotoristas';
import FretesMotoristas from '../../src/publico/paginas/FretesMotoristas';
import Sobre from '../../src/publico/paginas/Sobre';
import Home from '../../src/pages/Home';
import { ORDEM_PROFISSIONAIS, PAGINAS_PROFISSIONAIS, type IdProfissional } from '../../src/publico/conteudoProfissionais';
import { FUNCIONALIDADES, seloDe } from '../../src/publico/disponibilidade';
import { DESTINOS } from '../../src/publico/conteudoHome';
import { MENU_PUBLICO } from '../../src/publico/componentes/EstruturaPublica';
import { TEXTO_ALTERNATIVO } from '../../src/publico/componentes/Ilustracoes';
import { AREAS_LOGADAS, PAGINAS_PUBLICAS } from '../../src/publico/seo';
import { PLATFORM_LINKS } from '../../src/config/platformLinks';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';

const ROTAS = ['/', '/cookies', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/servicos/ajudantes', '/servicos/motoristas', '/empresas', '/ajuda', '/sobre', '/cliente', '/motorista', '/entrar', '/inicio', '/empresa/nova', '/perfil/prestador', '/perfil/motorista-sem-veiculo'];
const LEGADOS = ['/contratar', '/simular', '/frete', '/cargas', '/parceiros', '/motoristas', '/radar'];
const INVENTADO = /R\$\s*\d|\d+\s*%|\d[\d.]*\s*(mil\s+)?(motoristas|prestadores|ajudantes|empresas|clientes|avaliações|fretes por)|★|fundad|prêmio|ISO\s*\d/i;

const PAGINA: Record<IdProfissional, () => JSX.Element> = {
  ajudante: ServicosAjudantes,
  motoristaSemVeiculo: ServicosMotoristas,
  transportador: FretesMotoristas,
};

function montar(caminho: string) {
  gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <ConsentimentoProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/servicos/ajudantes" element={<ServicosAjudantes />} />
          <Route path="/servicos/motoristas" element={<ServicosMotoristas />} />
          <Route path="/fretes/motoristas" element={<FretesMotoristas />} />
          <Route path="/sobre" element={<Sobre />} />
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
    if (voltar) expect(ROTAS).toContain(new URL(voltar, 'http://local').pathname);
  }
}

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('três páginas de profissional no mesmo formato', () => {
  it.each(ORDEM_PROFISSIONAIS)('%s: título, canônico e todas as seções do formato', (perfil) => {
    const p = PAGINAS_PROFISSIONAIS[perfil];
    expect(PAGINA[perfil]).toBeTruthy();
    montar(p.caminho);
    expect(document.title).toBe(p.seo.titulo);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://www.fretogo.com.br${p.caminho}`);
    expect(screen.getByRole('heading', { level: 1, name: p.titulo })).toBeTruthy();
    // Como você ganha, vantagens, 3 passos, o que precisa, recursos, outros perfis, perguntas, chamada.
    for (const titulo of [p.ganho.titulo, 'O que já funciona', 'Uma conta, várias atividades', 'Perguntas frequentes', p.chamada.titulo]) {
      expect(screen.getByRole('heading', { name: titulo })).toBeTruthy();
    }
    expect(p.vantagens).toHaveLength(4);
    expect(p.passos).toHaveLength(3);
    const passos = screen.getByRole('heading', { name: new RegExp(`^Como se tornar ${p.nome.toLowerCase()}`) }).closest('section')!;
    expect(within(passos).getAllByRole('listitem').length).toBeGreaterThanOrEqual(3);
    expect(within(screen.getByRole('list', { name: 'O que você precisa' })).getAllByRole('listitem')).toHaveLength(p.requisitos.itens.length);
    // A ilustração do topo é a do perfil, com texto alternativo.
    expect(screen.getAllByRole('img', { name: TEXTO_ALTERNATIVO[p.cena] }).length).toBeGreaterThan(0);
  });

  it.each(ORDEM_PROFISSIONAIS)('%s: selos vêm da matriz de disponibilidade (nada "Disponível" sem produção)', (perfil) => {
    const p = PAGINAS_PROFISSIONAIS[perfil];
    montar(p.caminho);
    const lista = screen.getByRole('list', { name: 'Recursos para este perfil' });
    for (const r of p.recursos) {
      expect(FUNCIONALIDADES.some(d => d.id === r.funcionalidade), r.funcionalidade).toBe(true);
      const item = within(lista).getByText(r.titulo).closest('li')!;
      expect(within(item).getByText(seloDe(r.funcionalidade))).toBeTruthy();
    }
    expect(lista.textContent).not.toMatch(/Disponível(?!\s*em)/);
  });

  it.each(ORDEM_PROFISSIONAIS)('%s: links para rotas existentes e nada inventado', (perfil) => {
    const { container } = montar(PAGINAS_PROFISSIONAIS[perfil].caminho);
    conferirLinks();
    expect(container.querySelector('main')!.textContent).not.toMatch(INVENTADO);
  });

  it('cada perfil leva ao próprio cadastro, sem misturar as modalidades', () => {
    expect(PAGINAS_PROFISSIONAIS.ajudante.principal.para).toBe(DESTINOS.perfilPrestador);
    expect(PAGINAS_PROFISSIONAIS.motoristaSemVeiculo.principal.para).toBe(DESTINOS.perfilMotoristaSemVeiculo);
    expect(PAGINAS_PROFISSIONAIS.transportador.principal.para).toBe(DESTINOS.areaMotorista);
    // Serviços é por diária; Fretes é por viagem.
    expect(PAGINAS_PROFISSIONAIS.ajudante.ganho.modelo).toBe('Contratação por período');
    expect(PAGINAS_PROFISSIONAIS.motoristaSemVeiculo.ganho.modelo).toBe('Contratação por período');
    expect(PAGINAS_PROFISSIONAIS.transportador.ganho.modelo).toBe('Frete por viagem');
    // Os recursos de cada página são do mercado dela.
    for (const perfil of ['ajudante', 'motoristaSemVeiculo'] as const) {
      expect(PAGINAS_PROFISSIONAIS[perfil].recursos.every(r => r.funcionalidade.startsWith('servico-'))).toBe(true);
    }
    expect(PAGINAS_PROFISSIONAIS.transportador.recursos.every(r => r.funcionalidade.startsWith('frete-'))).toBe(true);
  });

  it('"outros perfis" mostra os outros dois profissionais e a empresa', () => {
    montar('/servicos/ajudantes');
    const secao = screen.getByRole('heading', { name: 'Uma conta, várias atividades' }).closest('section')!;
    const destinos = within(secao).getAllByRole('link').map(l => l.getAttribute('href'));
    expect(destinos).toEqual(expect.arrayContaining(['/servicos/motoristas', '/fretes/motoristas', '/empresas']));
    expect(destinos).not.toContain('/servicos/ajudantes');
  });

  it('transportador mantém as sete categorias de veículo', () => {
    montar('/fretes/motoristas');
    const secao = screen.getByRole('heading', { name: 'Escolha a sua categoria no cadastro' }).closest('section')!;
    expect(within(secao).getAllByRole('listitem')).toHaveLength(7);
  });
});

describe('página Sobre', () => {
  it('título, canônico, princípios e contato pelo suporte oficial; nada inventado', () => {
    const { container } = montar('/sobre');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/sobre');
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'O que guia a plataforma' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Falar com o suporte' }).getAttribute('href')).toBe(PLATFORM_LINKS.SUPPORT_WHATSAPP);
    conferirLinks();
    expect(container.querySelector('main')!.textContent).not.toMatch(INVENTADO);
  });
});

describe('menu, Home e publicação', () => {
  it('menu organizado por público: empresas e os três profissionais', () => {
    expect(MENU_PUBLICO.map(m => m.para)).toEqual(['/empresas', '/servicos/ajudantes', '/servicos/motoristas', '/fretes/motoristas', '/ajuda', '/sobre']);
    for (const item of MENU_PUBLICO) expect(ROTAS).toContain(item.para);
  });

  it('Home tem a entrada da empresa e um cartão com ilustração para cada profissional', () => {
    montar('/');
    const secao = screen.getByRole('heading', { name: 'O que você precisa hoje?' }).closest('section')!;
    for (const perfil of ORDEM_PROFISSIONAIS) {
      const p = PAGINAS_PROFISSIONAIS[perfil];
      const link = within(secao).getByRole('link', { name: `Quero ser ${p.nome.toLowerCase()}` });
      expect(link.getAttribute('href')).toBe(p.caminho);
      expect(within(link.closest('article')!).getByRole('img', { name: TEXTO_ALTERNATIVO[p.cena] })).toBeTruthy();
    }
    expect(within(secao).getByRole('link', { name: /Publicar frete/ }).getAttribute('href')).toBe(DESTINOS.publicarFrete);
  });

  it('páginas novas estão no sitemap e nenhum endereço público cai num prefixo bloqueado do robots.txt', () => {
    const sitemap = readFileSync('public/sitemap.xml', 'utf8');
    for (const caminho of ['/servicos/ajudantes', '/servicos/motoristas', '/sobre']) {
      expect(PAGINAS_PUBLICAS).toContain(caminho);
      expect(sitemap).toContain(`<loc>https://www.fretogo.com.br${caminho}</loc>`);
    }
    for (const caminho of PAGINAS_PUBLICAS) {
      for (const area of AREAS_LOGADAS) {
        if (caminho === '/') continue;
        const bloqueia = area.endsWith('$') ? caminho === area.slice(0, -1) : caminho.startsWith(area);
        expect(bloqueia, `${caminho} é bloqueado por ${area}`).toBe(false);
      }
    }
  });
});
