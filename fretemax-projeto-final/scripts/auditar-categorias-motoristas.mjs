#!/usr/bin/env node
// =========================================================
// NOME DO ARQUIVO: scripts/auditar-categorias-motoristas.mjs
// Preparação do PR #3 (etapa 0.3): categorias dos motoristas aprovados. SÓ LEITURA.
//
// Depois do PR #3, o aceite e o feed exigem que a categoria do motorista seja
// uma das aceitas por functions/lib/regras-operacionais.js (a mesma tabela é
// importada aqui, sem cópia). Este script conta quantos motoristas aprovados
// ficariam sem conseguir aceitar frete, para a Torre corrigir antes do merge.
//
// Não grava nada e não tem modo de aplicar. Lê só os campos status e categoria
// (nenhum nome, CPF, telefone, e-mail ou documento aparece na saída).
//
// Uso manual, pelo responsável, com a credencial na própria máquina:
//   node scripts/auditar-categorias-motoristas.mjs --projeto <id>
//   node scripts/auditar-categorias-motoristas.mjs --projeto <id> --listar   (inclui os ids dos cadastros)
// Credencial: GOOGLE_APPLICATION_CREDENTIALS. Com FIRESTORE_EMULATOR_HOST
// definido, usa o emulador.
// =========================================================

import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore, FieldPath } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';

const require = createRequire(import.meta.url);
const { CATEGORIAS_EQUIVALENTES, normalizarCategoria } = require('../functions/lib/regras-operacionais.js');

const PAGINA = 500;
export const PROJETO_OFICIAL = 'fretemax-4b257';

// A categoria é texto livre digitado no cadastro. Só os nomes da tabela do
// servidor são impressos; qualquer outro valor vira "(fora da tabela)", para
// nunca imprimir nome, telefone ou documento por engano. Para ver o valor,
// use --listar e abra o cadastro no painel.
export function rotuloSeguro(categoria) {
  if (!categoria) return '(vazia)';
  return Object.prototype.hasOwnProperty.call(CATEGORIAS_EQUIVALENTES, categoria) ? categoria : '(fora da tabela)';
}

export function lerArgumentos(argv) {
  const opcoes = { listar: false };
  for (let i = 0; i < argv.length; i++) {
    const chave = argv[i];
    if (chave === '--listar') { opcoes.listar = true; continue; }
    if (chave === '--confirmar') throw new Error('Este script é só de leitura: não existe --confirmar.');
    if (!chave.startsWith('--')) throw new Error(`Argumento inesperado: ${chave}`);
    const valor = argv[i + 1];
    if (valor === undefined || valor.startsWith('--')) throw new Error(`Falta o valor de ${chave}`);
    opcoes[chave.slice(2)] = valor;
    i++;
  }
  if (!opcoes.projeto) throw new Error('Informe --projeto <id do projeto Firebase>.');
  if (opcoes.projeto !== PROJETO_OFICIAL && !String(opcoes.projeto).startsWith('demo-')) {
    throw new Error(`Projeto desconhecido: ${opcoes.projeto}. Use ${PROJETO_OFICIAL} (ou demo-* no emulador).`);
  }
  return opcoes;
}

// cadastros: [{ id, status, categoria }]
export function classificar(cadastros) {
  const r = { total: cadastros.length, porStatus: {}, aprovadosPorCategoria: {}, bloqueados: [] };
  for (const c of cadastros) {
    const status = typeof c.status === 'string' && c.status ? c.status : '(sem status)';
    r.porStatus[status] = (r.porStatus[status] || 0) + 1;
    if (status !== 'aprovado') continue;
    const categoria = normalizarCategoria(c.categoria);
    const rotulo = rotuloSeguro(categoria);
    r.aprovadosPorCategoria[rotulo] = (r.aprovadosPorCategoria[rotulo] || 0) + 1;
    if (!Object.prototype.hasOwnProperty.call(CATEGORIAS_EQUIVALENTES, categoria)) {
      r.bloqueados.push({ id: c.id, categoria: rotulo });
    }
  }
  return r;
}

async function lerCadastros(db) {
  const cadastros = [];
  let ultimo = null;
  for (;;) {
    let consulta = db.collection('motoristas_cadastros').orderBy(FieldPath.documentId()).select('status', 'categoria').limit(PAGINA);
    if (ultimo) consulta = consulta.startAfter(ultimo);
    const snap = await consulta.get();
    for (const doc of snap.docs) cadastros.push({ id: doc.id, ...doc.data() });
    if (snap.size < PAGINA) break;
    ultimo = snap.docs[snap.docs.length - 1];
  }
  return cadastros;
}

async function principal() {
  const opcoes = lerArgumentos(process.argv.slice(2));
  const app = getApps()[0] || (process.env.FIRESTORE_EMULATOR_HOST
    ? initializeApp({ projectId: opcoes.projeto })
    : initializeApp({ credential: applicationDefault(), projectId: opcoes.projeto }));
  const r = classificar(await lerCadastros(getFirestore(app)));

  console.log(`Projeto: ${opcoes.projeto}${process.env.FIRESTORE_EMULATOR_HOST ? ' (emulador)' : ''} — SÓ LEITURA, nada foi gravado.`);
  console.log(`Cadastros de motorista: ${r.total}`);
  for (const [status, n] of Object.entries(r.porStatus)) console.log(`  ${status}: ${n}`);
  console.log('Aprovados por categoria:');
  for (const [categoria, n] of Object.entries(r.aprovadosPorCategoria)) console.log(`  ${categoria}: ${n}`);
  console.log(`Aprovados que NÃO poderiam aceitar frete depois do PR #3: ${r.bloqueados.length}`);
  if (opcoes.listar) for (const b of r.bloqueados) console.log(`  ${b.id} -> categoria "${b.categoria}"`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principal().catch(erro => {
    console.error(`Erro: ${erro.message}`);
    process.exitCode = 1;
  });
}
