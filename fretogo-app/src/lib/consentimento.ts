// =========================================================
// NOME DO ARQUIVO: src/lib/consentimento.ts
// Etapa COM-1: regras do consentimento de cookies, sem React e sem Firebase.
//
// Categorias:
// - essenciais: sempre ativas (sessão do Firebase, preferências do app e do
//   PWA). Não dependem de escolha.
// - analise: nenhuma ferramenta de análise é usada hoje; a categoria existe
//   para que uma ferramenta futura só carregue com permissão.
// - publicidade: AdSense, só na página pública.
//
// A escolha fica no armazenamento local do navegador, com versão e data.
// Quando a versão da política muda, a escolha antiga deixa de valer e o
// aviso volta a aparecer.
// =========================================================

export const CHAVE_CONSENTIMENTO = 'fretogo_consentimento';
export const VERSAO_CONSENTIMENTO = 1;

export type CategoriaOpcional = 'analise' | 'publicidade';
export const CATEGORIAS_OPCIONAIS: ReadonlyArray<CategoriaOpcional> = Object.freeze(['analise', 'publicidade'] as const);

export interface Consentimento {
  versao: number;
  categorias: Record<CategoriaOpcional, boolean>;
  /** ISO 8601 */
  data: string;
}

export type Escolha =
  | { tipo: 'recusar_opcionais' }
  | { tipo: 'aceitar_essenciais' }
  | { tipo: 'aceitar_todos' }
  | { tipo: 'personalizar'; categorias: Partial<Record<CategoriaOpcional, boolean>> };

interface Armazenamento {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
}

/** Monta o consentimento a partir de um dos botões do aviso ou do painel. */
export function criarConsentimento(escolha: Escolha, agora: Date = new Date()): Consentimento {
  const nenhum = { analise: false, publicidade: false };
  let categorias: Record<CategoriaOpcional, boolean>;
  switch (escolha.tipo) {
    case 'recusar_opcionais':
    case 'aceitar_essenciais':
      categorias = nenhum;
      break;
    case 'aceitar_todos':
      categorias = { analise: true, publicidade: true };
      break;
    case 'personalizar':
      categorias = {
        analise: escolha.categorias.analise === true,
        publicidade: escolha.categorias.publicidade === true,
      };
      break;
  }
  return { versao: VERSAO_CONSENTIMENTO, categorias, data: agora.toISOString() };
}

/** Lê a escolha guardada. Ausente, ilegível ou de outra versão: null (o aviso aparece). */
export function lerConsentimento(armazenamento: Armazenamento | null | undefined): Consentimento | null {
  if (!armazenamento) return null;
  let bruto: string | null;
  try {
    bruto = armazenamento.getItem(CHAVE_CONSENTIMENTO);
  } catch {
    return null;
  }
  if (!bruto) return null;
  try {
    const dado = JSON.parse(bruto) as Partial<Consentimento>;
    if (dado?.versao !== VERSAO_CONSENTIMENTO || typeof dado.data !== 'string' || !dado.categorias) return null;
    return {
      versao: VERSAO_CONSENTIMENTO,
      data: dado.data,
      categorias: {
        analise: dado.categorias.analise === true,
        publicidade: dado.categorias.publicidade === true,
      },
    };
  } catch {
    return null;
  }
}

/** Grava a escolha. Se o navegador bloquear o armazenamento, a escolha vale só nesta visita. */
export function gravarConsentimento(armazenamento: Armazenamento | null | undefined, consentimento: Consentimento): boolean {
  if (!armazenamento) return false;
  try {
    armazenamento.setItem(CHAVE_CONSENTIMENTO, JSON.stringify(consentimento));
    return true;
  } catch {
    return false;
  }
}

/** Sem escolha registrada, nada opcional pode carregar. */
export function podeCarregar(consentimento: Consentimento | null, categoria: CategoriaOpcional): boolean {
  return consentimento?.categorias[categoria] === true;
}

/** Scripts opcionais conhecidos e a categoria de cada um. Nenhum carrega fora desta lista. */
export const SCRIPTS_OPCIONAIS = Object.freeze({
  adsense: {
    categoria: 'publicidade' as CategoriaOpcional,
    src: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9546009402252095',
  },
});
