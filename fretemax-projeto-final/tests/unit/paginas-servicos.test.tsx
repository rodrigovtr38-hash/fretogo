// @vitest-environment jsdom
// Etapas COM-4 e COM-7: páginas comerciais /servicos e /servicos/prestadores.
// Os selos vêm da matriz de disponibilidade (src/publico/disponibilidade.ts):
// nada aparece "Disponível" sem estar homologado em produção. Todo link leva a
// rota existente; as funções batem com as do perfil do prestador; nada de
// valores inventados; os três mercados aparecem nas duas páginas.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import ServicosEmpresas from '../../src/publico/paginas/ServicosEmpresas';
import ServicosPrestadores from '../../src/publico/paginas/ServicosPrestadores';
import { CICLO_SERVICOS, TRES_MERCADOS } from '../../src/publico/conteudoServicos';
import { seloDe } from '../../src/publico/disponibilidade';
import { DESTINOS } from '../../src/publico/conteudoHome';
import { FUNCOES_PRESTADOR, NOME_FUNCAO } from '../../src/lib/prestador';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';
import { PAGINAS_PUBLICAS } from '../../src/publico/seo';

const ROTAS = ['/', '/cookies', '/fretes', '/fretes/motoristas', '/servicos', '/servicos/prestadores', '/servicos/ajudantes', '/servicos/motoristas', '/empresas', '/ajuda', '/sobre', '/cliente', '/motorista', '/entrar', '/inicio', '/empresa/nova', '/perfil/prestador', '/perfil/motorista-sem-veiculo'];
const LEGADOS = ['/contratar', '/simular', '/frete', '/cargas', '/parceiros', '/motoristas', '/radar'];
// Valores, quantidades ou notas que não podem aparecer enquanto não houver dado real.
const INVENTADO = /R\$\s*\d|\d+\s*%|\d[\d.]*\s*(mil\s+)?(prestadores|ajudantes|empresas|avaliações|serviços realizados)|★/i;

function montar(caminho: string) {
  gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <ConsentimentoProvider>
        <Routes>
          <Route path="/servicos" element={<ServicosEmpresas />} />
          <Route path="/servicos/prestadores" element={<ServicosPrestadores />} />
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
    // CAD-1: o destino pode levar atividades marcadas (?atividade=...); confere só o caminho.
    if (voltar) expect(ROTAS).toContain(new URL(voltar, 'http://local').pathname);
  }
}

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('/servicos (empresas)', () => {
  it('título, h1 único e canônico no domínio oficial', () => {
    montar('/servicos');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Ajudantes e motoristas sem veículo para empresas | FRETOGO Serviços');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/servicos');
  });

  it('todos os links levam a rotas existentes; o cadastro vai para /entrar?voltar=/empresa/nova', () => {
    montar('/servicos');
    conferirLinks();
    const cadastrar = screen.getAllByRole('link', { name: /Cadastrar minha empresa/ });
    expect(cadastrar.length).toBeGreaterThan(0);
    expect(cadastrar.every(l => l.getAttribute('href') === DESTINOS.cadastrarEmpresa)).toBe(true);
  });

  it('nenhum link promete solicitar ajudantes, candidatos ou pagamento', () => {
    montar('/servicos');
    expect(screen.queryAllByRole('link', { name: /solicitar|candidat|contratar|pagar|check-in/i })).toHaveLength(0);
  });

  it('cada etapa do ciclo mostra o selo da matriz, sem link; hoje nenhuma está "Disponível"', () => {
    montar('/servicos');
    for (const etapa of CICLO_SERVICOS) {
      const cartao = screen.getByRole('heading', { name: etapa.titulo }).closest('article')!;
      expect(within(cartao).getByText(seloDe(etapa.funcionalidade))).toBeTruthy();
      expect(within(cartao).queryByRole('link')).toBeNull();
    }
    expect(CICLO_SERVICOS.map(e => seloDe(e.funcionalidade))).not.toContain('Disponível');
    // Documento fiscal e pagamento ainda não existem.
    expect(seloDe('servico-fiscal')).toBe('Em homologação');
    expect(seloDe('servico-pagamento')).toBe('Em breve');
  });

  it('apresenta os três mercados, cada um com caminho para a empresa e para o profissional', () => {
    montar('/servicos');
    const secao = screen.getByRole('heading', { name: /Empresas, profissionais e transportadores/ }).closest('section')!;
    for (const m of TRES_MERCADOS) {
      const cartao = within(secao).getByRole('heading', { name: m.titulo }).closest('article')!;
      expect(within(cartao).getByText(m.modelo)).toBeTruthy();
      expect(within(cartao).getByRole('link', { name: m.empresa.rotulo }).getAttribute('href')).toBe(m.empresa.para);
      expect(within(cartao).getByRole('link', { name: m.profissional.rotulo }).getAttribute('href')).toBe(m.profissional.para);
    }
    expect(TRES_MERCADOS.map(m => m.titulo)).toEqual(['Ajudantes operacionais', 'Motoristas sem veículo', 'Transportadores com veículo próprio']);
  });

  it('tem a seção do motorista sem veículo, âncora dos links dos três mercados', () => {
    const { container } = montar('/servicos');
    expect(container.querySelector('#motoristas-sem-veiculo')).not.toBeNull();
  });

  it('as funções são as do perfil do prestador (servidor)', () => {
    montar('/servicos');
    for (const f of FUNCOES_PRESTADOR) expect(screen.getAllByText(NOME_FUNCAO[f]).length).toBeGreaterThan(0);
  });

  it('sem valores, taxas ou números inventados', () => {
    const { container } = montar('/servicos');
    expect(container.textContent).not.toMatch(INVENTADO);
  });
});

