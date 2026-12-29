// =========================================================
// NOME DO ARQUIVO: functions/lib/fiscal.js
// CONT-4: documento fiscal da contratação por período (ajudante e motorista
// sem veículo). Regras puras, sem Firebase.
//
// O FRETOGO não emite nota em nome de ninguém, não calcula tributo nem
// retenção e não libera pagamento. O profissional envia o PDF do documento
// que ele mesmo emitiu; a empresa (ou a Torre) confere à mão e marca como
// "conferido" ou "recusado" com motivo. Qual documento cada tipo de prestador
// deve emitir (NFS-e, RPA ou outro) e as retenções dependem de validação
// contábil e jurídica (docs/fiscal.md).
//
// Fretes (transportador) não passam por aqui: o frete tem documentação de
// transporte própria e outro fluxo financeiro.
// Cópia de situacaoFiscal, TIPOS_DOCUMENTO e limites em src/lib/fiscal.ts
// (tests/unit/fiscal.test.ts compara).
// =========================================================

class ErroFiscal extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroFiscal';
    this.campo = campo || null;
  }
}

/** Tipos aceitos por modalidade (tipo da vaga). Sem exigir MEI nem CNPJ de ninguém. */
const TIPOS_DOCUMENTO = Object.freeze({
  nfse: 'Nota fiscal de serviço (NFS-e)',
  rpa: 'Recibo de pagamento a autônomo (RPA)',
  outro: 'Outro documento fiscal',
});
const TIPOS_POR_MODALIDADE = Object.freeze({
  ajudante: Object.freeze(['nfse', 'rpa', 'outro']),
  motorista: Object.freeze(['nfse', 'rpa', 'outro']),
});

const ESTADOS_DOCUMENTO = Object.freeze(['em_conferencia', 'conferido', 'recusado']);
const DECISOES = Object.freeze(['conferir', 'recusar']);
const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;
const MOTIVO_MIN = 5;
const MOTIVO_MAX = 500;
const NUMERO_MAX = 40;

/** Frase mostrada nas telas: o que a conferência é e o que ela não é. */
const AVISO_CONFERENCIA = 'A conferência só registra que a empresa viu o documento. O FRETOGO não emite notas, não calcula tributos e não libera pagamento por aqui.';

/**
 * Situação fiscal de uma candidatura:
 * - 'nao_se_aplica': contrato ainda não concluído (ou não é contrato);
 * - 'aguardando_envio': concluído e sem documento;
 * - 'em_conferencia' | 'conferido' | 'recusado': conforme o último envio.
 */
function situacaoFiscal(candidatura) {
  if (!candidatura || candidatura.status !== 'concluida') return 'nao_se_aplica';
  const doc = candidatura.documentoFiscal;
  if (!doc || !ESTADOS_DOCUMENTO.includes(doc.status)) return 'aguardando_envio';
  return doc.status;
}

function base64ParaPdf(arquivo) {
  if (typeof arquivo !== 'string' || !arquivo) throw new ErroFiscal('Escolha o arquivo PDF do documento.', 'arquivo');
  const limpo = arquivo.replace(/^data:application\/pdf;base64,/, '');
  if (!/^[A-Za-z0-9+/=\s]+$/.test(limpo)) throw new ErroFiscal('Arquivo inválido.', 'arquivo');
  const bytes = Buffer.from(limpo, 'base64');
  if (bytes.length === 0) throw new ErroFiscal('Arquivo vazio.', 'arquivo');
  if (bytes.length > TAMANHO_MAXIMO_BYTES) throw new ErroFiscal('O PDF passa de 5 MB. Envie um arquivo menor.', 'arquivo');
  if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ErroFiscal('O arquivo precisa ser um PDF.', 'arquivo');
  return bytes;
}

