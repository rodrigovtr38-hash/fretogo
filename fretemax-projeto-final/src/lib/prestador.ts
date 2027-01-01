// =========================================================
// NOME DO ARQUIVO: src/lib/prestador.ts
// Etapa 1.4: regras puras do perfil do prestador e dos documentos (sem Firebase).
// As listas abaixo são cópia das do servidor (functions/lib/cadastro-regras.js);
// tests/unit/prestador.test.tsx falha se divergirem. A validação que vale é a
// do servidor: aqui só se evita mandar um formulário que certamente volta.
// =========================================================

export const FUNCOES_PRESTADOR = ['ajudante_geral', 'carga_descarga', 'conferente', 'separador', 'empilhadeira', 'motorista_auxiliar'] as const;
export const TRANSPORTE_PRESTADOR = ['proprio', 'publico', 'fornecido_pela_empresa'] as const;
/** UX-4c: como a pessoa se locomove, várias opções (cópia de functions/lib/cadastro-regras.js). */
export const LOCOMOCAO_PRESTADOR = ['carro_proprio', 'moto_propria', 'bicicleta', 'transporte_publico', 'aplicativo', 'a_pe', 'so_transporte_da_empresa'] as const;
export type Locomocao = typeof LOCOMOCAO_PRESTADOR[number];
export const ALIMENTACAO_PRESTADOR = ['propria', 'fornecida_pela_empresa', 'indiferente'] as const;
/** FEED-2: cópia de functions/lib/cadastro-regras.js (opcionais; perfil antigo = indiferente). */
export const TURNO_PREFERIDO = ['diurno', 'noturno', 'indiferente'] as const;
export const DURACAO_PREFERIDA = ['curtinho', 'curto', 'medio', 'longo', 'indiferente'] as const;
export type TurnoPreferido = typeof TURNO_PREFERIDO[number];
export type DuracaoPreferida = typeof DURACAO_PREFERIDA[number];
export const NOME_TURNO_PREFERIDO: Record<TurnoPreferido, string> = {
  diurno: 'Só de dia', noturno: 'Só à noite', indiferente: 'Tanto faz',
};
export const NOME_DURACAO_PREFERIDA: Record<DuracaoPreferida, string> = {
  curtinho: 'Curtinho: 1 a 7 dias', curto: 'Curto: 8 a 15 dias', medio: 'Médio: 16 a 25 dias', longo: 'Longo: 26 dias ou mais', indiferente: 'Tanto faz',
};
export const DIAS_SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'] as const;
export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
  'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;
export const TIPOS_DOCUMENTO_VERIFICACAO = ['cartao_cnpj', 'contrato_social', 'documento_identidade', 'comprovante_endereco', 'certificado', 'outro', 'crlv', 'rntrc', 'cnh'] as const;
export const TIPOS_ARQUIVO_DOCUMENTO = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const TAMANHO_MAXIMO_DOCUMENTO = 4 * 1024 * 1024;

export type FuncaoPrestador = typeof FUNCOES_PRESTADOR[number];
export type DiaSemana = typeof DIAS_SEMANA[number];
export type TipoDocumento = typeof TIPOS_DOCUMENTO_VERIFICACAO[number];

export const NOME_FUNCAO: Record<FuncaoPrestador, string> = {
  ajudante_geral: 'Ajudante geral',
  carga_descarga: 'Carga e descarga',
  conferente: 'Conferente',
  separador: 'Separador de pedidos',
  empilhadeira: 'Operador de empilhadeira',
  motorista_auxiliar: 'Motorista auxiliar',
};

export const NOME_TRANSPORTE: Record<typeof TRANSPORTE_PRESTADOR[number], string> = {
  proprio: 'Vou com transporte próprio',
  publico: 'Vou de transporte público',
  fornecido_pela_empresa: 'Preciso que a empresa forneça',
};

export const NOME_LOCOMOCAO: Record<Locomocao, string> = {
  carro_proprio: 'Carro próprio',
  moto_propria: 'Moto própria',
  bicicleta: 'Bicicleta',
  transporte_publico: 'Ônibus, metrô ou trem',
  aplicativo: 'Carro de aplicativo',
  a_pe: 'A pé',
  so_transporte_da_empresa: 'Só se a empresa levar',
};

/** Cópia de transporteDaLocomocao (servidor): só com a empresa > veículo próprio > o resto. */
export function transporteDaLocomocao(locomocao: readonly string[]): string {
  if (locomocao.includes('so_transporte_da_empresa')) return 'fornecido_pela_empresa';
  if (locomocao.includes('carro_proprio') || locomocao.includes('moto_propria')) return 'proprio';
  return locomocao.length ? 'publico' : '';
}

/**
 * Perfil antigo só tem `transporte`: sugere a locomoção equivalente, que a
 * pessoa confere ao editar. "Próprio" não diz se é carro ou moto: carro.
 */
