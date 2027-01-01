// =========================================================
// NOME DO ARQUIVO: src/pwa/instalacao.ts
// UX-4c (auditoria do PWA): instalação opcional do app, igual para todos os
// perfis. Nunca bloqueia cadastro, login nem o uso pelo navegador.
// - Android/Chrome e computador: o navegador dispara `beforeinstallprompt`
//   uma vez, cedo; o main.tsx guarda o evento para a tela "Minha conta"
//   oferecer o botão "Instalar o app" quando a pessoa quiser.
// - iPhone/iPad (Safari): não existe botão; a tela explica Compartilhar →
//   "Adicionar à Tela de Início". No iPhone, os avisos (push) só chegam com
//   o app instalado (iOS 16.4 ou mais novo).
// As telas antigas (/motorista e /cliente) continuam com o botão próprio.
// =========================================================

export type ComoInstalar = 'instalado' | 'botao' | 'iphone' | 'menu_navegador';

interface PedidoDeInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Regra pura: o que a tela mostra para instalar. */
export function comoInstalar({ userAgent, instalado, temPedido }: { userAgent: string; instalado: boolean; temPedido: boolean }): ComoInstalar {
  if (instalado) return 'instalado';
  if (temPedido) return 'botao';
  const ua = userAgent || '';
  const ehIos = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && /mobile/i.test(ua));
  if (ehIos) return 'iphone';
  return 'menu_navegador';
}

let pedido: PedidoDeInstalacao | null = null;
const ouvintes = new Set<() => void>();
let capturando = false;

/** Chamado uma vez no main.tsx: guarda o pedido do navegador para usar depois. */
export function capturarPedidoDeInstalacao(): void {
  if (capturando || typeof window === 'undefined') return;
  capturando = true;
  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    pedido = evento as PedidoDeInstalacao;
    ouvintes.forEach(o => o());
  });
  window.addEventListener('appinstalled', () => {
    pedido = null;
    ouvintes.forEach(o => o());
  });
}

export const temPedidoDeInstalacao = (): boolean => pedido !== null;

export function ouvirPedidoDeInstalacao(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

export function estaInstalado(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return standalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export async function pedirInstalacao(): Promise<'aceito' | 'recusado' | 'indisponivel'> {
  if (!pedido) return 'indisponivel';
  const atual = pedido;
  pedido = null;
  await atual.prompt();
  const { outcome } = await atual.userChoice;
  ouvintes.forEach(o => o());
  return outcome === 'accepted' ? 'aceito' : 'recusado';
}
