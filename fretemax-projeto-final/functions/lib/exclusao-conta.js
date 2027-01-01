// =========================================================
// NOME DO ARQUIVO: functions/lib/exclusao-conta.js
// Fase E4 (E4-2): exclusão de conta a pedido da pessoa (LGPD, art. 18, VI),
// decidida pela Torre. Regras puras (sem Firebase), testadas em
// tests/functions/exclusao-conta.test.js.
//
// O que a exclusão faz (decidirExclusaoConta, functions/modulos/conta.js):
//   - apaga: perfil de prestador, cadastro de motorista sem veículo, fotos e
//     documentos de verificacoes/{uid}/ e contratos/*/{uid}/ no Storage,
//     aparelhos de push e a conta de login;
//   - anonimiza: usuarios/{uid} (nome, e-mail e telefone saem) e o nome do
//     profissional nas candidaturas e no vínculo de frota (a empresa continua
//     vendo que houve um contrato, sem saber quem era);
//   - encerra: vínculos com empresas e frotas (status 'removido');
//   - guarda: fretes, pagamentos e auditoria (obrigação legal e fiscal), e o
//     cadastro antigo de motorista em motoristas_cadastros, que depende de
//     validação jurídica antes de qualquer apagamento (fica marcado).
// Nada é apagado enquanto houver impedimento (frete em andamento, contrato
// confirmado, empresa da qual a pessoa é a única dona).
// =========================================================

const FRASE_CONFIRMACAO = 'EXCLUIR';

/** Estados em que o frete terminou (nada mais acontece com ele). */
const STATUS_FRETE_ENCERRADO = Object.freeze(['entregue', 'finalizado', 'cancelado', 'expirado', 'sem_motorista']);

const ESTADOS_SOLICITACAO = Object.freeze(['pendente', 'cancelada', 'recusada', 'concluida']);

const NOME_ANONIMO = 'Conta excluída';

const MENSAGEM_IMPEDIMENTO = Object.freeze({
  frete_em_andamento: 'Há frete em andamento nesta conta. Conclua ou cancele antes de excluir.',
  contrato_em_andamento: 'Há contrato de serviço confirmado e não concluído. Fale com a empresa antes de excluir.',
  unico_dono: 'Você é a única pessoa dona de uma empresa. Passe a empresa para outra pessoa antes de excluir.',
});

function freteEmAndamento(frete) {
  return !!frete && !STATUS_FRETE_ENCERRADO.includes(frete.status);
}

/**
 * Impedimentos, a partir do que o servidor leu:
 *   fretes: fretes em que a pessoa é cliente ou motorista;
 *   candidaturas: candidaturas da pessoa;
 *   organizacoes: [{ id, donosAtivos: [uid...] }] das empresas em que é dona ativa.
 */
function impedimentosDaExclusao(uid, { fretes = [], candidaturas = [], organizacoes = [] } = {}) {
  const lista = [];
  const fretesAtivos = fretes.filter(freteEmAndamento);
  if (fretesAtivos.length) lista.push({ codigo: 'frete_em_andamento', quantidade: fretesAtivos.length, mensagem: MENSAGEM_IMPEDIMENTO.frete_em_andamento });
  const contratos = candidaturas.filter(c => c && c.status === 'confirmada');
  if (contratos.length) lista.push({ codigo: 'contrato_em_andamento', quantidade: contratos.length, mensagem: MENSAGEM_IMPEDIMENTO.contrato_em_andamento });
  const soDono = organizacoes.filter(o => Array.isArray(o.donosAtivos) && o.donosAtivos.length === 1 && o.donosAtivos[0] === uid);
  if (soDono.length) lista.push({ codigo: 'unico_dono', quantidade: soDono.length, mensagem: MENSAGEM_IMPEDIMENTO.unico_dono });
  return lista;
}

/** Texto livre e curto (motivo da pessoa ou da Torre). */
function textoCurto(valor, max) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') return null;
  const t = valor.trim().replace(/\s+/g, ' ');
  return t ? t.slice(0, max) : null;
}

function confirmacaoValida(valor) {
  return typeof valor === 'string' && valor.trim().toUpperCase() === FRASE_CONFIRMACAO;
}

/** Campos de usuarios/{uid} depois da exclusão (o documento fica, sem dados pessoais). */
function usuarioAnonimizado(agora) {
  return {
    nome: NOME_ANONIMO,
    email: null,
    telefone: null,
    atividades: {},
    organizacoesIds: [],
    frotasIds: [],
    // CONT-3: preferências de aviso não fazem sentido numa conta excluída.
    preferenciasNotificacao: null,
    // UX-4c: foto e contato de emergência são apagados na exclusão.
    foto: null,
    temContatoEmergencia: false,
    excluido: true,
    excluidoEm: agora,
    atualizadoEm: agora,
  };
}

/** Pode a Torre decidir agora? */
function motivoDecisaoRecusada(solicitacao, decisao) {
  if (!solicitacao) return 'Pedido de exclusão não encontrado.';
  if (solicitacao.status !== 'pendente') return 'Este pedido já foi decidido ou cancelado.';
  if (decisao !== 'executar' && decisao !== 'recusar') return 'Decisão inválida.';
  return null;
}

module.exports = {
  FRASE_CONFIRMACAO,
  STATUS_FRETE_ENCERRADO,
  ESTADOS_SOLICITACAO,
  NOME_ANONIMO,
  MENSAGEM_IMPEDIMENTO,
  freteEmAndamento,
  impedimentosDaExclusao,
  textoCurto,
  confirmacaoValida,
  usuarioAnonimizado,
  motivoDecisaoRecusada,
};
