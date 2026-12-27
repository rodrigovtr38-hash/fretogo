// =========================================================
// npm run demo: sobe os emuladores (Auth, Firestore, Functions, Storage),
// cria os dados fictícios e abre o app em http://127.0.0.1:5173 ligado a eles.
// Nada aqui acessa o Firebase real: o projeto é demo-fretogo.
// =========================================================

import { spawn } from 'child_process';

const env = {
  ...process.env,
  APP_SECRET: process.env.APP_SECRET || 'segredo-ficticio-apenas-para-demo',
  VITE_USE_EMULATORS: 'true',
  VITE_FB_API_KEY: 'chave-ficticia-demo',
  VITE_FB_AUTH_DOMAIN: 'demo-fretogo.firebaseapp.com',
  VITE_FB_PROJECT_ID: 'demo-fretogo',
  VITE_FB_STORAGE_BUCKET: 'demo-fretogo.appspot.com',
  VITE_FB_MESSAGING_SENDER_ID: '000000000000',
  VITE_FB_APP_ID: '1:000000000000:web:demo',
};

// Build de produção (igual ao que roda no domínio) servido em localhost.
// O modo de desenvolvimento do Vite roda efeitos duas vezes (React.StrictMode)
// e não representa o comportamento real das telas antigas.
const comando = 'node scripts/demo-semente.mjs && npx vite build --outDir dist-demo --emptyOutDir && npx vite preview --outDir dist-demo --host 127.0.0.1 --port 5173 --strictPort';
const filho = spawn('npx', [
  'firebase', 'emulators:exec', '--config', 'firebase.demo.json', '--project', 'demo-fretogo',
  '--only', 'auth,firestore,functions,storage', comando,
], { stdio: 'inherit', env, shell: process.platform === 'win32' });

filho.on('exit', (codigo) => process.exit(codigo ?? 0));
