#!/usr/bin/env node
// =========================================================
// NOME DO ARQUIVO: scripts/auditar-fretes-organizacao.mjs
// Etapa 1.5: relatório dos fretes antigos (sem organizacaoId). SÓ LEITURA.
//
// Este script não grava nada e não tem modo de aplicar. Ele só mostra quantos
// fretes antigos poderiam ser ligados a uma empresa, para decidir depois, com
// aprovação, se vale fazer alguma migração. Os campos históricos do frete
// (empresaNome, empresaDocumento etc.) nunca são alterados por ele.
//
// Uso manual, pelo responsável, com a credencial na própria máquina:
//   node scripts/auditar-fretes-organizacao.mjs --projeto <id>
//   node scripts/auditar-fretes-organizacao.mjs --projeto <id> --listar   (inclui os ids dos fretes)
// Credencial: GOOGLE_APPLICATION_CREDENTIALS. Com FIRESTORE_EMULATOR_HOST
// definido, usa o emulador. A saída mostra só contagens e ids de documentos:
// nenhum nome, documento, telefone ou e-mail.
// =========================================================

import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore, FieldPath } from 'firebase-admin/firestore';
import { pathToFileURL } from 'url';

const PAGINA = 500;
const PAPEIS_QUE_PUBLICAM = Object.freeze(['dono', 'gestor', 'operador']);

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
  return opcoes;
}

/**
 * Classifica fretes a partir dos vínculos ativos com papel que publica.
 * fretes: [{ id, clienteId, organizacaoId }]; vinculos: Map<uid, Set<orgId>>.
 */
export function classificar(fretes, vinculos) {
  const r = {
    total: 0,
    comEmpresa: 0,
    antigos: 0,
    antigosDeUmaEmpresa: [],
    antigosDeVariasEmpresas: [],
    antigosSemEmpresa: 0,
  };
  for (const f of fretes) {
    r.total += 1;
    if (typeof f.organizacaoId === 'string' && f.organizacaoId) { r.comEmpresa += 1; continue; }
    r.antigos += 1;
    const orgs = vinculos.get(f.clienteId);
    if (!orgs || orgs.size === 0) r.antigosSemEmpresa += 1;
    else if (orgs.size === 1) r.antigosDeUmaEmpresa.push({ freteId: f.id, organizacaoId: [...orgs][0] });
    else r.antigosDeVariasEmpresas.push({ freteId: f.id, organizacoes: orgs.size });
  }
  return r;
}

async function lerVinculos(db) {
  const vinculos = new Map();
  const snap = await db.collectionGroup('membros').where('status', '==', 'ativo').get();
  for (const doc of snap.docs) {
    const orgId = doc.ref.parent.parent?.id;
    const { papel } = doc.data();
    if (!orgId || !PAPEIS_QUE_PUBLICAM.includes(papel)) continue;
    if (!vinculos.has(doc.id)) vinculos.set(doc.id, new Set());
    vinculos.get(doc.id).add(orgId);
  }
  return vinculos;
}

async function lerFretes(db) {
  const fretes = [];
  let ultimo = null;
  for (;;) {
    let consulta = db.collection('fretes').orderBy(FieldPath.documentId()).select('clienteId', 'organizacaoId').limit(PAGINA);
    if (ultimo) consulta = consulta.startAfter(ultimo);
    const snap = await consulta.get();
    for (const doc of snap.docs) fretes.push({ id: doc.id, ...doc.data() });
    if (snap.size < PAGINA) break;
    ultimo = snap.docs[snap.docs.length - 1];
  }
  return fretes;
}

async function principal() {
  const opcoes = lerArgumentos(process.argv.slice(2));
  const app = getApps()[0] || (process.env.FIRESTORE_EMULATOR_HOST
    ? initializeApp({ projectId: opcoes.projeto })
    : initializeApp({ credential: applicationDefault(), projectId: opcoes.projeto }));
  const db = getFirestore(app);
  const r = classificar(await lerFretes(db), await lerVinculos(db));

  console.log(`Projeto: ${opcoes.projeto}${process.env.FIRESTORE_EMULATOR_HOST ? ' (emulador)' : ''} — SÓ LEITURA, nada foi gravado.`);
  console.log(`Fretes: ${r.total} | já com empresa: ${r.comEmpresa} | antigos (sem organizacaoId): ${r.antigos}`);
  console.log(`  antigos de quem é de UMA empresa: ${r.antigosDeUmaEmpresa.length}`);
  console.log(`  antigos de quem é de VÁRIAS empresas (ambíguos): ${r.antigosDeVariasEmpresas.length}`);
  console.log(`  antigos de quem não é de nenhuma empresa: ${r.antigosSemEmpresa}`);
  if (opcoes.listar) {
    for (const item of r.antigosDeUmaEmpresa) console.log(`  ${item.freteId} -> ${item.organizacaoId}`);
    for (const item of r.antigosDeVariasEmpresas) console.log(`  ${item.freteId} -> ${item.organizacoes} empresas (decidir caso a caso)`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  principal().catch(erro => {
    console.error(`Erro: ${erro.message}`);
    process.exitCode = 1;
  });
}
