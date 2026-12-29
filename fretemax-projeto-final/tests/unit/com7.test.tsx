// @vitest-environment jsdom
// Etapa COM-7: apresentação pública coerente com o que existe.
// - Os selos vêm da matriz de disponibilidade; "Disponível" só para o que está
//   homologado em produção; nenhuma página escreve o selo à mão.
// - index.html: título, descrição, cor da marca, Open Graph e Twitter, imagem
//   própria de 1200x630; cada página pública troca título, descrição e endereço.
// - robots.txt bloqueia todas as áreas logadas.
// - A matriz do plano de lançamento lista as mesmas funcionalidades.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import ServicosPrestadores from '../../src/publico/paginas/ServicosPrestadores';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';
import { FUNCIONALIDADES, REGRAS_OFICIAIS, seloDoNivel, seloDe } from '../../src/publico/disponibilidade';
import { CICLO_SERVICOS, TRES_MERCADOS } from '../../src/publico/conteudoServicos';
import { AREAS_LOGADAS, DOMINIO_OFICIAL, IMAGEM_COMPARTILHAMENTO } from '../../src/publico/seo';
import { COR_MARCA, ID_INSTALACAO, MANIFESTO } from '../../src/pwa/manifesto';

const raiz = resolve(__dirname, '../..');
const ler = (rel: string) => readFileSync(join(raiz, rel), 'utf8');
const lerRepo = (rel: string) => readFileSync(resolve(raiz, '..', rel), 'utf8');

