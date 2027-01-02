// Roteiro real da homologação: contas fictícias e chamadas pelas mesmas portas do
// aplicativo (Authentication, Functions e Firestore com as regras publicadas).
// Nada aqui usa acesso de administrador nem grava direto no banco sem as regras.
//
//   node scripts/homologacao-real.mjs fase-a <pasta>   cadastros, segurança e bloqueios
//   node scripts/homologacao-real.mjs fase-b <pasta>   aprovações da Torre e ciclos (exige a
//                                                      permissão admin na conta torre-hml)
//
// Só aceita o projeto fretogo-homologacao. A senha das contas fica em
// HML_SENHA ou num arquivo fora do repositório (HML_SENHA_ARQUIVO), nunca no código.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const PROJETO = 'fretogo-homologacao';
export const NUMERO = '1019790136177';
const API_KEY = process.env.HML_API_KEY || 'AIzaSyA4lmmRvqhnworxTJeOtiHQUwUHXszs4ss';
const REGIAO = 'us-central1';
const FUNCOES = `https://${REGIAO}-${PROJETO}.cloudfunctions.net`;
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/(default)/documents`;
const AUTH = 'https://identitytoolkit.googleapis.com/v1';

export const PERFIS = ['torre', 'empresa', 'transportador', 'motorista', 'ajudante'];
export const email = (perfil) => `${perfil}-hml@exemplo.test`;
export const CNPJ_FICTICIO = '11222333000181';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('documento-ficticio-homologacao')]);
const daquiA = (dias) => new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
const TODOS_OS_DIAS = Object.fromEntries(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].map((d) => [d, [{ inicio: '06:00', fim: '18:00' }]]));

/** Vaga de ajudante completa e fictícia (mesmos campos do demo). */
export const vagaAjudante = (extra = {}) => ({
  titulo: 'Descarga de caminhão no CD (homologação)', descricao: 'Descarga de caixas e conferência da nota fiscal.',
  funcoes: ['carga_descarga'], quantidade: 2, cidade: 'São Paulo', uf: 'SP', local: { lat: -23.53, lng: -46.62 },
  inicio: daquiA(3), fim: daquiA(4), diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'], turno: { inicio: '07:00', fim: '16:00' },
  alimentacao: 'fornecida', transporte: 'vale_transporte', epis: ['bota', 'luva'], episFornecidos: true, segmento: 'logistica', esforco: 'intenso',
  requisitos: 'Experiência com carga e descarga.', valorDiaria: 150, endereco: 'Rua Fictícia da Homologação, 200', contato: 'Portaria (11) 0000-0001',
  ...extra,
});

/** Recusa qualquer destino que não seja a homologação. */
export function conferirDestino(projeto = PROJETO, chave = API_KEY) {
  if (projeto !== PROJETO) throw new Error(`Projeto recusado: ${projeto}. Este roteiro só roda em ${PROJETO}.`);
  if (/fretemax-4b257/.test(String(chave)) || !/^AIza[0-9A-Za-z_-]{35}$/.test(String(chave))) throw new Error('Chave de API inválida para a homologação.');
  return true;
}

function senha() {
  if (process.env.HML_SENHA) return process.env.HML_SENHA;
  const arq = process.env.HML_SENHA_ARQUIVO;
  if (!arq) throw new Error('Defina HML_SENHA ou HML_SENHA_ARQUIVO (arquivo fora do repositório).');
  if (!fs.existsSync(arq)) fs.writeFileSync(arq, crypto.randomBytes(18).toString('base64url'), { mode: 0o600 });
  return fs.readFileSync(arq, 'utf8').trim();
}

async function json(url, opcoes) {
  const r = await fetch(url, opcoes);
  const texto = await r.text();
  let corpo = {};
  try { corpo = texto ? JSON.parse(texto) : {}; } catch { corpo = { bruto: texto.slice(0, 200) }; }
  return { status: r.status, corpo };
}

const post = (url, corpo, token) => json(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(corpo),
});

/** Entra na conta; se ela ainda não existe, cria. Devolve { uid, token }. */
async function entrar(perfil, segredo) {
  let r = await post(`${AUTH}/accounts:signInWithPassword?key=${API_KEY}`, { email: email(perfil), password: segredo, returnSecureToken: true });
  let criada = false;
  if (r.corpo.error?.message === 'EMAIL_NOT_FOUND' || r.corpo.error?.message === 'INVALID_LOGIN_CREDENTIALS') {
    const c = await post(`${AUTH}/accounts:signUp?key=${API_KEY}`, { email: email(perfil), password: segredo, returnSecureToken: true });
    if (c.corpo.error) {
      if (c.corpo.error.message === 'EMAIL_EXISTS') throw new Error(`A conta ${email(perfil)} já existe com outra senha.`);
      throw new Error(`Criar ${perfil}: ${c.corpo.error.message}`);
    }
    r = c;
    criada = true;
  }
  if (r.corpo.error) throw new Error(`Entrar ${perfil}: ${r.corpo.error.message}`);
  return { uid: r.corpo.localId, token: r.corpo.idToken, refresh: r.corpo.refreshToken, criada };
}

/** Renova o token (para a permissão admin aparecer depois de concedida). */
async function renovar(conta) {
  const r = await json(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(conta.refresh)}`,
  });
  if (r.corpo.error) throw new Error(`Renovar: ${r.corpo.error.message}`);
  conta.token = r.corpo.id_token;
  conta.refresh = r.corpo.refresh_token;
  return conta;
}

