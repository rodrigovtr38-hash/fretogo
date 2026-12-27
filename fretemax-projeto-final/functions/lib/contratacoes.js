// =========================================================
// NOME DO ARQUIVO: functions/lib/contratacoes.js
// Fase E3 (tarefa T3): modelo das contratações por período, sem Firebase.
// Vale para motorista sem veículo (modalidade M2) e ajudantes (Serviços).
// Não tem valores, taxas nem pagamento: isso depende das decisões CM3 a CM5
// (docs/modelo-comercial-fretogo.md) e entra na fase E5.
//
// Coleções (só o servidor grava; leitura em firestore.rules):
//   vagas/{vagaId}                       dados públicos da vaga, sem endereço exato
//   vagas/{vagaId}/privado/local         endereço exato e contato (empresa e selecionados)
//   candidaturas/{vagaId}_{uid}          uma por pessoa por vaga (id fixo: regras e
//                                        servidor sabem achar sem consulta)
//   organizacoes/{id}/veiculos/{id}      frota da empresa (modalidade M3)
//   organizacoes/{id}/motoristas/{uid}   motoristas vinculados à frota
// =========================================================

/** Tipo de vaga → atividade que a pessoa precisa ter em usuarios/{uid}.atividades e
 *  capacidade que a empresa precisa ter ativa (functions/lib/capacidades.js). */
const TIPOS_VAGA = Object.freeze({
  motorista: Object.freeze({ atividadeExigida: 'motoristaSemVeiculo', capacidade: 'contrataMotorista' }),
  ajudante: Object.freeze({ atividadeExigida: 'prestador', capacidade: 'contrataAjudante' }),
});

const ESTADOS_VAGA = Object.freeze(['rascunho', 'aberta', 'preenchida', 'em_execucao', 'concluida', 'cancelada']);
const TRANSICOES_VAGA = Object.freeze({
  rascunho: Object.freeze(['aberta', 'cancelada']),
  aberta: Object.freeze(['preenchida', 'cancelada']),
  // Desistência de um selecionado reabre a vaga.
  preenchida: Object.freeze(['aberta', 'em_execucao', 'cancelada']),
  em_execucao: Object.freeze(['concluida']),
  concluida: Object.freeze([]),
  cancelada: Object.freeze([]),
});

// E4-1: 'concluida' quando a empresa encerra o serviço (functions/lib/contratos.js).
const ESTADOS_CANDIDATURA = Object.freeze(['enviada', 'selecionada', 'confirmada', 'concluida', 'recusada', 'desistiu', 'cancelada']);
const TRANSICOES_CANDIDATURA = Object.freeze({
  enviada: Object.freeze(['selecionada', 'recusada', 'desistiu', 'cancelada']),
  selecionada: Object.freeze(['confirmada', 'desistiu', 'cancelada']),
  confirmada: Object.freeze(['concluida', 'desistiu', 'cancelada']),
  concluida: Object.freeze([]),
  recusada: Object.freeze([]),
  desistiu: Object.freeze([]),
  cancelada: Object.freeze([]),
});
/** Quem já pode ver o endereço exato da vaga. */
const CANDIDATURA_COM_ENDERECO = Object.freeze(['selecionada', 'confirmada']);

// Análise da Torre do veículo; tirar de uso é o campo separado `ativo` (T4).
const ESTADOS_VEICULO = Object.freeze(['pendente', 'aprovado', 'recusado']);
// Vínculo do motorista com a frota: a empresa convida, o motorista aceita ou recusa.
const ESTADOS_VINCULO_MOTORISTA = Object.freeze(['convidado', 'ativo', 'suspenso', 'recusado', 'removido']);

function podeMudarVaga(de, para) {
  return Boolean(TRANSICOES_VAGA[de] && TRANSICOES_VAGA[de].includes(para));
}

function podeMudarCandidatura(de, para) {
  return Boolean(TRANSICOES_CANDIDATURA[de] && TRANSICOES_CANDIDATURA[de].includes(para));
}

const ID_SEGURO = /^[A-Za-z0-9_-]{1,128}$/;

/** Id fixo da candidatura: uma por pessoa por vaga. */
function idCandidatura(vagaId, uid) {
  if (!ID_SEGURO.test(String(vagaId || '')) || !ID_SEGURO.test(String(uid || ''))) {
    throw new Error('Identificador inválido.');
  }
  return `${vagaId}_${uid}`;
}

module.exports = {
  TIPOS_VAGA,
  ESTADOS_VAGA,
  TRANSICOES_VAGA,
  ESTADOS_CANDIDATURA,
  TRANSICOES_CANDIDATURA,
  CANDIDATURA_COM_ENDERECO,
  ESTADOS_VEICULO,
  ESTADOS_VINCULO_MOTORISTA,
  podeMudarVaga,
  podeMudarCandidatura,
  idCandidatura,
};