function arquivos(pasta: string): string[] {
  return readdirSync(join(raiz, pasta), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? arquivos(`${pasta}/${e.name}`) : /\.(tsx?)$/.test(e.name) ? [`${pasta}/${e.name}`] : []);
}
const PUBLICO = [...arquivos('src/publico'), 'src/pages/Home.tsx'];

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('matriz de disponibilidade', () => {
  it('"main" e "branch" são "Em homologação"; "planejado" é "Em breve"', () => {
    expect(seloDoNivel('main')).toBe('Em homologação');
    expect(seloDoNivel('branch')).toBe('Em homologação');
    expect(seloDoNivel('planejado')).toBe('Em breve');
  });

  it('as regras oficiais declaradas batem com o plano de lançamento', () => {
    const plano = lerRepo('docs/plano-lancamento-producao.md');
    const linha = plano.split('\n').find(l => l.startsWith('| Regras do Firestore publicadas |'));
    expect(linha, 'linha "Regras do Firestore publicadas" na seção 1 do plano').toBeTruthy();
    if (REGRAS_OFICIAIS === 'bloqueio_total') expect(linha).toMatch(/bloqueio total/i);
    else expect(linha).toContain(REGRAS_OFICIAIS);
  });

  it('com o Firestore oficial em bloqueio total, nenhuma das funcionalidades está em "producao" nem aparece "Disponível"', () => {
    if (REGRAS_OFICIAIS !== 'bloqueio_total') return;
    expect(FUNCIONALIDADES.filter(f => f.nivel === 'producao').map(f => f.id)).toEqual([]);
    expect(FUNCIONALIDADES.map(f => seloDe(f.id))).not.toContain('Disponível');
    expect(seloDoNivel('producao')).toBe('Em homologação'); // trava extra
  });

  it('o fluxo original de Fretes está na main, mas não "Disponível" antes de P1', () => {
    for (const id of ['frete-publicar', 'frete-motorista', 'frete-acompanhar']) {
      expect(FUNCIONALIDADES.find(f => f.id === id)?.nivel, id).toBe('main');
      expect(seloDe(id), id).toBe('Em homologação');
    }
  });

  it('"producao" só com evidência de homologação e regras publicadas; evidência só em "producao"', () => {
    for (const f of FUNCIONALIDADES) {
      if (f.nivel === 'producao') {
        expect(f.homologacao, f.id).toBeTruthy();
        expect(f.homologacao!.data, f.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(f.homologacao!.evidencia.length, f.id).toBeGreaterThan(10);
      } else {
        expect(f.homologacao, f.id).toBeUndefined();
      }
    }
  });

  it('identificadores únicos e todos os usados nas páginas existem', () => {
    const ids = FUNCIONALIDADES.map(f => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [...CICLO_SERVICOS.map(e => e.funcionalidade), ...TRES_MERCADOS.map(m => m.funcionalidade)]) expect(ids).toContain(id);
  });

  it('hoje, nada novo de Serviços nem a frota aparece como "Disponível"; pagamento, mural e suporte são "Em breve"; o documento fiscal (CONT-4, em branch) é "Em homologação"', () => {
    for (const f of FUNCIONALIDADES.filter(x => x.mercado === 'servicos' || x.id === 'frete-frota' || x.id === 'frete-empresa')) {
      expect(seloDe(f.id), f.id).not.toBe('Disponível');
    }
    for (const id of ['servico-pagamento', 'frete-mural', 'comum-suporte']) expect(seloDe(id)).toBe('Em breve');
    expect(seloDe('servico-fiscal')).toBe('Em homologação');
  });

  it('nenhuma página pública mostra o texto "Disponível" enquanto nada estiver em produção (nem na legenda)', () => {
    if (FUNCIONALIDADES.some(f => seloDe(f.id) === 'Disponível')) return;
    gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
    const { container } = render(<MemoryRouter initialEntries={['/servicos/prestadores']}><ConsentimentoProvider><ServicosPrestadores /></ConsentimentoProvider></MemoryRouter>);
    expect(container.textContent).not.toMatch(/Disponível/);
  });

  it('nenhuma página pública escreve o selo de situação à mão', () => {
    for (const arq of PUBLICO.filter(a => !a.endsWith('disponibilidade.ts') && !a.endsWith('Disponibilidade.tsx'))) {
      const texto = ler(arq);
      expect(texto, arq).not.toMatch(/<Selo tom="(ok|embreve|homologacao)">/);
      expect(texto, arq).not.toMatch(/disponivel:\s*(true|false)/);
    }
  });

  it('a matriz do plano de lançamento tem as mesmas funcionalidades, com o mesmo nível e selo', () => {
    const plano = lerRepo('docs/plano-lancamento-producao.md');
    const NOME = { producao: 'Em produção', main: 'Na `main`', branch: 'Em branch (PR aberto)', planejado: 'Planejado' } as const;
    for (const f of FUNCIONALIDADES) {
      const linha = plano.split('\n').find(l => l.startsWith(`| \`${f.id}\` |`));
      expect(linha, f.id).toBeTruthy();
      const colunas = linha!.split('|').map(c => c.trim());
      expect(colunas[4], `${f.id}: nível`).toBe(NOME[f.nivel]);
      expect(colunas[5], `${f.id}: selo`).toBe(seloDe(f.id));
    }
  });
});

describe('textos públicos', () => {
  it('sem promessas sem comprovação ("primeira", "maior", "líder") nem "em breve, contrate ajudantes"', () => {
    for (const arq of [...PUBLICO, 'index.html']) {
      const texto = ler(arq);
      expect(texto, arq).not.toMatch(/primeira plataforma|maior plataforma|líder (do|no) (mercado|brasil)|número 1/i);
      expect(texto, arq).not.toMatch(/em breve, contrat/i);
    }
  });
});

describe('index.html e compartilhamento', () => {
  const html = ler('index.html');
  const metaValor = (attr: string, chave: string) => html.match(new RegExp(`<meta ${attr}="${chave}" content="([^"]+)"`))?.[1];

  it('título, descrição e cor da marca', () => {
    expect(html).toMatch(/<title>FRETOGO \| Fretes, motoristas e ajudantes para a sua operação<\/title>/);
    expect(metaValor('name', 'description')).toMatch(/transportadores com veículo próprio, motoristas sem veículo e ajudantes operacionais/);
    expect(metaValor('name', 'theme-color')).toBe('#08294F');
  });

  it('Open Graph e Twitter completos, com imagem própria no domínio oficial', () => {
    for (const chave of ['og:type', 'og:site_name', 'og:locale', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']) expect(metaValor('property', chave), chave).toBeTruthy();
    expect(metaValor('property', 'og:image')).toBe(IMAGEM_COMPARTILHAMENTO);
    expect(metaValor('property', 'og:url')).toBe(`${DOMINIO_OFICIAL}/`);
    expect(metaValor('name', 'twitter:card')).toBe('summary_large_image');
    expect(metaValor('name', 'twitter:image')).toBe(IMAGEM_COMPARTILHAMENTO);
    expect(html).not.toMatch(/<script[^>]+src="https?:/); // nenhum script de terceiros (COM-1)
  });

  it('a imagem existe e tem 1200x630', () => {
    const arq = join(raiz, 'public/og-fretogo.png');
    expect(existsSync(arq)).toBe(true);
    const png = readFileSync(arq);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('cada página pública troca título, descrição, canônico e compartilhamento', () => {
    gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
    render(<MemoryRouter initialEntries={['/servicos/prestadores']}><ConsentimentoProvider><ServicosPrestadores /></ConsentimentoProvider></MemoryRouter>);
    const head = document.head;
    const valor = (sel: string) => head.querySelector(sel)?.getAttribute('content');
    expect(head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${DOMINIO_OFICIAL}/servicos/prestadores`);
    expect(valor('meta[property="og:url"]')).toBe(`${DOMINIO_OFICIAL}/servicos/prestadores`);
    expect(valor('meta[property="og:title"]')).toBe(document.title);
    expect(valor('meta[name="twitter:title"]')).toBe(document.title);
    expect(valor('meta[property="og:description"]')).toBe(valor('meta[name="description"]'));
    expect(valor('meta[property="og:image"]')).toBe(IMAGEM_COMPARTILHAMENTO);
  });
});

describe('robots.txt e manifesto', () => {
  it('bloqueia todas as áreas logadas, inclusive /vagas e /conta', () => {
    const robots = ler('public/robots.txt');
    for (const area of AREAS_LOGADAS) expect(robots).toContain(`Disallow: ${area}`);
    expect(AREAS_LOGADAS).toEqual(expect.arrayContaining(['/vagas', '/conta']));
  });

  it('manifesto: mesmo id das instalações, barra na cor da marca', () => {
    expect(MANIFESTO.id).toBe(ID_INSTALACAO);
    expect(ID_INSTALACAO).toBe('fretogo-app-v2');
    expect(MANIFESTO.theme_color).toBe(COR_MARCA);
    expect(COR_MARCA).toBe('#08294F');
  });
});

it('a imagem de compartilhamento não entra no cache do app instalado', () => {
  expect(ler('vite.config.ts')).toMatch(/globIgnores: \['og-fretogo\.png'\]/);
});
