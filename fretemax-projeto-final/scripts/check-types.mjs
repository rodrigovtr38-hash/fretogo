// =========================================================
// NOME DO ARQUIVO: scripts/check-types.mjs
// Type-check com linha de base (baseline).
//
// O projeto já tem erros de TypeScript antigos, quase todos em arquivos
// que o app não importa. Este script roda `tsc --noEmit` e:
//   - FALHA se surgir qualquer erro que não esteja em tsc-baseline.txt;
//   - apenas AVISA quando um erro antigo deixa de existir.
// Assim nenhum PR piora a tipagem, sem exigir corrigir tudo de uma vez.
//
// Uso:
//   npm run type-check            → verifica
//   npm run type-check:update     → regrava a linha de base (só após revisão)
// =========================================================

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arquivoBaseline = path.join(raiz, 'tsc-baseline.txt');
const atualizar = process.argv.includes('--update');

const tscBin = path.join(raiz, 'node_modules', 'typescript', 'bin', 'tsc');
const r = spawnSync(process.execPath, [tscBin, '--noEmit', '--pretty', 'false'], {
  cwd: raiz,
  encoding: 'utf8',
});

if (r.error) {
  console.error('Falha ao executar o tsc:', r.error.message);
  process.exit(2);
}

const saida = `${r.stdout || ''}${r.stderr || ''}`;

// Normaliza "arquivo(linha,col): error TSxxxx: mensagem" → "arquivo: TSxxxx: mensagem"
// (sem linha/coluna, para a baseline não quebrar quando o arquivo muda de tamanho).
const normalizar = (linha) =>
  linha.replace(/\\/g, '/').replace(/^(.+?)\(\d+,\d+\): error (TS\d+): (.*)$/, '$1: $2: $3').trim();

const erros = saida
  .split(/\r?\n/)
  .filter((l) => /\): error TS\d+:/.test(l))
  .map(normalizar)
  .sort();

if (atualizar) {
  writeFileSync(arquivoBaseline, erros.join('\n') + (erros.length ? '\n' : ''));
  console.log(`Linha de base atualizada: ${erros.length} erro(s) registrados em tsc-baseline.txt`);
  process.exit(0);
}

const baseline = existsSync(arquivoBaseline)
  ? readFileSync(arquivoBaseline, 'utf8').split(/\r?\n/).filter(Boolean).sort()
  : [];

// Comparação por multiconjunto (o mesmo erro pode aparecer mais de uma vez).
const contar = (lista) => lista.reduce((m, e) => m.set(e, (m.get(e) || 0) + 1), new Map());
const atual = contar(erros);
const base = contar(baseline);

const novos = [];
for (const [e, n] of atual) {
  const extra = n - (base.get(e) || 0);
  for (let i = 0; i < extra; i++) novos.push(e);
}
const resolvidos = [];
for (const [e, n] of base) {
  const menos = n - (atual.get(e) || 0);
  for (let i = 0; i < menos; i++) resolvidos.push(e);
}

console.log(`TypeScript: ${erros.length} erro(s) atuais, ${baseline.length} na linha de base.`);

if (resolvidos.length) {
  console.log(`\n✔ ${resolvidos.length} erro(s) antigo(s) não ocorrem mais (rode "npm run type-check:update" para registrar):`);
  resolvidos.forEach((e) => console.log(`  - ${e}`));
}

if (novos.length) {
  console.error(`\n✖ ${novos.length} erro(s) NOVO(S) de TypeScript:`);
  novos.forEach((e) => console.error(`  + ${e}`));
  console.error('\nSaída completa do tsc:\n' + saida);
  process.exit(1);
}

console.log('\nNenhum erro novo de TypeScript.');