export function claimsDoToken(token) {
  try { return JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8')); } catch { return {}; }
}

/** Chamada de Function "callable" igual à do SDK do app. */
export async function chamar(nome, dados, conta) {
  const r = await post(`${FUNCOES}/${nome}`, { data: dados ?? {} }, conta?.token);
  if (r.corpo.error) return { ok: false, http: r.status, codigo: r.corpo.error.status, mensagem: r.corpo.error.message };
  return { ok: true, http: r.status, resultado: r.corpo.result };
}

/** Valor JS → formato do Firestore REST (só os tipos usados aqui). */
export function campo(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(campo) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, campo(x)])) } };
}

const lerDoc = (caminho, conta) => json(`${FIRESTORE}/${caminho}`, { headers: { Authorization: `Bearer ${conta.token}` } });
const criarDoc = (colecao, id, dados, conta) => json(`${FIRESTORE}/${colecao}?documentId=${encodeURIComponent(id)}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${conta.token}` },
  body: JSON.stringify({ fields: Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, campo(v)])) }),
});

function relatorio(pasta) {
  const itens = [];
  return {
    itens,
    registrar(ciclo, verificacao, situacao, evidencia) {
      itens.push({ ciclo, verificacao, situacao, evidencia: String(evidencia ?? '').slice(0, 1200) });
      const marca = situacao === 'aprovado' ? 'OK ' : situacao === 'bloqueado' ? 'BLQ' : 'ERR';
      console.log(`[${marca}] ${ciclo} | ${verificacao} | ${String(evidencia ?? '').slice(0, 140)}`);
    },
    salvar(nome) {
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(path.join(pasta, nome), JSON.stringify({ projeto: PROJETO, quando: new Date().toISOString(), itens }, null, 2));
    },
  };
}

/** Espera recusa (permissão ou validação). */
function esperarRecusa(rel, ciclo, verificacao, r, codigos, motivo = null) {
  const ok = !r.ok && codigos.includes(r.codigo) && (!motivo || motivo.test(r.mensagem || ''));
  rel.registrar(ciclo, verificacao, ok ? 'aprovado' : 'reprovado', r.ok ? 'foi aceito (devia recusar)' : `${r.codigo}: ${r.mensagem}`);
  return ok;
}

function esperarSucesso(rel, ciclo, verificacao, r, detalhe = '') {
  rel.registrar(ciclo, verificacao, r.ok ? 'aprovado' : 'reprovado', r.ok ? (detalhe || 'ok') : `${r.codigo}: ${r.mensagem}`);
  return r.ok;
}

