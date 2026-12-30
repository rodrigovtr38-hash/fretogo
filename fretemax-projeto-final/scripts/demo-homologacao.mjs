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
  // CONT-2: GPS simulado (permissão concedida); cada etapa posiciona o aparelho com posicionar().
  const contexto = await browser.newContext({
    viewport: process.env.DEMO_COMPUTADOR ? { width: 1366, height: 900 } : { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'pt-BR',
    permissions: ['geolocation'], geolocation: { latitude: -23.55, longitude: -46.63, accuracy: 15 },
  });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on('pageerror', (e) => erros.push(String(e.message).slice(0, 200)));
  await pagina.goto(`${BASE}/entrar?voltar=/inicio`);
  await pagina.locator('section[aria-labelledby="titulo-demo"] button')
    .filter({ has: pagina.locator('span.font-bold', { hasText: new RegExp(`^${ROTULOS[perfil]}$`) }) }).click();
  // UX-4b: depois do login, a conta com uma só atividade entra direto no ambiente dela.
  await pagina.waitForURL((url) => url.pathname !== '/entrar', { timeout: 30000 });
  await pagina.waitForFunction(() => location.pathname !== '/inicio' || document.querySelector('h1'), null, { timeout: 30000 });
  await pagina.waitForTimeout(1500);
  sessoes[perfil] = { pagina, erros, contexto, entrada: new URL(pagina.url()).pathname };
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

// CONT-2: pontos do demo. Ajudante: CD de São Paulo (ponto marcado na semente).
// Motorista: pátio de Guarulhos (a empresa marca pelas telas, estando no local).
const LOCAL_AJUDANTE = { latitude: -23.5303, longitude: -46.6202, accuracy: 12 };
const PATIO = { latitude: -23.4543, longitude: -46.5337, accuracy: 8 };
const PERTO_DO_PATIO = { latitude: -23.4546, longitude: -46.5335, accuracy: 14 };
const LONGE_DO_PATIO = { latitude: -23.4723, longitude: -46.5337, accuracy: 10 }; // ~2 km
const FOTO_DEMO = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'demo-foto-presenca.jpg');
const TITULO_HOJE = 'Motorista para entregas do CD de Guarulhos';
let pinDoDia = null;
let pinAjudante = null;
const posicionar = async (perfil, coords) => (await sessao(perfil)).contexto.setGeolocation(coords);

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

