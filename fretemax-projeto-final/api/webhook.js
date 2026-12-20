// =========================================================
// NOME DO ARQUIVO: api/webhook.js
// CTO-Log: Correção de Limbo Operacional e Validação Zero-Trust.
// =========================================================

import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import crypto from 'crypto';
import { conferirAssinatura } from './_lib/assinaturaMercadoPago.js';

const REQUEST_TIMEOUT_MS = 10000;
const REJECTED_PAYMENT_STATUSES = new Set(['rejected', 'cancelled', 'refunded', 'charged_back']);
// ETAPA 0.5 (A1): tentativas que não pagaram, mas que não encerram o frete.
// Enquanto o frete aguarda pagamento, o cliente pode tentar de novo no mesmo
// checkout; quem encerra por tempo é o watchdogLimpezaFretesExpirados.
const NEW_ATTEMPT_ALLOWED_STATUSES = new Set(['rejected', 'cancelled']);
const OPERATIONAL_STATUSES = new Set([
  'disponivel', 'agendado', 'buscando_motorista', 'expandindo_busca',
  'ofertando', 'aguardando_aceite', 'reservado_aguardando_pagamento',
  'aceito', 'indo_coleta', 'chegou_coleta', 'coletando', 'em_transporte',
  'parado_operacional', 'chegou_entrega', 'entregando', 'finalizando',
  'validando_comprovante',
]);

let firestore = null;

function getDb() {
  if (firestore) return firestore;

  let app = getApps()[0];
  if (!app) {
    if (process.env.FIRESTORE_EMULATOR_HOST) {
      app = initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-fretogo' });
    } else {
      const rawCredential = process.env.FIREBASE_ADMIN_CREDENTIAL;
      if (!rawCredential) throw new Error('FIREBASE_ADMIN_CREDENTIAL_AUSENTE');
      app = initializeApp({ credential: cert(JSON.parse(rawCredential)) });
    }
  }
  firestore = getFirestore(app);
  return firestore;
}

function getHeader(req, name) {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function getDataId(req) {
  const value = req.query?.['data.id'] ?? req.query?.id ?? req.body?.data?.id ?? req.body?.id;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return /^[A-Za-z0-9_-]{1,128}$/.test(normalized) ? normalized : null;
}

function getNotificationType(req) {
  const value = req.query?.type ?? req.query?.topic ?? req.body?.type ?? req.body?.topic;
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeFreightId(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return /^[A-Za-z0-9_-]{1,128}$/.test(normalized) ? normalized : null;
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function dispararWhatsAppSeguro(telefone, mensagem) {
  const apiUrl = process.env.WHATSAPP_API_URL;
  const token = process.env.WHATSAPP_TOKEN;
  if (!apiUrl || !token || !telefone) return false;

  try {
    const response = await fetchWithTimeout(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ phone: telefone, message: mensagem }),
    }, 4000);
    return response.ok;
  } catch (error) {
    console.error('[WEBHOOK] Falha no WhatsApp:', error.message);
    return false;
  }
}

