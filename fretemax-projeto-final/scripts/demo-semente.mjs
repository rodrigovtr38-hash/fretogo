// =========================================================
// Dados fictícios do ambiente de demonstração (npm run demo).
// Roda SOMENTE contra os emuladores (projeto demo-fretogo): recusa-se a
// continuar se algum emulador não estiver configurado. Usa as próprias
// Cloud Functions (mesmo código da produção) para criar cada cadastro,
// então os dados têm exatamente o formato que o app espera.
// =========================================================

import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const PROJECT_ID = 'demo-fretogo';
for (const v of ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST']) {
  if (!process.env[v]) {
    console.error(`[demo] ${v} ausente: este script só roda dentro de "npm run demo" (emuladores).`);
    process.exit(1);
  }
}
if ((process.env.GCLOUD_PROJECT || PROJECT_ID) !== PROJECT_ID) {
  console.error('[demo] Projeto diferente de demo-fretogo: abortado.');
  process.exit(1);
}
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.APP_SECRET = process.env.APP_SECRET || 'segredo-ficticio-apenas-para-demo';
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: PROJECT_ID, storageBucket: `${PROJECT_ID}.appspot.com` });

const aqui = path.dirname(fileURLToPath(import.meta.url));
const requireFn = createRequire(path.resolve(aqui, '../functions/index.js'));
const fns = requireFn('./index.js');
const admin = requireFn('firebase-admin');
const db = admin.firestore();

const SENHA = 'fretogo-demo';
const CNPJ = '11222333000181';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('documento-ficticio-demo')]);
const email = (uid) => `${uid}@exemplo.test`;
const ctx = (uid, token = {}) => ({ auth: { uid, token: { email: email(uid), email_verified: true, ...token } } });
const TORRE = ctx('torre-demo', { admin: true });
const daquiA = (dias) => new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
const passo = (t) => console.log(`[demo] ${t}`);

async function limpar() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: 'DELETE' });
}

async function conta(uid, nome, claims) {
  await admin.auth().createUser({ uid, email: email(uid), password: SENHA, displayName: nome, emailVerified: true });
  if (claims) await admin.auth().setCustomUserClaims(uid, claims);
}

const registrar = (uid, nome) => fns.registrarUsuario.run({ nome, telefone: '11988887777', aceiteTermos: true }, ctx(uid));

async function documento(uid, tipo) {
  const r = await fns.enviarDocumentoVerificacao.run({ tipo, contentType: 'image/jpeg', conteudoBase64: JPEG.toString('base64') }, ctx(uid));
  return { tipo, caminho: r.caminho };
}

const TODOS_OS_DIAS = Object.fromEntries(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].map((d) => [d, [{ inicio: '06:00', fim: '18:00' }]]));

/** CONT-1: empresa e profissional assinam a versão 1 (a assinatura confirma a contratação). */
async function assinarContrato(vagaId, profissional, empresa) {
  const { contrato } = await fns.lerContratoDigital.run({ vagaId, uid: profissional }, ctx(empresa));
  await fns.assinarContratoDigital.run({ vagaId, uid: profissional, versao: contrato.versao, hash: contrato.hash, aceite: true }, ctx(empresa));
  await fns.assinarContratoDigital.run({ vagaId, versao: contrato.versao, hash: contrato.hash, aceite: true }, ctx(profissional));
}

