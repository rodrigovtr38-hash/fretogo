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