/** Confere os dados de um envio. `modalidade` é o tipo da vaga. */
function validarEnvio(dados, modalidade) {
  const aceitos = TIPOS_POR_MODALIDADE[modalidade];
  if (!aceitos) throw new ErroFiscal('Esta contratação não usa documento fiscal por aqui.', 'modalidade');
  const d = dados || {};
  const conhecidos = ['vagaId', 'tipo', 'numero', 'arquivo'];
  const extra = Object.keys(d).find(k => !conhecidos.includes(k));
  if (extra) throw new ErroFiscal(`Campo não reconhecido: ${extra}.`, extra);
  if (!aceitos.includes(d.tipo)) throw new ErroFiscal('Escolha o tipo do documento.', 'tipo');
  let numero = null;
  if (d.numero !== undefined && d.numero !== null && String(d.numero).trim() !== '') {
    numero = String(d.numero).trim();
    if (numero.length > NUMERO_MAX || !/^[0-9A-Za-z./\- ]+$/.test(numero)) throw new ErroFiscal('Número do documento inválido.', 'numero');
  }
  return { tipo: d.tipo, numero, bytes: base64ParaPdf(d.arquivo) };
}

/** Por que o profissional não pode enviar agora (ou null). */
function motivoEnvioRecusado(candidatura, uid) {
  if (!candidatura) return 'Contratação não encontrada.';
  if (candidatura.profissionalUid !== uid) return 'Só o profissional contratado envia o documento fiscal.';
  const situacao = situacaoFiscal(candidatura);
  if (situacao === 'nao_se_aplica') return 'O documento fiscal é enviado depois que a empresa conclui o contrato.';
  if (situacao === 'em_conferencia') return 'Aguarde a conferência do documento já enviado.';
  if (situacao === 'conferido') return 'O documento deste contrato já foi conferido.';
  return null;
}

/** Confere a decisão da empresa ou da Torre. */
function validarDecisao(dados) {
  const d = dados || {};
  if (!DECISOES.includes(d.decisao)) throw new ErroFiscal('Decisão inválida.', 'decisao');
  if (d.decisao === 'conferir') return { decisao: 'conferir', motivo: null };
  const motivo = typeof d.motivo === 'string' ? d.motivo.trim() : '';
  if (motivo.length < MOTIVO_MIN || motivo.length > MOTIVO_MAX) {
    throw new ErroFiscal(`Explique o motivo da recusa (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres).`, 'motivo');
  }
  return { decisao: 'recusar', motivo };
}

/** Por que não dá para decidir agora (ou null). `versao` é a que a tela mostrava. */
function motivoDecisaoRecusada(candidatura, versao) {
  if (situacaoFiscal(candidatura) !== 'em_conferencia') return 'Não há documento aguardando conferência.';
  if (Number.isInteger(versao) && candidatura.documentoFiscal.versao !== versao) {
    return 'O profissional enviou outro documento. Abra a versão mais recente antes de decidir.';
  }
  return null;
}

/** Nome do arquivo no Storage (sem link público; o hash evita sobrescrever). */
function caminhoDoDocumento(vagaId, uid, versao, hash) {
  return `contratos/${vagaId}/${uid}/fiscal-v${versao}-${hash.slice(0, 12)}.pdf`;
}
const PADRAO_ARQUIVO_FISCAL = /\/fiscal-v\d+-[0-9a-f]{12}\.pdf$/;

module.exports = {
  ErroFiscal,
  TIPOS_DOCUMENTO,
  TIPOS_POR_MODALIDADE,
  ESTADOS_DOCUMENTO,
  DECISOES,
  TAMANHO_MAXIMO_BYTES,
  MOTIVO_MIN,
  MOTIVO_MAX,
  NUMERO_MAX,
  AVISO_CONFERENCIA,
  situacaoFiscal,
  validarEnvio,
  motivoEnvioRecusado,
  validarDecisao,
  motivoDecisaoRecusada,
  caminhoDoDocumento,
  PADRAO_ARQUIVO_FISCAL,
};