// E5-3a: repasse manual do dia trabalhado pelo motorista sem veículo.
// Pagamento da empresa simulado (só a homologação aceita); o Pix é fictício:
// nada é transferido, só o registro e a conferência são testados.
const COMPROVANTE = { contentType: 'application/pdf', conteudoBase64: Buffer.from('%PDF-1.4 comprovante ficticio da homologacao').toString('base64') };
async function cicloRepasse(rel, c, vagaId) {
  const C = 'Repasse manual';
  esperarRecusa(rel, 'Segurança', 'empresa não simula o próprio pagamento', await chamar('simularPagamentoEmpresa', { vagaId, uid: c.motorista.uid }, c.empresa), ['PERMISSION_DENIED']);
  const sim = await chamar('simularPagamentoEmpresa', { vagaId, uid: c.motorista.uid }, c.torre);
  if (!esperarSucesso(rel, C, 'Torre simula o pagamento da empresa (homologação)', sim, sim.ok ? JSON.stringify(sim.resultado) : '')) return;
  const listaE = await chamar('listarRepasses', { vagaId }, c.motorista);
  const meu = listaE.ok ? listaE.resultado.itens[0] : null;
  rel.registrar(C, 'dia trabalhado vira um pagamento', meu ? 'aprovado' : 'reprovado', meu ? `${meu.id.replace(/^[^_]+_[^_]+_/, 'dia ')} · ${meu.valorCentavos} centavos · ${meu.estado}` : JSON.stringify(listaE));
  if (!meu) return;
  rel.registrar(C, 'profissional não vê a taxa', meu.taxaCentavos === undefined ? 'aprovado' : 'reprovado', Object.keys(meu).join(','));
  esperarRecusa(rel, 'Segurança', 'motorista não aprova o próprio dia', await chamar('decidirDiaRepasse', { repasseId: meu.id, acao: 'aprovar' }, c.motorista), ['PERMISSION_DENIED']);
  esperarRecusa(rel, 'Segurança', 'empresa não lê a chave Pix', await chamar('lerDadosPagamento', { repasseId: meu.id, motivo: 'tentativa da empresa' }, c.empresa), ['PERMISSION_DENIED']);
  esperarSucesso(rel, C, 'empresa aprova o dia', await chamar('decidirDiaRepasse', { repasseId: meu.id, acao: 'aprovar' }, c.empresa));
  const semChave = await chamar('listarRepasses', { vagaId }, c.motorista);
  const dados = await chamar('lerDadosPagamento', {}, c.motorista);
  if (!dados.ok || !dados.resultado.existe) {
    rel.registrar(C, 'sem chave Pix o dia espera', semChave.ok && semChave.resultado.itens[0].estado === 'aguardando_dados_pagamento' ? 'aprovado' : 'reprovado', semChave.ok ? semChave.resultado.itens[0].estado : '');
  }
  // CPF fictício válido (gerador de teste), o mesmo do titular.
  esperarSucesso(rel, C, 'motorista cadastra a chave Pix', await chamar('salvarDadosPagamento', { tipoChave: 'cpf', chave: '52998224725', nomeTitular: 'Motorista Ficticio HML', documentoTitular: '52998224725' }, c.motorista));
  const fila = await chamar('listarRepasses', { todos: true, limite: 100 }, c.torre);
  const naFila = fila.ok ? fila.resultado.itens.find(i => i.id === meu.id) : null;
  rel.registrar(C, 'dia entra na fila da Torre', naFila && naFila.estado === 'pronto_para_repasse' ? 'aprovado' : 'reprovado', naFila ? `${naFila.estado} · Pix ${naFila.beneficiario?.chaveMascarada}` : JSON.stringify(fila).slice(0, 200));
  rel.registrar(C, 'fila não mostra a chave inteira', fila.ok && !JSON.stringify(fila.resultado).includes('52998224725') ? 'aprovado' : 'reprovado', 'lista sem a chave');
  esperarSucesso(rel, C, 'Torre lê a chave com motivo (auditado)', await chamar('lerDadosPagamento', { repasseId: meu.id, motivo: 'Pix manual da homologação' }, c.torre));
  const idPix = `EHML${Date.now()}`;
  const reg = (extra = {}) => chamar('registrarRepasseManual', { repasseId: meu.id, valorCentavos: meu.valorCentavos, dataHora: new Date().toISOString(), idTransacao: idPix, provedor: 'Banco fictício HML', comprovante: COMPROVANTE, ...extra }, c.torre);
  esperarRecusa(rel, 'Segurança', 'Pix com valor diferente do devido é recusado', await reg({ valorCentavos: meu.valorCentavos - 1 }), ['INVALID_ARGUMENT'], /igual ao devido/);
  esperarRecusa(rel, 'Segurança', 'motorista não registra Pix', await chamar('registrarRepasseManual', { repasseId: meu.id }, c.motorista), ['PERMISSION_DENIED']);
  esperarSucesso(rel, C, 'Torre registra o Pix manual com comprovante', await reg());
  esperarRecusa(rel, 'Segurança', 'segundo registro do mesmo dia é recusado', await reg({ idTransacao: `${idPix}X` }), ['FAILED_PRECONDITION'], /conferência/);
  const antes = await chamar('listarRepasses', { vagaId }, c.motorista);
  rel.registrar(C, 'profissional não vê "pago" antes da conferência', antes.ok && antes.resultado.itens[0].estado === 'em_processamento' ? 'aprovado' : 'reprovado', antes.ok ? antes.resultado.itens[0].texto : '');
  esperarSucesso(rel, C, 'Torre confere e marca pago', await chamar('conferirRepasseManual', { repasseId: meu.id, decisao: 'confirmar' }, c.torre));
  const depois = await chamar('listarRepasses', { vagaId }, c.motorista);
  rel.registrar(C, 'profissional vê pago e conferido', depois.ok && depois.resultado.itens[0].estado === 'pago' ? 'aprovado' : 'reprovado', depois.ok ? `${depois.resultado.itens[0].texto} · ${depois.resultado.itens[0].valorCentavos} centavos` : '');
  const comp = await chamar('lerComprovanteRepasse', { repasseId: meu.id }, c.motorista);
  rel.registrar(C, 'profissional abre o comprovante', comp.ok && Buffer.from(comp.resultado.conteudoBase64, 'base64').toString().startsWith('%PDF') ? 'aprovado' : 'reprovado', comp.ok ? comp.resultado.contentType : `${comp.codigo}`);
  esperarRecusa(rel, 'Segurança', 'dia pago não é pago de novo', await reg({ idTransacao: `${idPix}Y` }), ['FAILED_PRECONDITION'], /já foi pago/);
}

async function contas(rel) {
  const segredo = senha();
  const c = {};
  for (const p of PERFIS) {
    c[p] = await entrar(p, segredo);
    rel.registrar('Autenticação', `conta ${p}`, 'aprovado', `${c[p].criada ? 'criada' : 'já existia'}; login por e-mail ok`);
  }
  return c;
}

