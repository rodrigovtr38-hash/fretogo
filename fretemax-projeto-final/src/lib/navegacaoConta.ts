// =========================================================
// NOME DO ARQUIVO: src/lib/navegacaoConta.ts
// Etapa UX-3: menu inferior de cada área logada e onde o selo antigo "FTI"
// aparece. Regras puras (sem React e sem Firebase), testadas em
// tests/unit/navegacao-conta.test.ts.
//
// Cada atividade tem o próprio menu, para nunca misturar as oportunidades:
// ajudante vê serviços, motorista sem veículo vê vagas de motorista, a
// empresa vê o painel dela. O /inicio é o ponto de troca entre atividades e
// não tem menu inferior.
// =========================================================

export type IconeMenu = 'inicio' | 'servicos' | 'vagas' | 'perfil' | 'painel' | 'publicar' | 'equipe' | 'frotas' | 'contratos';

export interface ItemMenuConta {
  rotulo: string;
  para: string;
  icone: IconeMenu;
}

export interface MenuConta {
  /** Nome do menu para leitores de tela. */
  rotulo: string;
  itens: ItemMenuConta[];
}

const INICIO: ItemMenuConta = { rotulo: 'Início', para: '/inicio', icone: 'inicio' };

const MENU_AJUDANTE: MenuConta = {
  rotulo: 'Menu do ajudante',
  itens: [
    INICIO,
    { rotulo: 'Serviços', para: '/vagas/ajudante', icone: 'servicos' },
    { rotulo: 'Meu perfil', para: '/perfil/prestador', icone: 'perfil' },
  ],
};

const MENU_MOTORISTA_SEM_VEICULO: MenuConta = {
  rotulo: 'Menu do motorista sem veículo',
  itens: [
    INICIO,
    { rotulo: 'Vagas', para: '/vagas/motorista', icone: 'vagas' },
    { rotulo: 'Meu cadastro', para: '/perfil/motorista-sem-veiculo', icone: 'perfil' },
  ],
};

const MENU_MOTORISTA_DE_FROTA: MenuConta = {
  rotulo: 'Menu do motorista de frota',
  itens: [INICIO, { rotulo: 'Minhas frotas', para: '/perfil/frotas', icone: 'frotas' }],
};

function menuDaEmpresa(orgId: string): MenuConta {
  const base = `/empresa/${encodeURIComponent(orgId)}`;
  return {
    rotulo: 'Menu da empresa',
    itens: [
      INICIO,
      { rotulo: 'Painel', para: base, icone: 'painel' },
      { rotulo: 'Publicar', para: `${base}/publicar`, icone: 'publicar' },
      { rotulo: 'Contratos', para: `${base}/contratos`, icone: 'contratos' },
      { rotulo: 'Equipe', para: `${base}/equipe`, icone: 'equipe' },
    ],
  };
}

function semBarraFinal(caminho: string): string {
  return caminho.length > 1 ? caminho.replace(/\/+$/, '') : caminho;
}

/** Menu inferior da área em que a pessoa está, ou null quando a tela não tem menu. */
export function menuDaArea(caminho: string): MenuConta | null {
  const p = semBarraFinal(caminho);
  if (p === '/vagas/ajudante' || p.startsWith('/vagas/ajudante/contrato') || p === '/perfil/prestador') return MENU_AJUDANTE;
  if (p === '/vagas/motorista' || p.startsWith('/vagas/motorista/contrato') || p === '/perfil/motorista-sem-veiculo') return MENU_MOTORISTA_SEM_VEICULO;
  if (p === '/perfil/frotas') return MENU_MOTORISTA_DE_FROTA;

  const empresa = /^\/empresa\/([^/]+)(?:\/.*)?$/.exec(p);
  if (empresa && empresa[1] !== 'nova') return menuDaEmpresa(decodeURIComponent(empresa[1]));

  return null;
}

/**
 * O selo flutuante "FTI Online" não abre nada (só registra o clique no
 * console). Até o assistente de suporte da E6 existir, ele continua apenas
 * nas telas antigas, onde já estava, e sai das páginas públicas e das áreas
 * novas, onde cobria botões e textos.
 */
const ROTAS_COM_SELO_FTI = ['/cliente', '/motorista', '/admin'];

export function mostrarSeloFTI(caminho: string): boolean {
  const p = semBarraFinal(caminho);
  return ROTAS_COM_SELO_FTI.some(r => p === r || p.startsWith(`${r}/`));
}
