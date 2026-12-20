// =========================================================
// NOME DO ARQUIVO: functions/lib/dispositivos.js
// Etapa 1.5: regras puras dos aparelhos que recebem notificações (sem Firebase).
// Usadas por functions/modulos/dispositivos.js e pelo envio de push
// (sendPushInternal, em functions/index.js). Testes: tests/unit/dispositivos.test.ts.
//
// Um aparelho = um token do Firebase Cloud Messaging. O documento fica em
// dispositivos/{sha256(token)}: o mesmo aparelho nunca aparece duas vezes, e
// quando outra conta entra nele o token passa para ela (não fica com as duas).
// =========================================================

const crypto = require('crypto');

const PERFIS_DISPOSITIVO = Object.freeze(['cliente', 'motorista']);
const LIMITE_DISPOSITIVOS_POR_USUARIO = 10;
const TAMANHO_MAXIMO_TOKEN = 4096;

// Erros do FCM que indicam token que não serve mais (aparelho desinstalou,
// trocou de token ou o token nunca foi válido). Outros erros são passageiros.
const ERROS_TOKEN_MORTO = Object.freeze([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

class ErroDispositivo extends Error {}

function validarToken(token) {
  if (typeof token !== 'string') throw new ErroDispositivo('Token do aparelho ausente.');
  const limpo = token.trim();
  if (!limpo || limpo.length > TAMANHO_MAXIMO_TOKEN || /\s/.test(limpo)) {
    throw new ErroDispositivo('Token do aparelho inválido.');
  }
  return limpo;
}

function validarPerfil(perfil) {
  if (!PERFIS_DISPOSITIVO.includes(perfil)) throw new ErroDispositivo('Perfil do aparelho inválido.');
  return perfil;
}

/** Identificador do documento: hash do token (o token não vira nome de documento). */
function idDoDispositivo(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Plataforma informada pelo app, reduzida a poucos valores conhecidos. */
function plataformaSegura(valor) {
  return ['android', 'ios', 'desktop', 'outro'].includes(valor) ? valor : 'outro';
}

/**
 * Perfis do aparelho depois de registrar `perfil`. Se o aparelho era de outra
 * conta, começa do zero (os perfis antigos eram da outra pessoa).
 */
function perfisAposRegistro(existente, uid, perfil) {
  const anteriores = existente && existente.uid === uid && Array.isArray(existente.perfis)
    ? existente.perfis.filter(p => PERFIS_DISPOSITIVO.includes(p))
    : [];
  return anteriores.includes(perfil) ? anteriores : [...anteriores, perfil];
}

/**
 * Quais aparelhos da conta sobram quando ela passa do limite: os mais antigos saem.
 * Recebe [{id, atualizadoEmMs}] e devolve os ids a apagar.
 */
function excedentes(dispositivos, limite = LIMITE_DISPOSITIVOS_POR_USUARIO) {
  if (dispositivos.length <= limite) return [];
  return [...dispositivos]
    .sort((a, b) => (b.atualizadoEmMs || 0) - (a.atualizadoEmMs || 0))
    .slice(limite)
    .map(d => d.id);
}

/**
 * Tokens para o envio de um push: os aparelhos novos do perfil pedido e, na
 * transição, o token antigo (clientes/{uid}.fcmToken ou
 * motoristas_cadastros/{uid}.fcmToken). Sem repetição.
 * Devolve [{token, dispositivoId|null}] (null = token antigo).
 */
function tokensParaEnvio(dispositivos, perfil, tokenLegado) {
  const vistos = new Set();
  const lista = [];
  for (const d of dispositivos) {
    if (!d || typeof d.token !== 'string' || !d.token) continue;
    if (!Array.isArray(d.perfis) || !d.perfis.includes(perfil)) continue;
    if (vistos.has(d.token)) continue;
    vistos.add(d.token);
    lista.push({ token: d.token, dispositivoId: d.id || null });
  }
  if (typeof tokenLegado === 'string' && tokenLegado && !vistos.has(tokenLegado)) {
    lista.push({ token: tokenLegado, dispositivoId: null });
  }
  return lista;
}

function tokenMorto(codigoErro) {
  return ERROS_TOKEN_MORTO.includes(codigoErro);
}

module.exports = {
  PERFIS_DISPOSITIVO,
  LIMITE_DISPOSITIVOS_POR_USUARIO,
  ErroDispositivo,
  validarToken,
  validarPerfil,
  idDoDispositivo,
  plataformaSegura,
  perfisAposRegistro,
  excedentes,
  tokensParaEnvio,
  tokenMorto,
};