async function main() {
  await limpar();

  passo('Contas fictícias');
  await conta('torre-demo', 'Torre Demo', { admin: true });
  await conta('empresa-demo', 'Ana Empresa (demo)');
  await conta('transportador-demo', 'Bruno Transportador (demo)');
  await conta('motorista-demo', 'Carla Motorista (demo)');
  await conta('ajudante-demo', 'Diego Ajudante (demo)');

  passo('Transportador com veículo: cadastro aprovado no app atual');
  await db.doc('motoristas_cadastros/transportador-demo').set({
    uid: 'transportador-demo', nome: 'Bruno Transportador (demo)', whatsapp: '11977776666', categoria: 'truck',
    placa: 'DEM0A00', status: 'aprovado', online: false, criadoEm: admin.firestore.FieldValue.serverTimestamp(),
  });

  passo('Cadastro único de cada pessoa');
  await registrar('transportador-demo', 'Bruno Transportador (demo)');
  await registrar('empresa-demo', 'Ana Empresa (demo)');
  await registrar('motorista-demo', 'Carla Motorista (demo)');
  await registrar('ajudante-demo', 'Diego Ajudante (demo)');
  // UX-4b: a Torre também tem o cadastro básico; sem ele o /inicio pede "Complete seu cadastro".
  await registrar('torre-demo', 'Torre Demo');

  passo('Empresa com as quatro capacidades, aprovada');
  const { organizacaoId } = await fns.criarOrganizacao.run({
    organizacao: {
      razaoSocial: 'Distribuidora Exemplo Ltda (demo)', tipoDocumento: 'CNPJ', documento: CNPJ, telefone: '1133334444',
      capacidades: { contrataFrete: true, contrataMotorista: true, contrataAjudante: true, prestaFrete: true },
    },
  }, ctx('empresa-demo'));
  await db.doc(`organizacoes/${organizacaoId}`).set({ verificacao: { status: 'aprovada', motivo: null } }, { merge: true });

  passo('Frota: truck aprovado pela Torre');
  const { veiculoId } = await fns.salvarVeiculoFrota.run({
    organizacaoId,
    veiculo: { categoria: 'truck', composicao: 'rigido', eixos: 3, carroceria: 'bau', pbtKg: 23000, capacidadeKg: 10000, placas: ['DEM1B23'], identificacao: 'Truck 01' },
    documentos: [await documento('empresa-demo', 'crlv')],
  }, ctx('empresa-demo'));
  const v = (await db.doc(`organizacoes/${organizacaoId}/veiculos/${veiculoId}`).get()).data();
  await fns.decidirVerificacao.run({ verificacaoId: v.verificacao.verificacaoId, decisao: 'aprovada' }, TORRE);

  passo('Motorista sem veículo: CNH E aprovada pela Torre');
  const m = await fns.salvarPerfilMotoristaSemVeiculo.run({
    perfil: {
      cnh: { categoria: 'E', validade: daquiA(900), ear: true }, experienciaAnos: 6, categoriasExperiencia: ['truck', 'carreta'],
      regiao: { cidade: 'Guarulhos', uf: 'SP' }, raioKm: 300, dias: ['seg', 'ter', 'qua', 'qui', 'sex'],
    },
    documentos: [await documento('motorista-demo', 'cnh')],
  }, ctx('motorista-demo'));
  await fns.decidirVerificacao.run({ verificacaoId: m.verificacaoId, decisao: 'aprovada' }, TORRE);

  passo('Ajudante: perfil aprovado pela Torre');
  await fns.salvarPerfilPrestador.run({
    perfil: {
      funcoes: ['carga_descarga', 'conferente'], regiao: { cidade: 'São Paulo', uf: 'SP', lat: -23.55, lng: -46.63 }, raioKm: 30,
      disponibilidade: TODOS_OS_DIAS, preferencias: { transporte: 'publico', alimentacao: 'indiferente' },
    },
  }, ctx('ajudante-demo'));
  const a = await fns.solicitarVerificacao.run({
    alvo: { tipo: 'prestador', id: 'ajudante-demo' }, documentos: [await documento('ajudante-demo', 'documento_identidade')],
  }, ctx('ajudante-demo'));
  await fns.decidirVerificacao.run({ verificacaoId: a.verificacaoId, decisao: 'aprovada' }, TORRE);

  passo('Vagas: motorista de carreta e ajudantes de descarga');
  const vm = await fns.publicarVagaMotorista.run({
    organizacaoId,
    vaga: {
      titulo: 'Motorista de carreta para rota SP-PR', descricao: 'Carga seca, saída do CD de Guarulhos.',
      veiculo: { categoria: 'carreta', composicao: 'cavalo_semirreboque', pbtKg: 45000 }, cidade: 'Guarulhos', uf: 'SP',
      inicio: daquiA(5), fim: daquiA(9), horario: { inicio: '06:00', fim: '18:00' }, quantidade: 1, experienciaMinimaAnos: 2,
      endereco: 'Rua do CD Fictício, 100, Guarulhos', contato: 'Portaria (11) 0000-0000',
    },
  }, ctx('empresa-demo'));
  const va = await fns.publicarVagaAjudante.run({
    organizacaoId,
    vaga: {
      titulo: 'Descarga de caminhão no CD', descricao: 'Descarga de caixas e conferência da nota fiscal.',
      funcoes: ['carga_descarga'], quantidade: 3, cidade: 'São Paulo', uf: 'SP', local: { lat: -23.53, lng: -46.62 },
      inicio: daquiA(3), fim: daquiA(7), diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'], turno: { inicio: '07:00', fim: '16:00' },
      alimentacao: 'fornecida', transporte: 'vale_transporte', epis: ['bota', 'luva', 'colete'], episFornecidos: true, segmento: 'logistica', esforco: 'intenso',
      requisitos: 'Experiência com carga e descarga.', valorDiaria: 150, endereco: 'Rua do Armazém Fictício, 200', contato: 'Portaria (11) 0000-0001',
    },
  }, ctx('empresa-demo'));

  passo('Uma vaga de cada já com candidatura (para a empresa ver candidatos)');
  await fns.candidatarVagaMotorista.run({ vagaId: vm.vagaId }, ctx('motorista-demo'));
  // CONT-1: motorista escolhido; o contrato digital espera a assinatura da empresa.
  await fns.decidirCandidaturaMotorista.run({ vagaId: vm.vagaId, uid: 'motorista-demo', decisao: 'selecionar' }, ctx('empresa-demo'));
  await fns.candidatarVagaAjudante.run({ vagaId: va.vagaId }, ctx('ajudante-demo'));

  passo('Contrato em andamento: ajudante escolhido, contrato assinado pelas duas partes, valendo hoje');
  await fns.decidirCandidaturaAjudante.run({ vagaId: va.vagaId, uid: 'ajudante-demo', decisao: 'selecionar' }, ctx('empresa-demo'));
  await assinarContrato(va.vagaId, 'ajudante-demo', 'empresa-demo');
  // A publicação não aceita data passada; para registrar hoje, o período começa hoje (só no demo).
  const hojeSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  await db.doc(`vagas/${va.vagaId}`).update({ inicio: hojeSP, turno: { inicio: '00:00', fim: '23:59' } });
  await db.doc(`candidaturas/${va.vagaId}_ajudante-demo`).update({
    'vaga.inicio': hojeSP, 'vaga.turno': { inicio: '00:00', fim: '23:59' },
    // Os termos do contrato mandam na presença: o demo os ajusta como a vaga.
    'contratoDigital.termos.inicio': hojeSP, 'contratoDigital.termos.horario': { inicio: '00:00', fim: '23:59' },
  });
  // CONT-2: a empresa marcou o ponto de chegada pelo endereço; o PIN, a entrada
  // e a saída de hoje são feitos pelas telas (scripts/demo-homologacao.mjs).
  await fns.definirPontoChegada.run({ vagaId: va.vagaId, ponto: { lat: -23.5302, lng: -46.6203, origem: 'endereco' } }, ctx('empresa-demo'));

  passo('Contrato de hoje da motorista (CONT-2): assinado, sem ponto de chegada; a presença é feita pelas telas');
  const vh = await fns.publicarVagaMotorista.run({
    organizacaoId,
    vaga: {
      titulo: 'Motorista para entregas do CD de Guarulhos', descricao: 'Entregas na Grande São Paulo com o caminhão da empresa (demo).',
      veiculo: { categoria: 'truck', composicao: 'rigido', pbtKg: 16000 }, cidade: 'Guarulhos', uf: 'SP',
      inicio: daquiA(1), fim: daquiA(1), horario: { inicio: '06:00', fim: '18:00' }, quantidade: 1, experienciaMinimaAnos: 1,
      endereco: 'Avenida do Pátio Fictício, 900, Guarulhos', contato: 'Portaria (11) 0000-0002',
    },
  }, ctx('empresa-demo'));
  await fns.candidatarVagaMotorista.run({ vagaId: vh.vagaId }, ctx('motorista-demo'));
  await fns.decidirCandidaturaMotorista.run({ vagaId: vh.vagaId, uid: 'motorista-demo', decisao: 'selecionar' }, ctx('empresa-demo'));
  await assinarContrato(vh.vagaId, 'motorista-demo', 'empresa-demo');
  // Só no demo: o contrato de um dia passa a ser hoje, o dia inteiro.
  await db.doc(`vagas/${vh.vagaId}`).update({ inicio: hojeSP, fim: hojeSP, horario: { inicio: '00:00', fim: '23:59' } });
  await db.doc(`candidaturas/${vh.vagaId}_motorista-demo`).update({
    'vaga.inicio': hojeSP, 'vaga.fim': hojeSP, 'vaga.horario': { inicio: '00:00', fim: '23:59' },
    'contratoDigital.termos': { inicio: hojeSP, fim: hojeSP, diasDaSemana: null, horario: { inicio: '00:00', fim: '23:59' }, dias: 1 },
  });

  passo('Serviço aberto que vai chocar com o contrato da homologação (CONT-3: aviso no feed)');
  // A homologação contrata o ajudante de daquiA(10) a daquiA(12), das 08:00 às 17:00;
  // esta vaga é no dia 11, das 14:00 às 18:00, e aparece com "Choca com um contrato seu".
  await fns.publicarVagaAjudante.run({
    organizacaoId,
    vaga: {
      titulo: 'Carga de feira no fim da tarde', descricao: 'Carregar e descarregar barracas (demo).',
      funcoes: ['carga_descarga'], quantidade: 2, cidade: 'São Paulo', uf: 'SP', local: { lat: -23.55, lng: -46.63 },
      inicio: daquiA(11), fim: daquiA(11), diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'], turno: { inicio: '14:00', fim: '18:00' },
      alimentacao: 'nao_fornecida', transporte: 'nao_fornecido', epis: [], episFornecidos: false, segmento: 'varejo', esforco: 'moderado',
      valorDiaria: 120, endereco: 'Praça Fictícia, 10',
    },
  }, ctx('empresa-demo'));

  passo('Contrato cancelado pela empresa (aparece em "Cancelados" no histórico)');
  const vc = await fns.publicarVagaAjudante.run({
    organizacaoId,
    vaga: {
      titulo: 'Inventário de fim de ano', descricao: 'Contagem de estoque (cancelado pela empresa no demo).',
      funcoes: ['conferente'], quantidade: 1, cidade: 'São Paulo', uf: 'SP', local: { lat: -23.54, lng: -46.64 },
      inicio: daquiA(20), fim: daquiA(21), diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'], turno: { inicio: '08:00', fim: '17:00' },
      alimentacao: 'vale_refeicao', transporte: 'vale_transporte', epis: [], episFornecidos: false, segmento: 'varejo', esforco: 'leve',
      valorDiaria: 130, endereco: 'Rua do Estoque Fictício, 50',
    },
  }, ctx('empresa-demo'));
  await fns.candidatarVagaAjudante.run({ vagaId: vc.vagaId }, ctx('ajudante-demo'));
  await fns.decidirCandidaturaAjudante.run({ vagaId: vc.vagaId, uid: 'ajudante-demo', decisao: 'selecionar' }, ctx('empresa-demo'));
  await assinarContrato(vc.vagaId, 'ajudante-demo', 'empresa-demo');
  await fns.cancelarVagaAjudante.run({ vagaId: vc.vagaId }, ctx('empresa-demo'));

  passo('Frete pago e disponível (truck) para o transportador e para a frota');
  await db.doc('fretes/frete-demo-1').set({
    clienteId: 'empresa-demo', clienteZap: '11900000000', clienteNome: 'Ana Empresa (demo)', empresaDocumento: CNPJ,
    categoria: 'truck', veiculo: 'truck', pesoKg: 8000, tipoCarga: 'Carga seca', cidadeOrigem: 'Guarulhos - SP', cidadeDestinoFormatada: 'Curitiba - PR',
    distanciaRealKm: 410, valorMotorista: 3200, valorTotal: 3800, taxaFreto: 15, tipoFrete: 'imediato',
    status: 'disponivel', pagamentoStatus: 'aprovado', dispatchStatus: 'buscando', motoristaId: null,
    criadoEm: admin.firestore.FieldValue.serverTimestamp(), createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  await db.doc('fretes/frete-demo-1/secrets/pins').set({ pinColeta: '4321', pinEntregas: ['1111'] });

  passo('ADMIN-1: dois fretes de teste (QA) e um real ainda não pago, para a limpeza da Torre');
  await db.doc('fretes/frete-demo-qa-1').set({ clienteId: 'empresa-demo', categoria: 'carro', status: 'aguardando_pagamento', isQA: true, isQAFreight: true, criadoEm: admin.firestore.FieldValue.serverTimestamp(), createdAt: admin.firestore.FieldValue.serverTimestamp() });
  await db.doc('fretes/frete-demo-qa-2').set({ clienteId: 'empresa-demo', categoria: 'moto', status: 'entregue', pagamentoStatus: 'aprovado', isQA: true, transactionId: 'QA_BYPASS_demo', pagamentoId: 'QA_BYPASS_demo', criadoEm: admin.firestore.FieldValue.serverTimestamp(), createdAt: admin.firestore.FieldValue.serverTimestamp() });
  await db.doc('fretes/frete-demo-real-nao-pago').set({ clienteId: 'empresa-demo', categoria: 'toco', status: 'aguardando_pagamento', pagamentoStatus: 'pendente', criadoEm: admin.firestore.FieldValue.serverTimestamp(), createdAt: admin.firestore.FieldValue.serverTimestamp() });

  passo('E5-2: frete da empresa já entregue e pago, para a aba Fretes do Financeiro (fora dos feeds)');
  await db.doc('fretes/frete-demo-empresa-entregue').set({
    clienteId: 'empresa-demo', organizacaoId, categoria: 'toco', veiculo: 'toco', cidadeOrigem: 'Campinas - SP', cidadeDestinoFormatada: 'Santos - SP',
    valorTotal: 1500, valorPedagio: 60, taxaFreto: 15, valorComissao: 216, valorMotorista: 1284, status: 'entregue',
    pagamentoStatus: 'aprovado', pagamentoId: 'mp-demo-ficticio', pagoEm: admin.firestore.FieldValue.serverTimestamp(),
    liquidadoEm: admin.firestore.FieldValue.serverTimestamp(), motoristaId: 'transportador-demo', criadoEm: admin.firestore.FieldValue.serverTimestamp(), createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  passo('Pedido de exclusão de conta (LGPD) do transportador, para a fila da Torre');
  await fns.solicitarExclusaoConta.run({ confirmacao: 'EXCLUIR', motivo: 'Pedido de demonstração.' }, ctx('transportador-demo'));

  passo(`Pronto. Contas: empresa-demo, transportador-demo, motorista-demo, ajudante-demo, torre-demo (@exemplo.test), senha ${SENHA}.`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error('[demo] Falha ao criar os dados de demonstração:', e?.code || '', e?.message || e);
  process.exit(1);
});
