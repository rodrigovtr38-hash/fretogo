// @vitest-environment jsdom
// Etapa COM-6: evolução visual das páginas públicas.
// - Toda página pública tem ilustração própria com texto alternativo.
// - Nenhuma imagem externa (<img> ou <image> com http) nas páginas públicas.
// - As 7 categorias têm ícone, na mesma ordem de VEHICLE_WEIGHT_LIMITS.
// - As demonstrações mostram só etapas que existem e usam as opções reais
//   do perfil do prestador; com "reduzir movimento", não animam.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConsentimentoProvider from '../../src/publico/consentimento/ConsentimentoProvider';
import Home from '../../src/pages/Home';
import FretesEmpresas from '../../src/publico/paginas/FretesEmpresas';
import FretesMotoristas from '../../src/publico/paginas/FretesMotoristas';
import ServicosEmpresas from '../../src/publico/paginas/ServicosEmpresas';
import ServicosPrestadores from '../../src/publico/paginas/ServicosPrestadores';
import Empresas from '../../src/publico/paginas/Empresas';
import { DemoPerfilPrestador, DemoViagem, ETAPAS_VIAGEM } from '../../src/publico/componentes/Demonstracoes';
import { TEXTO_ALTERNATIVO } from '../../src/publico/componentes/Ilustracoes';
import { CATEGORIAS_VEICULO } from '../../src/publico/conteudoHome';
import { FUNCOES_PRESTADOR, NOME_FUNCAO } from '../../src/lib/prestador';
import { criarConsentimento, gravarConsentimento } from '../../src/lib/consentimento';

const PAGINAS: Array<[string, () => JSX.Element, string]> = [
  ['/', Home, 'plataforma'],
  ['/fretes', FretesEmpresas, 'fretes'],
  ['/fretes/motoristas', FretesMotoristas, 'motoristas'],
  ['/servicos', ServicosEmpresas, 'servicos'],
  ['/servicos/prestadores', ServicosPrestadores, 'prestadores'],
  ['/empresas', Empresas, 'empresas'],
];

function simularMovimento(reduzido: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduzido && q.includes('prefers-reduced-motion'),
    media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  }));
}

function montar(caminho: string, Pagina: () => JSX.Element) {
  gravarConsentimento(localStorage, criarConsentimento({ tipo: 'recusar_opcionais' }));
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <ConsentimentoProvider>
        <Routes><Route path={caminho} element={<Pagina />} /></Routes>
      </ConsentimentoProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => { localStorage.clear(); simularMovimento(false); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('COM-6: ilustrações próprias', () => {
  it.each(PAGINAS)('%s tem ilustração com texto alternativo e nenhuma imagem externa', (caminho, Pagina, cena) => {
    const { container } = montar(caminho, Pagina);
    const ilustracao = container.querySelector(`svg[data-cena="${cena}"]`);
    expect(ilustracao).not.toBeNull();
    expect(ilustracao?.getAttribute('role')).toBe('img');
    expect(ilustracao?.getAttribute('aria-label')).toBe(TEXTO_ALTERNATIVO[cena as keyof typeof TEXTO_ALTERNATIVO]);
    for (const img of container.querySelectorAll('img')) {
      expect(img.getAttribute('src') ?? '').not.toMatch(/^(https?:)?\/\//);
      expect(img.getAttribute('alt')).not.toBeNull();
    }
    for (const el of container.querySelectorAll('image, [style*="url("]')) {
      expect(el.outerHTML).not.toMatch(/https?:\/\//);
    }
  });

  it('todo texto alternativo descreve a cena (não fica vazio nem genérico)', () => {
    for (const texto of Object.values(TEXTO_ALTERNATIVO)) {
      expect(texto.startsWith('Ilustração:')).toBe(true);
      expect(texto.length).toBeGreaterThan(40);
    }
  });

  it('as 7 categorias aparecem com ícone, na ordem do servidor', () => {
    const { container } = montar('/', Home);
    const icones = [...container.querySelectorAll('li > svg[data-veiculo]')].map(s => s.getAttribute('data-veiculo'));
    expect(icones).toEqual(CATEGORIAS_VEICULO.map(c => c.id));
  });
});

describe('COM-6: demonstrações', () => {
  it('a viagem mostra só as etapas que existem hoje e avança sozinha', () => {
    vi.useFakeTimers();
    render(<DemoViagem />);
    const lista = screen.getByRole('list', { name: 'Etapas do frete' });
    const itens = within(lista).getAllByRole('listitem');
    expect(itens.map(i => i.querySelector('.font-bold')?.textContent)).toEqual(ETAPAS_VIAGEM.map(e => e.titulo));
    expect(ETAPAS_VIAGEM.map(e => e.id)).toEqual(['pago', 'aceito', 'coleta', 'rota', 'entrega']);
    expect(itens[0].getAttribute('aria-current')).toBe('step');
    act(() => { vi.advanceTimersByTime(2200); });
    expect(itens[1].getAttribute('aria-current')).toBe('step');
    expect(screen.getByText(/Ilustração das etapas de um frete/)).toBeTruthy();
  });

  it('com "reduzir movimento", a viagem não anima e mostra todas as etapas concluídas', () => {
    simularMovimento(true);
    vi.useFakeTimers();
    render(<DemoViagem />);
    const itens = within(screen.getByRole('list', { name: 'Etapas do frete' })).getAllByRole('listitem');
    act(() => { vi.advanceTimersByTime(10000); });
    expect(itens.every(i => i.getAttribute('aria-current') === null)).toBe(true);
  });

  it('o perfil do prestador usa as funções reais do app', () => {
    render(<DemoPerfilPrestador />);
    for (const f of FUNCOES_PRESTADOR) expect(screen.getByText(NOME_FUNCAO[f])).toBeTruthy();
    expect(screen.getByText(/as marcações são de exemplo/)).toBeTruthy();
  });

  it('nenhuma demonstração mostra valor, nota ou número inventado', () => {
    const { container } = render(<><DemoViagem /><DemoPerfilPrestador /></>);
    expect(container.textContent).not.toMatch(/R\$\s*\d|\d+\s*%|★|\d+\s*km/);
  });
});