describe('/servicos/prestadores', () => {
  it('título, h1 único e canônico', () => {
    montar('/servicos/prestadores');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.fretogo.com.br/servicos/prestadores');
  });

  it('todos os links levam a rotas existentes; "Criar meu perfil" vai para o perfil do prestador', () => {
    montar('/servicos/prestadores');
    conferirLinks();
    const perfil = screen.getAllByRole('link', { name: /Criar meu perfil/ });
    expect(perfil.every(l => l.getAttribute('href') === DESTINOS.perfilPrestador)).toBe(true);
  });

  it('empresa prestadora usa o cadastro único da empresa', () => {
    montar('/servicos/prestadores');
    const links = screen.getAllByRole('link', { name: /empresa prestadora/i });
    expect(links.length).toBeGreaterThan(0);
    // CAD-1: mesmo cadastro da empresa, com "Minha equipe presta serviços" já marcada.
    expect(links.every(l => l.getAttribute('href') === DESTINOS.cadastrarEmpresaPrestadora)).toBe(true);
    expect(DESTINOS.cadastrarEmpresaPrestadora).toBe('/entrar?voltar=%2Fempresa%2Fnova%3Fatividade%3DprestaServico');
  });

  it('vagas, contrato e presença mostram o selo da matriz e não têm link', () => {
    montar('/servicos/prestadores');
    const cartao = screen.getByRole('heading', { name: 'Vagas, contrato e presença' }).closest('article')!;
    expect(within(cartao).getByText(seloDe('servico-candidatura'))).toBeTruthy();
    expect(within(cartao).queryByRole('link')).toBeNull();
    expect(screen.queryAllByRole('link', { name: /encontrar serviços|encontrar vagas|candidat/i })).toHaveLength(0);
  });

  it('motorista sem veículo tem seção própria, com o perfil certo e a saída para transportador', () => {
    const { container } = montar('/servicos/prestadores');
    const secao = container.querySelector('#motorista-sem-veiculo')!.closest('section')!;
    expect(within(secao).getByRole('link', { name: 'Criar perfil de motorista' }).getAttribute('href')).toBe(DESTINOS.perfilMotoristaSemVeiculo);
    expect(within(secao).getByRole('link', { name: 'Sou transportador' }).getAttribute('href')).toBe(DESTINOS.paginaMotoristas);
    expect(DESTINOS.perfilMotoristaSemVeiculo).toBe('/entrar?voltar=/perfil/motorista-sem-veiculo');
  });

  it('sem valores, taxas ou números inventados', () => {
    const { container } = montar('/servicos/prestadores');
    expect(container.textContent).not.toMatch(INVENTADO);
  });
});

it('as duas páginas estão entre as páginas públicas (sitemap)', () => {
  expect(PAGINAS_PUBLICAS).toEqual(expect.arrayContaining(['/servicos', '/servicos/prestadores']));
});
