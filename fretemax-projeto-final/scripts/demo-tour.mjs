// =========================================================
// Tour visual do ambiente de demonstração: entra em cada perfil fictício
// e salva capturas de tela (celular) de cada área.
// Uso: com "npm run demo" rodando, em outro terminal:
//   node scripts/demo-tour.mjs [pasta-de-saida]
// Requer o Playwright (já presente no ambiente de testes do PWA).
// =========================================================

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.DEMO_URL || 'http://127.0.0.1:5173';
const SAIDA = path.resolve(process.argv[2] || 'demo-telas');
fs.mkdirSync(SAIDA, { recursive: true });

const PERFIS = [
  { email: 'empresa-demo@exemplo.test', nome: 'empresa', rotas: ['/inicio', '/empresa', 'ORG', 'ORG/publicar', 'ORG/vagas', 'ORG/ajudantes', 'ORG/ajudantes#candidatos', 'ORG/contratos#abrir', 'ORG/frota', 'ORG/motoristas', 'ORG/fretes', 'ORG/equipe', '/cliente'] },
  { email: 'transportador-demo@exemplo.test', nome: 'transportador', rotas: ['/inicio', '/conta', '/motorista'] },
  { email: 'motorista-demo@exemplo.test', nome: 'motorista-sem-veiculo', rotas: ['/inicio', '/perfil/motorista-sem-veiculo', '/vagas/motorista', '/vagas/motorista#detalhe', '/vagas/motorista/contratos'] },
  { email: 'ajudante-demo@exemplo.test', nome: 'ajudante', rotas: ['/inicio', '/perfil/prestador', '/vagas/ajudante', '/vagas/ajudante#detalhe', '/vagas/ajudante#contrato', '/vagas/ajudante/contratos', '/conta#excluir'] },
  { email: 'torre-demo@exemplo.test', nome: 'torre', rotas: ['/admin', '/admin#frota'] },
];

const browser = await chromium.launch();
const relatorio = [];
for (const perfil of PERFIS) {
  const contexto = await browser.newContext({ viewport: process.env.DEMO_COMPUTADOR ? { width: 1366, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: process.env.DEMO_COMPUTADOR ? 1 : 2, locale: 'pt-BR' });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on('pageerror', (e) => erros.push(String(e.message).slice(0, 160)));
  await pagina.goto(`${BASE}/entrar?voltar=/inicio`);
  const rotulo = { empresa: 'Empresa', transportador: 'Transportador com veículo', 'motorista-sem-veiculo': 'Motorista sem veículo', ajudante: 'Ajudante', torre: 'Torre de Controle' }[perfil.nome];
  await pagina.locator('section[aria-labelledby="titulo-demo"] button').filter({ has: pagina.locator('span.font-bold', { hasText: new RegExp(`^${rotulo}$`) }) }).click();
  // UX-4b: depois do login, a conta com uma só atividade entra direto no ambiente dela.
  await pagina.waitForURL((url) => url.pathname !== '/entrar', { timeout: 30000 });
  await pagina.waitForFunction(() => location.pathname !== '/inicio' || document.querySelector('h1'), null, { timeout: 30000 });
  await pagina.waitForTimeout(2000);
  let org = null;
  let n = 0;
  for (const rota of perfil.rotas) {
    if (rota.startsWith('ORG') && !org) {
      await pagina.goto(`${BASE}/empresa`);
      await pagina.waitForTimeout(2500);
      const href = await pagina.locator('a[href^="/empresa/"]').first().getAttribute('href').catch(() => null);
      org = href ? href.split('/').slice(0, 3).join('/') : null;
      if (!org) { relatorio.push(`${perfil.nome}: organização não encontrada`); break; }
    }
    // "#detalhe": abre o detalhe da primeira oportunidade do feed (etapa UX-3).
    // "#contrato": abre "Meu contrato" pela aba de candidaturas (E4-1).
    // "#candidatos": abre os candidatos da primeira vaga da empresa (E4-1).
    const [caminho, acao = ''] = rota.split('#');
    const detalhe = acao === 'detalhe';
    const destino = caminho.replace('ORG', org || '');
    await pagina.goto(`${BASE}${destino}`);
    await pagina.waitForTimeout(3000);
    if (detalhe) {
      await pagina.locator('ul[aria-label] > li > button').first().click();
      await pagina.waitForSelector('[role="dialog"]', { timeout: 10000 });
      await pagina.waitForTimeout(500);
    }
    if (acao === 'contrato') {
      await pagina.getByRole('tab', { name: /Candidaturas/ }).click();
      await pagina.getByRole('link', { name: /meu contrato|Ver contrato/ }).first().click();
      await pagina.waitForURL((url) => url.pathname.includes('/contrato/'), { timeout: 10000 });
      await pagina.waitForTimeout(2500);
    }
    // E4-2: "#abrir" abre o painel do primeiro contrato da empresa; "#excluir"
    // abre o formulário de exclusão em /conta; "#frota" abre a aba Frota da Torre.
    if (acao === 'abrir') {
      await pagina.getByRole('button', { name: 'Ver presença e avaliação' }).first().click();
      await pagina.waitForTimeout(2000);
    }
    if (acao === 'excluir') {
      await pagina.getByRole('button', { name: 'Quero excluir minha conta' }).click();
      await pagina.waitForTimeout(500);
    }
    if (acao === 'frota') {
      await pagina.getByRole('button', { name: /Frota/ }).first().click();
      await pagina.waitForTimeout(3000);
    }
    if (acao === 'candidatos') {
      await pagina.getByRole('button', { name: 'Ver candidatos' }).first().click();
      await pagina.waitForTimeout(2500);
    }
    n += 1;
    const arquivo = `${perfil.nome}-${String(n).padStart(2, '0')}${destino.replace(/\/empresa\/[^/]+/, '/empresa-org').replace(/[\/?=]+/g, '-')}${acao ? `-${acao}` : ''}.png`;
    await pagina.screenshot({ path: path.join(SAIDA, arquivo), fullPage: !detalhe });
    const titulo = (await pagina.locator(detalhe ? '[role="dialog"] h2' : 'h1').first().textContent().catch(() => ''))?.trim();
    relatorio.push(`${perfil.nome} ${destino}${acao ? ` (${acao})` : ''} → ${titulo || '(sem h1)'}`);
  }
  if (erros.length) relatorio.push(`${perfil.nome}: erros de página: ${[...new Set(erros)].join(' | ')}`);
  await contexto.close();
}
await browser.close();
fs.writeFileSync(path.join(SAIDA, 'relatorio.txt'), relatorio.join('\n') + '\n');
console.log(relatorio.join('\n'));
