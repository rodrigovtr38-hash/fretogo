// =========================================================
// NOME DO ARQUIVO: src/lib/capacidades.ts
// Fase E2 (tarefa T2): o que a empresa faz na plataforma (sem Firebase).
// Cópia de functions/lib/capacidades.js; tests/unit/capacidades.test.ts
// compara as duas. O app só decide o que MOSTRAR: quem grava e confere é o
// servidor (validarDadosOrganizacao e as Cloud Functions do cadastro).
// Empresas antigas, sem o campo, são lidas a partir de papeis × modulos.
// =========================================================

export const CAPACIDADES = ['contrataFrete', 'contrataMotorista', 'contrataAjudante', 'prestaFrete', 'prestaServico'] as const;
export type Capacidade = (typeof CAPACIDADES)[number];
export type Capacidades = Record<Capacidade, boolean>;

export const CAPACIDADES_LEGADAS: readonly Capacidade[] = ['contrataFrete', 'contrataAjudante', 'prestaServico'];

type Bool2<A extends string, B extends string> = Partial<Record<A | B, unknown>> | null | undefined;

export function capacidadesLegadas(
  papeis: Bool2<'contratante', 'prestadora'>,
  modulos: Bool2<'fretes', 'servicos'>,
): Capacidades {
  const p = papeis && typeof papeis === 'object' ? papeis : {};
  const m = modulos && typeof modulos === 'object' ? modulos : {};
  return {
    contrataFrete: m.fretes === true,
    contrataMotorista: false,
    contrataAjudante: p.contratante === true && m.servicos === true,
    prestaFrete: false,
    prestaServico: p.prestadora === true,
  };
}

/** Capacidades de um documento de organizacoes/{id} (dados não confiáveis). */
export function capacidadesDaOrganizacao(org: Record<string, any> | null | undefined): Capacidades {
  if (!org || typeof org !== 'object') return capacidadesLegadas(null, null);
  const c = org.capacidades;
  if (c && typeof c === 'object' && !Array.isArray(c)) {
    const resultado = {} as Capacidades;
    for (const chave of CAPACIDADES) resultado[chave] = c[chave] === true;
    return resultado;
  }
  return capacidadesLegadas(org.papeis, org.modulos);
}

export function papeisEModulos(c: Partial<Capacidades> | null | undefined) {
  const x = c || {};
  return {
    papeis: {
      contratante: x.contrataFrete === true || x.contrataMotorista === true || x.contrataAjudante === true,
      prestadora: x.prestaFrete === true || x.prestaServico === true,
    },
    modulos: {
      fretes: x.contrataFrete === true || x.prestaFrete === true,
      servicos: x.contrataMotorista === true || x.contrataAjudante === true || x.prestaServico === true,
    },
  };
}

export function mesclarCapacidadesLegadas(
  atuais: Partial<Capacidades> | null | undefined,
  papeis: Bool2<'contratante', 'prestadora'>,
  modulos: Bool2<'fretes', 'servicos'>,
): Capacidades {
  const base: Capacidades = { ...capacidadesLegadas(null, null), ...(atuais || {}) };
  const legadas = capacidadesLegadas(papeis, modulos);
  for (const chave of CAPACIDADES_LEGADAS) base[chave] = legadas[chave];
  return base;
}

// ---------------------------------------------------------
// Textos (só no app)
// ---------------------------------------------------------
export interface InfoCapacidade {
  grupo: 'contratar' | 'oferecer';
  titulo: string;
  descricao: string;
  selo: string;
}

export const INFO_CAPACIDADE: Readonly<Record<Capacidade, InfoCapacidade>> = Object.freeze({
  contrataFrete: {
    grupo: 'contratar',
    titulo: 'Fretes com transportador',
    descricao: 'Publicar cargas para transportadores que têm veículo próprio.',
    selo: 'Contrata fretes',
  },
  contrataMotorista: {
    grupo: 'contratar',
    titulo: 'Motorista para o meu veículo',
    descricao: 'Contratar motorista para dirigir um caminhão da empresa, por dia, viagem ou período.',
    selo: 'Contrata motoristas',
  },
  contrataAjudante: {
    grupo: 'contratar',
    titulo: 'Ajudantes e equipes',
    descricao: 'Pedir ajudantes para carga, descarga, conferência e outras operações.',
    selo: 'Contrata ajudantes',
  },
  prestaFrete: {
    grupo: 'oferecer',
    titulo: 'Minha frota faz fretes',
    descricao: 'Cadastrar veículos e motoristas da empresa e atender fretes de outras empresas.',
    selo: 'Frota própria',
  },
  prestaServico: {
    grupo: 'oferecer',
    titulo: 'Minha equipe presta serviços',
    descricao: 'Atender outras empresas com ajudantes e equipes operacionais.',
    selo: 'Presta serviços',
  },
});

export const capacidadesAtivas = (c: Capacidades): Capacidade[] => CAPACIDADES.filter(chave => c[chave]);
export const selosDasCapacidades = (c: Capacidades): string[] => capacidadesAtivas(c).map(chave => INFO_CAPACIDADE[chave].selo);

/** CAD-1: ?atividade=prestaServico,prestaFrete no link do cadastro. Ignora o que não conhece. */
export function capacidadesDoLink(valor: string | null | undefined): Partial<Capacidades> {
  const resultado: Partial<Capacidades> = {};
  for (const parte of (valor || '').split(',').slice(0, CAPACIDADES.length)) {
    const chave = parte.trim() as Capacidade;
    if ((CAPACIDADES as readonly string[]).includes(chave)) resultado[chave] = true;
  }
  return resultado;
}

/** Link do cadastro de empresa (passando pelo login) já com atividades marcadas. */
export const linkCadastroEmpresa = (...atividades: Capacidade[]) =>
  `/entrar?voltar=${encodeURIComponent(`/empresa/nova${atividades.length ? `?atividade=${atividades.join(',')}` : ''}`)}`;
