'use strict';
// UX-4c: dados pessoais comuns a todas as atividades da conta (não a uma
// atividade): foto de perfil e contato de emergência. Regras puras.
//
// - Foto: opcional. A empresa vê a foto só de quem se candidatou a uma vaga
//   dela (como na PX, para reconhecer a pessoa); a Torre vê; ninguém mais.
// - Contato de emergência: opcional, de uma terceira pessoa. Só a própria
//   pessoa e a Torre leem (a leitura da Torre exige motivo e é auditada). A
//   pessoa declara que o contato sabe e concorda. A empresa NÃO vê: liberar
//   para a empresa durante um contrato é decisão de produto e jurídica.

const { validarTelefone, ErroValidacao } = require('./cadastro-regras');

const VERSAO_CONSENTIMENTO_EMERGENCIA = 'emergencia-2026-12';
const TEXTO_CONSENTIMENTO_EMERGENCIA =
  'Autorizo o FRETOGO a guardar este contato e a usá-lo só em caso de emergência comigo durante um trabalho. '
  + 'A pessoa indicada sabe disso e concorda.';
const RELACOES_EMERGENCIA = Object.freeze(['familiar', 'conjuge', 'amigo', 'outro']);
const PREFIXO_FOTO = (uid) => `perfis/${uid}/`;

const falhar = (mensagem, campo) => { throw new ErroValidacao(mensagem, campo); };

function validarContatoEmergencia(entrada) {
  if (!entrada || typeof entrada !== 'object') falhar('Dados do contato ausentes.', 'contato');
  for (const chave of Object.keys(entrada)) {
    if (!['nome', 'telefone', 'relacao', 'consentimento'].includes(chave)) falhar(`Campo não permitido: ${chave}.`, chave);
  }
  const nome = typeof entrada.nome === 'string' ? entrada.nome.trim().replace(/\s+/g, ' ') : '';
  if (nome.length < 2 || nome.length > 80) falhar('Informe o nome do contato (2 a 80 letras).', 'nome');
  const telefone = validarTelefone(entrada.telefone, 'telefone');
  if (!RELACOES_EMERGENCIA.includes(entrada.relacao)) falhar('Diga quem é a pessoa (familiar, cônjuge, amigo ou outro).', 'relacao');
  if (entrada.consentimento !== true) falhar('Confirme que o contato sabe e concorda.', 'consentimento');
  return { nome, telefone, relacao: entrada.relacao };
}

/** Motivo da Torre para ler o contato (vai para a auditoria). */
function validarMotivoLeitura(motivo) {
  const m = typeof motivo === 'string' ? motivo.trim() : '';
  if (m.length < 10 || m.length > 300) falhar('Escreva o motivo da consulta (10 a 300 letras).', 'motivo');
  return m;
}

module.exports = {
  VERSAO_CONSENTIMENTO_EMERGENCIA, TEXTO_CONSENTIMENTO_EMERGENCIA, RELACOES_EMERGENCIA, PREFIXO_FOTO,
  validarContatoEmergencia, validarMotivoLeitura,
};