export function locomocaoDoPerfilAntigo(transporte: string): Locomocao[] {
  if (transporte === 'fornecido_pela_empresa') return ['so_transporte_da_empresa'];
  if (transporte === 'proprio') return ['carro_proprio'];
  if (transporte === 'publico') return ['transporte_publico'];
  return [];
}

/** Marcar/desmarcar uma opção: "Só se a empresa levar" é exclusiva. */
export function alternarLocomocao(atual: readonly Locomocao[], opcao: Locomocao, marcado: boolean): Locomocao[] {
  if (!marcado) return atual.filter(l => l !== opcao);
  if (opcao === 'so_transporte_da_empresa') return ['so_transporte_da_empresa'];
  return [...atual.filter(l => l !== 'so_transporte_da_empresa' && l !== opcao), opcao];
}

export const NOME_ALIMENTACAO: Record<typeof ALIMENTACAO_PRESTADOR[number], string> = {
  propria: 'Levo a minha',
  fornecida_pela_empresa: 'Preciso que a empresa forneça',
  indiferente: 'Tanto faz',
};

export const NOME_DIA: Record<DiaSemana, string> = {
  seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta', sex: 'Sexta', sab: 'Sábado', dom: 'Domingo',
};

export const NOME_DOCUMENTO: Record<TipoDocumento, string> = {
  cartao_cnpj: 'Cartão CNPJ',
  contrato_social: 'Contrato social ou certificado MEI',
  documento_identidade: 'Documento com foto (RG ou CNH)',
  comprovante_endereco: 'Comprovante de endereço',
  certificado: 'Certificado ou curso',
  outro: 'Outro documento',
  crlv: 'CRLV do veículo',
  rntrc: 'Comprovante do RNTRC',
  cnh: 'Foto da CNH',
};

/** Documentos que a tela sugere primeiro, por perfil. Nenhum é exigência legal (ver docs/documentos-por-perfil.md). */
export const DOCUMENTOS_SUGERIDOS: Record<'prestador' | 'organizacao', TipoDocumento[]> = {
  prestador: ['documento_identidade', 'comprovante_endereco', 'certificado', 'outro'],
  organizacao: ['cartao_cnpj', 'contrato_social', 'comprovante_endereco', 'outro'],
};

export interface Periodo { inicio: string; fim: string }
export type Disponibilidade = Partial<Record<DiaSemana, Periodo[]>>;

export interface PerfilPrestador {
  funcoes: FuncaoPrestador[];
  regiao: { cidade: string; uf: string; lat: number | null; lng: number | null };
  raioKm: number;
  disponibilidade: Disponibilidade;
  preferencias: { transporte: string; locomocao: Locomocao[]; alimentacao: string; turno: TurnoPreferido; duracao: DuracaoPreferida; feriados: boolean };
  vinculo: { tipo: 'autonomo' } | { tipo: 'organizacao'; organizacaoId: string };
  cpf: string;
}

export interface SituacaoVerificacao {
  status: 'sem_perfil' | 'pendente' | 'aprovada' | 'recusada' | 'suspensa';
  motivo: string | null;
  /** Há pedido de verificação aguardando a Torre. */
  emAnalise: boolean;
}

export const PERFIL_VAZIO: PerfilPrestador = Object.freeze({
  funcoes: [],
  regiao: { cidade: '', uf: '', lat: null, lng: null },
  raioKm: 20,
  disponibilidade: {},
  preferencias: { transporte: '', locomocao: [], alimentacao: '', turno: 'indiferente', duracao: 'indiferente', feriados: false },
  vinculo: { tipo: 'autonomo' },
  cpf: '',
}) as PerfilPrestador;