function buildDriverRelease(transaction, db, freteData, freteId) {
  if (!freteData.motoristaId) return Promise.resolve();

  const refs = [
    db.collection('motoristas_online').doc(freteData.motoristaId),
    db.collection('motoristas_cadastros').doc(freteData.motoristaId),
  ];

  return Promise.all(refs.map(ref => transaction.get(ref))).then(snapshots => {
    snapshots.forEach((snapshot, index) => {
    if (!snapshot.exists) return;

    const driver = snapshot.data();
    const linked = [driver.freteAtualId, driver.activeTripId, driver.currentTripId].includes(freteId);
    if (!linked) return;

      transaction.set(refs[index], {
      state: 'ONLINE',
      freteAtualId: null,
      activeTripId: null,
      currentTripId: null,
      disponivel: true,
      atualizadoEm: FieldValue.serverTimestamp(),
    }, { merge: true });
    });
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).send('Método não permitido');
  }

  try {
    if (!process.env.MERCADO_PAGO_ACCESS_TOKEN) {
      console.error('[WEBHOOK] Token do Mercado Pago ausente no servidor.');
      return res.status(503).send('Configuração de servidor ausente');
    }

    const dataId = getDataId(req);
    if (!dataId) return res.status(400).send('Identificador de notificação ausente');

    // ETAPA 0.5 (A4): assinatura x-signature (api/_lib/assinaturaMercadoPago.js).
    // - Sem MERCADO_PAGO_WEBHOOK_SECRET: segue como antes (aviso no log); a
    //   segurança continua na consulta ao Mercado Pago logo abaixo.
    // - Assinatura presente e errada: recusada (401), nada é processado.
    // - Assinatura ausente com segredo configurado: só é recusada com
    //   MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA=true, porque ainda não foi
    //   confirmado no painel se toda notificação chega assinada.
    const assinatura = conferirAssinatura({
      segredo: process.env.MERCADO_PAGO_WEBHOOK_SECRET,
      xSignature: getHeader(req, 'x-signature'),
      xRequestId: getHeader(req, 'x-request-id'),
      dataId: typeof req.query?.['data.id'] === 'string' ? req.query['data.id'] : null,
    });
    if (assinatura.situacao === 'invalida') {
      console.error('[WEBHOOK] Assinatura x-signature inválida: notificação descartada.');
      return res.status(401).send('Assinatura inválida');
    }
    if (assinatura.situacao === 'ausente') {
      if (process.env.MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA === 'true') {
        console.error('[WEBHOOK] Notificação sem x-signature recusada (assinatura exigida).');
        return res.status(401).send('Assinatura ausente');
      }
      console.warn('[WEBHOOK] Notificação sem x-signature; seguindo pela consulta ao Mercado Pago.');
    }
    if (assinatura.situacao === 'sem_segredo') {
      console.warn('[WEBHOOK] MERCADO_PAGO_WEBHOOK_SECRET ausente: assinatura não conferida.');
    }

    const type = getNotificationType(req);
    const isPayment = type === 'payment' || type.startsWith('payment.');
    if (!isPayment) return res.status(200).send('Evento ignorado');

    // 🔒 Consulta Autoritativa Server-to-Server
    const mpResponse = await fetchWithTimeout(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`,
      { headers: { Authorization: `Bearer ${process.env.MERCADO_PAGO_ACCESS_TOKEN}` } }
    );

    if (!mpResponse.ok) {
      console.error('[WEBHOOK] Falha ao consultar pagamento real:', mpResponse.status);
      return res.status(502).send('Falha ao consultar pagamento');
    }

    const paymentData = await mpResponse.json();
    if (String(paymentData.id) !== String(dataId)) {
      return res.status(400).send('Pagamento divergente');
    }

    const freteId = normalizeFreightId(paymentData.external_reference);
    if (!freteId) return res.status(400).send('Referência do frete inválida');

    if (paymentData.metadata?.frete_id && paymentData.metadata.frete_id !== freteId) {
      return res.status(400).send('Metadata divergente');
    }

    const db = getDb();
    const freteRef = db.collection('fretes').doc(freteId);
    let whatsappPayload = null;

    const resultado = await db.runTransaction(async transaction => {
      const freteSnap = await transaction.get(freteRef);
      // ETAPA 0.5 (A5): frete inexistente não é erro do servidor. Responder 500
      // fazia o Mercado Pago reenviar sem fim; agora o evento é registrado
      // (fora da transação) e a notificação é confirmada com 200.
      if (!freteSnap.exists) return 'frete_inexistente';

      const frete = freteSnap.data();
      if (paymentData.metadata?.cliente_id && paymentData.metadata.cliente_id !== frete.clienteId) {
        throw new Error('CLIENTE_DIVERGENTE');
      }

      const expectedAmount = Number(frete.valorTotal ?? frete.valorBruto ?? frete.valorFreteBruto);
      const paidAmount = Number(paymentData.transaction_amount);
      const amountMatches = Number.isFinite(expectedAmount) && expectedAmount > 0 &&
        Number.isFinite(paidAmount) && Math.abs(expectedAmount - paidAmount) <= 0.01;
      const currencyMatches = !paymentData.currency_id || paymentData.currency_id === 'BRL';

      const isDuplicate = frete.pagamentoId && String(frete.pagamentoId) === String(paymentData.id);
      const commonPaymentUpdate = {
        checkoutLock: false,
        checkoutLockToken: FieldValue.delete(),
        checkoutLockTime: FieldValue.delete(),
        checkoutUrl: FieldValue.delete(),
        checkoutPreferenceId: FieldValue.delete(),
        checkoutExpiraEm: FieldValue.delete(),
        atualizadoEm: FieldValue.serverTimestamp(),
      };

      if (paymentData.status === 'approved') {
        if (isDuplicate && frete.pagamentoStatus === 'aprovado') return;

        if (!amountMatches || !currencyMatches) {
          transaction.update(freteRef, {
            ...commonPaymentUpdate,
            status: 'cancelado',
            dispatchStatus: 'encerrado_divergencia_financeira',
            pagamentoStatus: 'aprovado',
            pagamentoId: String(paymentData.id),
            transactionId: String(paymentData.id),
            statusReembolso: 'pending',
            reembolsado: false,
            motivoCancelamento: 'Pagamento aprovado com valor ou moeda divergente.',
          });
          return;
        }

        if (frete.pagamentoStatus === 'aprovado' && frete.pagamentoId && !isDuplicate) {
          transaction.update(freteRef, {
            ...commonPaymentUpdate,
            statusReembolso: 'manual_review',
          });
          return;
        }

        if (frete.status !== 'aguardando_pagamento') {
          transaction.update(freteRef, {
            ...commonPaymentUpdate,
            status: 'cancelado',
            dispatchStatus: 'encerrado_aprovacao_tardia',
            pagamentoStatus: 'aprovado',
            pagamentoId: String(paymentData.id),
            transactionId: String(paymentData.id),
            pagoEm: FieldValue.serverTimestamp(),
            statusReembolso: 'pending',
            reembolsado: false,
            motivoCancelamento: 'Pagamento aprovado após o encerramento da janela operacional.',
          });
          return;
        }

        const isAgendado = frete.tipoFrete === 'agendado' || frete.agendado === true;
        
        // 🔥 CTO FIX: Sincronização Operacional do Feed. Alterado 'mural_aberto' para 'aberto_no_feed'.
        transaction.update(freteRef, {
          ...commonPaymentUpdate,
          status: isAgendado ? 'agendado' : 'disponivel',
          pagamentoStatus: 'aprovado',
          dispatchStatus: isAgendado ? 'retido_agendamento' : 'aberto_no_feed',
          pagamentoId: String(paymentData.id),
          transactionId: String(paymentData.id),
          pagoEm: FieldValue.serverTimestamp(),
          statusReembolso: FieldValue.delete(),
          reembolsado: false,
        });

        const chatRef = freteRef.collection('chat').doc();
        transaction.set(chatRef, {
          texto: isAgendado
            ? 'Pagamento confirmado. A carga permanece agendada até a janela operacional.'
            : 'Pagamento confirmado. A carga foi liberada para o Radar de Motoristas.',
          nome: 'Torre de Controle',
          tipoUsuario: 'admin',
          createdAt: FieldValue.serverTimestamp(),
        });

        const telefone = frete.clienteZap || frete.telefoneCliente;
        if (telefone) {
          whatsappPayload = {
            telefone,
            mensagem: isAgendado
              ? `FretoGo: pagamento confirmado. Sua carga ${freteId} está agendada.`
              : `FretoGo: pagamento confirmado. Sua carga ${freteId} foi publicada no Radar.`,
          };
        }
        return;
      }

      if (['pending', 'in_process', 'authorized'].includes(paymentData.status)) {
        if (frete.pagamentoStatus !== 'aprovado') {
          transaction.update(freteRef, {
            ...commonPaymentUpdate,
            pagamentoStatus: 'processando',
            pagamentoId: String(paymentData.id),
            transactionId: String(paymentData.id),
          });
        }
        return;
      }

      if (REJECTED_PAYMENT_STATUSES.has(paymentData.status)) {
        if (frete.pagamentoId && !isDuplicate && frete.pagamentoStatus === 'aprovado') return;

        // ETAPA 0.5 (A1): recusa ou cancelamento de uma tentativa enquanto o
        // frete aguarda pagamento não encerra o frete nem descarta o checkout:
        // o cliente pode tentar de novo (outro cartão, outro meio). O frete só
        // encerra por aprovação, pela expiração (watchdog) ou por cancelamento.
        if (frete.status === 'aguardando_pagamento' && NEW_ATTEMPT_ALLOWED_STATUSES.has(paymentData.status)) {
          const outroPagamentoEmAnalise = frete.pagamentoId && !isDuplicate && frete.pagamentoStatus === 'processando';
          if (outroPagamentoEmAnalise) {
            // Outra tentativa (ex.: boleto) segue em análise: só registra esta recusa.
            transaction.update(freteRef, {
              ultimoPagamentoRecusadoId: String(paymentData.id),
              ultimoPagamentoRecusadoStatus: paymentData.status,
              atualizadoEm: FieldValue.serverTimestamp(),
            });
            return;
          }
          transaction.update(freteRef, {
            checkoutLock: false,
            checkoutLockToken: FieldValue.delete(),
            checkoutLockTime: FieldValue.delete(),
            pagamentoStatus: 'recusado',
            pagamentoId: FieldValue.delete(),
            transactionId: FieldValue.delete(),
            ultimoPagamentoRecusadoId: String(paymentData.id),
            ultimoPagamentoRecusadoStatus: paymentData.status,
            tentativasRecusadas: FieldValue.increment(1),
            atualizadoEm: FieldValue.serverTimestamp(),
          });
          return;
        }

        const shouldAbortOperation = OPERATIONAL_STATUSES.has(frete.status);
        const wasAwaitingPayment = frete.status === 'aguardando_pagamento';
        const normalizedPaymentStatus = paymentData.status === 'refunded'
          ? 'reembolsado'
          : paymentData.status;
        if (shouldAbortOperation) {
          await buildDriverRelease(transaction, db, frete, freteId);
        }

        transaction.update(freteRef, {
          ...commonPaymentUpdate,
          status: shouldAbortOperation ? 'cancelado' : wasAwaitingPayment ? 'expirado' : frete.status,
          dispatchStatus: shouldAbortOperation || wasAwaitingPayment ? 'encerrado_pagamento' : frete.dispatchStatus,
          pagamentoStatus: normalizedPaymentStatus,
          pagamentoId: String(paymentData.id),
          transactionId: String(paymentData.id),
          reembolsado: ['refunded', 'charged_back'].includes(paymentData.status),
          statusReembolso: ['refunded', 'charged_back'].includes(paymentData.status) ? 'approved' : FieldValue.delete(),
          motivoCancelamento: shouldAbortOperation
            ? 'Operação interrompida por perda da cobertura financeira.'
            : 'Pagamento não aprovado.',
        });
      }
      return 'processado';
    });

    if (resultado === 'frete_inexistente') {
      // Registro para a Torre (coleção fechada ao app pelas regras).
      await db.collection('auditoria_pagamentos').add({
        tipo: 'webhook_frete_inexistente',
        freteId,
        pagamentoId: String(paymentData.id),
        statusPagamento: typeof paymentData.status === 'string' ? paymentData.status : null,
        valor: Number.isFinite(Number(paymentData.transaction_amount)) ? Number(paymentData.transaction_amount) : null,
        criadoEm: FieldValue.serverTimestamp(),
      }).catch(erro => console.error('[WEBHOOK] Falha ao registrar frete inexistente:', erro.message));
      console.warn('[WEBHOOK] Notificação de frete inexistente registrada:', freteId);
      return res.status(200).send('Frete inexistente registrado');
    }

    if (whatsappPayload) {
      await dispararWhatsAppSeguro(whatsappPayload.telefone, whatsappPayload.mensagem);
    }

    return res.status(200).send('OK');
  } catch (error) {
    console.error('[WEBHOOK] Falha no processamento:', error.message);
    return res.status(500).send('Erro interno no servidor de pagamentos');
  }
}