async function faseA(pasta) {
  conferirDestino();
  const rel = relatorio(pasta);
  const c = await contas(rel);

  // Autenticação: senha errada e recuperação de acesso.
  const errada = await post(`${AUTH}/accounts:signInWithPassword?key=${API_KEY}`, { email: email('ajudante'), password: 'senha-errada-de-teste', returnSecureToken: true });
  rel.registrar('Autenticação', 'senha errada é recusada', errada.corpo.error ? 'aprovado' : 'reprovado', errada.corpo.error?.message || 'entrou');
  const rec = await post(`${AUTH}/accounts:sendOobCode?key=${API_KEY}`, { requestType: 'PASSWORD_RESET', email: email('ajudante') });
  rel.registrar('Autenticação', 'recuperação de senha (envio do e-mail)', rec.corpo.error ? 'reprovado' : 'aprovado', rec.corpo.error?.message || `pedido aceito para ${rec.corpo.email}`);

  // Sem login.
  esperarRecusa(rel, 'Segurança', 'Function sem login', await chamar('painelTorre', {}, null), ['UNAUTHENTICATED']);

  // Cadastro único.
  // Conta só deste teste: nunca conclui o cadastro, então continua "nova" em toda rodada.
  const semTermos = await entrar('sem-termos', senha());
  esperarRecusa(rel, 'Cadastro', 'primeiro cadastro sem aceitar os termos', await chamar('registrarUsuario', { nome: 'Teste Sem Termos', telefone: '11988887777' }, semTermos), ['FAILED_PRECONDITION']);
  const nomes = { torre: 'Torre Homologação', empresa: 'Empresa Homologação', transportador: 'Transportador Homologação', motorista: 'Motorista Homologação', ajudante: 'Ajudante Homologação' };
  for (const p of PERFIS) esperarSucesso(rel, 'Cadastro', `cadastro único: ${p}`, await chamar('registrarUsuario', { nome: nomes[p], telefone: '11988887777', aceiteTermos: true }, c[p]));
  const usuarioAlheio = await lerDoc(`usuarios/${c.empresa.uid}`, c.ajudante);
  rel.registrar('Segurança', 'ajudante não lê o cadastro da empresa', usuarioAlheio.status === 403 ? 'aprovado' : 'reprovado', `HTTP ${usuarioAlheio.status}`);
  const proprio = await lerDoc(`usuarios/${c.ajudante.uid}`, c.ajudante);
  rel.registrar('Segurança', 'cada um lê o próprio cadastro', proprio.status === 200 ? 'aprovado' : 'reprovado', `HTTP ${proprio.status}`);

  // Empresa com as quatro capacidades (Fretes e Serviços na mesma conta).
  const usuarioEmpresa = await lerDoc(`usuarios/${c.empresa.uid}`, c.empresa);
  const orgs = usuarioEmpresa.corpo.fields?.organizacoesIds?.arrayValue?.values?.map((v) => v.stringValue) || [];
  let organizacaoId = orgs[0];
  if (!organizacaoId) {
    const r = await chamar('criarOrganizacao', { organizacao: {
      razaoSocial: 'Distribuidora Homologação Ltda (fictícia)', tipoDocumento: 'CNPJ', documento: CNPJ_FICTICIO, telefone: '1133334444',
      capacidades: { contrataFrete: true, contrataMotorista: true, contrataAjudante: true, prestaFrete: true },
    } }, c.empresa);
    esperarSucesso(rel, 'Empresa', 'criar empresa com as quatro capacidades', r);
    organizacaoId = r.resultado?.organizacaoId;
  } else rel.registrar('Empresa', 'criar empresa com as quatro capacidades', 'aprovado', 'já criada numa rodada anterior');
  esperarRecusa(rel, 'Empresa', 'mesmo CNPJ não cria outra empresa', await chamar('criarOrganizacao', { organizacao: {
    razaoSocial: 'Cópia', tipoDocumento: 'CNPJ', documento: CNPJ_FICTICIO, telefone: '1133334444', capacidades: { contrataAjudante: true },
  } }, c.ajudante), ['ALREADY_EXISTS']);
  const docEmpresa = await chamar('enviarDocumentoVerificacao', { tipo: 'cartao_cnpj', contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, c.empresa);
  esperarSucesso(rel, 'Empresa', 'enviar documento (Storage privado)', docEmpresa, docEmpresa.ok ? 'arquivo guardado; o app recebe só o caminho' : '');
  if (docEmpresa.ok && organizacaoId) {
    const pedido = await chamar('solicitarVerificacao', { alvo: { tipo: 'organizacao', id: organizacaoId }, documentos: [{ tipo: 'cartao_cnpj', caminho: docEmpresa.resultado.caminho }] }, c.empresa);
    if (pedido.ok || pedido.codigo === 'ALREADY_EXISTS' || pedido.codigo === 'FAILED_PRECONDITION') rel.registrar('Empresa', 'pedir verificação à Torre', 'aprovado', pedido.ok ? 'na fila' : pedido.mensagem);
    else esperarSucesso(rel, 'Empresa', 'pedir verificação à Torre', pedido);
  }

  // Ajudante (Serviços).
  esperarSucesso(rel, 'Ajudante', 'perfil: funções, região, raio e disponibilidade', await chamar('salvarPerfilPrestador', { perfil: {
    funcoes: ['carga_descarga', 'conferente'], regiao: { cidade: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63 }, raioKm: 30,
    disponibilidade: TODOS_OS_DIAS, preferencias: { transporte: 'publico', alimentacao: 'indiferente' },
  } }, c.ajudante));
  const docAjudante = await chamar('enviarDocumentoVerificacao', { tipo: 'documento_identidade', contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, c.ajudante);
  esperarSucesso(rel, 'Ajudante', 'enviar documento', docAjudante);
  if (docAjudante.ok) {
    const p = await chamar('solicitarVerificacao', { alvo: { tipo: 'prestador', id: c.ajudante.uid }, documentos: [{ tipo: 'documento_identidade', caminho: docAjudante.resultado.caminho }] }, c.ajudante);
    rel.registrar('Ajudante', 'pedir verificação à Torre', p.ok || p.codigo === 'ALREADY_EXISTS' || p.codigo === 'FAILED_PRECONDITION' ? 'aprovado' : 'reprovado', p.ok ? 'na fila' : `${p.codigo}: ${p.mensagem}`);
  }
  esperarRecusa(rel, 'Segurança', 'ajudante não abre o painel da Torre', await chamar('painelTorre', {}, c.ajudante), ['PERMISSION_DENIED']);
  if (organizacaoId) esperarRecusa(rel, 'Segurança', 'ajudante não publica vaga da empresa (vaga completa)', await chamar('publicarVagaAjudante', { organizacaoId, vaga: vagaAjudante() }, c.ajudante), ['PERMISSION_DENIED']);

  // Motorista sem veículo (Serviços).
  const cnh = await chamar('enviarDocumentoVerificacao', { tipo: 'cnh', contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, c.motorista);
  esperarSucesso(rel, 'Motorista sem veículo', 'enviar foto da CNH', cnh);
  if (cnh.ok) esperarSucesso(rel, 'Motorista sem veículo', 'perfil com CNH E, experiência e região', await chamar('salvarPerfilMotoristaSemVeiculo', { perfil: {
    cnh: { categoria: 'E', validade: daquiA(900), ear: true }, experienciaAnos: 6, categoriasExperiencia: ['truck', 'carreta'],
    regiao: { cidade: 'Guarulhos', uf: 'SP' }, raioKm: 300, dias: ['seg', 'ter', 'qua', 'qui', 'sex'],
  }, documentos: [{ tipo: 'cnh', caminho: cnh.resultado.caminho }] }, c.motorista));

  // Transportador com veículo (Fretes): cadastro pelo app atual (regras do Firestore).
  const atual = await lerDoc(`motoristas_cadastros/${c.transportador.uid}`, c.transportador);
  if (atual.status === 404) {
    const tentativa = await criarDoc('motoristas_cadastros', c.transportador.uid, { uid: c.transportador.uid, nome: 'Transportador Homologação', status: 'aprovado' }, c.transportador);
    rel.registrar('Segurança', 'transportador não se aprova sozinho', tentativa.status === 403 ? 'aprovado' : 'reprovado', `HTTP ${tentativa.status}`);
    const cad = await criarDoc('motoristas_cadastros', c.transportador.uid, {
      uid: c.transportador.uid, nome: 'Transportador Homologação', whatsapp: '11977776666', categoria: 'truck', placa: 'HML1A23', status: 'pendente',
    }, c.transportador);
    rel.registrar('Transportador', 'cadastro com veículo (fica pendente)', cad.status === 200 ? 'aprovado' : 'reprovado', `HTTP ${cad.status}`);
  } else rel.registrar('Transportador', 'cadastro com veículo (fica pendente)', atual.status === 200 ? 'aprovado' : 'reprovado', 'já existia');

  // Fretes: a cotação depende do Google Maps no servidor.
  const cot = await chamar('calcularRotaB2B', { origem: { lat: -23.5614, lng: -46.6559 }, entregas: [{ lat: -25.4284, lng: -49.2733 }] }, c.empresa);
  rel.registrar('Fretes', 'cotação da viagem (distância pelo Maps)', cot.ok ? 'aprovado' : 'bloqueado', cot.ok ? JSON.stringify(cot.resultado).slice(0, 200) : `${cot.codigo}: ${cot.mensagem}`);

  // Feed do ajudante (consulta permitida pelas regras).
  const filtro = (campoNome, valor) => ({ fieldFilter: { field: { fieldPath: campoNome }, op: 'EQUAL', value: campo(valor) } });
  const consulta = (filtros) => json(`${FIRESTORE}:runQuery`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.ajudante.token}` },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'vagas' }], where: { compositeFilter: { op: 'AND', filters: filtros } }, limit: 50 } }),
  });
  const feed = await consulta([filtro('status', 'aberta'), filtro('atividadeExigida', 'prestador')]);
  rel.registrar('Ajudante', 'feed de vagas abertas (regras do Firestore)', feed.status === 200 ? 'aprovado' : 'reprovado', `HTTP ${feed.status}, ${Array.isArray(feed.corpo) ? feed.corpo.filter((x) => x.document).length : 0} vaga(s)`);
  const feedAberto = await consulta([filtro('status', 'aberta')]);
  rel.registrar('Segurança', 'feed sem filtro de atividade é recusado', feedAberto.status === 403 ? 'aprovado' : 'reprovado', `HTTP ${feedAberto.status}`);

  // Torre: a permissão admin é dada fora daqui (Cloud Shell), só na homologação.
  const claims = claimsDoToken((await renovar(c.torre)).token);
  rel.registrar('Torre', 'conta da Torre com permissão admin', claims.admin === true ? 'aprovado' : 'bloqueado', claims.admin === true ? 'admin: true' : `uid ${c.torre.uid}: falta conceder admin (só na homologação)`);

  rel.salvar('fase-a.json');
  const resumo = rel.itens.reduce((m, i) => ({ ...m, [i.situacao]: (m[i.situacao] || 0) + 1 }), {});
  console.log(`\nResumo: ${JSON.stringify(resumo)}`);
  return rel.itens;
}


/** Data de hoje no fuso de São Paulo (o servidor usa o mesmo fuso). */
export const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const LOCAL = { lat: -23.5302, lng: -46.6203 };
const FOTO = { contentType: 'image/jpeg', conteudoBase64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]).toString('base64') };

async function faseB(pasta) {
  conferirDestino();
  const rel = relatorio(pasta);
  const c = await contas(rel);
  await renovar(c.torre);
  if (claimsDoToken(c.torre.token).admin !== true) {
    rel.registrar('Torre', 'conta da Torre com permissão admin', 'bloqueado', `uid ${c.torre.uid}: conceda admin só na homologação e rode de novo`);
    rel.salvar('fase-b.json');
    return rel.itens;
  }
  rel.registrar('Torre', 'conta da Torre com permissão admin', 'aprovado', 'admin: true');
  esperarSucesso(rel, 'Torre', 'painel do servidor', await chamar('painelTorre', {}, c.torre));

  // Fila de verificações (mesma consulta da tela da Torre).
  const fila = await json(`${FIRESTORE}:runQuery`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.torre.token}` },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'verificacoes' }], where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: campo('pendente') } }, limit: 50 } }),
  });
  const pendentes = (Array.isArray(fila.corpo) ? fila.corpo : []).filter((x) => x.document).map((x) => ({
    id: x.document.name.split('/').pop(), tipo: x.document.fields?.alvo?.mapValue?.fields?.tipo?.stringValue, alvoId: x.document.fields?.alvo?.mapValue?.fields?.id?.stringValue,
  }));
  rel.registrar('Torre', 'fila de verificações', fila.status === 200 ? 'aprovado' : 'reprovado', `HTTP ${fila.status}, ${pendentes.length} pendente(s)`);
  const nossos = new Set([c.empresa.uid, c.ajudante.uid, c.motorista.uid]);
  for (const v of pendentes) {
    const daEmpresa = v.tipo === 'organizacao';
    if (!daEmpresa && !nossos.has(v.alvoId)) continue;
    esperarSucesso(rel, 'Torre', `aprovar ${v.tipo}`, await chamar('decidirVerificacao', { verificacaoId: v.id, decisao: 'aprovada' }, c.torre));
  }
  esperarRecusa(rel, 'Segurança', 'empresa não decide verificação', await chamar('decidirVerificacao', { verificacaoId: 'qualquer', decisao: 'aprovada' }, c.empresa), ['PERMISSION_DENIED']);
  const transp = await chamar('decidirCadastroMotorista', { uid: c.transportador.uid, decisao: 'aprovado' }, c.torre);
  const cadTransp = await lerDoc(`motoristas_cadastros/${c.transportador.uid}`, c.transportador);
  const statusTransp = cadTransp.corpo.fields?.status?.stringValue;
  rel.registrar('Transportador', 'Torre aprova o cadastro com veículo', statusTransp === 'aprovado' ? 'aprovado' : 'reprovado',
    transp.ok ? 'aprovado agora' : `status ${statusTransp} (${transp.mensagem})`);

  const usuarioEmpresa = await lerDoc(`usuarios/${c.empresa.uid}`, c.empresa);
  const organizacaoId = usuarioEmpresa.corpo.fields?.organizacoesIds?.arrayValue?.values?.[0]?.stringValue;
  if (!organizacaoId) { rel.registrar('Empresa', 'empresa da fase A', 'reprovado', 'não encontrada'); rel.salvar('fase-b.json'); return rel.itens; }

  // Serviços: ajudante, contrato de hoje (dia inteiro) para executar presença e conclusão.
  const hoje = hojeSP();
  // O ajudante amplia a disponibilidade pelo próprio perfil (o contrato de teste vale o dia inteiro).
  esperarSucesso(rel, 'Ajudante', 'atualizar disponibilidade (dia inteiro)', await chamar('salvarPerfilPrestador', { perfil: {
    funcoes: ['carga_descarga', 'conferente'], regiao: { cidade: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63 }, raioKm: 30,
    disponibilidade: Object.fromEntries(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].map((d) => [d, [{ inicio: '00:00', fim: '23:59' }]])),
    preferencias: { transporte: 'publico', alimentacao: 'indiferente' },
  } }, c.ajudante));
  const va = await chamar('publicarVagaAjudante', { organizacaoId, vaga: vagaAjudante({ titulo: `Descarga hoje (homologação ${hoje})`, inicio: hoje, fim: hoje, turno: { inicio: '00:00', fim: '23:59' }, quantidade: 1 }) }, c.empresa);
  esperarSucesso(rel, 'Ajudante', 'empresa publica vaga de ajudante', va);
  const vagaA = va.resultado?.vagaId;
  if (vagaA) {
    esperarRecusa(rel, 'Segurança', 'motorista sem veículo não se candidata a vaga de ajudante', await chamar('candidatarVagaAjudante', { vagaId: vagaA }, c.motorista), ['FAILED_PRECONDITION', 'PERMISSION_DENIED']);
    esperarSucesso(rel, 'Ajudante', 'candidatura', await chamar('candidatarVagaAjudante', { vagaId: vagaA }, c.ajudante));
    esperarSucesso(rel, 'Ajudante', 'empresa seleciona (gera o contrato v1)', await chamar('decidirCandidaturaAjudante', { vagaId: vagaA, uid: c.ajudante.uid, decisao: 'selecionar' }, c.empresa));
    const lido = await chamar('lerContratoDigital', { vagaId: vagaA, uid: c.ajudante.uid }, c.empresa);
    esperarSucesso(rel, 'Ajudante', 'contrato em PDF gerado', lido, lido.ok ? `versão ${lido.resultado.contrato?.versao}, hash ${String(lido.resultado.contrato?.hash).slice(0, 12)}` : '');
    if (lido.ok) {
      const { versao, hash } = lido.resultado.contrato;
      esperarRecusa(rel, 'Segurança', 'assinatura com hash diferente é recusada', await chamar('assinarContratoDigital', { vagaId: vagaA, uid: c.ajudante.uid, versao, hash: '0'.repeat(64), aceite: true }, c.empresa), ['FAILED_PRECONDITION', 'INVALID_ARGUMENT', 'ABORTED']);
      esperarSucesso(rel, 'Ajudante', 'empresa assina', await chamar('assinarContratoDigital', { vagaId: vagaA, uid: c.ajudante.uid, versao, hash, aceite: true }, c.empresa));
      esperarSucesso(rel, 'Ajudante', 'ajudante assina (contrato confirmado)', await chamar('assinarContratoDigital', { vagaId: vagaA, versao, hash, aceite: true }, c.ajudante));
    }
    esperarSucesso(rel, 'Ajudante', 'empresa marca o ponto de chegada', await chamar('definirPontoChegada', { vagaId: vagaA, ponto: { ...LOCAL, origem: 'endereco' } }, c.empresa));
    const pin = await chamar('gerarPinPresenca', { vagaId: vagaA, uid: c.ajudante.uid }, c.empresa);
    esperarSucesso(rel, 'Ajudante', 'empresa gera o PIN do dia', pin, pin.ok ? 'PIN gerado (não registrado no relatório)' : '');
    esperarRecusa(rel, 'Segurança', 'entrada longe do local é recusada', await chamar('registrarPresenca', { vagaId: vagaA, tipo: 'entrada', posicao: { lat: -23.60, lng: -46.70, precisao: 10 }, foto: FOTO, pin: pin.resultado?.pin }, c.ajudante), ['FAILED_PRECONDITION', 'INVALID_ARGUMENT'], /do local do serviço/);
    esperarRecusa(rel, 'Segurança', 'saída sem entrada é recusada', await chamar('registrarPresenca', { vagaId: vagaA, tipo: 'saida', posicao: { ...LOCAL, precisao: 10 } }, c.ajudante), ['FAILED_PRECONDITION'], /antes da saída/);
    esperarRecusa(rel, 'Segurança', 'PIN errado é recusado', await chamar('registrarPresenca', { vagaId: vagaA, tipo: 'entrada', posicao: { ...LOCAL, precisao: 10 }, foto: FOTO, pin: '000000' }, c.ajudante), ['FAILED_PRECONDITION', 'INVALID_ARGUMENT', 'PERMISSION_DENIED'], /PIN incorreto/);
    esperarSucesso(rel, 'Ajudante', 'entrada com foto, GPS e PIN', await chamar('registrarPresenca', { vagaId: vagaA, tipo: 'entrada', posicao: { ...LOCAL, precisao: 10 }, foto: FOTO, pin: pin.resultado?.pin }, c.ajudante));
    esperarRecusa(rel, 'Segurança', 'entrada repetida é recusada', await chamar('registrarPresenca', { vagaId: vagaA, tipo: 'entrada', posicao: { ...LOCAL, precisao: 10 }, foto: FOTO, pin: pin.resultado?.pin }, c.ajudante), ['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'INVALID_ARGUMENT'], /já foi registrada/);
    esperarSucesso(rel, 'Ajudante', 'saída com GPS', await chamar('registrarPresenca', { vagaId: vagaA, tipo: 'saida', posicao: { ...LOCAL, precisao: 10 } }, c.ajudante));
    esperarSucesso(rel, 'Ajudante', 'empresa conclui', await chamar('concluirContratacao', { vagaId: vagaA, uid: c.ajudante.uid }, c.empresa));
    esperarSucesso(rel, 'Ajudante', 'ajudante avalia a empresa', await chamar('avaliarContratacao', { vagaId: vagaA, nota: 5 }, c.ajudante));
    esperarSucesso(rel, 'Ajudante', 'empresa avalia o ajudante', await chamar('avaliarContratacao', { vagaId: vagaA, uid: c.ajudante.uid, nota: 5 }, c.empresa));
    const extProf = await chamar('lerExtratoContrato', { vagaId: vagaA }, c.ajudante);
    esperarSucesso(rel, 'Financeiro', 'extrato do ajudante (só o valor dele)', extProf, extProf.ok ? JSON.stringify(extProf.resultado.extrato) : '');
    const extEmp = await chamar('lerExtratoContrato', { vagaId: vagaA, uid: c.ajudante.uid }, c.empresa);
    esperarSucesso(rel, 'Financeiro', 'extrato da empresa (taxa proposta, cobrança desligada)', extEmp, extEmp.ok ? JSON.stringify(extEmp.resultado.extrato) : '');
  }

  // Serviços: motorista sem veículo (feed e contrato próprios). Se a data chocar com um
  // contrato confirmado de rodada anterior, a recusa da agenda é conferida e a vaga é cancelada.
  const vagaMotorista = (ini) => ({
    titulo: `Motorista de carreta (homologação ${hoje})`, descricao: 'Carga seca, rota fictícia.',
    veiculo: { categoria: 'carreta', composicao: 'cavalo_semirreboque', pbtKg: 45000 }, cidade: 'Guarulhos', uf: 'SP',
    // Primeira tentativa: hoje, dia inteiro (a presença só é aceita no dia do trabalho).
    inicio: ini === 0 ? hoje : daquiA(ini), fim: ini === 0 ? hoje : daquiA(ini + 1),
    horario: ini === 0 ? { inicio: '00:00', fim: '23:59' } : { inicio: '06:00', fim: '18:00' },
    quantidade: 1, experienciaMinimaAnos: 2, valorDiaria: 200,
    endereco: 'Rua do CD Fictício, 100, Guarulhos', contato: 'Portaria (11) 0000-0000',
  });
  let vagaM = null;
  let vagaMHoje = false;
  for (let tentativa = 0, ini = 0; tentativa < 8 && !vagaM; tentativa++, ini += 3) {
    const vm = await chamar('publicarVagaMotorista', { organizacaoId, vaga: vagaMotorista(ini) }, c.empresa);
    if (!esperarSucesso(rel, 'Motorista sem veículo', `empresa publica vaga de motorista (${daquiA(ini)})`, vm)) break;
    const id = vm.resultado.vagaId;
    if (tentativa === 0) esperarRecusa(rel, 'Segurança', 'ajudante não se candidata a vaga de motorista', await chamar('candidatarVagaMotorista', { vagaId: id }, c.ajudante), ['FAILED_PRECONDITION', 'PERMISSION_DENIED'], /cadastro de motorista/);
    const cand = await chamar('candidatarVagaMotorista', { vagaId: id }, c.motorista);
    if (!cand.ok && /contrato confirmado/.test(cand.mensagem || '')) {
      esperarRecusa(rel, 'Segurança', 'agenda recusa candidatura que choca com contrato confirmado', cand, ['FAILED_PRECONDITION'], /contrato confirmado/);
      esperarSucesso(rel, 'Motorista sem veículo', 'empresa cancela a vaga que chocou', await chamar('cancelarVagaMotorista', { vagaId: id }, c.empresa));
      continue;
    }
    esperarSucesso(rel, 'Motorista sem veículo', 'candidatura (CNH E aprovada)', cand);
    if (cand.ok) { vagaM = id; vagaMHoje = ini === 0; }
  }
  if (vagaM) {
    esperarSucesso(rel, 'Motorista sem veículo', 'empresa seleciona', await chamar('decidirCandidaturaMotorista', { vagaId: vagaM, uid: c.motorista.uid, decisao: 'selecionar' }, c.empresa));
    const lido = await chamar('lerContratoDigital', { vagaId: vagaM, uid: c.motorista.uid }, c.empresa);
    esperarSucesso(rel, 'Motorista sem veículo', 'contrato em PDF gerado', lido, lido.ok ? `versão ${lido.resultado.contrato?.versao}` : '');
    if (lido.ok) {
      const { versao, hash } = lido.resultado.contrato;
      esperarRecusa(rel, 'Segurança', 'profissional não assina antes da empresa', await chamar('assinarContratoDigital', { vagaId: vagaM, versao, hash, aceite: true }, c.motorista), ['FAILED_PRECONDITION']);
      esperarSucesso(rel, 'Motorista sem veículo', 'empresa assina', await chamar('assinarContratoDigital', { vagaId: vagaM, uid: c.motorista.uid, versao, hash, aceite: true }, c.empresa));
      esperarSucesso(rel, 'Motorista sem veículo', 'motorista assina (contrato confirmado)', await chamar('assinarContratoDigital', { vagaId: vagaM, versao, hash, aceite: true }, c.motorista));
      if (vagaMHoje) {
        // Mesmo ciclo de presença do ajudante, agora pelo motorista sem veículo.
        esperarSucesso(rel, 'Motorista sem veículo', 'empresa marca o ponto de chegada', await chamar('definirPontoChegada', { vagaId: vagaM, ponto: { ...LOCAL, origem: 'endereco' } }, c.empresa));
        const pinM = await chamar('gerarPinPresenca', { vagaId: vagaM, uid: c.motorista.uid }, c.empresa);
        esperarSucesso(rel, 'Motorista sem veículo', 'empresa gera o PIN do dia', pinM);
        esperarRecusa(rel, 'Segurança', 'motorista: entrada sem foto é recusada', await chamar('registrarPresenca', { vagaId: vagaM, tipo: 'entrada', posicao: { ...LOCAL, precisao: 10 }, pin: pinM.resultado?.pin }, c.motorista), ['FAILED_PRECONDITION', 'INVALID_ARGUMENT'], /foto/i);
        esperarRecusa(rel, 'Segurança', 'motorista: conclusão antes da saída é recusada', await chamar('concluirContratacao', { vagaId: vagaM, uid: c.motorista.uid }, c.empresa), ['FAILED_PRECONDITION']);
        esperarSucesso(rel, 'Motorista sem veículo', 'entrada com foto, GPS e PIN', await chamar('registrarPresenca', { vagaId: vagaM, tipo: 'entrada', posicao: { ...LOCAL, precisao: 10 }, foto: FOTO, pin: pinM.resultado?.pin }, c.motorista));
        esperarSucesso(rel, 'Motorista sem veículo', 'saída com GPS', await chamar('registrarPresenca', { vagaId: vagaM, tipo: 'saida', posicao: { ...LOCAL, precisao: 10 } }, c.motorista));
        esperarSucesso(rel, 'Motorista sem veículo', 'empresa conclui', await chamar('concluirContratacao', { vagaId: vagaM, uid: c.motorista.uid }, c.empresa));
        esperarSucesso(rel, 'Motorista sem veículo', 'empresa avalia o motorista', await chamar('avaliarContratacao', { vagaId: vagaM, uid: c.motorista.uid, nota: 5 }, c.empresa));
        esperarSucesso(rel, 'Motorista sem veículo', 'motorista avalia a empresa', await chamar('avaliarContratacao', { vagaId: vagaM, nota: 4 }, c.motorista));
      } else {
        rel.registrar('Motorista sem veículo', 'presença e conclusão', 'bloqueado', 'só a data de hoje permite registrar presença; a vaga de hoje chocou com a agenda');
      }
      const ext = await chamar('lerExtratoContrato', { vagaId: vagaM }, c.motorista);
      esperarSucesso(rel, 'Financeiro', 'extrato do motorista sem veículo (profissional)', ext, ext.ok ? JSON.stringify(ext.resultado || {}) : '');
      const extE = await chamar('lerExtratoContrato', { vagaId: vagaM, uid: c.motorista.uid }, c.empresa);
      esperarSucesso(rel, 'Financeiro', 'extrato do motorista sem veículo (empresa)', extE, extE.ok ? JSON.stringify(extE.resultado || {}) : '');
      if (vagaMHoje) await cicloRepasse(rel, c, vagaM);
    }
  }

  // Fretes: depende da cotação (Maps no servidor).
  const cot = await chamar('calcularRotaB2B', { origem: { lat: -23.5614, lng: -46.6559 }, entregas: [{ lat: -25.4284, lng: -49.2733 }] }, c.empresa);
  rel.registrar('Fretes', 'cotação, publicação, oferta, aceite, PIN, entrega', cot.ok ? 'aprovado' : 'bloqueado', cot.ok ? 'cotação ok (ciclo de Fretes a seguir)' : `${cot.codigo}: ${cot.mensagem}`);

  rel.salvar('fase-b.json');
  const resumo = rel.itens.reduce((m, i) => ({ ...m, [i.situacao]: (m[i.situacao] || 0) + 1 }), {});
  console.log(`\nResumo: ${JSON.stringify(resumo)}`);
  return rel.itens;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [fase, pasta = 'homologacao-real'] = process.argv.slice(2);
  const rodar = { 'fase-a': faseA, 'fase-b': faseB }[fase];
  if (!rodar) { console.error('Uso: node scripts/homologacao-real.mjs fase-a|fase-b <pasta>'); process.exit(1); }
  rodar(pasta).catch((e) => { console.error(`Falhou: ${e.message}`); process.exitCode = 1; });
}
