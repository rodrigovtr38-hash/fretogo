// =========================================================
// NOME DO ARQUIVO: src/services/notificationService.ts
// CTO-Log: FASE 3/4 - Integração e Liquidação.
// Status: Push Notification estendido para alertas de escassez B2B (Auto-Bid).
// Correção Bloco 4/6: Automação PIX + Despertador da IA (Foto e PIN).
// =========================================================

import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import { doc, updateDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db, app } from '../firebase';
import { SONS } from '../lib/sons';
import { obterRegistroServiceWorker } from '../pwa/registro';

let messaging: any = null;
try {
  messaging = getMessaging(app);
} catch (e) {
  console.warn('[CTO-Log] Firebase Messaging não suportado neste navegador/dispositivo.');
}

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY || '';

// Etapa 1.5: o token do aparelho é guardado pelo servidor (registrarDispositivo,
// coleção dispositivos, fechada para o app). Antes o cliente gravava em
// clientes/{uid}, que não tem regra no Firestore, e a gravação falhava.
function plataformaDoAparelho(): 'android' | 'ios' | 'desktop' | 'outro' {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/windows|macintosh|linux/i.test(ua)) return 'desktop';
  return 'outro';
}

const chamar = (nome: string, dados: Record<string, unknown>) => httpsCallable(getFunctions(app), nome)(dados);

async function tokenAtualSemPedirPermissao(): Promise<string | null> {
  if (!messaging || !VAPID_KEY) return null;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return null;
  const serviceWorkerRegistration = await obterRegistroServiceWorker();
  if (!serviceWorkerRegistration) return null;
  return (await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration })) || null;
}

export class NotificationService {
  
  static tocarAlertaSonoro(tipo: 'nova_carga' | 'sucesso' | 'alerta' = 'nova_carga') {
    try {
      // PWA-1: sons servidos pelo próprio app (src/lib/sons.ts).
      const audioUrl = tipo === 'sucesso' ? SONS.sucesso : tipo === 'alerta' ? SONS.alerta : SONS.nova_carga;
      const beep = new Audio(audioUrl);
      beep.play().catch(() => console.warn('[CTO-Log] Bloqueio de autoplay do navegador ativo.'));
    } catch (error) {
      console.error('[CTO-Log] Falha ao acionar alerta sonoro:', error);
    }
  }