await etapa('empresa', 'Entrada automática: cada perfil cai no próprio ambiente logo depois do login (UX-4b)', async () => {
  const esperado = { empresa: org, ajudante: '/vagas/ajudante', motorista: '/vagas/motorista', transportador: '/motorista', torre: '/admin' };
  const visto = [];
  for (const [perfil, destino] of Object.entries(esperado)) {
    const { entrada } = await sessao(perfil);
    if (entrada !== destino) throw new Error(`${perfil}: esperado ${destino}, entrou em ${entrada}`);
    visto.push(`${perfil} → ${entrada}`);
  }
  return visto.join('; ');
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
  // E5-1: 2 ajudantes × 3 dias × R$ 140 = R$ 840; taxa proposta 15% = R$ 126; total R$ 966.
  const sim = f.getByLabel('Simulação de valores');
  await sim.getByText('Taxa FRETOGO (15%, proposta)').waitFor({ timeout: 10000 });
  for (const v of [/^R\$\s840,00$/, /^R\$\s126,00$/, /^R\$\s966,00$/]) await sim.getByText(v).waitFor({ timeout: 5000 });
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

// UX-4c: foto de perfil e contato de emergência ficam na conta (/conta).
await etapa('ajudante', 'Põe foto de perfil e contato de emergência com consentimento em Minha conta (UX-4c)', async (p) => {
  await ir(p, '/conta');
  await p.getByLabel('Escolher foto de perfil').setInputFiles(FOTO_DEMO);
  await esperarTexto(p, 'Foto salva.');
  await p.getByRole('button', { name: 'Cadastrar contato' }).click();
  await p.getByLabel('Nome do contato').fill('Contato Demo');
  await p.getByLabel('Telefone com DDD').fill('11977776666');
  await p.getByLabel('Quem é a pessoa').selectOption('familiar');
  await p.getByRole('button', { name: 'Salvar contato' }).click();
  await esperarTexto(p, 'Confirme que o contato sabe e concorda.');
  await p.getByRole('checkbox', { name: /Autorizo o FRETOGO a guardar este contato/ }).check();
  await p.getByRole('button', { name: 'Salvar contato' }).click();
  await p.getByLabel('Contato de emergência salvo').waitFor({ timeout: 15000 });
  return 'sem consentimento, recusado; com consentimento, salvo';
});

await etapa('empresa', 'Vê o candidato e seleciona', async (p) => {
  await ir(p, 'ORG/ajudantes');
  const cartao = p.locator('li, article, section').filter({ hasText: TITULO_NOVA }).last();
  await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  // UX-4c: a foto do candidato aparece só para a empresa da vaga.
  await cartao.getByRole('img', { name: /^Foto de / }).first().waitFor({ timeout: 15000 });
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

await etapa('ajudante', 'Vê os valores do contrato: só o valor dele, sem taxa e sem cobrança (E5-1)', async (p) => {
  const valores = p.getByRole('region', { name: 'Valores do contrato' });
  await valores.getByText('Você recebe (previsto)').waitFor({ timeout: 15000 });
  await valores.getByText(/^R\$\s420,00$/).waitFor();
  await valores.getByText('Sem cobrança nesta fase').waitFor();
  if (await valores.getByText(/Taxa FRETOGO/).count()) throw new Error('o profissional não deveria ver a taxa');
  await valores.scrollIntoViewIfNeeded();
});

await etapa('empresa', 'Vê os valores do contrato com a taxa proposta e o total (E5-1)', async (p) => {
  await ir(p, 'ORG/ajudantes');
  const cartao = p.locator('li, article, section').filter({ hasText: TITULO_NOVA }).last();
  if (await cartao.getByRole('button', { name: 'Ver candidatos' }).count()) await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  const valores = cartao.getByRole('region', { name: 'Valores do contrato' }).first();
  await valores.getByText('Taxa FRETOGO (15%, proposta)').waitFor({ timeout: 15000 });
  await valores.getByText(/^R\$\s63,00$/).waitFor();
  await valores.getByText(/^R\$\s483,00$/).waitFor();
  await valores.getByText(/ainda não cobrada/).waitFor();
  await valores.scrollIntoViewIfNeeded();
});

// ---------------------------------------------------------
// Contrato do dia (semente): saída, conclusão e avaliações
// ---------------------------------------------------------
await etapa('ajudante', 'Vaga que choca com o contrato assinado continua no feed com aviso, sem candidatura (CONT-3)', async (p) => {
  await ir(p, '/vagas/ajudante');
  const cartao = p.locator('ul[aria-label="Serviços abertos"] > li').filter({ hasText: 'Carga de feira no fim da tarde' });
  await cartao.getByText('Choca com um contrato seu').waitFor({ timeout: 15000 });
  await cartao.locator('button').click();
  const dialogo = p.getByRole('dialog');
  await dialogo.getByRole('region', { name: 'Conflito de agenda' }).getByText(/Você já tem um contrato confirmado em .* nesse horário \("Homologação: conferência de estoque", 08:00 às 17:00\)\. Este serviço é das 14:00 às 18:00\./).waitFor();
  if (await dialogo.getByRole('button', { name: 'Tenho interesse' }).count()) throw new Error('Mostrou "Tenho interesse" numa vaga que choca com a agenda.');
  await p.keyboard.press('Escape');
});

await etapa('ajudante', 'Próximos dias no histórico e preferências de aviso salvas em Minha conta (CONT-3)', async (p) => {
  await ir(p, '/vagas/ajudante/contratos');
  await p.getByRole('region', { name: 'Próximos dias de trabalho' }).getByText('Descarga de caminhão no CD').first().waitFor();
  await ir(p, '/conta');
  const form = p.getByRole('form', { name: 'Preferências de aviso' });
  await form.getByRole('checkbox', { name: /Não enviar lembretes neste horário/ }).check();
  await form.getByLabel('Silêncio começa às').fill('22:00');
  await form.getByLabel('Silêncio termina às').fill('22:00');
  await form.getByRole('button', { name: 'Salvar avisos' }).click();
  await form.getByText('O silêncio precisa começar e terminar em horários diferentes.').waitFor();
  await form.getByLabel('Silêncio termina às').fill('06:30');
  await form.getByRole('checkbox', { name: /Pendências do dia/ }).uncheck();
  await form.getByRole('button', { name: 'Salvar avisos' }).click();
  await form.getByText('Preferências salvas.').waitFor({ timeout: 15000 });
  await p.reload();
  const depois = p.getByRole('form', { name: 'Preferências de aviso' });
  await depois.getByLabel('Silêncio termina às').waitFor();
  if ((await depois.getByLabel('Silêncio termina às').inputValue()) !== '06:30') throw new Error('As preferências não foram gravadas.');
  if (await depois.getByRole('checkbox', { name: /Pendências do dia/ }).isChecked()) throw new Error('Pendências continuou ligada.');
});

await etapa('empresa', 'Gera o PIN de entrada de hoje do ajudante (ponto já marcado pelo endereço)', async (p) => {
  await ir(p, 'ORG/ajudantes');
  const cartao = p.getByRole('listitem', { name: 'Descarga de caminhão no CD' });
  if (await cartao.getByRole('button', { name: 'Ver candidatos' }).count()) await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  await cartao.getByLabel('Ponto de chegada').getByText('Ponto de chegada marcado pelo endereço.').waitFor({ timeout: 15000 });
  await cartao.getByRole('button', { name: 'Gerar PIN de entrada de hoje' }).click();
  const pin = cartao.getByLabel('PIN', { exact: true });
  await pin.waitFor({ timeout: 15000 });
  pinAjudante = (await pin.textContent()).trim();
  if (!/^\d{6}$/.test(pinAjudante)) throw new Error(`PIN inesperado: ${pinAjudante}`);
});

await etapa('ajudante', 'Sem foto não confirma; entrada com foto, GPS e PIN; saída com a localização (CONT-2)', async (p) => {
  await posicionar('ajudante', LOCAL_AJUDANTE);
  await ir(p, '/vagas/ajudante/contratos');
  await p.getByRole('link', { name: /Descarga de caminhão no CD/ }).first().click();
  await p.getByRole('button', { name: 'Registrar entrada' }).click();
  const form = p.getByRole('form', { name: 'Registrar entrada' });
  await form.getByLabel('PIN de entrada').fill(pinAjudante);
  if (await form.getByRole('button', { name: 'Confirmar entrada' }).isEnabled()) throw new Error('confirmou sem a foto obrigatória');
  await form.locator('input[type=file]').setInputFiles(FOTO_DEMO);
  await form.getByRole('button', { name: 'Confirmar entrada' }).click();
  await esperarTexto(p, /Entrada registrada às \d{2}:\d{2}, a \d+ m do local\./);
  await p.getByRole('button', { name: 'Registrar saída' }).click();
  await p.getByRole('button', { name: 'Confirmar saída' }).click();
  await esperarTexto(p, /Saída registrada às \d{2}:\d{2}, a \d+ m do local\./);
  await esperarTexto(p, /Dia completo/);
  await esperarTexto(p, /PIN conferido/);
});

/** Marca uma nota (estrela) com o menu inferior fixo por cima: centraliza, clica e confere. */
async function marcarNota(estrela) {
  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    await estrela.evaluate((el) => { el.scrollIntoView({ block: 'center' }); el.click(); });
    if (await estrela.isChecked()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('a nota não ficou marcada');
}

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
  // O menu inferior fica fixo: centraliza a nota na tela antes de clicar (com force, o clique cairia no menu).
  // Espera o fim do carregamento do documento fiscal (o painel muda de altura) e
  // marca a nota pelo próprio campo, conferindo que ficou marcada.
  await concluida.getByText('Carregando documento fiscal…').waitFor({ state: 'detached', timeout: 20000 }).catch(() => undefined);
  await marcarNota(concluida.getByLabel('5 – Excelente'));
  await concluida.getByRole('button', { name: 'Enviar avaliação' }).click();
  await concluida.getByText(/Sua avaliação/).first().waitFor({ timeout: 15000 });
});

await etapa('ajudante', 'Vê o contrato concluído no histórico e avalia a empresa', async (p) => {
  await ir(p, '/vagas/ajudante/contratos');
  await p.getByRole('region', { name: /Concluídos \(1\)/ }).waitFor();
  await p.getByRole('region', { name: /Cancelados \(1\)/ }).getByText('A empresa cancelou o serviço antes do início.').waitFor();
  await p.getByRole('link', { name: /Descarga de caminhão no CD/ }).first().click();
  await marcarNota(p.getByLabel('4 – Muito bom'));
  await p.getByRole('button', { name: 'Enviar avaliação' }).click();
  await esperarTexto(p, 'Sua avaliação da empresa');
  await esperarTexto(p, 'A empresa avaliou você');
});

// ---------------------------------------------------------
// CONT-4: documento fiscal do contrato concluído (envio, recusa, reenvio, conferência)
// ---------------------------------------------------------
// PDF fictício gerado na hora (nunca um documento real).
const pdfDemo = (texto) => ({ name: 'documento-demo.pdf', mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4\n% ${texto}\n%%EOF\n`) });
const secaoFiscal = (p) => p.getByRole('region', { name: 'Documento fiscal' });

await etapa('ajudante', 'Vê a pendência fiscal; arquivo que não é PDF é recusado; envia o PDF (CONT-4)', async (p) => {
  const fiscal = secaoFiscal(p);
  await fiscal.getByText('Envie o documento fiscal deste contrato.').waitFor({ timeout: 15000 });
  await fiscal.getByLabel('Recibo de pagamento a autônomo (RPA)').check();
  await fiscal.getByLabel(/Arquivo PDF/).setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
  await fiscal.getByRole('button', { name: /Enviar documento fiscal/ }).click();
  await fiscal.getByText('O arquivo precisa ser um PDF.').waitFor();
  await fiscal.getByLabel(/Arquivo PDF/).setInputFiles(pdfDemo('RPA de demonstração'));
  await fiscal.getByLabel(/Número do documento/).fill('DEMO-001');
  await fiscal.getByRole('button', { name: /Enviar documento fiscal/ }).click();
  await fiscal.getByText('Documento enviado. A empresa vai conferir.').waitFor({ timeout: 15000 });
});

const linhaFiscalDiego = async (p) => {
  await ir(p, 'ORG/contratos');
  const linha = p.getByRole('region', { name: /Concluídos/ }).getByRole('listitem', { name: /Contrato Diego/ });
  await linha.getByText(/Documento em conferência/).first().waitFor({ timeout: 15000 });
  await linha.getByRole('button', { name: 'Ver presença e avaliação' }).click();
  return linha;
};

await etapa('empresa', 'Abre o PDF enviado e recusa com motivo', async (p) => {
  const linha = await linhaFiscalDiego(p);
  const fiscal = secaoFiscal(linha);
  await fiscal.getByText(/nº DEMO-001 · versão 1/).waitFor({ timeout: 15000 });
  await fiscal.getByRole('button', { name: /Ver documento enviado/ }).click();
  await fiscal.getByRole('link', { name: /Abrir PDF em outra aba/ }).waitFor({ timeout: 15000 });
  await fiscal.getByRole('button', { name: 'Recusar' }).click();
  await fiscal.getByLabel(/Motivo da recusa/).fill('Falta o CNPJ da empresa como tomadora (demonstração).');
  await fiscal.getByRole('button', { name: 'Confirmar recusa' }).click();
  await fiscal.getByText('Documento recusado. Aguardando um novo envio.').waitFor({ timeout: 15000 });
});

await etapa('ajudante', 'Vê o motivo da recusa e envia o documento corrigido', async (p) => {
  await ir(p, '/vagas/ajudante/contratos');
  await p.getByText(/Documento recusado/).first().waitFor({ timeout: 15000 });
  await p.getByRole('link', { name: /Descarga de caminhão no CD/ }).first().click();
  const fiscal = secaoFiscal(p);
  await fiscal.getByText(/Falta o CNPJ da empresa como tomadora/).waitFor({ timeout: 15000 });
  await fiscal.getByLabel('Recibo de pagamento a autônomo (RPA)').check();
  await fiscal.getByLabel(/Arquivo PDF/).setInputFiles(pdfDemo('RPA corrigido de demonstração'));
  await fiscal.getByRole('button', { name: /Enviar documento fiscal/ }).click();
  await fiscal.getByText('Documento enviado. A empresa vai conferir.').waitFor({ timeout: 15000 });
});

await etapa('empresa', 'Confere a versão 2; a tela avisa que isso não libera pagamento', async (p) => {
  const linha = await linhaFiscalDiego(p);
  const fiscal = secaoFiscal(linha);
  await fiscal.getByText(/versão 2/).waitFor({ timeout: 15000 });
  await fiscal.getByText(/não libera pagamento/).waitFor();
  await fiscal.getByRole('button', { name: 'Marcar como conferido' }).click();
  await fiscal.getByText('Documento fiscal conferido pela empresa.').waitFor({ timeout: 15000 });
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
  // O contrato de hoje (semente) e o que acabou de ser assinado.
  await p.getByRole('region', { name: 'Em andamento (2)' }).waitFor();
});

// ---------------------------------------------------------
// CONT-2: presença comprovada da motorista, do trajeto à conclusão
// ---------------------------------------------------------
const abrirContratoDeHoje = async (p) => {
  await ir(p, '/vagas/motorista/contratos');
  await p.getByRole('link', { name: new RegExp(TITULO_HOJE) }).first().click();
  await p.getByRole('heading', { name: /^Hoje,/ }).waitFor({ timeout: 15000 });
};
const cartaoDaVagaDeHoje = async (p) => {
  await ir(p, 'ORG/vagas');
  const cartao = p.getByRole('listitem', { name: TITULO_HOJE });
  if (await cartao.getByRole('button', { name: 'Ver candidatos' }).count()) await cartao.getByRole('button', { name: 'Ver candidatos' }).click();
  return cartao;
};
const tentarEntrada = async (p, pin) => {
  if (!(await p.getByRole('form', { name: 'Registrar entrada' }).count())) await p.getByRole('button', { name: 'Registrar entrada' }).click();
  const form = p.getByRole('form', { name: 'Registrar entrada' });
  await form.locator('input[type=file]').setInputFiles(FOTO_DEMO);
  await form.getByLabel('PIN de entrada').fill(pin);
  await form.getByRole('button', { name: 'Confirmar entrada' }).click();
};

await etapa('motorista', '"Estou a caminho": compartilha o trajeto a 2 km do pátio', async (p) => {
  await posicionar('motorista', LONGE_DO_PATIO);
  await abrirContratoDeHoje(p);
  await p.getByRole('button', { name: 'Estou a caminho' }).click();
  await esperarTexto(p, 'A empresa está vendo o seu trajeto.');
});

await etapa('empresa', 'Vê a motorista a caminho, marca o ponto de chegada no local e gera o PIN do dia', async (p) => {
  await posicionar('empresa', PATIO);
  const cartao = await cartaoDaVagaDeHoje(p);
  const ponto = cartao.getByLabel('Ponto de chegada');
  await ponto.getByText(/ninguém consegue registrar a entrada/).waitFor({ timeout: 15000 });
  await cartao.getByText(/está a caminho/).first().waitFor({ timeout: 15000 });
  await ponto.getByRole('button', { name: 'Estou no local agora' }).click();
  await ponto.getByText('Ponto de chegada marcado no local, pelo GPS.').waitFor({ timeout: 15000 });
  await cartao.getByRole('button', { name: 'Gerar PIN de entrada de hoje' }).click();
  const pin = cartao.getByLabel('PIN', { exact: true });
  await pin.waitFor({ timeout: 15000 });
  pinDoDia = (await pin.textContent()).trim();
  if (!/^\d{6}$/.test(pinDoDia)) throw new Error(`PIN inesperado: ${pinDoDia}`);
  return 'PIN de 6 dígitos gerado';
});

await etapa('motorista', 'Entrada recusada: longe do pátio (fora do raio de 300 m)', async (p) => {
  await posicionar('motorista', LONGE_DO_PATIO);
  await abrirContratoDeHoje(p);
  await tentarEntrada(p, pinDoDia);
  await esperarTexto(p, /Você está a 2 km do local do serviço\. A entrada só é registrada a até 300 m\./);
});

await etapa('motorista', 'Entrada recusada: localização bloqueada no navegador', async (p) => {
  const { contexto } = await sessao('motorista');
  await contexto.clearPermissions();
  try {
    await tentarEntrada(p, pinDoDia);
    await esperarTexto(p, /localização está bloqueada para o FRETOGO/);
  } finally {
    await contexto.grantPermissions(['geolocation']);
  }
});

await etapa('motorista', 'Entrada recusada: GPS sem precisão (sinal fraco)', async (p) => {
  await posicionar('motorista', { ...PERTO_DO_PATIO, accuracy: 600 });
  await tentarEntrada(p, pinDoDia);
  await esperarTexto(p, /sinal do GPS está fraco \(precisão de 600 m\)/);
});

await etapa('motorista', 'Entrada recusada: PIN incorreto (conta tentativa)', async (p) => {
  await posicionar('motorista', PERTO_DO_PATIO);
  await tentarEntrada(p, pinDoDia === '000000' ? '111111' : '000000');
  await esperarTexto(p, /PIN incorreto\. Restam 4 tentativa/);
});

await etapa('motorista', 'Entrada registrada no pátio com foto, GPS e o PIN certo', async (p) => {
  await posicionar('motorista', PERTO_DO_PATIO);
  await tentarEntrada(p, pinDoDia);
  await esperarTexto(p, /Entrada registrada às \d{2}:\d{2}, a \d+ m do local\./);
  await esperarTexto(p, /PIN conferido/);
  // A chegada encerra o "Estou a caminho".
  if (await p.getByRole('button', { name: 'Estou a caminho' }).count()) throw new Error('o compartilhamento continuou depois da entrada');
});

await etapa('motorista', 'PIN reutilizado e entrada duplicada não passam; saída registrada', async (p) => {
  // Depois da entrada, a tela só oferece a saída (a entrada duplicada é recusada também pelo servidor).
  if (await p.getByRole('button', { name: 'Registrar entrada' }).count()) throw new Error('a tela ofereceu uma segunda entrada');
  await p.getByRole('button', { name: 'Registrar saída' }).click();
  await p.getByRole('button', { name: 'Confirmar saída' }).click();
  await esperarTexto(p, /Saída registrada às \d{2}:\d{2}/);
  await esperarTexto(p, /Dia completo/);
});

await etapa('empresa', 'Vê o dia comprovado (PIN, foto, distância) e conclui sem exceção', async (p) => {
  const cartao = await cartaoDaVagaDeHoje(p);
  await cartao.getByText('PIN conferido').first().waitFor({ timeout: 15000 });
  if (await cartao.getByRole('button', { name: 'Gerar PIN de entrada de hoje' }).count()) throw new Error('o PIN continuou disponível depois da entrada');
  await cartao.getByRole('button', { name: 'Ver foto' }).first().click();
  await cartao.getByRole('img', { name: /Foto da entrada/ }).waitFor({ timeout: 15000 });
  await cartao.getByRole('button', { name: 'Concluir serviço' }).click();
  // Contrato de 1 dia, 1 dia comprovado: sem justificativa.
  await cartao.getByRole('button', { name: 'Confirmar conclusão' }).click();
  await esperarTexto(p, /Serviço concluído/);
});

await etapa('empresa', 'Abre o Financeiro: Serviços e Fretes separados, valores registrados e nada cobrado (E5-2)', async (p) => {
  await ir(p, 'ORG');
  await p.getByRole('link', { name: /Financeiro/ }).first().click();
  await p.getByRole('heading', { level: 1, name: 'Financeiro' }).waitFor({ timeout: 15000 });
  await esperarTexto(p, /Nada é cobrado nem pago pelo FRETOGO nesta fase/);
  const resumo = p.getByRole('region', { name: 'Resumo de Serviços' });
  await resumo.waitFor({ timeout: 20000 });
  // O contrato novo do ajudante (3 × R$ 140) foi registrado pelo gatilho quando ele assinou.
  const novo = p.getByRole('listitem').filter({ hasText: TITULO_NOVA }).first();
  await novo.getByText('Taxa FRETOGO (15%, proposta)').waitFor({ timeout: 20000 });
  await novo.getByText(/^R\$\s483,00$/).waitFor();
  // Contrato concluído sem documento fiscal conferido: aparece a pendência.
  await p.getByRole('list', { name: 'Pendências' }).first().waitFor({ timeout: 20000 });
  await p.getByRole('tab', { name: 'Fretes' }).click();
  await p.locator('[role="tabpanel"]#painel-fretes').waitFor();
  // Frete da semente: entregue e pago, em nome da empresa. A empresa vê o valor pago,
  // nunca a comissão nem o valor do motorista.
  const frete = p.getByRole('listitem', { name: /^Frete Campinas/ }).first();
  await frete.getByText(/^R\$\s1\.500,00$/).waitFor({ timeout: 20000 });
  await frete.getByText('Recebido pelo Mercado Pago').waitFor();
  await frete.getByText(/A repassar ao motorista/).waitFor();
  if (await frete.getByText(/Taxa|comissão|1\.284/i).count()) throw new Error('a empresa viu a comissão ou o valor do motorista em Fretes');
  if (await p.getByText('Resumo de Serviços').count()) throw new Error('Serviços apareceu junto na aba Fretes');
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

await etapa('torre', 'Limpa os fretes de teste: simula, confirma com ZERAR e os fretes reais ficam (ADMIN-1)', async (p) => {
  await ir(p, '/admin');
  const mensagens = [];
  const responder = async (d) => { mensagens.push(d.message()); await (d.type() === 'prompt' ? d.accept('ZERAR') : d.accept()); };
  p.on('dialog', responder);
  try {
    await p.getByRole('button', { name: /Limpar fretes de teste/ }).click();
    for (let i = 0; i < 40 && mensagens.length < 2; i += 1) await p.waitForTimeout(500);
  } finally { p.off('dialog', responder); }
  if (!/2 frete\(s\) de teste/.test(mensagens[0] || '')) throw new Error(`simulação inesperada: ${mensagens[0]}`);
  if (!/2 frete\(s\) de teste apagado/.test(mensagens[1] || '')) throw new Error(`resultado inesperado: ${mensagens[1]}`);
  // Confere no emulador (acesso de dono, fora das regras): os de teste saíram, os reais ficaram.
  const existe = async (id) => (await fetch(`http://127.0.0.1:8080/v1/projects/demo-fretogo/databases/(default)/documents/fretes/${id}`, { headers: { Authorization: 'Bearer owner' } })).status === 200;
  for (const id of ['frete-demo-1', 'frete-demo-real-nao-pago']) if (!(await existe(id))) throw new Error(`frete real apagado: ${id}`);
  for (const id of ['frete-demo-qa-1', 'frete-demo-qa-2']) if (await existe(id)) throw new Error(`frete de teste ficou: ${id}`);
  return '2 de teste apagados; 2 reais preservados, inclusive o não pago';
});

await etapa('torre', 'Painel calculado pelo servidor: Serviços e Fretes separados, fretes de teste fora das contas (ADMIN-2)', async (p) => {
  await ir(p, '/admin');
  const painel = p.getByRole('region', { name: 'Visão geral da Torre' });
  await painel.waitFor({ timeout: 20000 });
  // Depois da limpeza: recalcula em vez de usar o guardado.
  await p.getByRole('button', { name: 'Este mês' }).click();
  await p.getByRole('button', { name: 'Atualizar números' }).click();
  await p.getByText('Recalculando…').waitFor({ state: 'detached', timeout: 30000 });
  const fretes = p.getByRole('region', { name: 'Fretes (transportadores e frotas)' });
  const numero = async (bloco, rotulo) => (await bloco.locator('div', { has: p.getByText(rotulo, { exact: true }) }).last().locator('dd').first().textContent()).replace(/\s/g, ' ');
  for (let i = 0; i < 30 && (await numero(fretes, 'Recebido (Mercado Pago)')) !== 'R$ 5.300,00'; i += 1) await p.waitForTimeout(500);
  // Semente: frete pago de R$ 3.800 e frete da empresa entregue de R$ 1.500 (comissão R$ 216, motorista R$ 1.284).
  const esperado = { 'Recebido (Mercado Pago)': 'R$ 5.300,00', 'Comissão FRETOGO dos fretes pagos': 'R$ 216,00', 'A repassar aos motoristas': 'R$ 1.284,00', 'Fretes de teste (fora das contas)': '0' };
  for (const [rotulo, valor] of Object.entries(esperado)) {
    const atual = await numero(fretes, rotulo);
    if (atual !== valor) throw new Error(`${rotulo}: esperado ${valor}, veio ${atual}`);
  }
  const servicos = p.getByRole('region', { name: 'Serviços (ajudante e motorista sem veículo)' });
  await servicos.getByText('Taxa FRETOGO (proposta, não cobrada)').waitFor();
  if (/Indisponível/.test(await painel.textContent())) throw new Error('algum número ficou indisponível');
  if (/R\$ 0,00/.test(await numero(servicos, 'Volume contratado'))) throw new Error('volume de Serviços zerado');
  // Financeiro por mercado: a Torre vê a comissão de Fretes.
  const fin = p.getByRole('region', { name: 'Financeiro da Torre' });
  await fin.getByRole('tab', { name: 'Fretes' }).click();
  await fin.getByRole('listitem', { name: /^Frete Campinas/ }).getByText(/Comissão FRETOGO/).waitFor({ timeout: 20000 });
  await painel.scrollIntoViewIfNeeded();
  return 'Recebido R$ 5.300,00; comissão R$ 216,00; a repassar R$ 1.284,00; testes fora';
});

await etapa('torre', '"Desde o início" diz de onde vêm os números (ADMIN-2b: sem resumos no demo, tudo ao vivo)', async (p) => {
  await p.getByRole('button', { name: 'Desde o início' }).click();
  await p.getByRole('button', { name: 'Atualizar números' }).click();
  await p.getByText('Recalculando…').waitFor({ state: 'detached', timeout: 30000 });
  await esperarTexto(p, 'Contado ao vivo sobre todos os registros');
  return 'frase da origem visível';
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
