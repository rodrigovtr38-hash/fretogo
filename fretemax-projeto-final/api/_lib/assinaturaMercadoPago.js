// =========================================================
// NOME DO ARQUIVO: api/_lib/assinaturaMercadoPago.js
// Etapa 0.5 (A4): conferência do cabeçalho x-signature das notificações do
// Mercado Pago, no formato descrito na documentação de Webhooks:
//   x-signature: ts=<timestamp>,v1=<hmac>
//   manifesto:   id:<data.id da URL>;request-id:<x-request-id>;ts:<ts>;
//   v1 = HMAC-SHA256(manifesto, segredo do painel), em hexadecimal.
// Partes ausentes (sem data.id ou sem x-request-id) ficam fora do manifesto, e
// um data.id alfanumérico entra em minúsculas, como a documentação orienta.
//
// O segredo é a "assinatura secreta" do painel de Webhooks do Mercado Pago,
// na variável MERCADO_PAGO_WEBHOOK_SECRET da Vercel. Sem a variável, nada é
// bloqueado (o webhook continua confiando só na consulta ao Mercado Pago).
// Pasta _lib: a Vercel não publica estes arquivos como rotas.
// =========================================================

import crypto from 'crypto';

export function lerCabecalhoAssinatura(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return null;
  const partes = {};
  for (const trecho of valor.split(',')) {
    const [chave, ...resto] = trecho.split('=');
    if (!chave || resto.length === 0) continue;
    partes[chave.trim()] = resto.join('=').trim();
  }
  if (!partes.ts || !partes.v1) return null;
  return { ts: partes.ts, v1: partes.v1 };
}

export function montarManifesto({ dataId, requestId, ts }) {
  let manifesto = '';
  if (dataId) manifesto += `id:${/^[A-Za-z0-9]+$/.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (requestId) manifesto += `request-id:${requestId};`;
  manifesto += `ts:${ts};`;
  return manifesto;
}

/**
 * Resultado: { situacao: 'sem_segredo' | 'ausente' | 'invalida' | 'valida' }.
 * - sem_segredo: a variável não está configurada; quem chama decide (hoje: segue).
 * - ausente: segredo configurado, mas a notificação não trouxe x-signature.
 * - invalida: assinatura presente e errada (ou malformada).
 */
export function conferirAssinatura({ segredo, xSignature, xRequestId, dataId }) {
  if (!segredo) return { situacao: 'sem_segredo' };
  if (!xSignature) return { situacao: 'ausente' };
  const cabecalho = lerCabecalhoAssinatura(xSignature);
  if (!cabecalho || !/^[a-f0-9]{64}$/i.test(cabecalho.v1)) return { situacao: 'invalida' };
  const esperado = crypto
    .createHmac('sha256', segredo)
    .update(montarManifesto({ dataId, requestId: xRequestId, ts: cabecalho.ts }))
    .digest('hex');
  const recebido = Buffer.from(cabecalho.v1.toLowerCase(), 'hex');
  const calculado = Buffer.from(esperado, 'hex');
  const confere = recebido.length === calculado.length && crypto.timingSafeEqual(recebido, calculado);
  return { situacao: confere ? 'valida' : 'invalida' };
}