const textoOu = (v: unknown, padrao = '') => (typeof v === 'string' ? v : padrao);
const numeroOu = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** prestadores/{uid} lido do Firestore (dado não confiável) → formulário. */
export function lerPerfilPrestador(dados: Record<string, any> | null | undefined): { perfil: PerfilPrestador; situacao: SituacaoVerificacao } {
  if (!dados) return { perfil: { ...PERFIL_VAZIO }, situacao: { status: 'sem_perfil', motivo: null, emAnalise: false } };
  const funcoes = Array.isArray(dados.funcoes) ? dados.funcoes.filter((f: string) => (FUNCOES_PRESTADOR as readonly string[]).includes(f)) : [];
  const disponibilidade: Disponibilidade = {};
  for (const dia of DIAS_SEMANA) {
    const lista = dados.disponibilidade?.[dia];
    if (Array.isArray(lista) && lista.length) {
      disponibilidade[dia] = lista.map((p: any) => ({ inicio: textoOu(p?.inicio), fim: textoOu(p?.fim) }));
    }
  }
  const vinculo = dados.vinculo?.tipo === 'organizacao' && typeof dados.vinculo.organizacaoId === 'string'
    ? { tipo: 'organizacao' as const, organizacaoId: dados.vinculo.organizacaoId }
    : { tipo: 'autonomo' as const };
  const statusValidos = ['pendente', 'aprovada', 'recusada', 'suspensa'];
  const status = statusValidos.includes(dados.verificacao?.status) ? dados.verificacao.status : 'pendente';
  return {
    perfil: {
      funcoes,
      regiao: {
        cidade: textoOu(dados.regiao?.cidade),
        uf: textoOu(dados.regiao?.uf),
        lat: numeroOu(dados.regiao?.lat),
        lng: numeroOu(dados.regiao?.lng),
      },
      raioKm: Number.isInteger(dados.raioKm) ? dados.raioKm : PERFIL_VAZIO.raioKm,
      disponibilidade,
      preferencias: {
        transporte: textoOu(dados.preferencias?.transporte),
        locomocao: Array.isArray(dados.preferencias?.locomocao)
          ? dados.preferencias.locomocao.filter((l: string) => (LOCOMOCAO_PRESTADOR as readonly string[]).includes(l))
          : locomocaoDoPerfilAntigo(textoOu(dados.preferencias?.transporte)),
        alimentacao: textoOu(dados.preferencias?.alimentacao),
        turno: (TURNO_PREFERIDO as readonly string[]).includes(dados.preferencias?.turno) ? dados.preferencias.turno : 'indiferente',
        duracao: (DURACAO_PREFERIDA as readonly string[]).includes(dados.preferencias?.duracao) ? dados.preferencias.duracao : 'indiferente',
        feriados: dados.preferencias?.feriados === true,
      },
      vinculo,
      cpf: textoOu(dados.cpf),
    },
    situacao: {
      status,
      motivo: typeof dados.verificacao?.motivo === 'string' ? dados.verificacao.motivo : null,
      emAnalise: Boolean(dados.verificacao?.pedidoEm),
    },
  };
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Problemas que impedem salvar, em linguagem simples. Lista vazia = pode enviar. */
export function problemasDoPerfil(perfil: PerfilPrestador): string[] {
  const problemas: string[] = [];
  if (!perfil.funcoes.length) problemas.push('Escolha ao menos uma função.');
  if (!perfil.regiao.cidade.trim() || !(UFS as readonly string[]).includes(perfil.regiao.uf)) problemas.push('Informe a cidade e o estado.');
  else if (perfil.regiao.lat === null || perfil.regiao.lng === null) problemas.push('Confirme a localização da sua região.');
  if (!Number.isInteger(perfil.raioKm) || perfil.raioKm < 1 || perfil.raioKm > 200) problemas.push('A distância deve ser de 1 a 200 km.');
  const dias = Object.values(perfil.disponibilidade).filter(l => l && l.length);
  if (!dias.length) problemas.push('Marque ao menos um dia disponível.');
  for (const lista of dias) {
    for (const p of lista!) {
      if (!HORA.test(p.inicio) || !HORA.test(p.fim) || p.inicio >= p.fim) {
        problemas.push('Confira os horários: o início deve ser antes do fim.');
        break;
      }
    }
  }
  if (!perfil.preferencias.locomocao.length) problemas.push('Diga como você vai até o local.');
  if (!perfil.preferencias.alimentacao) problemas.push('Diga sua preferência de alimentação.');
  if (perfil.vinculo.tipo === 'organizacao' && !perfil.vinculo.organizacaoId) problemas.push('Escolha a empresa prestadora.');
  return [...new Set(problemas)];
}

/** Formulário → dados enviados a salvarPerfilPrestador. */
export function paraEnvio(perfil: PerfilPrestador): Record<string, unknown> {
  const disponibilidade: Disponibilidade = {};
  for (const dia of DIAS_SEMANA) {
    const lista = perfil.disponibilidade[dia];
    if (lista && lista.length) disponibilidade[dia] = lista.map(p => ({ inicio: p.inicio, fim: p.fim }));
  }
  const cpf = perfil.cpf.replace(/\D/g, '');
  return {
    funcoes: perfil.funcoes,
    regiao: { cidade: perfil.regiao.cidade.trim(), uf: perfil.regiao.uf, lat: perfil.regiao.lat, lng: perfil.regiao.lng },
    raioKm: perfil.raioKm,
    disponibilidade,
    preferencias: {
      // UX-4c: o servidor deriva o transporte da locomoção; mandamos os dois iguais.
      transporte: transporteDaLocomocao(perfil.preferencias.locomocao),
      locomocao: perfil.preferencias.locomocao,
      alimentacao: perfil.preferencias.alimentacao,
      turno: perfil.preferencias.turno,
      duracao: perfil.preferencias.duracao,
      feriados: perfil.preferencias.feriados,
    },
    vinculo: perfil.vinculo,
    ...(cpf ? { cpf } : {}),
  };
}

/** Situação do cadastro para a pessoa, em linguagem simples. */
export function textoSituacao(situacao: SituacaoVerificacao): { titulo: string; detalhe: string | null } {
  switch (situacao.status) {
    case 'sem_perfil': return { titulo: 'Perfil ainda não criado', detalhe: null };
    case 'aprovada': return { titulo: 'Cadastro aprovado', detalhe: null };
    case 'recusada': return { titulo: 'Cadastro não aprovado', detalhe: situacao.motivo ? `Motivo: ${situacao.motivo}` : 'Revise os dados e envie os documentos de novo.' };
    case 'suspensa': return { titulo: 'Cadastro suspenso', detalhe: 'Fale com o suporte.' };
    default: return situacao.emAnalise
      ? { titulo: 'Cadastro em análise', detalhe: 'Seus documentos foram enviados. A Torre está analisando.' }
      : { titulo: 'Falta enviar documentos', detalhe: 'Envie seus documentos para a Torre analisar. Enviar não aprova automaticamente.' };
  }
}

/** Arquivo escolhido pela pessoa: o que impede o envio, antes de qualquer rede. */
export function problemaDoArquivo(arquivo: { type: string; size: number }): string | null {
  if (!(TIPOS_ARQUIVO_DOCUMENTO as readonly string[]).includes(arquivo.type)) return 'Envie uma foto (JPG ou PNG) ou um PDF.';
  // Fotos maiores são reduzidas antes do envio; PDF precisa caber no limite.
  if (arquivo.type === 'application/pdf' && arquivo.size > TAMANHO_MAXIMO_DOCUMENTO) return 'O PDF passa de 4 MB. Envie um arquivo menor.';
  if (arquivo.size === 0) return 'O arquivo está vazio.';
  return null;
}

export function mensagemDeErroCadastro(erro: any): string {
  const codigo = String(erro?.code || '').replace(/^functions\//, '');
  if (codigo === 'unauthenticated') return 'Entre na sua conta para continuar.';
  if (codigo === 'permission-denied') return 'Você não tem permissão para esta ação.';
  if (codigo === 'resource-exhausted') return 'Limite de documentos enviados atingido. Fale com o suporte.';
  if (codigo === 'already-exists') return 'Já existe uma análise em andamento.';
  if ((codigo === 'invalid-argument' || codigo === 'failed-precondition') && erro?.message) return String(erro.message);
  if (codigo === 'unavailable' || codigo === 'deadline-exceeded') return 'Sem conexão com o servidor. Tente de novo.';
  return 'Não foi possível concluir. Tente de novo.';
}

// ---------------------------------------------------------
// FEED-2: completude do perfil ("o que falta para destacar o perfil")
// ---------------------------------------------------------
export interface ItemCompletude { id: string; texto: string; feito: boolean }

/**
 * Lista do que deixa o perfil completo. Não muda quem pode se candidatar
 * (isso é a elegibilidade do servidor): só orienta a pessoa.
 */
export function completudeDoPerfil(perfil: PerfilPrestador, situacao: SituacaoVerificacao, extra: { documentoEnviado: boolean; telefone: boolean; foto?: boolean; contatoEmergencia?: boolean }): ItemCompletude[] {
  const temDias = Object.values(perfil.disponibilidade).some(l => l && l.length);
  return [
    { id: 'atividades', texto: 'Atividades que você faz', feito: perfil.funcoes.length > 0 },
    { id: 'regiao', texto: 'Região confirmada no mapa', feito: perfil.regiao.lat !== null && perfil.regiao.lng !== null },
    { id: 'dias', texto: 'Dias e horários disponíveis', feito: temDias },
    { id: 'preferencias', texto: 'Locomoção, alimentação, turno e duração', feito: Boolean(perfil.preferencias.locomocao.length && perfil.preferencias.alimentacao) && (perfil.preferencias.turno !== 'indiferente' || perfil.preferencias.duracao !== 'indiferente' || perfil.preferencias.feriados) },
    { id: 'telefone', texto: 'Telefone na sua conta', feito: extra.telefone },
    // UX-4c: ficam na conta (/conta), valem para todas as atividades.
    { id: 'foto', texto: 'Foto de perfil (em Minha conta)', feito: extra.foto === true },
    { id: 'emergencia', texto: 'Contato de emergência (em Minha conta)', feito: extra.contatoEmergencia === true },
    { id: 'documento', texto: 'Documento enviado para a Torre', feito: extra.documentoEnviado || situacao.emAnalise || situacao.status === 'aprovada' },
    { id: 'aprovacao', texto: 'Cadastro aprovado pela Torre', feito: situacao.status === 'aprovada' },
  ];
}
