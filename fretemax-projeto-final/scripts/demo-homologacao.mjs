// =========================================================
// Homologação automatizada da FRETOGO no ambiente de demonstração.
// Diferente do tour (que só fotografa), aqui cada perfil USA o app pelas
// telas: publica, se candidata, seleciona, confirma, registra presença,
// conclui, avalia, pede e decide exclusão de conta. Também confere os
// bloqueios (o que cada perfil NÃO pode ver) e as rotas antigas.
//
// Uso: com "npm run demo" rodando (dados recém-criados), em outro terminal:
//   node scripts/demo-homologacao.mjs [pasta-de-saida]
// Saída: relatorio.md (aprovado/reprovado por etapa) e capturas de cada etapa.
// Rodar de novo exige reiniciar o demo (a semente recria os dados).
// Tudo fictício: projeto demo-fretogo, emuladores locais.
// =========================================================

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.DEMO_URL || 'http://127.0.0.1:5173';
const SAIDA = path.resolve(process.argv[2] || 'demo-telas/homologacao');
fs.mkdirSync(SAIDA, { recursive: true });

const ROTULOS = {
  empresa: 'Empresa', transportador: 'Transportador com veículo', motorista: 'Motorista sem veículo', ajudante: 'Ajudante', torre: 'Torre de Controle',
};
const dataLocal = (dias) => {
  const d = new Date(Date.now() + dias * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
};
const TITULO_NOVA = 'Homologação: conferência de estoque';

const browser = await chromium.launch();
const resultados = [];
const sessoes = {};
let org = null;
let n = 0;

async function sessao(perfil) {
  if (sessoes[perfil]) return sessoes[perfil];
  const contexto = await browser.newContext({ viewport: process.env.DEMO_COMPUTADOR ? { width: 1366, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'pt-BR' });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on('pageerror', (e) => erros.push(String(e.message).slice(0, 200)));
  await pagina.goto(`${BASE}/entrar?voltar=/inicio`);
  await pagina.locator('section[aria-labelledby="titulo-demo"] button')
    .filter({ has: pagina.locator('span.font-bold', { hasText: new RegExp(`^${ROTULOS[perfil]}$`) }) }).click();
  await pagina.waitForURL((url) => url.pathname === '/inicio', { timeout: 30000 });
  await pagina.waitForTimeout(1500);
  sessoes[perfil] = { pagina, erros };
  return sessoes[perfil];
}

async function ir(pagina, caminho) {
  await pagina.goto(`${BASE}${caminho.replace('ORG', org || '')}`);
  await pagina.waitForTimeout(2500);
}

/** Executa uma etapa; falha não interrompe as próximas. */
async function etapa(perfil, nome, fn) {
  n += 1;
  const { pagina, erros } = await sessao(perfil);
  const antes = erros.length;
  const arquivo = `${String(n).padStart(2, '0')}-${perfil}.png`;
  try {
    const detalhe = await fn(pagina);
    const novos = erros.slice(antes);
    if (novos.length) throw new Error(`erro de página: ${novos.join(' | ')}`);
    await pagina.screenshot({ path: path.join(SAIDA, arquivo), fullPage: true });
    resultados.push({ n, perfil, nome, ok: true, detalhe: detalhe || '', arquivo });
    console.log(`✔ ${n}. [${perfil}] ${nome}${detalhe ? ` (${detalhe})` : ''}`);
  } catch (e) {
    await pagina.screenshot({ path: path.join(SAIDA, arquivo), fullPage: true }).catch(() => undefined);
    resultados.push({ n, perfil, nome, ok: false, detalhe: String(e.message || e).split('\n')[0].slice(0, 300), arquivo });
    console.log(`✘ ${n}. [${perfil}] ${nome}: ${String(e.message || e).split('\n')[0]}`);
  }
}

const esperarTexto = (pagina, texto, timeout = 15000) => pagina.getByText(texto).first().waitFor({ timeout });

// ---------------------------------------------------------
// Empresa: descobre a organização e publica um serviço novo pelas telas
// ---------------------------------------------------------
await etapa('empresa', 'Painel da empresa abre com as três contratações e a frota', async (p) => {
  await ir(p, '/empresa');
  const href = await p.locator('a[href^="/empresa/"]').first().getAttribute('href');
  org = href.split('/').slice(0, 3).join('/');
  await ir(p, 'ORG');
  for (const t of ['Publicar oportunidade', 'Contratar motorista', 'Solicitar ajudantes', 'Contratos', 'Minha frota']) await esperarTexto(p, t);
  return org;
});

await etapa('empresa', 'Publica serviço para ajudantes (formulário completo, cidade localizada)', async (p) => {
  await ir(p, 'ORG/ajudantes');
  await p.getByRole('button', { name: 'Publicar serviço para ajudantes' }).click();
  const f = p.getByRole('form', { name: 'Publicar serviço para ajudantes' });
  await f.getByLabel('Título').fill(TITULO_NOVA);
  await f.getByLabel('O que a equipe vai fazer').fill('Contagem e conferência de estoque no galpão.');
  await f.getByText('Conferente', { exact: false }).first().click();
  await f.getByLabel('Quantos ajudantes').fill('2');
  await f.getByLabel('Cidade').fill('São Paulo');
  await f.getByLabel('Estado').selectOption('SP');
  await f.getByRole('button', { name: 'Confirmar localização da cidade' }).click();
  await f.getByLabel('Endereço de apresentação').fill('Rua do Galpão Fictício, 300');
  await f.getByLabel('Início').fill(dataLocal(10));
  await f.getByLabel('Fim').fill(dataLocal(12));
  await f.getByLabel('Entrada').fill('08:00');
  await f.getByLabel('Saída').fill('17:00');
  for (const d of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']) {
    const b = f.getByRole('button', { name: d, exact: true });
    if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
  }
  await f.getByLabel('Alimentação').selectOption('fornecida');
  await f.getByLabel('Transporte').selectOption('vale_transporte');
  await f.getByLabel('Segmento da operação').selectOption('logistica');
  await f.getByLabel('Esforço físico').selectOption('moderado');
  await f.getByText('Luva', { exact: true }).click();
  await f.getByLabel('Diária por ajudante (R$)').fill('140');
  await f.getByRole('button', { name: 'Publicar serviço', exact: true }).click();
  await esperarTexto(p, /Serviço publicado/);
});

// ---------------------------------------------------------
// Ajudante: encontra, se candidata, é escolhido e confirma
// ---------------------------------------------------------
await etapa('ajudante', 'Encontra o serviço novo no feed e diz "Tenho interesse"', async (p) => {
  await ir(p, '/vagas/ajudante');
  await p.locator('ul[aria-label="Serviços abertos"] > li > button').filter({ hasText: TITULO_NOVA }).click();
  const dialogo = p.getByRole('dialog');
  await dialogo.getByRole('button', { name: 'Tenho interesse' }).click();
  await p.getByText(/Já se candidatou|Candidatura enviada|enviada/i).first().waitFor({ timeout: 15000 });
});

await etapa('empresa', 'Vê o candidato e seleciona', async (p) => {
  await ir(p, 'ORG/ajudantes');
  const cartao = p.locator('li, article, section').filter({ hasText: TITULO_NOVA }).last();
  await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  await cartao.getByRole('button', { name: 'Selecionar', exact: true }).first().click();
  // Gravado quando o botão some (o resumo "0 de N selecionado(s)" não serve de sinal).
  await cartao.getByRole('button', { name: 'Selecionar', exact: true }).waitFor({ state: 'detached', timeout: 15000 });
});

await etapa('empresa', 'Lê e assina o contrato digital do ajudante escolhido (CONT-1)', async (p) => {
  await ir(p, 'ORG/ajudantes');
  const cartao = p.locator('li, article, section').filter({ hasText: TITULO_NOVA }).last();
  if (await cartao.getByRole('button', { name: 'Ver candidatos' }).count()) await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  const contrato = cartao.getByRole('region', { name: 'Contrato digital' }).first();
  await contrato.getByText(/Contrato nº FG-/).waitFor({ timeout: 15000 });
  await contrato.getByRole('link', { name: /Abrir o contrato \(PDF/ }).waitFor();
  await contrato.getByRole('checkbox', { name: 'Li o contrato completo, concordo com todas as condições e assino digitalmente.' }).check();
  await contrato.getByRole('button', { name: /Li, concordo e assino digitalmente/ }).click();
  await esperarTexto(p, /foi avisado para ler e assinar/);
});

await etapa('ajudante', 'Abre "Meu contrato", lê o PDF e assina: a contratação fica confirmada', async (p) => {
  await ir(p, '/vagas/ajudante');
  await p.getByRole('tab', { name: /Candidaturas/ }).click();
  const item = p.locator('li').filter({ hasText: TITULO_NOVA }).first();
  await item.getByRole('link', { name: 'Ler e assinar o contrato' }).click();
  const contrato = p.getByRole('region', { name: 'Contrato digital' });
  await contrato.getByText('Aguardando a assinatura do profissional').waitFor({ timeout: 15000 });
  await contrato.getByRole('link', { name: /Abrir o contrato \(PDF/ }).waitFor();
  await contrato.getByRole('checkbox', { name: 'Li o contrato completo, concordo com todas as condições e assino digitalmente.' }).check();
  await contrato.getByRole('button', { name: /Li, concordo e assino digitalmente/ }).click();
  await esperarTexto(p, /Contrato assinado pelas duas partes/);
  await contrato.getByText('Assinado pelas duas partes').waitFor({ timeout: 15000 });
});

// ---------------------------------------------------------
// Contrato do dia (semente): saída, conclusão e avaliações
// ---------------------------------------------------------
await etapa('ajudante', 'Registra a saída no contrato de hoje (sem foto, sem local)', async (p) => {
  await ir(p, '/vagas/ajudante/contratos');
  await p.getByRole('link', { name: /Descarga de caminhão no CD/ }).first().click();
  await p.getByRole('button', { name: 'Registrar saída' }).click();
  await p.getByLabel('Enviar minha localização agora').uncheck();
  await p.getByRole('button', { name: 'Confirmar saída' }).click();
  await p.getByText(/Saída: \d{2}:\d{2}|Saída registrada/).first().waitFor({ timeout: 15000 });
});

await etapa('empresa', 'Conclui o serviço com confirmação e avalia o ajudante', async (p) => {
  await ir(p, 'ORG/contratos');
  const linha = p.getByRole('region', { name: /Em andamento/ }).getByRole('listitem', { name: /Contrato Diego/ }).filter({ hasText: 'Descarga de caminhão no CD' });
  await linha.getByRole('button', { name: 'Ver presença e avaliação' }).click();
  await linha.getByRole('button', { name: 'Concluir serviço' }).click();
  // CONT-1: só um dia dos previstos foi comprovado: concluir pede a exceção justificada.
  await linha.getByRole('textbox', { name: /Explique por que concluir/ }).fill('O serviço terminou antes do previsto (demonstração).');
  await linha.getByRole('button', { name: 'Concluir com exceção' }).click();
  await p.getByRole('region', { name: /Concluídos \(1\)/ }).waitFor({ timeout: 15000 });
  const concluida = p.getByRole('region', { name: /Concluídos/ }).getByRole('listitem', { name: /Contrato Diego/ });
  if (!(await concluida.getByRole('button', { name: 'Fechar' }).count())) await concluida.getByRole('button', { name: 'Ver presença e avaliação' }).click();
  await concluida.getByLabel('5 – Excelente').check({ force: true });
  await concluida.getByRole('button', { name: 'Enviar avaliação' }).click();
  await concluida.getByText(/Sua avaliação/).first().waitFor({ timeout: 15000 });
});

await etapa('ajudante', 'Vê o contrato concluído no histórico e avalia a empresa', async (p) => {
  await ir(p, '/vagas/ajudante/contratos');
  await p.getByRole('region', { name: /Concluídos \(1\)/ }).waitFor();
  await p.getByRole('region', { name: /Cancelados \(1\)/ }).getByText('A empresa cancelou o serviço antes do início.').waitFor();
  await p.getByRole('link', { name: /Descarga de caminhão no CD/ }).first().click();
  await p.getByLabel('4 – Muito bom').check({ force: true });
  await p.getByRole('button', { name: 'Enviar avaliação' }).click();
  await esperarTexto(p, 'Sua avaliação da empresa');
  await esperarTexto(p, 'A empresa avaliou você');
});

// ---------------------------------------------------------
// Motorista sem veículo
// ---------------------------------------------------------
await etapa('empresa', 'Assina o contrato da motorista escolhida na vaga de carreta', async (p) => {
  await ir(p, 'ORG/vagas');
  const cartao = p.locator('li, article, section').filter({ hasText: 'Motorista de carreta para rota SP-PR' }).last();
  await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  const contrato = cartao.getByRole('region', { name: 'Contrato digital' }).first();
  await contrato.getByText('Aguardando a assinatura da empresa').waitFor({ timeout: 15000 });
  await contrato.getByRole('checkbox', { name: 'Li o contrato completo, concordo com todas as condições e assino digitalmente.' }).check();
  await contrato.getByRole('button', { name: /Li, concordo e assino digitalmente/ }).click();
  await esperarTexto(p, /foi avisado para ler e assinar/);
});

await etapa('motorista', 'Assina o contrato e ele aparece no histórico', async (p) => {
  await ir(p, '/vagas/motorista');
  await p.getByRole('tab', { name: /Candidaturas/ }).click();
  const item = p.locator('li').filter({ hasText: 'Motorista de carreta' }).first();
  await item.getByRole('link', { name: 'Ler e assinar o contrato' }).click();
  const contrato = p.getByRole('region', { name: 'Contrato digital' });
  await contrato.getByRole('checkbox', { name: 'Li o contrato completo, concordo com todas as condições e assino digitalmente.' }).check();
  await contrato.getByRole('button', { name: /Li, concordo e assino digitalmente/ }).click();
  await esperarTexto(p, /Contrato assinado pelas duas partes/);
  await ir(p, '/vagas/motorista/contratos');
  await p.getByRole('region', { name: 'Em andamento (1)' }).waitFor();
});

// ---------------------------------------------------------
// Exclusão de conta: pedido do transportador (semente), recusa pela Torre
// ---------------------------------------------------------
await etapa('torre', 'Recusa o pedido de exclusão com motivo', async (p) => {
  await ir(p, '/admin');
  await p.getByRole('button', { name: /Frota/ }).first().click();
  const pedido = p.getByRole('article', { name: /Pedido de exclusão de Bruno/ });
  await pedido.waitFor({ timeout: 15000 });
  await pedido.getByRole('button', { name: 'Recusar' }).click();
  await pedido.getByLabel(/Motivo da recusa/).fill('Homologação: pedido de teste.');
  await pedido.getByRole('button', { name: 'Recusar pedido' }).click();
  await esperarTexto(p, 'Nenhum pedido de exclusão aguardando.');
});

await etapa('transportador', 'Vê a recusa e o motivo em Minha conta', async (p) => {
  await ir(p, '/conta');
  await esperarTexto(p, 'Recusado pela Torre');
  await esperarTexto(p, 'Motivo: Homologação: pedido de teste.');
});

await etapa('ajudante', 'Pede exclusão e a tela mostra o impedimento (contrato confirmado)', async (p) => {
  await ir(p, '/conta');
  await p.getByRole('button', { name: 'Quero excluir minha conta' }).click();
  await p.getByLabel(/Para confirmar/).fill('EXCLUIR');
  await p.getByRole('button', { name: 'Pedir exclusão da conta' }).click();
  await esperarTexto(p, 'Em análise pela Torre');
  await esperarTexto(p, /contrato de serviço confirmado/);
  await p.getByRole('button', { name: 'Cancelar pedido de exclusão' }).click();
  await esperarTexto(p, 'Cancelado por você');
});

// ---------------------------------------------------------
// Bloqueios: cada perfil só vê o que é seu
// ---------------------------------------------------------
await etapa('ajudante', 'Não abre a empresa de outra pessoa', async (p) => {
  await ir(p, 'ORG/contratos');
  await esperarTexto(p, /não tem acesso a esta empresa/);
});

await etapa('ajudante', 'Não vê vagas de motorista (feeds separados)', async (p) => {
  await ir(p, '/vagas/motorista');
  const vaga = await p.getByText('Motorista de carreta para rota SP-PR').count();
  if (vaga) throw new Error('vaga de motorista visível para o ajudante');
  return 'feed de motorista pede o cadastro próprio';
});

await etapa('motorista', 'Não vê serviços de ajudante (feeds separados)', async (p) => {
  await ir(p, '/vagas/ajudante');
  const vaga = await p.getByText(TITULO_NOVA).count();
  if (vaga) throw new Error('serviço de ajudante visível para a motorista');
});

await etapa('transportador', 'Sem permissão de Torre, /admin não mostra a fila', async (p) => {
  await ir(p, '/admin');
  const fila = await p.getByText('Pedidos de exclusão de conta (LGPD)').count();
  if (fila) throw new Error('fila da Torre visível para quem não é Torre');
});

// ---------------------------------------------------------
// Rotas antigas preservadas
// ---------------------------------------------------------
await etapa('transportador', 'Rotas antigas: /motoristas leva a /motorista; /cliente?order= guarda o pedido', async (p) => {
  await ir(p, '/motoristas');
  if (new URL(p.url()).pathname !== '/motorista') throw new Error(`foi para ${p.url()}`);
  await p.goto(`${BASE}/cliente?order=homologacao123`, { waitUntil: 'load' });
  await p.waitForTimeout(3000);
  const pedido = await p.evaluate(() => localStorage.getItem('fretogo_current_order'));
  if (pedido !== 'homologacao123') throw new Error(`pedido guardado: ${pedido}`);
});

await browser.close();

const aprovadas = resultados.filter((r) => r.ok).length;
const linhas = [
  `# Homologação automatizada (demo local)`,
  '',
  `Data: ${new Date().toISOString()} · ${aprovadas}/${resultados.length} etapas aprovadas`,
  '',
  '| # | Perfil | Etapa | Resultado | Captura |',
  '|---|---|---|---|---|',
  ...resultados.map((r) => `| ${r.n} | ${r.perfil} | ${r.nome} | ${r.ok ? 'aprovada' : `**reprovada**: ${r.detalhe.replace(/\|/g, '/')}`} | ${r.arquivo} |`),
  '',
];
fs.writeFileSync(path.join(SAIDA, 'relatorio.md'), linhas.join('\n'));
console.log(`\n${aprovadas}/${resultados.length} etapas aprovadas. Relatório: ${path.join(SAIDA, 'relatorio.md')}`);
process.exit(aprovadas === resultados.length ? 0 : 1);
