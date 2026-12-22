// =========================================================
// NOME DO ARQUIVO: functions/lib/fretes-organizacao.js
// Etapa 1.5: regras puras da ligação do frete com a organização (sem Firebase).
// Usadas por criarFreteB2B e atualizarFreteB2B (functions/index.js) e cobertas
// por tests/unit/fretes-organizacao.test.ts.
//
// O navegador só diz QUAL empresa quer usar. Quem decide se pode, e com que
// dados, é o servidor: vínculo ativo, papel com operacoes.publicar, módulo
// Fretes habilitado. Nome, documento e telefone vêm do cadastro da empresa.
// =========================================================

const regras = require('./cadastro-regras');
const { capacidadesDaOrganizacao } = require('./capacidades');

/** Motivos de recusa: código do HttpsError e mensagem em português simples. */
const RECUSAS = Object.freeze({
  sem_vinculo: { codigo: 'permission-denied', mensagem: 'Você não tem acesso a esta empresa.' },
  vinculo_inativo: { codigo: 'permission-denied', mensagem: 'Seu acesso a esta empresa está suspenso.' },
  papel_sem_permissao: { codigo: 'permission-denied', mensagem: 'Seu papel nesta empresa não permite publicar fretes.' },
  sem_modulo_fretes: { codigo: 'failed-precondition', mensagem: 'Esta empresa não está habilitada para contratar fretes. Ative em Configurações.' },
  organizacao_suspensa: { codigo: 'failed-precondition', mensagem: 'Esta empresa está suspensa. Fale com o suporte.' },
});

const texto = valor => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);

/**
 * Pode `membro` publicar frete pela organização `org`?
 * Devolve null quando pode, ou a chave do motivo (ver RECUSAS).
 * "Não existe" e "não é membro" têm a mesma resposta, para não revelar empresas alheias.
 */
function motivoParaNaoPublicar(org, membro) {
  if (!org || !membro) return 'sem_vinculo';
  if (membro.status !== 'ativo') return 'vinculo_inativo';
  if (!regras.temPermissao(membro.papel, 'operacoes.publicar')) return 'papel_sem_permissao';
  // Fase E2: a empresa precisa contratar fretes (empresas antigas: modulos.fretes).
  if (capacidadesDaOrganizacao(org).contrataFrete !== true) return 'sem_modulo_fretes';
  if (org.verificacao?.status === 'suspensa') return 'organizacao_suspensa';
  return null;
}

/**
 * Campos do frete que passam a vir do cadastro oficial da empresa.
 * empresaNome, empresaDocumento, clienteNome, clienteDocumento e clienteZap
 * continuam no frete como fotografia do momento da publicação (compatibilidade
 * com o app, o painel da Torre e os fretes antigos).
 */
function dadosOficiaisDoFrete(organizacaoId, org, uid) {
  const nome = texto(org.nomeFantasia) || texto(org.razaoSocial) || 'Empresa';
  const documento = regras.somenteDigitos(org.documento || '');
  const telefone = regras.somenteDigitos(org.telefone || '');
  return {
    organizacaoId,
    publicadoPor: uid,
    tipoConta: 'b2b',
    empresaNome: nome,
    empresaDocumento: documento,
    clienteNome: nome,
    clienteDocumento: documento,
    ...(telefone ? { clienteZap: telefone } : {}),
    organizacaoFotografia: {
      razaoSocial: texto(org.razaoSocial),
      nomeFantasia: texto(org.nomeFantasia),
      tipoDocumento: texto(org.tipoDocumento),
      documento,
      telefone: telefone || null,
    },
  };
}

module.exports = {
  RECUSAS,
  motivoParaNaoPublicar,
  dadosOficiaisDoFrete,
};