  static enviarNotificacaoApp(userId: string, titulo: string, mensagem: string) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(titulo, {
        body: mensagem,
        icon: '/icon-192.png'
      });
    }
    console.log(`[PUSH SIMULADO -> ${userId}] ${titulo}: ${mensagem}`);
  }

  static async solicitarPermissao(userId: string, tipo: 'motorista' | 'cliente'): Promise<string | null> {
    if (!messaging) return null;

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return null;

      if (!VAPID_KEY) return null;

      // PWA-1: usa o service worker único do app (não existe firebase-messaging-sw.js).
      const serviceWorkerRegistration = await obterRegistroServiceWorker();
      if (!serviceWorkerRegistration) return null;
      const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration });
      if (!token) return null;

      // Etapa 1.5: registro do aparelho pelo servidor (cliente e motorista).
      const registro = chamar('registrarDispositivo', { token, perfil: tipo, plataforma: plataformaDoAparelho() })
        .catch(erro => console.warn('[Notificações] Não foi possível registrar o aparelho:', erro?.code || erro));

      // Motorista: o token também continua em motoristas_cadastros/{uid}
      // (gravação permitida pelas regras), como antes. O cliente não grava
      // mais em clientes/{uid}: essa gravação era negada pelas regras.
      if (tipo === 'motorista') {
        await updateDoc(doc(db, 'motoristas_cadastros', userId), {
          fcmToken: token,
          notificacoesAtivas: true,
          atualizadoEm: new Date()
        }).catch(() => undefined);
      }
      await registro;
      return token;
    } catch (error) {
      return null;
    }
  }

  /**
   * Etapa 1.5: ao sair da conta, este aparelho deixa de receber as
   * notificações dela. Nunca pede permissão e nunca impede a saída: desiste
   * depois de alguns segundos ou se algo falhar.
   */
  static async desvincularAparelho(): Promise<void> {
    const tentativa = (async () => {
      const token = await tokenAtualSemPedirPermissao();
      if (token) await chamar('removerDispositivo', { token });
    })().catch(() => undefined);
    await Promise.race([tentativa, new Promise(resolve => setTimeout(resolve, 3000))]);
  }

  static escutarNotificacoes(callback: (payload: any) => void) {
    if (!messaging) return;
    onMessage(messaging, (payload) => {
      callback(payload);
      this.tocarAlertaSonoro('alerta');
      if (payload.notification) {
        new Notification(payload.notification.title || 'Central FretoGo', {
          body: payload.notification.body,
          icon: '/icon-192.png'
        });
      }
    });
  }

  static enviarWhatsAppAprovacao(telefone: string, nome: string, status: 'aprovado' | 'rejeitado') {
    const telefoneLimpo = telefone.replace(/\D/g, '');
    if (!telefoneLimpo) return;

    const mensagemAprovado = `🚚 *FRETOGO - Cadastro Aprovado!*\n\nParabéns ${nome}! Seu cadastro foi aprovado.\n\n✅ Acesse agora: https://app.fretogo.com.br/motorista\n\n📲 Baixe o app e ligue seu Radar para receber as cargas da sua região.\n\nDúvidas operacionais? Responda aqui.`;
    const mensagemRejeitado = `⚠️ *FRETOGO - Cadastro Pendente*\n\nOlá ${nome}, seu cadastro precisa de ajustes na Torre de Controle:\n\n📸 Envie novamente:\n• Foto da CNH (frente e verso legível)\n• Selfie segurando CNH\n• Documento do veículo\n\n🔗 Acesse: https://app.fretogo.com.br/motorista`;

    const mensagem = status === 'aprovado' ? mensagemAprovado : mensagemRejeitado;
    window.open(`https://wa.me/55${telefoneLimpo}?text=${encodeURIComponent(mensagem)}`, '_blank');
  }

  static notificarClienteFretePostado(telefone: string, nome: string, idFrete: string) {
    const telefoneLimpo = telefone.replace(/\D/g, '');
    if (!telefoneLimpo) return;

    const mensagem = `✅ *FRETOGO INFORMA*\n\nOlá ${nome}, seu frete #${idFrete.slice(0,6).toUpperCase()} já está ativo no nosso Radar Logístico.\n\nA nossa IA está analisando os motoristas parceiros num raio de 15km.\n\nVocê receberá um aviso assim que o veículo estiver a caminho da coleta!`;
    window.open(`https://wa.me/55${telefoneLimpo}?text=${encodeURIComponent(mensagem)}`, '_blank');
  }

  static notificarClienteMotoristaCancelou(telefone: string, nome: string, idFrete: string, motivo: string) {
    const telefoneLimpo = telefone.replace(/\D/g, '');
    if (!telefoneLimpo) return;

    const mensagem = `⚠️ *ALERTA OPERACIONAL FRETOGO*\n\nOlá ${nome}. Tivemos um imprevisto com o veículo alocado para o frete #${idFrete.slice(0,6).toUpperCase()}.\n\n*Motivo reportado:* ${motivo}.\n\n🚨 *AÇÃO AUTOMÁTICA:* Nossa IA já devolveu sua carga para o topo do Radar com prioridade máxima. Outro parceiro assumirá a rota em breve.`;
    window.open(`https://wa.me/55${telefoneLimpo}?text=${encodeURIComponent(mensagem)}`, '_blank');
  }

  // Automação Oficial de Solicitação de PIX
  static solicitarPixMotorista(telefone: string, nome: string, idFrete: string, valor: number | string) {
    const telefoneLimpo = telefone.replace(/\D/g, '');
    if (!telefoneLimpo) return;

    const valorFormatado = Number(valor).toFixed(2).replace('.', ',');
    const mensagem = `Olá *${nome}*, aqui é a central operacional do *FretoGo*.\n\nVimos que você finalizou a corrida #${idFrete.slice(0,8).toUpperCase()}.\n\nPara liquidarmos o valor de *R$ ${valorFormatado}*, por favor, confirme sua Chave PIX nesta conversa.`;
    
    window.open(`https://wa.me/55${telefoneLimpo}?text=${encodeURIComponent(mensagem)}`, '_blank');
  }

  // 🔥 CTO FIX: Despertador da IA (Avisa o cliente que a foto chegou e exige o PIN)
  static notificarClienteFotoRecebida(telefone: string, nome: string, idFrete: string) {
    const telefoneLimpo = telefone.replace(/\D/g, '');
    if (!telefoneLimpo) return;

    const mensagem = `🚨 *FRETOGO INFORMA: FOTO RECEBIDA*\n\nOlá ${nome}, o motorista da operação #${idFrete.slice(0,8).toUpperCase()} chegou ao destino e enviou a foto da mercadoria.\n\n⚠️ Acesse o painel agora e clique no botão verde para enviar a CHAVE PIN no Chat Operacional e liberar o motorista.\n\n🔗 Acesse: https://app.fretogo.com.br/cliente`;
    
    // Disparo em background ou via API dependendo do backend. No contexto atual, como o cliente não está na tela, 
    // a melhor prática em um PWA é simular ou preparar o link se houver backend, ou injetar no Notification nativo.
    // Para efeito de demonstração e consistência, vamos apenas logar e disparar push nativo:
    console.log(`[WhatsApp API Simulada] Disparo para Embarcador ${telefoneLimpo}: ${mensagem}`);
    
    // Push Nativo (se o cliente aceitou notificações do navegador)
    this.enviarNotificacaoApp('system', 'Foto da Entrega Recebida!', 'Acesse o painel para liberar o PIN do motorista.');
  }
}
