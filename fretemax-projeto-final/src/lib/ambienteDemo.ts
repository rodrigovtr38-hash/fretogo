// =========================================================
// Ambiente local de demonstração (npm run demo).
// Liga os emuladores do Firebase e as contas fictícias SOMENTE quando
// VITE_USE_EMULATORS=true E o app está aberto em localhost. Na Vercel
// (preview ou produção) a variável não existe e nada disto é ativado.
// Sem Firebase aqui: este módulo é lido por src/firebase.ts.
// =========================================================

export const SENHA_DEMO = 'fretogo-demo';

export interface ContaDemo {
  email: string;
  rotulo: string;
  descricao: string;
}

/** Contas criadas por scripts/demo-semente.mjs (todas fictícias, domínio exemplo.test). */
export const CONTAS_DEMO: readonly ContaDemo[] = Object.freeze([
  { email: 'empresa-demo@exemplo.test', rotulo: 'Empresa', descricao: 'Dona da Distribuidora Exemplo: fretes, motoristas, ajudantes e frota' },
  { email: 'transportador-demo@exemplo.test', rotulo: 'Transportador com veículo', descricao: 'Truck aprovado no cadastro de motoristas' },
  { email: 'motorista-demo@exemplo.test', rotulo: 'Motorista sem veículo', descricao: 'CNH E aprovada pela Torre' },
  { email: 'ajudante-demo@exemplo.test', rotulo: 'Ajudante', descricao: 'Perfil aprovado, mora em São Paulo' },
  { email: 'torre-demo@exemplo.test', rotulo: 'Torre de Controle', descricao: 'Conta administrativa (claim admin)' },
]);

const HOSTS_LOCAIS = ['localhost', '127.0.0.1'];

export function modoDemoAtivo(env: { VITE_USE_EMULATORS?: string } = import.meta.env as { VITE_USE_EMULATORS?: string }, hostname?: string): boolean {
  const host = hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  return env.VITE_USE_EMULATORS === 'true' && HOSTS_LOCAIS.includes(host);
}

export const PORTAS_EMULADORES = Object.freeze({ auth: 9099, firestore: 8080, functions: 5001, storage: 9199 });

/**
 * E4 (homologação): no modo demo não há chave do Google Maps. Para publicar
 * vaga e salvar o perfil de prestador (que pedem a localização da cidade),
 * usa-se esta tabela fixa de cidades. Fora do modo demo nunca é consultada.
 */
const CIDADES_DEMO: Record<string, { lat: number; lng: number }> = Object.freeze({
  'sao paulo/SP': { lat: -23.5505, lng: -46.6333 },
  'guarulhos/SP': { lat: -23.4538, lng: -46.5333 },
  'campinas/SP': { lat: -22.9071, lng: -47.0632 },
  'osasco/SP': { lat: -23.5329, lng: -46.7917 },
  'curitiba/PR': { lat: -25.4284, lng: -49.2733 },
  'rio de janeiro/RJ': { lat: -22.9068, lng: -43.1729 },
  'belo horizonte/MG': { lat: -19.9167, lng: -43.9345 },
});

export function cidadeDemo(cidade: string, uf: string): { lat: number; lng: number } | null {
  const chave = `${cidade.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()}/${uf.toUpperCase()}`;
  return CIDADES_DEMO[chave] || null;
}
