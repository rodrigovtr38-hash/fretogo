// ARQUIVO: functions/index.js
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const axios = require('axios');
const crypto = require('crypto');
const {
  gerarPin,
  CATEGORIAS_EQUIVALENTES,
  validarCompatibilidadeAceite,
} = require('./lib/regras-operacionais');
const { isAdminAuth } = require('./lib/autorizacao');
const fretesOrganizacao = require('./lib/fretes-organizacao');
const cadastroRegras = require('./lib/cadastro-regras');
const rotas = require('./lib/rotas');
admin.initializeApp();

const db = admin.firestore();

// 🛡 TRAVAS DE NUVEM
const runtimeOpts = {
  timeoutSeconds: 30, 
  memory: '256MB',   
  maxInstances: 50   
};

const VALID_VEHICLE_CATEGORIES = new Set([
  'moto', 'carro', 'carro_pequeno', 'utilitarios', 'utilitario', 'toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'
]);

const ALLOWED_FREIGHT_SCALAR_FIELDS = [
  'tipoConta', 'empresaNome', 'empresaDocumento', 'clienteNome', 'clienteZap',
  'clienteDocumento', 'distancia', 'distanciaRealKm', 'distanciaTotalKm',
  'distanciaTarifada', 'peso', 'pesoKg', 'tipoCarga', 'tipoMaterial',
  'qtdVolumes', 'valorNF', 'observacoes', 'cidadeOrigem', 'cidadeDestino',
  'enderecoColetaTexto', 'enderecoEntregaTexto',
  // Campos de Breakdown Telemétrico Financeiro
  'distanciaKm', 'quantidadeEntregas', 'valorBase', 'valorKmAdicional', 
  'adicionalKm', 'adicionalParadas', 'adicionalMopp', 'percentualComissao', 
  'valorPlataforma', 'valorPedagio', 'valorBrutoInput', 'valorTotal', 
  'valorFreteBruto', 'valorMotorista', 'valorLiquidoMotorista', 'lucroPlataforma', 
  'cotacaoPayload', 'cotacaoToken', 'todasEntregas'
];

const VEHICLE_WEIGHT_LIMITS = {
  moto: 30,
  carro: 250, carro_pequeno: 250,
  utilitarios: 800, utilitario: 800,
  toco: 4000,
  truck: 12000,
  carreta: 30000, carreta_ls: 30000,
  bitrem: 45000, bi_trem_cegonha: 45000,
};

// 🛡️ DICIONÁRIO FINANCEIRO E TABELA DE REFERÊNCIA (AUTORIDADE BACKEND)
const VEHICLE_FINANCE_CONFIG = {
  moto: { baseRate: 30, perKm: 2.00, isHeavy: false },
  carro: { baseRate: 100, perKm: 4.00, isHeavy: false },
  carro_pequeno: { baseRate: 100, perKm: 4.00, isHeavy: false },
  utilitarios: { baseRate: 180, perKm: 6.00, isHeavy: false },
  utilitario: { baseRate: 180, perKm: 6.00, isHeavy: false },
  toco: { baseRate: 350, perKm: 7.00, isHeavy: true },
  truck: { baseRate: 550, perKm: 8.50, isHeavy: true },
  carreta: { baseRate: 1200, perKm: 10.50, isHeavy: true },
  carreta_ls: { baseRate: 1200, perKm: 10.50, isHeavy: true },
  bitrem: { baseRate: 1800, perKm: 12.50, isHeavy: true },
  bi_trem_cegonha: { baseRate: 1800, perKm: 12.50, isHeavy: true }
};

const ROUTE_SECRET = process.env.APP_SECRET;

function signQuote(quoteData) {
  if (!ROUTE_SECRET) {
    throw new Error('APP_SECRET não configurado no ambiente. Falha de segurança (Fail Closed).');
  }
  const dataStr = JSON.stringify(quoteData);
  return crypto.createHmac('sha256', ROUTE_SECRET).update(dataStr).digest('hex');
}

function verifyQuote(quoteData, signature) {
  if (!ROUTE_SECRET) {
    throw new Error('APP_SECRET não configurado no ambiente. Falha de segurança (Fail Closed).');
  }
  return signQuote(quoteData) === signature;
}

function calcularReferenciaFretoGo(distancia, categoria, numParadasAdicionais, isMopp) {
  const cat = categoria?.toLowerCase() || 'utilitarios';
  const config = VEHICLE_FINANCE_CONFIG[cat] || VEHICLE_FINANCE_CONFIG['utilitarios'];

  const validDistancia = Math.max(15, Number(distancia) || 15);

  // 1. Custo Base (Piso 15km) + Adicional por Km
  let subtotal = config.baseRate;
  if (validDistancia > 15) {
    subtotal += (validDistancia - 15) * config.perKm;
  }

  // 2. Paradas Extras
  const taxaParada = config.isHeavy ? 150 : 8;
  if (numParadasAdicionais > 0) {
    subtotal += numParadasAdicionais * taxaParada;
  }

  // 3. Multiplicador MOPP
  if (isMopp) {
    subtotal *= 1.20;
  }

  // 4. Divisor de Margem Plataforma
  const divisor = config.isHeavy ? 0.85 : 0.80;
  const valorBaseCliente = subtotal / divisor;

  // 5. Cálculo do Pedágio
  let pedagioEstimado = 0;
  if (validDistancia > 40 && cat !== 'moto' && cat !== 'carro' && cat !== 'carro_pequeno') {
    pedagioEstimado = validDistancia * (config.isHeavy ? 0.85 : 0.35);
  }

  return {
    valorSugeridoCalculado: Number((valorBaseCliente + pedagioEstimado).toFixed(2)),
    pedagioSugeridoCalculado: Number(pedagioEstimado.toFixed(2))
  };
}

function safeExtractDistancia(obj) {
  if (!obj) return 15;
  const val = obj.distanciaTotalKm ?? obj.distanciaRealKm ?? obj.distancia ?? obj.distanciaReal;
  if (val === null || val === undefined || val === '') return 15;
  let parsed = val;
  if (typeof val === 'string') {
      let cleanStr = val.replace(/[^\d.,-]/g, '');
      if (cleanStr.includes(',')) cleanStr = cleanStr.replace(/\./g, '').replace(',', '.');
      parsed = Number(cleanStr);
  }
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 15;
}

function getGoogleMapsKey() {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) {
    throw new Error('GOOGLE_MAPS_API_KEY não configurada no ambiente. Falha de segurança (Fail Closed).');
  }
  return key;
}

function toFiniteNumber(value, fieldName) {
  if (value === null || value === undefined || value === '') {
    throw new functions.https.HttpsError('invalid-argument', `${fieldName} ausente.`);
  }
  let parsed = value;
  if (typeof value === 'string') {
    let cleanStr = value.replace(/[^\d.,-]/g, '');
    if (cleanStr.includes(',')) {
        cleanStr = cleanStr.replace(/\./g, '').replace(',', '.');
    }
    parsed = cleanStr;
  }
  parsed = Number(parsed);
  if (!Number.isFinite(parsed)) {
    throw new functions.https.HttpsError('invalid-argument', `${fieldName} inválido.`);
  }
  return parsed;
}

function validateCoordinates(latValue, lngValue, label) {
  const lat = toFiniteNumber(latValue, `${label}.lat`);
  const lng = toFiniteNumber(lngValue, `${label}.lng`);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new functions.https.HttpsError('invalid-argument', `Coordenadas de ${label} fora da faixa permitida.`);
  }
  return { lat, lng };
}

function sanitizeText(value, maxLength) {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return normalized ? normalized.slice(0, maxLength) : undefined;
}

function parseTimestampMillis(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value === 'object') {
    const seconds = Number(value.seconds ?? value._seconds);
    const nanoseconds = Number(value.nanoseconds ?? value._nanoseconds ?? 0);
    if (Number.isFinite(seconds) && Number.isFinite(nanoseconds)) {
      return seconds * 1000 + Math.floor(nanoseconds / 1000000);
    }
  }
  if (value instanceof Date) return value.getTime();
  const parsed = typeof value === 'number' ? value : Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function sanitizeAddress(value, fallbackCoordinates, label) {
  const obj = (value && typeof value === 'object' && !Array.isArray(value)) ? value : {};

  const coordinates = validateCoordinates(
    obj.lat ?? fallbackCoordinates?.lat,
    obj.lng ?? fallbackCoordinates?.lng,
    label
  );

  const clean = { ...coordinates };
  for (const key of ['cep', 'bairro', 'rua', 'num', 'cidade', 'uf', 'endereco', 'formatted_address']) {
    const normalized = sanitizeText(obj[key], key === 'endereco' || key === 'formatted_address' ? 500 : 120);
    if (normalized !== undefined) clean[key] = normalized;
  }
  return clean;
}

function sanitizeFreightPayload(payload, uid) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new functions.https.HttpsError('invalid-argument', 'Payload do frete inválido.');
  }

  const categoria = sanitizeText(payload.categoria || payload.veiculo, 40)?.toLowerCase();
  if (!categoria || !VALID_VEHICLE_CATEGORIES.has(categoria)) {
    throw new functions.https.HttpsError('invalid-argument', 'Categoria de veículo inválida.');
  }

  const paradasInput = Array.isArray(payload.paradas) 
    ? payload.paradas.filter(p => p && typeof p === 'object' && !Array.isArray(p) && p.lat !== undefined && p.lng !== undefined)
    : [];

  if (paradasInput.length > 24) {
    throw new functions.https.HttpsError('invalid-argument', 'O frete não pode possuir mais de 24 paradas adicionais.');
  }

  const origem = sanitizeAddress(
    payload.origem,
    { lat: payload.origemLat, lng: payload.origemLng },
    'origem'
  );
  const destino = sanitizeAddress(
    payload.destino,
    { lat: payload.destinoLat, lng: payload.destinoLng },
    'destino'
  );
  const paradas = paradasInput.map((parada, index) =>
    sanitizeAddress(parada, null, `paradas[${index}]`)
  );

  const clean = {};
  for (const field of ALLOWED_FREIGHT_SCALAR_FIELDS) {
    if (payload[field] !== undefined) clean[field] = payload[field];
  }

  clean.clienteId = uid;
  clean.empresaId = uid;
  clean.categoria = categoria;
  clean.veiculo = categoria;
  clean.origem = origem;
  clean.destino = destino;
  clean.coleta = payload.coleta && typeof payload.coleta === 'object'
    ? sanitizeAddress(payload.coleta, origem, 'coleta')
    : origem;
  clean.entrega = payload.entrega && typeof payload.entrega === 'object'
    ? sanitizeAddress(payload.entrega, destino, 'entrega')
    : destino;
  clean.paradas = paradas;
  clean.todasEntregas = [...paradas, clean.entrega];
  clean.origemLat = origem.lat;
  clean.origemLng = origem.lng;
  clean.destinoLat = destino.lat;
  clean.destinoLng = destino.lng;
  clean.cidadeOrigem = sanitizeText(clean.coleta.cidade || payload.cidadeOrigem, 120) || '';
  clean.cidadeDestino = sanitizeText(clean.entrega.cidade || payload.cidadeDestino, 120) || '';
  clean.multiplasEntregas = paradas.length > 0;

  let pesoRaw = payload.pesoKg ?? payload.peso;
  let pesoNum = pesoRaw;
  if (typeof pesoNum === 'string') {
      let cleanStr = pesoNum.replace(/[^\d.,]/g, '');
      if (cleanStr.includes(',')) cleanStr = cleanStr.replace(/\./g, '').replace(',', '.');
      pesoNum = Number(cleanStr);
  } else {
      pesoNum = Number(pesoNum);
  }
  if (!Number.isFinite(pesoNum) || pesoNum <= 0) pesoNum = 1;
  if (pesoNum > VEHICLE_WEIGHT_LIMITS[categoria]) {
    throw new functions.https.HttpsError('invalid-argument', 'Peso incompatível com a categoria selecionada.');
  }
  clean.peso = String(pesoNum);
  clean.pesoKg = pesoNum;

  const qtdRaw = payload.qtdVolumes;
  let qtdVolumes = Number(qtdRaw);
  if (!Number.isFinite(qtdVolumes) || qtdVolumes < 1 || qtdVolumes > 100000) {
      qtdVolumes = 1;
  }
  clean.qtdVolumes = String(qtdVolumes);

  const tipoFrete = payload.tipoFrete === 'agendado' ? 'agendado' : payload.tipoFrete === 'imediato' ? 'imediato' : null;
  if (!tipoFrete) {
    throw new functions.https.HttpsError('invalid-argument', 'Tipo de frete inválido.');
  }
  clean.tipoFrete = tipoFrete;

  if (tipoFrete === 'agendado') {
    const scheduledAt = parseTimestampMillis(payload.dataAgendada);
    const minimumLeadMs = ['toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'].includes(categoria)
      ? 12 * 60 * 60 * 1000
      : 15 * 60 * 1000;
    if (!Number.isFinite(scheduledAt) || scheduledAt < Date.now() + minimumLeadMs) {
      throw new functions.https.HttpsError('invalid-argument', 'Data de agendamento fora da antecedência operacional.');
    }
    clean.dataAgendada = Timestamp.fromMillis(scheduledAt);
  } else {
    clean.dataAgendada = null;
  }

  clean.visualizacoes = 0;
  clean.motoristasNotificados = 0;
  clean.interessados = 0;

  return clean;
}

function calcularDistanciaExata(lat1, lon1, lat2, lon2) {
  const R = 6371; 
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)); 
  return R * c; 
}

// Etapa 1.5: o push vai para os aparelhos registrados por registrarDispositivo
// (dispositivos/{hash}) e, na transição, também para o token antigo gravado em
// clientes/{uid} ou motoristas_cadastros/{uid}. A mensagem é a mesma de antes.
const regrasDispositivos = require('./lib/dispositivos');
const envioDispositivos = require('./modulos/dispositivos').auxiliaresDeEnvio({ db });

async function sendPushInternal(userId, tipo, titulo, corpo, dados) {
  try {
    const perfil = tipo === 'motorista' ? 'motorista' : 'cliente';
    const colecao = perfil === 'motorista' ? 'motoristas_cadastros' : 'clientes';
    const [userDoc, aparelhos] = await Promise.all([
      db.collection(colecao).doc(userId).get(),
      envioDispositivos.aparelhosDaConta(userId).catch(erro => {
        console.error('[PUSH ERRO] aparelhos:', erro.message);
        return [];
      }),
    ]);
    let tokenLegado = userDoc.exists ? userDoc.data()?.fcmToken : null;
    // O token antigo não é usado se o aparelho já foi registrado por outra conta.
    if (typeof tokenLegado === 'string' && tokenLegado
      && await envioDispositivos.tokenEhDeOutraConta(tokenLegado, userId).catch(() => false)) {
      tokenLegado = null;
    }
    const destinos = regrasDispositivos.tokensParaEnvio(aparelhos, perfil, tokenLegado);

    if (destinos.length === 0) return false;

    const mensagemPara = token => ({
      token,
      notification: {
        title: titulo || 'FretoGo Network',
        body: corpo || 'Você tem uma nova notificação operacional'
      },
      data: dados || {},
      android: {
        priority: 'high',
        notification: { sound: 'default', channelId: 'fretes' }
      },
      apns: {
        payload: { aps: { sound: 'default', badge: 1 } }
      }
    });

    let entregues = 0;
    for (const destino of destinos) {
      try {
        await admin.messaging().send(mensagemPara(destino.token));
        entregues += 1;
      } catch (erro) {
        console.error('[PUSH ERRO]', erro.code || erro.message);
        // Só o registro novo é limpo; o token antigo fica como estava.
        if (destino.dispositivoId && regrasDispositivos.tokenMorto(erro.code)) {
          await envioDispositivos.esquecerAparelho(destino.dispositivoId).catch(() => {});
        }
      }
    }
    if (entregues > 0) console.log(`[PUSH] Disparado -> ${userId} (${entregues})`);
    return entregues > 0;
  } catch (error) {
    console.error('[PUSH ERRO]', error.message);
    return false;
  }
}

// ========================================================
// Etapa 1.5: frete publicado em nome de uma organização.
// O navegador só informa organizacaoId; vínculo, papel e módulo são conferidos
// aqui, dentro da transação, e os dados da empresa vêm do cadastro oficial.
// ========================================================
async function lerOrganizacaoParaFrete(transaction, organizacaoId, uid) {
  if (!cadastroRegras.idValido(organizacaoId)) {
    throw new functions.https.HttpsError('invalid-argument', 'Empresa inválida.');
  }
  const orgRef = db.collection('organizacoes').doc(organizacaoId);
  const [orgSnap, membroSnap] = await Promise.all([
    transaction.get(orgRef),
    transaction.get(orgRef.collection('membros').doc(uid)),
  ]);
  const org = orgSnap.exists ? orgSnap.data() : null;
  const membro = membroSnap.exists ? membroSnap.data() : null;
  const motivo = fretesOrganizacao.motivoParaNaoPublicar(org, membro);
  if (motivo) {
    const recusa = fretesOrganizacao.RECUSAS[motivo];
    throw new functions.https.HttpsError(recusa.codigo, recusa.mensagem, { motivo });
  }
  return fretesOrganizacao.dadosOficiaisDoFrete(organizacaoId, org, uid);
}

// ========================================================
// 1. GEOCODE SEGURO
// ========================================================
exports.getCoords = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const address = sanitizeText(data?.address, 500);
  if (!address || address.length < 5) {
    throw new functions.https.HttpsError('invalid-argument', 'Endereço inválido.');
  }

  const key = getGoogleMapsKey();
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${key}`;

  try {
    const res = await axios.get(url, { timeout: 5000 });
    const result = res.data?.results?.[0];
    if (res.data?.status !== 'OK' || !result?.geometry?.location) {
      const googleStatus = res.data?.status || 'STATUS_DESCONHECIDO';
      console.error('[GETCOORDS] Geocodificação recusada:', googleStatus, res.data?.error_message || '');
      if (googleStatus === 'REQUEST_DENIED' || googleStatus === 'OVER_QUERY_LIMIT') {
        throw new functions.https.HttpsError(
          'failed-precondition',
          'Serviço de mapas temporariamente indisponível.'
        );
      }
      throw new functions.https.HttpsError('not-found', 'Endereço não localizado pelo serviço de mapas.');
    }

    const { lat, lng } = validateCoordinates(
      result.geometry.location.lat,
      result.geometry.location.lng,
      'resultado'
    );
    const components = Array.isArray(result.address_components) ? result.address_components : [];
    const findComponent = (type, short = false) => {
      const component = components.find(item => Array.isArray(item.types) && item.types.includes(type));
      return component ? (short ? component.short_name : component.long_name) : undefined;
    };

    return {
      lat,
      lng,
      cidade: findComponent('locality') || findComponent('administrative_area_level_2'),
      uf: findComponent('administrative_area_level_1', true),
      cep: findComponent('postal_code'),
      enderecoFormatado: sanitizeText(result.formatted_address, 500),
    };
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    console.error('[GETCOORDS] Falha de integração:', error.message);
    throw new functions.https.HttpsError('internal', 'Falha de comunicação com o serviço de mapas.');
  }
});

// ========================================================
// 1.1. DISTANCE MATRIX (MANTIDO PARA COMPATIBILIDADE LEGADA)
// ========================================================
exports.getDistance = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const origin = sanitizeText(data?.origin, 500);
  const destination = sanitizeText(data?.destination, 500);
  if (!origin || !destination || origin.length < 3 || destination.length < 3) {
    throw new functions.https.HttpsError('invalid-argument', 'Origem e destino válidos são obrigatórios.');
  }

  const parseAndValidateCoord = (input) => {
    if (typeof input === 'string' && input.includes(',')) {
      const parts = input.split(',');
      const lat = parseFloat(parts[0].trim());
      const lng = parseFloat(parts[1].trim());
      if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return `${lat},${lng}`;
      }
    }
    return encodeURIComponent(input);
  };

  const originsParam = parseAndValidateCoord(origin);
  const destinationsParam = parseAndValidateCoord(destination);

  const key = getGoogleMapsKey();

  try {
    let distanceInMeters;
    if (rotas.fornecedorDeRotas() === 'routes') {
      const pedido = rotas.pedidoMatriz(origin, destination);
      const res = await axios.post(pedido.url, pedido.corpo, {
        timeout: 5000,
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': pedido.mascara },
      });
      try {
        distanceInMeters = rotas.lerMatriz(res.data);
      } catch (e) {
        if (!(e instanceof rotas.SemRota)) throw e;
        console.error('[GETDISTANCE] Rota recusada (Routes API):', e.message);
        throw new functions.https.HttpsError('failed-precondition', 'Não foi possível calcular uma rota rodoviária válida.');
      }
    } else {
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${originsParam}&destinations=${destinationsParam}&key=${key}`;
      const res = await axios.get(url, { timeout: 5000 });
      const element = res.data?.rows?.[0]?.elements?.[0];
      if (res.data?.status !== 'OK' || !element || element.status !== 'OK') {
        const googleStatus = element?.status || res.data?.status || 'STATUS_DESCONHECIDO';
        console.error('[GETDISTANCE] Rota recusada:', googleStatus);
        throw new functions.https.HttpsError('failed-precondition', 'Não foi possível calcular uma rota rodoviária válida.');
      }
      distanceInMeters = Number(element.distance?.value);
    }

    if (!Number.isFinite(distanceInMeters) || distanceInMeters < 0) {
      throw new functions.https.HttpsError('data-loss', 'O serviço de mapas retornou uma distância inválida.');
    }

    return distanceInMeters / 1000;
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    console.error('[GETDISTANCE] Falha de integração:', error.message);
    throw new functions.https.HttpsError('internal', 'Falha de comunicação com o serviço de mapas.');
  }
});

// ========================================================
// 1.2. ROTA UNIFICADA B2B (NOVO - ÚNICA CHAMADA)
// ========================================================
exports.calcularRotaB2B = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }
  
  const { origem, entregas } = data;
  if (!origem || !entregas || !Array.isArray(entregas) || entregas.length === 0) {
    throw new functions.https.HttpsError('invalid-argument', 'Origem e entregas são obrigatórias.');
  }

  try {
    const key = getGoogleMapsKey();
    let distanceMeters;
    let waypointOrder;

    if (rotas.fornecedorDeRotas() === 'routes') {
      // Routes API (projetos novos; ligada só por MAPS_ROTAS=routes, hoje só na homologação).
      const pedido = rotas.pedidoRoutes(origem, entregas);
      const res = await axios.post(pedido.url, pedido.corpo, {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': pedido.mascara },
      });
      try {
        ({ distanciaMetros: distanceMeters, ordemParadas: waypointOrder } = rotas.lerRoutes(res.data));
      } catch (e) {
        if (!(e instanceof rotas.SemRota)) throw e;
        console.error('[DIAGNÓSTICO CALCULAR ROTA B2B] Routes API sem rota:', JSON.stringify({ httpStatus: res.status, motivo: e.message, timestamp: new Date().toISOString() }));
        throw new functions.https.HttpsError('failed-precondition', 'Não foi possível traçar uma rota rodoviária para os pontos selecionados.');
      }
    } else {
      const url = rotas.urlDirections(origem, entregas, key);
      const res = await axios.get(url, { timeout: 10000 });

      // --- INÍCIO DA INJEÇÃO DIAGNÓSTICA DE SUCESSO FALSO ---
      const googleStatus = res.data?.status ?? null;
      const googleErrorMessage = res.data?.error_message ?? null;
      const routesLength = Array.isArray(res.data?.routes) ? res.data.routes.length : 0;

      if (googleStatus !== 'OK' || routesLength === 0) {
        const safeDiagnostic = {
          httpStatus: res.status,
          googleStatus: googleStatus,
          googleErrorMessage: googleErrorMessage,
          routesLength: routesLength,
          geocodedWaypoints: res.data?.geocoded_waypoints ? res.data.geocoded_waypoints.map(wp => wp.geocoder_status) : null,
          availableTravelModes: res.data?.available_travel_modes ?? null,
          timestamp: new Date().toISOString()
        };
        console.error('[DIAGNÓSTICO CALCULAR ROTA B2B] Anomalia detectada na resposta real do Google Directions API:', JSON.stringify(safeDiagnostic));
      }
      // --- FIM DA INJEÇÃO DIAGNÓSTICA ---

      if (!Array.isArray(res.data?.routes) || res.data.routes.length === 0) {
        throw new functions.https.HttpsError('failed-precondition', 'Não foi possível traçar uma rota rodoviária para os pontos selecionados.');
      }
      ({ distanciaMetros: distanceMeters, ordemParadas: waypointOrder } = rotas.lerDirections(res.data));
    }

    const distanceKm = distanceMeters / 1000;

    let optimizedEntregas = [];

    if (entregas.length > 1 && waypointOrder.length > 0) {
        const waypointsToOptimize = entregas.slice(0, -1);
        const finalDestination = entregas[entregas.length - 1];
        optimizedEntregas = waypointOrder.map(idx => waypointsToOptimize[idx]);
        optimizedEntregas.push(finalDestination);
    } else {
        optimizedEntregas = [...entregas];
    }
    
    const quotePayload = {
      origem: { lat: origem.lat, lng: origem.lng },
      entregas: optimizedEntregas.map(e => ({ lat: e.lat, lng: e.lng })),
      distanciaKm: distanceKm,
      expiraEm: Date.now() + 30 * 60 * 1000
    };
    
    const signature = signQuote(quotePayload);
    
    return {
      distanciaKm: distanceKm,
      cotacaoPayload: quotePayload,
      cotacaoToken: signature,
      waypointOrder: waypointOrder
    };
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;

    if (error.message && error.message.includes('GOOGLE_MAPS_API_KEY')) {
      console.error('[CALCULAR ROTA B2B] Falha Crítica de Configuração:', error.message);
      throw new functions.https.HttpsError('failed-precondition', 'Serviço de rotas indisponível. Erro de configuração no servidor.');
    }

    const safeDiagnostic = {
      message: error.message,
      httpStatus: error.response?.status || null,
      googleStatus: error.response?.data?.status || null,
      googleErrorMessage: error.response?.data?.error_message || null,
      axiosCode: error.code || null,
      isTimeout: error.code === 'ECONNABORTED'
    };

    console.error('[CALCULAR ROTA B2B] Falha real na integração Google Routes:', safeDiagnostic);
    throw new functions.https.HttpsError('internal', 'Serviço de rotas temporariamente indisponível.');
  }
});


// ========================================================
// 2. O DESPERTADOR (CRON JOB DE FRETE AGENDADO PARA WHATSAPP)
// ========================================================
exports.despertadorAgendamentos = functions.runWith(runtimeOpts).pubsub.schedule('every 5 minutes').onRun(async () => {
  const agora = Timestamp.now();
  const limiteD1 = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
  const limite1h = Timestamp.fromMillis(Date.now() + 60 * 60 * 1000);

  const [fretesD1, fretes1h] = await Promise.all([
    db.collection('fretes')
      .where('status', '==', 'agendado')
      .where('dataAgendada', '>=', agora)
      .where('dataAgendada', '<=', limiteD1)
      .limit(200)
      .get(),
    db.collection('fretes')
      .where('status', '==', 'agendado')
      .where('dataAgendada', '>=', agora)
      .where('dataAgendada', '<=', limite1h)
      .limit(200)
      .get()
  ]);

  const pendingUpdates = new Map();

  fretesD1.forEach(docFrete => {
    const data = docFrete.data();
    if (data.pagamentoStatus === 'aprovado' && data.notificadoD1 !== true) {
      pendingUpdates.set(docFrete.id, {
        ref: docFrete.ref,
        payload: {
        notificadoD1: true,
        pendenteEnvioWhatsApp: true,
        tipoNotificacaoWorker: 'D-1',
        atualizadoEm: FieldValue.serverTimestamp()
        }
      });
    }
  });

  fretes1h.forEach(docFrete => {
    const data = docFrete.data();
    if (data.pagamentoStatus === 'aprovado' && data.notificado1h !== true) {
      const current = pendingUpdates.get(docFrete.id)?.payload || {};
      pendingUpdates.set(docFrete.id, {
        ref: docFrete.ref,
        payload: {
        ...current,
        notificadoD1: true,
        notificado1h: true,
        pendenteEnvioWhatsApp: true,
        tipoNotificacaoWorker: 'D-HORA',
        atualizadoEm: FieldValue.serverTimestamp()
        }
      });
    }
  });

  if (pendingUpdates.size > 0) {
    const batch = db.batch();
    pendingUpdates.forEach(({ ref, payload }) => batch.update(ref, payload));
    await batch.commit();
  }
  return null;
});

// ========================================================
// 3. O OPERÁRIO (WORKER ASSÍNCRONO DE WHATSAPP)
// ========================================================
exports.workerNotificacoes = functions.firestore.document('fretes/{freteId}').onUpdate(async (change, context) => {
  const newValue = change.after.data();
  const previousValue = change.before.data();

  // Tratativa WhatsApp
  if (newValue.pendenteEnvioWhatsApp === true && previousValue.pendenteEnvioWhatsApp !== true) {
    try {
      const telefone = newValue.telefoneCliente || newValue.clienteZap;
      if (!telefone) throw new Error("Sem telefone na carga.");

      const apiUrl = process.env.WHATSAPP_API_URL;
      if (apiUrl) {
         await axios.post(apiUrl, {
           phone: telefone,
           message: `📦 *FretoGo Network*\n\nAviso Operacional: Sua carga agendada está próxima! Status: ${newValue.tipoNotificacaoWorker}`
         }, {
           headers: { 'Authorization': `Bearer ${process.env.WHATSAPP_TOKEN}` },
           timeout: 5000
         });
      }

      await change.after.ref.update({
        pendenteEnvioWhatsApp: false,
        erroWhatsApp: null
      });

    } catch (error) {
      await change.after.ref.update({
        pendenteEnvioWhatsApp: false,
        erroWhatsApp: 'Falha API Externa'
      });
    }
  }

  // Notifica Cliente no celular via Push (Coleta Feita)
  if (newValue.status === 'coletando' && previousValue.status !== 'coletando') {
    if (newValue.clienteId) {
      await sendPushInternal(
        newValue.clienteId, 
        'cliente', 
        '✅ Carga Coletada', 
        `O motorista ${newValue.motoristaNome || 'parceiro'} confirmou o embarque. Acompanhe a rota pelo painel.`, 
        { freteId: context.params.freteId, tipo: 'coleta' }
      );
    }
  }

  return null;
});

// ========================================================
// 4. RESET DIÁRIO DE RETORNO (CRON MEIA-NOITE)
// ========================================================
exports.resetContadorRetorno = functions.runWith({ timeoutSeconds: 60, memory: '512MB' })
  .pubsub.schedule('0 0 * * *')
  .timeZone('America/Sao_Paulo')
  .onRun(async (context) => {
    
    const collectionsToReset = ['motoristas_cadastros', 'motoristas_online'];
    
    for (const col of collectionsToReset) {
      let emProcessamento = true;
      while (emProcessamento) {
        const snapshot = await db.collection(col)
          .where('retornosUsadosHoje', '>', 0)
          .limit(400)
          .get();
          
        if (snapshot.empty) {
          emProcessamento = false;
          break;
        }
        
        const batch = db.batch();
        snapshot.forEach(doc => {
          batch.update(doc.ref, {
            retornosUsadosHoje: 0,
            modoRetorno: false,
            destinoRetorno: FieldValue.delete(),
            latitudeRetorno: FieldValue.delete(),
            longitudeRetorno: FieldValue.delete(),
            atualizadoEm: FieldValue.serverTimestamp()
          });
        });
        await batch.commit();
      }
    }
    return null;
  });

// ========================================================
// 5. ATIVAÇÃO ATÔMICA DO MODO RETORNO
// ========================================================
exports.ativarModoRetorno = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Sessão inválida.');
  }

  const uid = context.auth.uid;
  const destinoRetorno = sanitizeText(data?.destinoRetorno, 200);
  if (!destinoRetorno) {
    throw new functions.https.HttpsError('invalid-argument', 'Destino obrigatório.');
  }

  let coordinates = { lat: null, lng: null };
  if (data?.lat !== undefined || data?.lng !== undefined) {
    coordinates = validateCoordinates(data?.lat, data?.lng, 'destinoRetorno');
  }

  const motoristaRef = db.collection('motoristas_cadastros').doc(uid);
  const motoristaOnlineRef = db.collection('motoristas_online').doc(uid);

  try {
    await db.runTransaction(async transaction => {
      const onlineSnap = await transaction.get(motoristaOnlineRef);
      if (!onlineSnap.exists || onlineSnap.data()?.online !== true) {
        throw new functions.https.HttpsError('failed-precondition', 'MOTORISTA_OFFLINE');
      }

      const motoristaSnap = await transaction.get(motoristaRef);
      if (!motoristaSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'PERFIL_NAO_ENCONTRADO');
      }

      const usados = Number(motoristaSnap.data()?.retornosUsadosHoje || 0);
      if (!Number.isFinite(usados) || usados >= 2) {
        throw new functions.https.HttpsError('resource-exhausted', 'LIMITE_RETORNO_DIARIO_ATINGIDO');
      }

      const payloadUpdate = {
        modoRetorno: true,
        destinoRetorno,
        retornosUsadosHoje: usados + 1,
        latitudeRetorno: coordinates.lat,
        longitudeRetorno: coordinates.lng,
        atualizadoEm: FieldValue.serverTimestamp()
      };

      transaction.set(motoristaRef, payloadUpdate, { merge: true });
      transaction.set(motoristaOnlineRef, payloadUpdate, { merge: true });
    });

    return { success: true, message: 'Modo Retorno Armado.' };
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    console.error('[MODO RETORNO] Falha:', error.message);
    throw new functions.https.HttpsError('internal', 'Falha ao ativar o modo retorno.');
  }
});

// ========================================================
// 6. RADAR DO MURAL (Broadcasting - Avisa a frota, mas NÃO trava a carga)
// ========================================================
exports.iniciarDespachoAutomatico = functions.runWith(runtimeOpts).firestore
  .document('fretes/{freteId}')
  .onUpdate(async (change, context) => {
    const antes = change.before.data();
    const depois = change.after.data();
    const freteId = context.params.freteId;

    if (antes.status === 'disponivel' || depois.status !== 'disponivel') return null;
    if (depois.pagamentoStatus !== 'aprovado' || depois.motoristaId) return null;

    const origemLat = Number(depois.origem?.lat ?? depois.origemLat);
    const origemLng = Number(depois.origem?.lng ?? depois.origemLng);
    const categoria = sanitizeText(depois.categoria || depois.veiculo, 40)?.toLowerCase();

    if (!Number.isFinite(origemLat) || !Number.isFinite(origemLng)) return null;
    if (!categoria || !VALID_VEHICLE_CATEGORIES.has(categoria)) return null;

    // ISOLAMENTO QA/PROD
    const freteIsQA = depois.isQA === true || depois.isQAFreight === true;

    try {
      const opened = await db.runTransaction(async transaction => {
        const currentSnap = await transaction.get(change.after.ref);
        if (!currentSnap.exists) return false;
        const current = currentSnap.data();
        if (current.status !== 'disponivel' || current.pagamentoStatus !== 'aprovado' || current.motoristaId) {
          return false;
        }

        transaction.update(change.after.ref, {
          ofertaExpiraEm: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000),
          dispatchStatus: 'mural_aberto',
          atualizadoEm: FieldValue.serverTimestamp()
        });
        return true;
      });

      if (!opened) return null;

      // RESOLUÇÃO DE CONTRATO (COMPATIBILIDADE DE CATEGORIA)
      // Etapa 0.3: tabela única em lib/regras-operacionais.js (mesma usada no aceite).
      const categoriasBusca = CATEGORIAS_EQUIVALENTES[categoria] || [categoria];

      const motoristasSnap = await db.collection('motoristas_cadastros')
        .where('online', '==', true)
        .where('disponivel', '==', true)
        .where('categoria', 'in', categoriasBusca)
        .get();

      await Promise.all(motoristasSnap.docs.map(async motoristaDoc => {
        const motorista = motoristaDoc.data();
        
        // APLICAÇÃO DA BARREIRA DE ISOLAMENTO (NUNCA CRUZA QA COM PROD)
        const motoristaIsQA = motorista.isQA === true || motorista.isQADriver === true;
        if (freteIsQA !== motoristaIsQA) return;

        const latitude = Number(motorista.location?.lat ?? motorista.latitude);
        const longitude = Number(motorista.location?.lng ?? motorista.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

        const distancia = calcularDistanciaExata(origemLat, origemLng, latitude, longitude);
        if (distancia > 50) return;

        const valorMotorista = Number(depois.valorMotorista || depois.valorTotal || 0);
        await sendPushInternal(
          motoristaDoc.id,
          'motorista',
          '🚚 Nova Carga no Mural!',
          `R$ ${Number.isFinite(valorMotorista) ? valorMotorista.toFixed(2) : '0,00'} - A ${distancia.toFixed(1)} km de você. Abra o app para aceitar!`,
          { freteId, tipo: 'novo_frete' }
        );
      }));
    } catch (error) {
      console.error('[MURAL ERRO]', error);
    }

    return null;
  });

// ========================================================
// 6.1 AVANÇO DE FILA DISPATCH (D1 REAL)
// ========================================================
exports.avancarDispatchParaProximoMotorista = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Sessão inválida para avanço de fila.');
  }

  const freteId = sanitizeText(data?.freteId, 160);
  if (!freteId) {
    throw new functions.https.HttpsError('invalid-argument', 'FreteId é obrigatório.');
  }

  const freteRef = db.collection('fretes').doc(freteId);
  let motoristaSelecionado = null;
  let isFallbackMural = false;
  let valorFila = 0;
  let distanciaFila = 0;

  await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    if (!snap.exists) {
      throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    }

    const frete = snap.data();

    // 2. Verificar se o frete ainda pode receber motorista
    if (!['disponivel', 'buscando_motorista'].includes(frete.status)) {
      throw new functions.https.HttpsError('failed-precondition', 'Status da viagem bloqueado para novos motoristas.');
    }

    // Cenário Aceite durante o avanço: Evita que Motorista 2 seja chamado se Motorista 1 já aceitou.
    if (frete.motoristaId) {
      throw new functions.https.HttpsError('failed-precondition', 'O frete já foi aceito por um motorista e alocado.');
    }

    // 3. Respeitar validação de pagamento
    if (frete.pagamentoStatus !== 'aprovado') {
      throw new functions.https.HttpsError('failed-precondition', 'Operação retida. Pagamento não está aprovado.');
    }

    // 4. Isolamento QA / PRODUÇÃO
    const freteIsQA = frete.isQA === true || frete.isQAFreight === true;

    // 5 & 6. Lendo fila e index atual
    const fila = Array.isArray(frete.candidatosFila) ? frete.candidatosFila : [];
    let currentIndex = typeof frete.dispatchIndex === 'number' ? frete.dispatchIndex : -1;
    valorFila = Number(frete.valorMotorista || frete.valorTotal || 0);

    if (fila.length === 0) {
      isFallbackMural = true;
    } else {
      // 7. Encontrar o próximo candidato válido
      while (currentIndex + 1 < fila.length) {
        currentIndex++;
        const candidateId = fila[currentIndex];
        if (!candidateId) continue;

        const motoristaRef = db.collection('motoristas_cadastros').doc(candidateId);
        const motoristaSnap = await transaction.get(motoristaRef);

        if (motoristaSnap.exists) {
          const motorista = motoristaSnap.data();
          const motoristaIsQA = motorista.isQA === true || motorista.isQADriver === true;

          if (freteIsQA === motoristaIsQA && motorista.online === true && motorista.disponivel === true) {
            motoristaSelecionado = candidateId;

            // Base formativa para a notificação PUSH
            const origemLat = Number(frete.origem?.lat ?? frete.origemLat);
            const origemLng = Number(frete.origem?.lng ?? frete.origemLng);
            const latitude = Number(motorista.location?.lat ?? motorista.latitude);
            const longitude = Number(motorista.location?.lng ?? motorista.longitude);
            if (Number.isFinite(origemLat) && Number.isFinite(latitude)) {
              distanciaFila = calcularDistanciaExata(origemLat, origemLng, latitude, longitude);
            }
            break;
          }
        }
      }

      if (!motoristaSelecionado) {
        isFallbackMural = true;
      }
    }

    // 8. Atualizar de forma segura e exclusiva via Transação
    if (motoristaSelecionado) {
      transaction.update(freteRef, {
        dispatchIndex: currentIndex,
        motoristaAtualDestaque: motoristaSelecionado,
        dispatchStatus: 'ofertando_fila',
        dispatchStartedAt: FieldValue.serverTimestamp(),
        ofertaExpiraEm: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000), 
        atualizadoEm: FieldValue.serverTimestamp()
      });
    } else if (isFallbackMural) {
      // 10. Fallback Mural - Comportamento Atual Preservado
      transaction.update(freteRef, {
        dispatchIndex: currentIndex,
        motoristaAtualDestaque: null,
        dispatchStatus: 'mural_aberto',
        ofertaExpiraEm: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000),
        atualizadoEm: FieldValue.serverTimestamp()
      });
    }
  });

  // 9. Utilizar o mecanismo de Oferta RTDB/Push que já existe no projeto
  if (motoristaSelecionado) {
    await sendPushInternal(
      motoristaSelecionado,
      'motorista',
      '🚚 Nova Carga Direcionada!',
      `R$ ${Number.isFinite(valorFila) ? valorFila.toFixed(2) : '0,00'} - A ${distanciaFila.toFixed(1)} km. Você é o próximo da fila!`,
      { freteId, tipo: 'nova_oferta_fila' }
    );
    return { success: true, dispatchStatus: 'ofertando_fila', motoristaOfertado: motoristaSelecionado };
  }

  if (isFallbackMural) {
    return { success: true, dispatchStatus: 'mural_aberto', fallback: true };
  }
});

// ========================================================
// 7. WATCHDOG DO MURAL (O verdadeiro Ceifador de 15 Minutos)
// ========================================================
exports.watchdogOfertasExpiradas = functions.runWith(runtimeOpts).pubsub.schedule('every 1 minutes').onRun(async () => {
  const agora = Timestamp.now();
  // ETAPA 0.3 (F8): faltava o operador '==' nos filtros. A consulta lançava erro
  // a cada execução e o mural nunca expirava.
  const fretesExpirados = await db.collection('fretes')
    .where('status', '==', 'disponivel')
    .where('dispatchStatus', '==', 'mural_aberto')
    .where('ofertaExpiraEm', '<', agora)
    .limit(100)
    .get();

  if (fretesExpirados.empty) return null;

  // allSettled: a falha de um frete não impede o encerramento dos demais.
  const resultados = await Promise.allSettled(fretesExpirados.docs.map(async docFrete => {
    await db.runTransaction(async transaction => {
      const currentSnap = await transaction.get(docFrete.ref);
      if (!currentSnap.exists) return;

      const current = currentSnap.data();
      const expiresAt = current.ofertaExpiraEm?.toMillis?.();
      if (
        current.status !== 'disponivel' ||
        current.dispatchStatus !== 'mural_aberto' ||
        current.motoristaId ||
        !Number.isFinite(expiresAt) ||
        expiresAt >= Date.now()
      ) return;

      transaction.update(docFrete.ref, {
        status: 'sem_motorista',
        dispatchStatus: 'encerrado',
        motivoEncerramento: 'Tempo limite do Mural (15min) excedido',
        atualizadoEm: FieldValue.serverTimestamp()
      });
    });
  }));

  const falhas = resultados.filter(r => r.status === 'rejected');
  if (falhas.length) {
    console.error(`[WATCHDOG_MURAL] ${falhas.length} frete(s) não puderam ser encerrados:`, falhas.map(f => f.reason?.message || f.reason));
  }

  return null;
});

// ========================================================
// 7.1. WATCHDOG DE RESERVAS LEGADAS
// ========================================================
exports.watchdogReservasExpiradas = functions.runWith(runtimeOpts).pubsub.schedule('every 1 minutes').onRun(async () => {
  const agoraMs = Date.now();
  const reservasExpiradas = await db.collection('fretes')
    .where('status', '==', 'reservado_aguardando_pagamento')
    .where('reservaExpiraEm', '<', agoraMs)
    .limit(100)
    .get();

  if (reservasExpiradas.empty) return null;

  await Promise.all(reservasExpiradas.docs.map(async docFrete => {
    await db.runTransaction(async transaction => {
      const currentSnap = await transaction.get(docFrete.ref);
      if (!currentSnap.exists) return;

      const current = currentSnap.data();
      const expiraEm = Number(current.reservaExpiraEm);
      if (current.status !== 'reservado_aguardando_pagamento' || !Number.isFinite(expiraEm) || expiraEm >= Date.now()) {
        return;
      }

      if (current.pagamentoStatus === 'aprovado' && current.motoristaId) {
        transaction.update(docFrete.ref, {
          status: 'aceito',
          dispatchStatus: 'encerrado',
          reservaExpiraEm: null,
          ofertaExpiraEm: null,
          atualizadoEm: FieldValue.serverTimestamp()
        });
        return;
      }

      let motoristaOnlineRef = null;
      let motoristaOnlineSnap = null;
      if (current.motoristaId) {
        motoristaOnlineRef = db.collection('motoristas_online').doc(current.motoristaId);
        motoristaOnlineSnap = await transaction.get(motoristaOnlineRef);
      }

      transaction.update(docFrete.ref, {
        status: 'expirado',
        dispatchStatus: 'encerrado',
        motoristaId: null,
        motoristaNome: null,
        motoristaTelefone: null,
        motoristaZap: null,
        motoristaLat: null,
        motoristaLng: null,
        reservaExpiraEm: null,
        ofertaExpiraEm: null,
        alertaInsucesso: true,
        motivoCancelamento: 'Reserva legada expirada sem confirmação de pagamento.',
        atualizadoEm: FieldValue.serverTimestamp()
      });

      if (motoristaOnlineRef && motoristaOnlineSnap?.exists) {
        const online = motoristaOnlineSnap.data();
        const linkedToFreight = [online.freteAtualId, online.activeTripId, online.currentTripId].includes(docFrete.id);
        if (linkedToFreight) {
          transaction.set(motoristaOnlineRef, {
            state: 'ONLINE',
            freteAtualId: null,
            activeTripId: null,
            currentTripId: null,
            disponivel: true,
            atualizadoEm: FieldValue.serverTimestamp()
          }, { merge: true });
        }
      }
    });
  }));

  console.log(`[WATCHDOG RESERVAS] ${reservasExpiradas.size} reserva(s) legada(s) processada(s) sem republicação automática.`);
  return null;
});

// ========================================================
// 8. NOTIFICAÇÃO DE ENTREGA CONCLUÍDA
// ========================================================
exports.notificarEntregaConcluida = functions.firestore.document('fretes/{freteId}').onUpdate(async (change, context) => {
  const antes = change.before.data();
  const depois = change.after.data();
  
  if (antes.status !== 'em_transporte' && antes.status !== 'finalizando') return null;
  if (depois.status !== 'entregue' && depois.status !== 'finalizado') return null;
  
  if (depois.clienteId) {
    await sendPushInternal(
      depois.clienteId,
      'cliente',
      '📦 Entrega confirmada',
      'A entrega foi confirmada. O processamento financeiro seguirá o fluxo seguro da plataforma.',
      { freteId: context.params.freteId, tipo: 'entrega' }
    );
  }
  return null;
});

// ========================================================
// 9. WATCHDOG DE LIBERAÇÃO DE AGENDAMENTOS
// ========================================================
exports.watchdogLiberacaoAgendados = functions.runWith(runtimeOpts).pubsub.schedule('every 2 minutes').onRun(async () => {
  const agora = Timestamp.now();
  const fretesAgendados = await db.collection('fretes')
    .where('status', '==', 'agendado')
    .where('dataAgendada', '<=', agora)
    .limit(100)
    .get();

  if (fretesAgendados.empty) return null;

  await Promise.all(fretesAgendados.docs.map(async docFrete => {
    await db.runTransaction(async transaction => {
      const currentSnap = await transaction.get(docFrete.ref);
      if (!currentSnap.exists) return;

      const current = currentSnap.data();
      const scheduledAt = current.dataAgendada?.toMillis?.();
      if (
        current.status !== 'agendado' ||
        current.pagamentoStatus !== 'aprovado' ||
        current.motoristaId ||
        !Number.isFinite(scheduledAt) ||
        scheduledAt > Date.now()
      ) return;

      transaction.update(docFrete.ref, {
        status: 'disponivel',
        dispatchStatus: 'liberado_por_horario',
        atualizadoEm: FieldValue.serverTimestamp()
      });
    });
  }));

  console.log(`[WATCHDOG AGENDAMENTOS] ${fretesAgendados.size} agendamento(s) elegível(is) verificado(s).`);
  return null;
});

// ========================================================
// 10. WATCHDOG DE PAGAMENTOS NÃO CONCLUÍDOS
// ========================================================
exports.watchdogLimpezaFretesExpirados = functions.runWith(runtimeOpts).pubsub.schedule('every 15 minutes').onRun(async () => {
  const agoraMs = Date.now();
  const fretesExpirados = await db.collection('fretes')
    .where('status', '==', 'aguardando_pagamento')
    .where('expiraEm', '<', agoraMs)
    .limit(200)
    .get();

  if (fretesExpirados.empty) return null;

  await Promise.all(fretesExpirados.docs.map(async docFrete => {
    await db.runTransaction(async transaction => {
      const currentSnap = await transaction.get(docFrete.ref);
      if (!currentSnap.exists) return;

      const current = currentSnap.data();
      const expiresAt = Number(current.expiraEm);
      if (
        current.status !== 'aguardando_pagamento' ||
        current.pagamentoStatus === 'aprovado' ||
        !Number.isFinite(expiresAt) ||
        expiresAt >= Date.now()
      ) return;

      transaction.update(docFrete.ref, {
        status: 'expirado',
        dispatchStatus: 'expirado_pagamento_nao_concluido',
        motivoEncerramento: 'Pagamento não concluído dentro da janela operacional.',
        atualizadoEm: FieldValue.serverTimestamp()
      });
    });
  }));

  console.log(`[WATCHDOG PAGAMENTO] ${fretesExpirados.size} pagamento(s) pendente(s) verificado(s).`);
  return null;
});

// ========================================================
// 11. AÇÕES OPERACIONAIS DO MOTORISTA (AUTORIDADE SERVER-SIDE)
// ========================================================
const DRIVER_OPERATIONAL_TRANSITIONS = {
  aceito: ['indo_coleta'],
  indo_coleta: ['chegou_coleta'],
  chegou_coleta: ['coletando'],
  coletando: [], // BLINDAGEM F03: Impede bypass para 'em_transporte'. Exige validação de PIN ou Exceção.
};

const DRIVER_CANCELABLE_STATUSES = new Set([
  'aceito', 'indo_coleta', 'chegou_coleta', 'coletando', 'em_transporte'
]);

const DRIVER_STATE_BY_TRIP_STATUS = {
  indo_coleta: 'indo_coleta',
  chegou_coleta: 'chegou_coleta',
  coletando: 'coletando',
  em_transporte: 'em_transporte',
};

exports.atualizarDisponibilidadeMotorista = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Motorista não autenticado.');
  }
  if (typeof data?.online !== 'boolean') {
    throw new functions.https.HttpsError('invalid-argument', 'Disponibilidade inválida.');
  }

  const motoristaId = context.auth.uid;
  const motoristaRef = db.collection('motoristas_cadastros').doc(motoristaId);
  const motoristaOnlineRef = db.collection('motoristas_online').doc(motoristaId);

  return db.runTransaction(async transaction => {
    const motoristaSnap = await transaction.get(motoristaRef);
    if (!motoristaSnap.exists || motoristaSnap.data()?.status !== 'aprovado') {
      throw new functions.https.HttpsError('permission-denied', 'Cadastro do motorista não está aprovado.');
    }

    const motorista = motoristaSnap.data();
    const activeTripId = motorista.activeTripId || motorista.currentTripId || motorista.freteAtualId || null;
    if (!data.online && activeTripId) {
      throw new functions.https.HttpsError('failed-precondition', 'Finalize ou cancele a operação ativa antes de sair do radar.');
    }

    const now = FieldValue.serverTimestamp();
    const profileUpdate = {
      online: data.online,
      disponivel: data.online && !activeTripId,
      state: data.online ? (activeTripId ? motorista.state || 'aceitou' : 'online') : 'offline',
      heartbeat: data.online ? Date.now() : null,
      atualizadoEm: now,
    };
    transaction.set(motoristaRef, profileUpdate, { merge: true });

    if (!data.online) {
      transaction.delete(motoristaOnlineRef);
    } else {
      const location = motorista.location && typeof motorista.location === 'object' ? motorista.location : {};
      transaction.set(motoristaOnlineRef, {
        ...profileUpdate,
        nome: sanitizeText(motorista.nome, 160) || 'Motorista',
        categoria: sanitizeText(motorista.categoria, 40)?.toLowerCase() || '',
        latitude: Number.isFinite(Number(motorista.latitude ?? location.lat)) ? Number(motorista.latitude ?? location.lat) : null,
        longitude: Number.isFinite(Number(motorista.longitude ?? location.lng)) ? Number(motorista.longitude ?? location.lng) : null,
        heartbeat: Date.now(),
      }, { merge: true });
    }

    return { success: true, online: data.online };
  });
});

exports.watchdogPresencaMotoristas = functions.runWith(runtimeOpts).pubsub.schedule('every 2 minutes').onRun(async () => {
  const cutoff = Date.now() - 2 * 60 * 1000;
  const onlineSnap = await db.collection('motoristas_cadastros')
    .where('online', '==', true)
    .limit(500)
    .get();

  const staleDrivers = onlineSnap.docs.filter(driverDoc => {
    const heartbeat = Number(driverDoc.data().heartbeat || 0);
    return !Number.isFinite(heartbeat) || heartbeat < cutoff;
  });
  if (staleDrivers.length === 0) return null;

  const batch = db.batch();
  for (const driverDoc of staleDrivers) {
    const driver = driverDoc.data();
    const hasActiveTrip = Boolean(driver.activeTripId || driver.currentTripId || driver.freteAtualId);
    batch.set(driverDoc.ref, {
      online: false,
      disponivel: false,
      state: hasActiveTrip ? driver.state || 'aceitou' : 'offline',
      atualizadoEm: FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.delete(db.collection('motoristas_online').doc(driverDoc.id));
  }
  await batch.commit();
  console.log(`[PRESENÇA] ${staleDrivers.length} motorista(s) desconectado(s) por heartbeat vencido.`);
  return null;
});

exports.alterarStatusOperacionalMotorista = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Motorista não autenticado.');
  }

  const freteId = sanitizeText(data?.freteId, 160);
  const novoStatus = sanitizeText(data?.novoStatus, 80);
  const motivo = sanitizeText(data?.motivo, 500);
  if (!freteId || !novoStatus) {
    throw new functions.https.HttpsError('invalid-argument', 'Frete ou ação operacional não informados.');
  }

  const motoristaId = context.auth.uid;
  const freteRef = db.collection('fretes').doc(freteId);
  const motoristaRef = db.collection('motoristas_cadastros').doc(motoristaId);
  const motoristaOnlineRef = db.collection('motoristas_online').doc(motoristaId);

  const secretsRef = freteRef.collection('secrets').doc('pins');

  return db.runTransaction(async transaction => {
    const [freteSnap, motoristaSnap, secretsSnap] = await Promise.all([
      transaction.get(freteRef),
      transaction.get(motoristaRef),
      transaction.get(secretsRef),
    ]);
    if (!freteSnap.exists) {
      throw new functions.https.HttpsError('not-found', 'Ordem operacional não encontrada.');
    }

    const frete = freteSnap.data();
    const motorista = motoristaSnap.exists ? motoristaSnap.data() : null;
    const secrets = secretsSnap.exists ? secretsSnap.data() : {};
    const now = FieldValue.serverTimestamp();
    const chatRef = freteRef.collection('chat').doc();

    // ETAPA 0.3 (PIN de coleta): fretes criados antes da correção não têm PIN de
    // coleta. Gera o PIN que falta enquanto a viagem ainda não chegou à coleta, para
    // o cliente recebê-lo em tempo real (ClientStatusCard lê secrets/pins).
    const garantirPinColeta = () => {
      if (!secrets.pinColeta) {
        transaction.set(secretsRef, {
          pinColeta: gerarPin(),
          atualizadoEm: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    };

    if (novoStatus === 'aceito') {
      if (!motorista || motorista.status !== 'aprovado') {
        throw new functions.https.HttpsError('permission-denied', 'Cadastro do motorista não está aprovado.');
      }

      // ISOLAMENTO QA/PROD BARREIRA EXTRA NO ACEITE DIRETO
      const freteIsQA = frete.isQA === true || frete.isQAFreight === true;
      const motoristaIsQA = motorista.isQA === true || motorista.isQADriver === true;
      if (freteIsQA !== motoristaIsQA) {
        throw new functions.https.HttpsError('permission-denied', 'Incompatibilidade de ambiente operacional (QA vs PROD). Acesso negado.');
      }

      if (frete.status === 'aceito' && frete.motoristaId === motoristaId) {
        return { success: true, novoStatus: 'aceito', idempotent: true };
      }

      // ETAPA 0.3: categoria do veículo e peso da carga validados no servidor
      // (antes só o feed do app filtrava, com grupos amplos).
      const compatibilidade = validarCompatibilidadeAceite(frete, motorista, VEHICLE_WEIGHT_LIMITS);
      if (!compatibilidade.ok) {
        throw new functions.https.HttpsError('failed-precondition', compatibilidade.mensagem, {
          motivo: compatibilidade.motivo,
        });
      }
      const activeTripId = motorista.activeTripId || motorista.currentTripId || motorista.freteAtualId || null;
      if (activeTripId && activeTripId !== freteId) {
        throw new functions.https.HttpsError('failed-precondition', 'O motorista já possui outra operação ativa.');
      }
      if (motorista.online !== true || motorista.disponivel === false) {
        throw new functions.https.HttpsError('failed-precondition', 'Entre no radar e fique disponível antes de aceitar.');
      }
      if (!['disponivel', 'buscando_motorista'].includes(frete.status)) {
        throw new functions.https.HttpsError('already-exists', 'Este frete não está mais disponível.');
      }
      if (frete.pagamentoStatus !== 'aprovado') {
        throw new functions.https.HttpsError('failed-precondition', 'Pagamento do frete não está aprovado.');
      }
      // ETAPA 0.5 (A3): frete com reembolso em andamento ou concluído não pode
      // ser aceito. O /api/reembolso marca statusReembolso 'processing' numa
      // transação; este aceite também é transação no mesmo documento, então um
      // dos dois sempre vê o outro.
      if (frete.statusReembolso === 'processing' || frete.reembolsado === true) {
        throw new functions.https.HttpsError('failed-precondition', 'Este frete está em reembolso e não pode ser aceito.', {
          motivo: 'reembolso_em_andamento',
        });
      }
      if (frete.motoristaId && frete.motoristaId !== motoristaId) {
        throw new functions.https.HttpsError('already-exists', 'Este frete já foi aceito por outro motorista.');
      }
      const expiresAt = parseTimestampMillis(frete.ofertaExpiraEm);
      if (Number.isFinite(expiresAt) && expiresAt < Date.now()) {
        throw new functions.https.HttpsError('deadline-exceeded', 'A oferta expirou e não pode mais ser aceita.');
      }

      const driverUpdate = {
        state: 'aceitou',
        online: true,
        disponivel: false,
        freteAtualId: freteId,
        activeTripId: freteId,
        currentTripId: freteId,
        atualizadoEm: now,
      };
      transaction.update(freteRef, {
        status: 'aceito',
        dispatchStatus: 'encerrado',
        motoristaId,
        motoristaNome: sanitizeText(motorista.nome, 160) || 'Motorista',
        motoristaTelefone: sanitizeText(motorista.whatsapp || motorista.telefone, 40) || '',
        motoristaZap: sanitizeText(motorista.whatsapp || motorista.telefone, 40) || '',
        motoristaVeiculo: sanitizeText(motorista.veiculo, 120) || '',
        motoristaPlaca: sanitizeText(motorista.placa, 20) || '',
        motoristaFoto: sanitizeText(motorista.fotoSelfie, 1000) || '',
        motoristaAvaliacao: Number.isFinite(Number(motorista.avaliacao)) ? Number(motorista.avaliacao) : 5,
        veiculo: sanitizeText(motorista.veiculo, 120) || frete.veiculo,
        placa: sanitizeText(motorista.placa, 20) || '',
        foto: sanitizeText(motorista.fotoSelfie, 1000) || '',
        avaliacao: Number.isFinite(Number(motorista.avaliacao)) ? Number(motorista.avaliacao) : 5,
        motoristaAtualDestaque: null,
        reservadoEm: null,
        reservaExpiraEm: null,
        ofertaExpiraEm: null,
        aceitoEm: now,
        atualizadoEm: now,
      });
      transaction.set(motoristaRef, driverUpdate, { merge: true });
      transaction.set(motoristaOnlineRef, {
        ...driverUpdate,
        nome: sanitizeText(motorista.nome, 160) || 'Motorista',
        categoria: sanitizeText(motorista.categoria, 40)?.toLowerCase() || '',
      }, { merge: true });
      garantirPinColeta();
      transaction.set(chatRef, {
        texto: '🔔 [Torre Operacional]: Frete aceito. Motorista vinculado e deslocamento para coleta liberado.',
        nome: 'Torre de Controle (Operação)',
        tipoUsuario: 'admin',
        createdAt: now,
      });
      return { success: true, novoStatus: 'aceito' };
    }

    if (frete.motoristaId !== motoristaId) {
      throw new functions.https.HttpsError('permission-denied', 'Esta operação não pertence ao motorista autenticado.');
    }
    if (frete.pagamentoStatus !== 'aprovado') {
      throw new functions.https.HttpsError('failed-precondition', 'Pagamento do frete não está aprovado.');
    }

    if (novoStatus === 'cancelar_motorista') {
      if (!DRIVER_CANCELABLE_STATUSES.has(frete.status)) {
        throw new functions.https.HttpsError('failed-precondition', 'O status atual não permite cancelamento pelo motorista.');
      }
      if (!motivo) {
        throw new functions.https.HttpsError('invalid-argument', 'Informe o motivo do cancelamento.');
      }

      const isAgendado = frete.tipoFrete === 'agendado' || frete.agendado === true;
      const nextStatus = isAgendado ? 'agendado' : 'disponivel';
      transaction.update(freteRef, {
        status: nextStatus,
        dispatchStatus: isAgendado ? 'retido_agendamento' : 'mural_aberto',
        motoristaId: null,
        motoristaNome: null,
        motoristaTelefone: null,
        motoristaZap: null,
        motoristaVeiculo: null,
        motoristaPlaca: null,
        motoristaFoto: null,
        motoristaAvaliacao: null,
        veiculo: frete.categoria || frete.veiculo,
        placa: null,
        foto: null,
        avaliacao: null,
        motoristaAtualDestaque: null,
        motoristaLat: null,
        motoristaLng: null,
        reservaExpiraEm: null,
        ofertaExpiraEm: isAgendado ? null : Timestamp.fromMillis(Date.now() + 15 * 60 * 1000),
        isRecusa: true,
        motivoCancelamento: motivo,
        canceladoPorMotoristaEm: now,
        atualizadoEm: now,
      });
      const releasedDriver = {
        state: 'online',
        online: true,
        disponivel: true,
        freteAtualId: null,
        activeTripId: null,
        currentTripId: null,
        atualizadoEm: now,
      };
      transaction.set(motoristaRef, releasedDriver, { merge: true });
      transaction.set(motoristaOnlineRef, releasedDriver, { merge: true });
      transaction.set(chatRef, {
        texto: '⚠️ [Torre Operacional]: Motorista cancelou a operação. Frete encaminhado para redispatch sem novo pagamento.',
        nome: 'Torre de Controle (Operação)',
        tipoUsuario: 'admin',
        createdAt: now,
      });
      return { success: true, novoStatus: nextStatus, redispatch: true };
    }

    if (frete.status === novoStatus) {
      return { success: true, novoStatus, idempotent: true };
    }

    const allowed = DRIVER_OPERATIONAL_TRANSITIONS[frete.status] || [];
    if (!allowed.includes(novoStatus)) {
      throw new functions.https.HttpsError('failed-precondition', `Transição operacional inválida: ${frete.status} → ${novoStatus}.`);
    }

    const tripUpdate = { status: novoStatus, atualizadoEm: now };
    if (novoStatus === 'indo_coleta') tripUpdate.indoColetaEm = now;
    if (novoStatus === 'chegou_coleta') tripUpdate.chegouColetaEm = now;
    if (novoStatus === 'coletando') tripUpdate.coletaIniciadaEm = now;
    if (novoStatus === 'em_transporte') tripUpdate.transporteIniciadoEm = now;

    const driverUpdate = {
      state: DRIVER_STATE_BY_TRIP_STATUS[novoStatus],
      online: true,
      disponivel: false,
      freteAtualId: freteId,
      activeTripId: freteId,
      currentTripId: freteId,
      atualizadoEm: now,
    };

    transaction.update(freteRef, tripUpdate);
    transaction.set(motoristaRef, driverUpdate, { merge: true });
    transaction.set(motoristaOnlineRef, driverUpdate, { merge: true });
    // Viagens aceitas antes da correção: o PIN de coleta é gerado até o início da coleta.
    if (['indo_coleta', 'chegou_coleta', 'coletando'].includes(novoStatus)) {
      garantirPinColeta();
    }
    transaction.set(chatRef, {
      texto: novoStatus === 'indo_coleta'
        ? '🚚 [Torre Operacional]: Motorista iniciou o deslocamento para a coleta.'
        : novoStatus === 'chegou_coleta'
          ? '📍 [Torre Operacional]: Motorista confirmou chegada ao ponto de coleta.'
          : novoStatus === 'coletando'
            ? '📦 [Torre Operacional]: Coleta iniciada no local.'
            : '🚀 [Torre Operacional]: Coleta concluída. Motorista iniciou a rota de entrega.',
      nome: 'Torre de Controle (Operação)',
      tipoUsuario: 'admin',
      createdAt: now,
    });

    return { success: true, novoStatus };
  });
});

exports.registrarInteracaoFrete = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Motorista não autenticado.');
  }

  const freteId = sanitizeText(data?.freteId, 160);
  const tipo = sanitizeText(data?.tipo, 40);
  if (!freteId || !['visualizacao', 'interesse', 'favorito'].includes(tipo)) {
    throw new functions.https.HttpsError('invalid-argument', 'Interação inválida.');
  }

  const freteRef = db.collection('fretes').doc(freteId);
  const interactionRef = freteRef.collection('interacoes_motoristas').doc(`${context.auth.uid}_${tipo}`);
  return db.runTransaction(async transaction => {
    const [freteSnap, interactionSnap] = await Promise.all([
      transaction.get(freteRef),
      transaction.get(interactionRef),
    ]);
    if (!freteSnap.exists) {
      throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    }
    const frete = freteSnap.data();
    if (!['disponivel', 'buscando_motorista'].includes(frete.status) || frete.pagamentoStatus !== 'aprovado') {
      throw new functions.https.HttpsError('failed-precondition', 'Frete não está elegível para interação.');
    }

    if (!interactionSnap.exists) {
      const field = tipo === 'visualizacao' ? 'visualizacoes' : tipo === 'interesse' ? 'interessados' : 'favoritos';
      transaction.update(freteRef, {
        [field]: FieldValue.increment(1),
        atualizadoEm: FieldValue.serverTimestamp(),
      });
      transaction.set(interactionRef, {
        motoristaId: context.auth.uid,
        tipo,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    return { success: true, counted: !interactionSnap.exists };
  });
});

exports.registrarEvidenciaFrete = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Motorista não autenticado.');
  }

  const freteId = sanitizeText(data?.freteId, 160);
  const etapa = sanitizeText(data?.etapa, 80);
  const fotoUrl = sanitizeText(data?.fotoUrl, 1600);
  if (!freteId || !etapa || !fotoUrl || !/^(coleta|parada_\d+)$/.test(etapa)) {
    throw new functions.https.HttpsError('invalid-argument', 'Evidência inválida.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(fotoUrl);
  } catch {
    throw new functions.https.HttpsError('invalid-argument', 'URL da evidência inválida.');
  }
  const expectedPath = encodeURIComponent(`pods/${freteId}/${etapa}.jpg`);
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'firebasestorage.googleapis.com' || !parsedUrl.pathname.includes(expectedPath)) {
    throw new functions.https.HttpsError('permission-denied', 'A evidência não pertence a esta etapa da operação.');
  }

  const freteRef = db.collection('fretes').doc(freteId);
  return db.runTransaction(async transaction => {
    const freteSnap = await transaction.get(freteRef);
    if (!freteSnap.exists) {
      throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    }
    const frete = freteSnap.data();
    if (frete.motoristaId !== context.auth.uid || frete.pagamentoStatus !== 'aprovado') {
      throw new functions.https.HttpsError('permission-denied', 'Motorista não autorizado para esta evidência.');
    }

    const expectedStage = frete.status === 'coletando'
      ? 'coleta'
      : frete.status === 'em_transporte'
        ? `parada_${Number(frete.paradaAtualIndex || 0)}`
        : null;
    if (!expectedStage || etapa !== expectedStage) {
      throw new functions.https.HttpsError('failed-precondition', 'A evidência não corresponde à etapa atual.');
    }

    transaction.update(freteRef, {
      [`fotosPod.${etapa}`]: fotoUrl,
      atualizadoEm: FieldValue.serverTimestamp(),
    });
    return { success: true, etapa };
  });
});

// ========================================================
// 12. VALIDAÇÃO DE PIN E FOTO (ZERO TRUST - SEGURANÇA MESTRE)
// ========================================================
exports.validarPinDaEtapa = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  // 1. Autenticação e Inputs
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const { freteId, pin } = data;
  if (!freteId || pin === null || pin === undefined || String(pin).trim() === '') {
    throw new functions.https.HttpsError('invalid-argument', 'Frete ou PIN não informados.');
  }

  const freteRef = db.collection('fretes').doc(freteId);
  const secretsRef = freteRef.collection('secrets').doc('pins');
  const motoristaRef = db.collection('motoristas_cadastros').doc(context.auth.uid);
  const motoristaOnlineRef = db.collection('motoristas_online').doc(context.auth.uid);

  // 2. Transação Atômica (Evita concorrência e dupla validação)
  const result = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(freteRef);
    const secretsSnap = await transaction.get(secretsRef);
    
    if (!snapshot.exists) {
      throw new functions.https.HttpsError('not-found', 'Ordem operacional não encontrada.');
    }

    const frete = snapshot.data();
    const secrets = secretsSnap.exists ? secretsSnap.data() : {};

    // Validação de Identidade (Apenas o motorista dono da carga pode validar)
    if (frete.motoristaId !== context.auth.uid) {
      throw new functions.https.HttpsError('permission-denied', 'Você não é o motorista autorizado desta viagem.');
    }
    if (frete.pagamentoStatus !== 'aprovado') {
      throw new functions.https.HttpsError('failed-precondition', 'Pagamento do frete não está aprovado.');
    }

    // Trava de Bruteforce
    if (frete.bloqueioPin) {
      throw new functions.https.HttpsError('permission-denied', 'SISTEMA BLOQUEADO: Limite de tentativas excedido. Contate a Torre.');
    }

    let pinCorreto = '';
    let etapaAtualKey = '';
    let isColeta = false;

    // 3. Roteamento de Etapas (Coleta vs Múltiplas Entregas) - Lendo do SECRET
    if (frete.status === 'coletando') {
      isColeta = true;
      pinCorreto = secrets.pinColeta;
      etapaAtualKey = 'coleta';
    } else if (frete.status === 'em_transporte') {
      const paradaAtualIndex = frete.paradaAtualIndex || 0;
      const paradas = frete.paradas || [];
      const totalEntregas = paradas.length + 1; // CTO FIX: Considera destino final

      if (paradaAtualIndex >= totalEntregas) {
         throw new functions.https.HttpsError('failed-precondition', 'Todas as entregas já foram concluídas.');
      }
      
      pinCorreto = secrets.pinEntregas ? secrets.pinEntregas[paradaAtualIndex] : null;
      etapaAtualKey = `parada_${paradaAtualIndex}`;
    } else {
      throw new functions.https.HttpsError('failed-precondition', 'O status atual da viagem não permite validação de PIN.');
    }

    // 4. Validação de Evidência Fotográfica (Zero Trust)
    if (!frete.fotosPod || !frete.fotosPod[etapaAtualKey]) {
      throw new functions.https.HttpsError('failed-precondition', 'Acesso negado. A foto da evidência ainda não consta no servidor central.');
    }

    // ETAPA 0.3: sem PIN esperado (frete antigo ou PIN já consumido), nenhuma
    // digitação pode estar certa. Antes isso contava tentativa e bloqueava a viagem
    // após 3 erros; agora o motorista é orientado a pedir a exceção à Torre.
    if (pinCorreto === null || pinCorreto === undefined || String(pinCorreto).trim() === '') {
      throw new functions.https.HttpsError('failed-precondition', 'PIN desta etapa indisponível. Solicite a exceção à Torre de Controle.');
    }

    // 5. Motor de Combate a Força Bruta (Tentativas Locais)
    if (String(pin).trim() !== String(pinCorreto ?? '').trim()) {
      const errosAtuais = (frete.tentativasPin || 0) + 1;
      
      if (errosAtuais >= 3) {
        transaction.update(freteRef, {
          tentativasPin: errosAtuais,
          bloqueioPin: true,
          atualizadoEm: FieldValue.serverTimestamp(),
        });
        return { success: false, code: 'permission-denied', message: 'SISTEMA BLOQUEADO: Limite de 3 tentativas excedido. Contate a Torre.' };
      } else {
        transaction.update(freteRef, {
          tentativasPin: errosAtuais,
          atualizadoEm: FieldValue.serverTimestamp(),
        });
        return { success: false, code: 'invalid-argument', message: `PIN incorreto. Restam ${3 - errosAtuais} tentativas.` };
      }
    }

    // 6. SUCESSO - Consumo do PIN (Secret) e Avanço de Etapa (Main)
    const payloadUpdate = {
      tentativasPin: 0,
      atualizadoEm: FieldValue.serverTimestamp()
    };
    
    let secretsUpdate = { atualizadoEm: FieldValue.serverTimestamp() };
    let mensagemLog = '';

    if (isColeta) {
      payloadUpdate.status = 'em_transporte';
      secretsUpdate.pinColeta = null; // PIN CONSUMIDO E INVALIDADO NO SECRET
      mensagemLog = "✅ [Torre Operacional]: Coleta finalizada (PIN validado no servidor). Motorista a caminho do Destino Final.";
    } else {
      const paradaAtualIndex = frete.paradaAtualIndex || 0;
      const paradas = frete.paradas || [];
      const totalEntregas = paradas.length + 1;

      // Consome o PIN desta entrega no secret sem apagar os PINs das entregas seguintes
      const pinEntregasAtualizados = [...(secrets.pinEntregas || [])];
      pinEntregasAtualizados[paradaAtualIndex] = null;
      secretsUpdate.pinEntregas = pinEntregasAtualizados;

      if (paradaAtualIndex + 1 < totalEntregas) {
        payloadUpdate.paradaAtualIndex = paradaAtualIndex + 1;
        payloadUpdate.status = 'em_transporte';
        mensagemLog = `✅ [Torre Operacional]: Entrega ${paradaAtualIndex + 1}/${totalEntregas} validada (PIN consumido). Iniciando trajeto para o próximo ponto.`;
      } else {
        payloadUpdate.status = 'finalizando';
        mensagemLog = "🏁 [Torre Operacional]: Rota Logística Finalizada (Último PIN validado). Aguardando liquidação.";
      }
    }

    transaction.update(freteRef, payloadUpdate);
    transaction.set(secretsRef, secretsUpdate, { merge: true });

    const driverState = payloadUpdate.status === 'finalizando' ? 'finalizando' : 'em_transporte';
    const driverUpdate = {
      state: driverState,
      online: true,
      disponivel: false,
      freteAtualId: freteId,
      activeTripId: freteId,
      currentTripId: freteId,
      atualizadoEm: FieldValue.serverTimestamp(),
    };
    transaction.set(motoristaRef, driverUpdate, { merge: true });
    transaction.set(motoristaOnlineRef, driverUpdate, { merge: true });

    // 7. Registro Autônomo da Torre Operacional no Chat
    const messagesRef = freteRef.collection('chat').doc();
    transaction.set(messagesRef, {
      texto: mensagemLog,
      nome: 'Torre de Controle (Segurança)',
      tipoUsuario: 'admin',
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, novoStatus: payloadUpdate.status };
  });

  if (!result.success) {
    throw new functions.https.HttpsError(result.code, result.message);
  }
  return result;
});

// ========================================================
// 12.1 EXCEÇÃO OPERACIONAL "NÃO RECEBI PIN" (ZERO TRUST)
// ========================================================
exports.solicitarExcecaoSemPin = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  // 1. Autenticação e Inputs
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const freteId = data?.freteId;
  if (!freteId) {
    throw new functions.https.HttpsError('invalid-argument', 'FreteId ausente.');
  }

  const freteRef = db.collection('fretes').doc(freteId);

  return await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(freteRef);
    if (!snapshot.exists) {
      throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    }

    const frete = snapshot.data();

    // 2. Validação de Identidade Operacional
    if (frete.motoristaId !== context.auth.uid) {
      throw new functions.https.HttpsError('permission-denied', 'Não autorizado.');
    }
    if (frete.pagamentoStatus !== 'aprovado') {
      throw new functions.https.HttpsError('failed-precondition', 'Pagamento do frete não está aprovado.');
    }

    // 3. Identificação da Etapa
    let etapaAtualKey = '';
    const paradaAtualIndex = frete.paradaAtualIndex || 0;
    const paradas = frete.paradas || [];
    const totalEntregas = paradas.length + 1;

    if (frete.status === 'coletando') {
      etapaAtualKey = 'coleta';
    } else if (frete.status === 'em_transporte') {
      if (paradaAtualIndex >= totalEntregas) {
        throw new functions.https.HttpsError('failed-precondition', 'Todas as entregas já concluídas.');
      }
      etapaAtualKey = `parada_${paradaAtualIndex}`;
    } else {
      throw new functions.https.HttpsError('failed-precondition', 'O status atual não permite solicitação de exceção.');
    }

    // 6 e 7. VALIDAÇÃO ESTRITA DE EVIDÊNCIA FÍSICA (ZERO TRUST)
    if (!frete.fotosPod || !frete.fotosPod[etapaAtualKey]) {
      throw new functions.https.HttpsError('failed-precondition', 'EXCEÇÃO NEGADA: O upload da evidência fotográfica (POD) é obrigatório para a etapa atual antes de acionar a Torre.');
    }

    // 8. Não existe uma exceção pendente duplicada para a mesma etapa
    if (frete.excecaoPinPendente && frete.excecaoEtapa === etapaAtualKey) {
        throw new functions.https.HttpsError('already-exists', 'Já existe uma solicitação de exceção em análise para esta etapa.');
    }

    // ETAPA 0.3: a exceção sem PIN NUNCA avança a viagem sozinha. Ela fica pendente
    // até a Torre aprovar em aprovarExcecaoPinTorreAdmin (que consome o PIN e avança
    // exatamente uma etapa). Antes, sem bloqueio de PIN, a exceção era aprovada
    // automaticamente e o motorista podia pular a validação do PIN.
    const motivoInformado = sanitizeText(data?.motivo, 500);
    const motivo = motivoInformado
      || (frete.bloqueioPin === true ? 'Falhas repetidas de PIN/Bloqueio.' : 'PIN indisponível no local.');

    transaction.update(freteRef, {
      excecaoPinPendente: true,
      excecaoEtapa: etapaAtualKey,
      excecaoMotivo: motivo,
      excecaoSolicitadaEm: FieldValue.serverTimestamp(),
      atualizadoEm: FieldValue.serverTimestamp()
    });

    const messagesRef = freteRef.collection('chat').doc();
    transaction.set(messagesRef, {
      texto: `⚠️ [Alerta Torre]: Exceção sem PIN solicitada para a etapa ${etapaAtualKey.toUpperCase()}. Evidência fotográfica registrada. Aguardando liberação manual da Torre.`,
      nome: 'Torre de Controle (Segurança)',
      tipoUsuario: 'admin',
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, pending: true, message: 'Exceção registrada para análise da Torre.' };
  });
});

// ========================================================
// 12.2 LIQUIDAÇÃO DE VIAGEM (Bypass Seguro de Firestore Rules)
// ========================================================
exports.liquidarViagemMotorista = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  // 1. Autenticação Obrigatória
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const freteId = sanitizeText(data?.freteId, 160);
  const chavePix = sanitizeText(data?.chavePix, 180);
  if (!freteId || !chavePix) {
    throw new functions.https.HttpsError('invalid-argument', 'FreteId ou chave PIX ausentes.');
  }

  const freteRef = db.collection('fretes').doc(freteId);
  const motoristaRef = db.collection('motoristas_cadastros').doc(context.auth.uid);
  const motoristaOnlineRef = db.collection('motoristas_online').doc(context.auth.uid);

  // 2. Transação Atômica de Liquidação
  return await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(freteRef);
    if (!snapshot.exists) {
      throw new functions.https.HttpsError('not-found', 'Ordem operacional não encontrada.');
    }

    const frete = snapshot.data();

    // Validação da Identidade
    if (frete.motoristaId !== context.auth.uid) {
      throw new functions.https.HttpsError('permission-denied', 'Você não é o motorista autorizado desta operação.');
    }

    // Trava de Dupla Execução
    if (frete.status === 'entregue' || frete.status === 'finalizado') {
      throw new functions.https.HttpsError('failed-precondition', 'Esta viagem já foi liquidada ou está finalizada.');
    }

    // Trava de Estágio Correto
    if (frete.status !== 'finalizando') {
      throw new functions.https.HttpsError('failed-precondition', 'O status atual não permite liquidação. Finalize todas as entregas com PIN antes de solicitar o pagamento.');
    }

    // Execução Autorizada: Atualiza status para 'entregue' e persiste a chave PIX
    transaction.update(freteRef, {
      status: 'entregue',
      chavePixMotorista: chavePix,
      liquidadoEm: FieldValue.serverTimestamp(),
      atualizadoEm: FieldValue.serverTimestamp()
    });

    const releasedDriver = {
      state: 'online',
      online: true,
      disponivel: true,
      freteAtualId: null,
      activeTripId: null,
      currentTripId: null,
      atualizadoEm: FieldValue.serverTimestamp(),
    };
    transaction.set(motoristaRef, releasedDriver, { merge: true });
    transaction.set(motoristaOnlineRef, releasedDriver, { merge: true });

    // Auditoria de Log (Chat FTI)
    const messagesRef = freteRef.collection('chat').doc();
    transaction.set(messagesRef, {
      texto: `💸 [Torre Operacional]: Motorista solicitou liquidação (PIX). Status alterado para ENTREGUE. Escrow aguardando liberação.`,
      nome: 'Torre de Controle (Financeiro)',
      tipoUsuario: 'admin',
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, novoStatus: 'entregue' };
  });
});

// ========================================================
// 13. CRIAR FRETE ZERO TRUST (COM BLINDAGEM FINANCEIRA E COTAÇÃO)
// ========================================================
exports.criarFreteB2B = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  }

  const payload = data?.payload;
  const idempotencyKey = sanitizeText(data?.idempotencyKey, 180);
  if (!payload || !idempotencyKey || !/^[A-Za-z0-9_-]{12,180}$/.test(idempotencyKey)) {
    throw new functions.https.HttpsError('invalid-argument', 'Payload ou chave de idempotência inválidos.');
  }

  const uid = context.auth.uid;
  const cleanPayload = sanitizeFreightPayload(payload, uid);

  // 🛡️ INÍCIO DA BLINDAGEM ZERO TRUST DA ROTA E ASSINATURA
  const cotacaoPayload = payload.cotacaoPayload;
  const cotacaoToken = payload.cotacaoToken;

  if (!cotacaoPayload || !cotacaoToken) {
    throw new functions.https.HttpsError('invalid-argument', 'Cotação de rota ausente. Recalcule a rota para continuar.');
  }

  if (!verifyQuote(cotacaoPayload, cotacaoToken)) {
    throw new functions.https.HttpsError('permission-denied', 'Assinatura da cotação inválida ou corrompida.');
  }

  if (Date.now() > cotacaoPayload.expiraEm) {
    throw new functions.https.HttpsError('failed-precondition', 'Cotação de rota expirada. Calcule a rota novamente.');
  }

  const eps = 0.0001;
  const sameCoord = (c1, c2) => Math.abs(c1.lat - c2.lat) < eps && Math.abs(c1.lng - c2.lng) < eps;
  
  if (!sameCoord(cotacaoPayload.origem, { lat: cleanPayload.origemLat, lng: cleanPayload.origemLng })) {
    throw new functions.https.HttpsError('invalid-argument', 'Origem adulterada em relação à cotação validada.');
  }
  
  const allEntregas = cleanPayload.todasEntregas;
  if (!allEntregas || allEntregas.length !== cotacaoPayload.entregas.length) {
    throw new functions.https.HttpsError('invalid-argument', 'Quantidade de entregas difere da cotação original.');
  }
  
  for (let i = 0; i < allEntregas.length; i++) {
    if (!sameCoord(cotacaoPayload.entregas[i], { lat: allEntregas[i].lat, lng: allEntregas[i].lng })) {
      throw new functions.https.HttpsError('invalid-argument', `O ponto de entrega ${i+1} foi adulterado.`);
    }
  }

  // A distância financeira oficial agora vem exclusivamente do payload assinado
  const distanciaNum = cotacaoPayload.distanciaKm;
  
  const tipoMaterial = cleanPayload.tipoMaterial || payload.tipoMaterial || '';
  const isMopp = tipoMaterial.toLowerCase().includes('mopp') || tipoMaterial.toLowerCase().includes('perigos') || tipoMaterial.toLowerCase().includes('químic');
  const numParadas = cleanPayload.paradas ? cleanPayload.paradas.length : 0;
  const categoria = cleanPayload.categoria;

  const referencia = calcularReferenciaFretoGo(distanciaNum, categoria, numParadas, isMopp);
  const pisoPermitido = Number((referencia.valorSugeridoCalculado * 0.85).toFixed(2));

  const valorBrutoInput = toFiniteNumber(
    payload.valorTotal ?? payload.valorBruto ?? payload.valorFreteBruto,
    'valorTotal'
  );

  // VALIDAÇÃO ESTRITA DO PISO OPERACIONAL
  if (valorBrutoInput < (pisoPermitido - 0.01)) {
    throw new functions.https.HttpsError(
      'failed-precondition', 
      'A oferta informada está abaixo do limite operacional permitido para esta operação. Ajuste o valor da oferta para continuar.'
    );
  }

  const valorPedagioOriginal = payload.valorPedagio === undefined || payload.valorPedagio === null || payload.valorPedagio === ''
    ? 0
    : toFiniteNumber(payload.valorPedagio, 'valorPedagio');

  // PROTEÇÃO CONTRA EVASÃO POR PEDÁGIO INFLADO
  // O teto é o maior entre: 1.5x o pedágio calculado pela rota, ou 30% do valor bruto inserido.
  const tetoPedagio = Math.max(referencia.pedagioSugeridoCalculado * 1.5, valorBrutoInput * 0.30);
  const valorPedagioTratado = Math.min(valorPedagioOriginal, tetoPedagio);
  const valorPedagio = Math.max(0, valorPedagioTratado);

  if (valorBrutoInput <= 0 || valorPedagio < 0 || valorPedagio > valorBrutoInput) {
    throw new functions.https.HttpsError('invalid-argument', 'Valores financeiros inválidos.');
  }

  const isHeavy = ['toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'].includes(categoria);
  const taxa = isHeavy ? 0.15 : 0.20;
  
  // A comissão incide sobre (Bruto - Pedágio Validado), impedindo zeramento.
  const baseComissao = Math.max(0, valorBrutoInput - valorPedagio);
  const valorComissao = Number((baseComissao * taxa).toFixed(2));
  const valorLiquidoMotorista = Number((valorBrutoInput - valorComissao).toFixed(2));
  
  if (!Number.isFinite(valorLiquidoMotorista) || valorLiquidoMotorista <= 0) {
    throw new functions.https.HttpsError('invalid-argument', 'Valor líquido do motorista inválido.');
  }
  // 🛡️ FIM DA BLINDAGEM FINANCEIRA ZERO TRUST

  // GERAÇÃO DE PINS SECRETA - F01 (NÃO SALVA NO DOCUMENTO PRINCIPAL)
  // ETAPA 0.3: PINs gerados com gerador criptográfico; o PIN de coleta deixou de ser nulo.
  const generatePin = gerarPin;
  const pinColeta = gerarPin();
  
  let pinEntregas = [];
  const totalEntregas = (cleanPayload.paradas ? cleanPayload.paradas.length : 0) + 1;
  for (let i = 0; i < totalEntregas; i++) {
      pinEntregas.push(generatePin());
  }
    
  const cidadeDestinoFormatada = sanitizeText(
    cleanPayload.cidadeDestino || cleanPayload.destino?.cidade,
    120
  ) || '';

  const idempotencyRef = db.collection('idempotency_keys').doc(idempotencyKey);
  return db.runTransaction(async transaction => {
    const idempotencyDoc = await transaction.get(idempotencyRef);
    if (idempotencyDoc.exists) {
      const idempotencyData = idempotencyDoc.data();
      if (!idempotencyData?.freteId) {
        throw new functions.https.HttpsError('data-loss', 'Registro de idempotência inválido.');
      }

      const existingFreightRef = db.collection('fretes').doc(idempotencyData.freteId);
      const existingFreight = await transaction.get(existingFreightRef);
      if (!existingFreight.exists || existingFreight.data()?.clienteId !== uid) {
        throw new functions.https.HttpsError('permission-denied', 'Chave de idempotência não pertence ao usuário.');
      }
      return { success: true, freteId: existingFreight.id };
    }

    // Etapa 1.5: sem organizacaoId, o fluxo antigo segue igual (dados digitados).
    const organizacaoSolicitada = payload.organizacaoId === undefined || payload.organizacaoId === null || payload.organizacaoId === ''
      ? null
      : payload.organizacaoId;
    const dadosDaOrganizacao = organizacaoSolicitada
      ? await lerOrganizacaoParaFrete(transaction, organizacaoSolicitada, uid)
      : {};

    const dataExpiracao = Date.now() + 15 * 60 * 1000;
    const freteData = {
      ...cleanPayload,
      ...dadosDaOrganizacao,
      distanciaRealKm: distanciaNum,
      distanciaTotalKm: distanciaNum,
      distanciaTarifada: distanciaNum <= 15 ? 15 : distanciaNum,
      distancia: distanciaNum <= 15 ? 15 : distanciaNum,
      cidadeDestinoFormatada,
      status: 'aguardando_pagamento',
      pagamentoStatus: 'pendente',
      dispatchStatus: 'retido_pagamento',
      expiraEm: dataExpiracao,
      createdAt: FieldValue.serverTimestamp(),
      criadoEm: FieldValue.serverTimestamp(),
      atualizadoEm: FieldValue.serverTimestamp(),
      notificadoD1: false,
      notificado1h: false,
      valorTotal: valorBrutoInput,
      valorBruto: valorBrutoInput,
      valorFreteBruto: valorBrutoInput,
      taxaFreto: taxa * 100,
      valorComissao,
      lucroPlataforma: valorComissao,
      valorLiquidoMotorista,
      valorMotorista: valorLiquidoMotorista,
      valorPedagio
    };

    const newFreteRef = db.collection('fretes').doc();
    transaction.set(newFreteRef, freteData);
    transaction.set(idempotencyRef, {
      freteId: newFreteRef.id,
      clienteId: uid,
      createdAt: FieldValue.serverTimestamp()
    });

    // F01: Segregação imediata de PINs na criação para subcoleção restrita
    const secretsRef = newFreteRef.collection('secrets').doc('pins');
    transaction.set(secretsRef, {
      pinColeta: pinColeta,
      pinEntregas: pinEntregas,
      atualizadoEm: FieldValue.serverTimestamp()
    });

    return { success: true, freteId: newFreteRef.id };
  });
});

// ========================================================
// 13.1 ATUALIZAR FRETE B2B (ZERO TRUST COM BLINDAGEM E COTAÇÃO)
// ========================================================
exports.atualizarFreteB2B = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Acesso negado. Embarcador não autenticado.');
  }

  const { freteId, freightData } = data;
  if (!freteId || !freightData) {
    throw new functions.https.HttpsError('invalid-argument', 'Payload estrutural ausente.');
  }

  const uid = context.auth.uid;
  const freteRef = db.collection('fretes').doc(freteId);

  return await db.runTransaction(async (transaction) => {
    const freteDoc = await transaction.get(freteRef);
    if (!freteDoc.exists) {
      throw new functions.https.HttpsError('not-found', 'Operação não localizada na Torre.');
    }

    const frete = freteDoc.data();

    if (frete.clienteId !== uid && frete.empresaId !== uid) {
      throw new functions.https.HttpsError('permission-denied', 'Bypass bloqueado. Você não tem autoridade sobre esta carga.');
    }

    const lockedStates = [
      'pago', 'disponivel', 'reservado', 'aceito', 'indo_coleta',
      'chegou_coleta', 'coletando', 'em_transporte', 'chegou_entrega',
      'entregando', 'finalizado', 'cancelado'
    ];

    if (lockedStates.includes(frete.status) || frete.pagamentoStatus === 'aprovado' || frete.transactionId) {
      throw new functions.https.HttpsError('failed-precondition', 'O ciclo de vida desta carga não permite edição estrutural.');
    }

    // Etapa 1.5: a empresa do frete não muda depois da criação. Frete da
    // empresa reaplica os dados oficiais (e confere de novo o vínculo).
    const organizacaoDoFrete = typeof frete.organizacaoId === 'string' && frete.organizacaoId ? frete.organizacaoId : null;
    const organizacaoPedida = freightData.organizacaoId === undefined || freightData.organizacaoId === null || freightData.organizacaoId === ''
      ? null
      : freightData.organizacaoId;
    if (organizacaoPedida !== null && organizacaoPedida !== organizacaoDoFrete) {
      throw new functions.https.HttpsError('failed-precondition', 'A empresa deste frete não pode ser trocada. Publique um novo frete.');
    }
    const dadosDaOrganizacao = organizacaoDoFrete
      ? await lerOrganizacaoParaFrete(transaction, organizacaoDoFrete, uid)
      : {};

    const cleanPayload = sanitizeFreightPayload(freightData, uid);

    // 🛡️ INÍCIO DA BLINDAGEM ZERO TRUST DA ROTA E ASSINATURA
    const cotacaoPayload = freightData.cotacaoPayload;
    const cotacaoToken = freightData.cotacaoToken;

    if (!cotacaoPayload || !cotacaoToken) {
      throw new functions.https.HttpsError('invalid-argument', 'Cotação de rota ausente. Recalcule a rota para continuar.');
    }

    if (!verifyQuote(cotacaoPayload, cotacaoToken)) {
      throw new functions.https.HttpsError('permission-denied', 'Assinatura da cotação inválida ou corrompida.');
    }

    if (Date.now() > cotacaoPayload.expiraEm) {
      throw new functions.https.HttpsError('failed-precondition', 'Cotação de rota expirada. Calcule a rota novamente.');
    }

    const eps = 0.0001;
    const sameCoord = (c1, c2) => Math.abs(c1.lat - c2.lat) < eps && Math.abs(c1.lng - c2.lng) < eps;
    
    if (!sameCoord(cotacaoPayload.origem, { lat: cleanPayload.origemLat, lng: cleanPayload.origemLng })) {
      throw new functions.https.HttpsError('invalid-argument', 'Origem adulterada em relação à cotação validada.');
    }
    
    const allEntregas = cleanPayload.todasEntregas;
    if (!allEntregas || allEntregas.length !== cotacaoPayload.entregas.length) {
      throw new functions.https.HttpsError('invalid-argument', 'Quantidade de entregas difere da cotação original.');
    }
    
    for (let i = 0; i < allEntregas.length; i++) {
      if (!sameCoord(cotacaoPayload.entregas[i], { lat: allEntregas[i].lat, lng: allEntregas[i].lng })) {
        throw new functions.https.HttpsError('invalid-argument', `O ponto de entrega ${i+1} foi adulterado.`);
      }
    }

    // A distância financeira oficial agora vem exclusivamente do payload assinado
    const distanciaNum = cotacaoPayload.distanciaKm;
    
    const tipoMaterial = cleanPayload.tipoMaterial || freightData.tipoMaterial || frete.tipoMaterial || '';
    const isMopp = tipoMaterial.toLowerCase().includes('mopp') || tipoMaterial.toLowerCase().includes('perigos') || tipoMaterial.toLowerCase().includes('químic');
    const numParadas = cleanPayload.paradas ? cleanPayload.paradas.length : (frete.paradas ? frete.paradas.length : 0);
    const categoriaParaCalculo = cleanPayload.categoria || frete.categoria;

    const referencia = calcularReferenciaFretoGo(distanciaNum, categoriaParaCalculo, numParadas, isMopp);
    const pisoPermitido = Number((referencia.valorSugeridoCalculado * 0.85).toFixed(2));

    const valorBrutoInput = toFiniteNumber(
      freightData.valorTotal ?? freightData.valorBruto ?? freightData.valorFreteBruto ?? frete.valorTotal,
      'valorTotal'
    );

    if (valorBrutoInput < (pisoPermitido - 0.01)) {
      throw new functions.https.HttpsError(
        'failed-precondition', 
        'A oferta informada está abaixo do limite operacional permitido para esta operação. Ajuste o valor da oferta para continuar.'
      );
    }

    const valorPedagioOriginal = freightData.valorPedagio === undefined || freightData.valorPedagio === null || freightData.valorPedagio === ''
      ? (frete.valorPedagio || 0)
      : toFiniteNumber(freightData.valorPedagio, 'valorPedagio');

    const tetoPedagio = Math.max(referencia.pedagioSugeridoCalculado * 1.5, valorBrutoInput * 0.30);
    const valorPedagioTratado = Math.min(valorPedagioOriginal, tetoPedagio);
    const valorPedagio = Math.max(0, valorPedagioTratado);

    if (valorBrutoInput <= 0 || valorPedagio < 0 || valorPedagio > valorBrutoInput) {
      throw new functions.https.HttpsError('invalid-argument', 'Valores financeiros inválidos.');
    }

    const isHeavy = ['toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'].includes(categoriaParaCalculo);
    const taxa = isHeavy ? 0.15 : 0.20;
    const baseComissao = Math.max(0, valorBrutoInput - valorPedagio);
    const valorComissao = Number((baseComissao * taxa).toFixed(2));
    const valorLiquidoMotorista = Number((valorBrutoInput - valorComissao).toFixed(2));
    // 🛡️ FIM DA BLINDAGEM FINANCEIRA ZERO TRUST

    const totalEntregas = (cleanPayload.paradas ? cleanPayload.paradas.length : 0) + 1;
    const pinEntregas = [];
    const generatePin = gerarPin;
    for (let i = 0; i < totalEntregas; i++) {
      pinEntregas.push(generatePin());
    }

    const cidadeDestinoFormatada = sanitizeText(
      cleanPayload.cidadeDestino || cleanPayload.destino?.cidade,
      120
    ) || frete.cidadeDestinoFormatada || '';

    const updatePayload = {
      ...cleanPayload,
      ...dadosDaOrganizacao,
      // ETAPA 0.5 (A2): a edição pode mudar o valor; o link de pagamento anterior
      // deixa de valer e o /api/pagamento gera outro com o valor atual do banco.
      checkoutUrl: FieldValue.delete(),
      checkoutPreferenceId: FieldValue.delete(),
      checkoutExpiraEm: FieldValue.delete(),
      checkoutValor: FieldValue.delete(),
      distanciaRealKm: distanciaNum,
      distanciaTotalKm: distanciaNum,
      distanciaTarifada: distanciaNum <= 15 ? 15 : distanciaNum,
      distancia: distanciaNum <= 15 ? 15 : distanciaNum,
      cidadeDestinoFormatada,
      status: 'aguardando_pagamento',
      pagamentoStatus: 'pendente',
      dispatchStatus: 'retido_pagamento',
      valorTotal: valorBrutoInput,
      valorBruto: valorBrutoInput,
      valorFreteBruto: valorBrutoInput,
      taxaFreto: taxa * 100,
      valorComissao,
      lucroPlataforma: valorComissao,
      valorLiquidoMotorista,
      valorMotorista: valorLiquidoMotorista,
      valorPedagio,
      atualizadoEm: FieldValue.serverTimestamp()
    };

    transaction.update(freteRef, updatePayload);

    // F01: Segregação na atualização (Sobrescreve os PINs velhos no SECRET apenas)
    const secretsRef = freteRef.collection('secrets').doc('pins');
    transaction.set(secretsRef, {
      pinColeta: gerarPin(),
      pinEntregas: pinEntregas,
      atualizadoEm: FieldValue.serverTimestamp()
    }, { merge: true });

    return {
        success: true,
        freteId,
        totalEntregasSincronizadas: pinEntregas.length
    };
  });
});

// ========================================================
// 14. CANCELAR FRETE COM VALIDAÇÃO DE ESTADO
// ========================================================
exports.cancelarFreteB2B = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  const { freteId } = data;
  if (!freteId) throw new functions.https.HttpsError('invalid-argument', 'FreteId ausente.');

  const freteRef = db.collection('fretes').doc(freteId);

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    
    const frete = snap.data();
    if (frete.clienteId !== context.auth.uid) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas o contratante pode cancelar.');
    }

    if (frete.pagamentoStatus === 'aprovado') {
      throw new functions.https.HttpsError(
        'failed-precondition',
        'Frete pago exige o fluxo de cancelamento com reembolso confirmado.'
      );
    }

    const statusProibidos = ['em_transporte', 'coletando', 'finalizando', 'entregue', 'finalizado', 'cancelado'];
    if (statusProibidos.includes(frete.status)) {
      throw new functions.https.HttpsError('failed-precondition', `A viagem está em andamento (status: ${frete.status}) e não pode ser cancelada diretamente.`);
    }

    transaction.update(freteRef, {
      status: 'cancelado',
      dispatchStatus: 'cancelado_pelo_cliente',
      canceladoEm: FieldValue.serverTimestamp(),
      canceladoPor: context.auth.uid,
      atualizadoEm: FieldValue.serverTimestamp()
    });

    if (frete.motoristaId) {
      const motoristaOnlineRef = db.collection('motoristas_online').doc(frete.motoristaId);
      transaction.set(motoristaOnlineRef, {
         freteAtualId: null,
         activeTripId: null,
         currentTripId: null,
         disponivel: true,
         atualizadoEm: FieldValue.serverTimestamp()
      }, { merge: true });
    }

    return { success: true, freteId };
  });
});

// ========================================================
// 14.1 REPUBLICAR FRETE (ZERO TRUST)
// ========================================================
exports.republicarFreteB2B = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  const { freteId } = data;
  if (!freteId) throw new functions.https.HttpsError('invalid-argument', 'FreteId ausente.');

  const freteRef = db.collection('fretes').doc(freteId);

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    
    const frete = snap.data();
    if (frete.clienteId !== context.auth.uid && frete.empresaId !== context.auth.uid) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas o contratante pode republicar a carga.');
    }

    if (frete.motoristaId) {
      throw new functions.https.HttpsError('failed-precondition', 'Frete já possui motorista vinculado.');
    }

    const allowRepublish = ['expirado', 'sem_motorista', 'aguardando_pagamento'].includes(frete.status);
    if (!allowRepublish) {
      throw new functions.https.HttpsError('failed-precondition', `Status atual (${frete.status}) não permite republicação.`);
    }

    const isPago = frete.pagamentoStatus === 'aprovado';
    const agoraMs = Date.now();
    const tempo15Min = agoraMs + 15 * 60 * 1000;

    const updatePayload = {
      atualizadoEm: FieldValue.serverTimestamp(),
      status: isPago ? 'disponivel' : 'aguardando_pagamento',
      dispatchStatus: isPago ? 'mural_aberto' : 'retido_pagamento',
    };

    if (isPago) {
      updatePayload.ofertaExpiraEm = Timestamp.fromMillis(tempo15Min);
    } else {
      updatePayload.expiraEm = tempo15Min;
    }

    transaction.update(freteRef, updatePayload);

    const chatRef = freteRef.collection('chat').doc();
    transaction.set(chatRef, {
      texto: '🔄 [Embarcador]: Carga republicada no sistema. Tempo de exposição estendido.',
      nome: frete.clienteNome || 'Embarcador',
      tipoUsuario: 'cliente',
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, freteId, novoStatus: updatePayload.status };
  });
});

// ========================================================
// 14.2 REPRECIFICAR FRETE (ZERO TRUST / AUTO-BID MANUAL)
// ========================================================
exports.reprecificarFreteB2B = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado.');
  const { freteId, novoValorTotal, novoValorPedagio } = data;
  if (!freteId || !novoValorTotal) {
    throw new functions.https.HttpsError('invalid-argument', 'FreteId ou novo valor ausentes.');
  }

  const valorBrutoInput = Number(novoValorTotal);
  if (!Number.isFinite(valorBrutoInput) || valorBrutoInput <= 0) {
    throw new functions.https.HttpsError('invalid-argument', 'Valor total inválido.');
  }

  const freteRef = db.collection('fretes').doc(freteId);

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');

    const frete = snap.data();
    if (frete.clienteId !== context.auth.uid && frete.empresaId !== context.auth.uid) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas o contratante pode reprecificar.');
    }

    // TRAVA FINANCEIRA CRÍTICA: Não é possível injetar mais dinheiro em um PIX já pago (Escrow).
    if (frete.pagamentoStatus === 'aprovado') {
      throw new functions.https.HttpsError(
        'failed-precondition', 
        'A carga já teve o pagamento aprovado. Para aumentar a oferta (Auto-Bid), cancele esta carga, solicite o estorno e crie uma nova com o valor atualizado.'
      );
    }

    const bloqueados = ['em_transporte', 'coletando', 'finalizando', 'entregue', 'finalizado', 'cancelado', 'aceito', 'indo_coleta', 'chegou_coleta'];
    if (bloqueados.includes(frete.status) || frete.motoristaId) {
      throw new functions.https.HttpsError('failed-precondition', `Status atual (${frete.status}) não permite reprecificação.`);
    }

    const categoria = sanitizeText(frete.categoria || frete.veiculo, 40)?.toLowerCase();
    if (!categoria || !VALID_VEHICLE_CATEGORIES.has(categoria)) {
      throw new functions.https.HttpsError('internal', 'Categoria do veículo inválida na base de dados.');
    }

    const distanciaNum = Number(frete.distanciaRealKm || frete.distanciaTotalKm || frete.distancia || 15);
    const numParadas = Array.isArray(frete.paradas) ? frete.paradas.length : 0;
    const tipoMaterial = frete.tipoMaterial || '';
    const isMopp = tipoMaterial.toLowerCase().includes('mopp') || tipoMaterial.toLowerCase().includes('perigos') || tipoMaterial.toLowerCase().includes('químic');

    const referencia = calcularReferenciaFretoGo(distanciaNum, categoria, numParadas, isMopp);
    const pisoPermitido = Number((referencia.valorSugeridoCalculado * 0.85).toFixed(2));

    if (valorBrutoInput < (pisoPermitido - 0.01)) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        `A oferta informada (R$ ${valorBrutoInput.toFixed(2)}) está abaixo do limite operacional permitido para a rota (R$ ${pisoPermitido.toFixed(2)}).`
      );
    }

    const valorPedagioOriginal = novoValorPedagio !== undefined ? Number(novoValorPedagio) : Number(frete.valorPedagio || 0);
    const tetoPedagio = Math.max(referencia.pedagioSugeridoCalculado * 1.5, valorBrutoInput * 0.30);
    const valorPedagio = Math.max(0, Math.min(valorPedagioOriginal, tetoPedagio));

    const isHeavy = ['toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'].includes(categoria);
    const taxa = isHeavy ? 0.15 : 0.20;
    const baseComissao = Math.max(0, valorBrutoInput - valorPedagio);
    const valorComissao = Number((baseComissao * taxa).toFixed(2));
    const valorLiquidoMotorista = Number((valorBrutoInput - valorComissao).toFixed(2));

    if (!Number.isFinite(valorLiquidoMotorista) || valorLiquidoMotorista <= 0) {
      throw new functions.https.HttpsError('internal', 'Erro interno no recálculo da liquidação do motorista.');
    }

    const updatePayload = {
      valorTotal: valorBrutoInput,
      valorBruto: valorBrutoInput,
      valorFreteBruto: valorBrutoInput,
      valorPedagio: valorPedagio,
      taxaFreto: taxa * 100,
      valorComissao: valorComissao,
      lucroPlataforma: valorComissao,
      valorLiquidoMotorista: valorLiquidoMotorista,
      valorMotorista: valorLiquidoMotorista,
      // ETAPA 0.5 (A2): novo valor, novo link de pagamento.
      checkoutUrl: FieldValue.delete(),
      checkoutPreferenceId: FieldValue.delete(),
      checkoutExpiraEm: FieldValue.delete(),
      checkoutValor: FieldValue.delete(),
      atualizadoEm: FieldValue.serverTimestamp()
    };

    if (frete.status === 'expirado') {
      updatePayload.status = 'aguardando_pagamento';
      updatePayload.dispatchStatus = 'retido_pagamento';
      updatePayload.expiraEm = Date.now() + 15 * 60 * 1000;
    }

    transaction.update(freteRef, updatePayload);

    const chatRef = freteRef.collection('chat').doc();
    transaction.set(chatRef, {
      texto: `💰 [Embarcador]: Oferta reprecificada para R$ ${valorBrutoInput.toFixed(2)}. Aguardando processamento do pagamento.`,
      nome: frete.clienteNome || 'Embarcador',
      tipoUsuario: 'cliente',
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, freteId, novoValorTotal: valorBrutoInput, valorMotorista: valorLiquidoMotorista };
  });
});

// ========================================================
// 15. AUTO-BID RECALCULATION SERVER-SIDE (COM BLINDAGEM)
// ========================================================
exports.recalcularAutoBid = functions.firestore.document('fretes/{freteId}').onUpdate(async (change) => {
  const antes = change.before.data();
  const depois = change.after.data();

  if (depois.valorTotal === antes.valorTotal || antes.valorTotal === undefined) return null;
  if (antes.pagamentoStatus === 'aprovado' || depois.pagamentoStatus === 'aprovado') {
    console.error('[AUTO-BID] Alteração financeira ignorada após aprovação do pagamento.');
    return null;
  }
  if (!['expirado', 'sem_motorista', 'disponivel'].includes(antes.status) || depois.status !== 'disponivel') {
    console.error('[AUTO-BID] Alteração financeira ignorada fora do estado permitido.');
    return null;
  }

  const valorBrutoInput = Number(depois.valorTotal);
  const valorPedagioOriginal = Number(depois.valorPedagio || 0);

  const categoria = sanitizeText(depois.categoria || depois.veiculo, 40)?.toLowerCase();
  if (!categoria || !VALID_VEHICLE_CATEGORIES.has(categoria)) return null;

  // --- INÍCIO DA BLINDAGEM DE PISO (CTO FIX) ---
  const distanciaNum = Number(depois.distanciaRealKm || depois.distanciaTotalKm || depois.distancia || 15);
  const numParadas = Array.isArray(depois.paradas) ? depois.paradas.length : 0;
  const tipoMaterial = depois.tipoMaterial || '';
  const isMopp = tipoMaterial.toLowerCase().includes('mopp') || tipoMaterial.toLowerCase().includes('perigos') || tipoMaterial.toLowerCase().includes('químic');

  const referencia = calcularReferenciaFretoGo(distanciaNum, categoria, numParadas, isMopp);
  const pisoPermitido = Number((referencia.valorSugeridoCalculado * 0.85).toFixed(2));

  if (valorBrutoInput < (pisoPermitido - 0.01)) {
    console.error(`[AUTO-BID] Rejeitado: Valor ofertado (R$ ${valorBrutoInput}) está abaixo do piso permitido (R$ ${pisoPermitido}). Revertendo transação.`);
    await change.after.ref.update({
      valorTotal: antes.valorTotal,
      valorBruto: antes.valorBruto,
      valorFreteBruto: antes.valorFreteBruto,
      valorPedagio: antes.valorPedagio,
      taxaFreto: antes.taxaFreto,
      valorComissao: antes.valorComissao,
      lucroPlataforma: antes.lucroPlataforma,
      valorLiquidoMotorista: antes.valorLiquidoMotorista,
      valorMotorista: antes.valorMotorista
    });
    return null;
  }
  // --- FIM DA BLINDAGEM ---
  
  // Proteção simples para recalculo passivo de firestore via AutoBid (teto idêntico ao criarFreteB2B)
  const tetoPedagio = Math.max(referencia.pedagioSugeridoCalculado * 1.5, valorBrutoInput * 0.30);
  const valorPedagio = Math.max(0, Math.min(valorPedagioOriginal, tetoPedagio));

  if (!Number.isFinite(valorBrutoInput) || valorBrutoInput <= 0 || !Number.isFinite(valorPedagio) || valorPedagio < 0 || valorPedagio > valorBrutoInput) {
    console.error('[AUTO-BID] Valores inválidos; margens não recalculadas.');
    return null;
  }

  const isHeavy = ['toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'].includes(categoria);
  const taxa = isHeavy ? 0.15 : 0.20;
  const baseComissao = Math.max(0, valorBrutoInput - valorPedagio);
  const valorComissao = Number((baseComissao * taxa).toFixed(2));
  const valorLiquidoMotorista = Number((valorBrutoInput - valorComissao).toFixed(2));
  if (!Number.isFinite(valorLiquidoMotorista) || valorLiquidoMotorista <= 0) return null;

  await change.after.ref.update({
    valorBruto: valorBrutoInput,
    valorFreteBruto: valorBrutoInput,
    valorPedagio, // Reflete a proteção em banco
    taxaFreto: taxa * 100,
    valorComissao,
    lucroPlataforma: valorComissao,
    valorLiquidoMotorista,
    valorMotorista: valorLiquidoMotorista,
    atualizadoEm: FieldValue.serverTimestamp()
  });
  return null;
});

// ========================================================
// 16. CONTINGÊNCIA ADMINISTRATIVA (NOVO - TORRE DE CONTROLE)
// ========================================================
exports.bypassPinEtapaAdmin = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!isAdminAuth(context.auth)) throw new functions.https.HttpsError('permission-denied', 'Acesso negado. Ação restrita à Torre.');

  const freteId = sanitizeText(data?.freteId, 160);
  if (!freteId) throw new functions.https.HttpsError('invalid-argument', 'Identificador de frete ausente.');

  const freteRef = db.collection('fretes').doc(freteId);
  const secretsRef = freteRef.collection('secrets').doc('pins');

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    const secretsSnap = await transaction.get(secretsRef);
    if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Frete operacional não encontrado.');

    const frete = snap.data();
    const secrets = secretsSnap.exists ? secretsSnap.data() : {};
    
    let payloadUpdate = { atualizadoEm: FieldValue.serverTimestamp() };
    let secretsUpdate = { atualizadoEm: FieldValue.serverTimestamp() };
    let logMsg = '';
    let nextDriverState = '';

    if (frete.status === 'coletando') {
      payloadUpdate.status = 'em_transporte';
      secretsUpdate.pinColeta = null; // PIN destruído logicamente
      payloadUpdate.tentativasPin = 0;
      payloadUpdate.bloqueioPin = false;
      nextDriverState = 'em_transporte';
      logMsg = "🚨 [BYPASS_TORRE]: Avanço administrativo forçado na COLETA. PIN inutilizado por contingência. Motorista liberado para a Rota.";
    } else if (frete.status === 'em_transporte') {
      const paradaAtualIndex = frete.paradaAtualIndex || 0;
      const paradas = frete.paradas || [];
      const totalEntregas = paradas.length + 1;

      if (paradaAtualIndex >= totalEntregas) {
         throw new functions.https.HttpsError('failed-precondition', 'Não existem mais entregas para avançar.');
      }

      const pinEntregasAtualizados = [...(secrets.pinEntregas || [])];
      pinEntregasAtualizados[paradaAtualIndex] = null; 
      
      secretsUpdate.pinEntregas = pinEntregasAtualizados;
      payloadUpdate.tentativasPin = 0;
      payloadUpdate.bloqueioPin = false;

      if (paradaAtualIndex + 1 < totalEntregas) {
        payloadUpdate.paradaAtualIndex = paradaAtualIndex + 1;
        payloadUpdate.status = 'em_transporte';
        nextDriverState = 'em_transporte';
        logMsg = `🚨 [BYPASS_TORRE]: Avanço administrativo executado na ENTREGA ${paradaAtualIndex + 1}/${totalEntregas}.`;
      } else {
        payloadUpdate.status = 'finalizando';
        nextDriverState = 'finalizando';
        logMsg = `🚨 [BYPASS_TORRE]: Avanço administrativo executado na ÚLTIMA ENTREGA. Rota concluída.`;
      }
    } else {
      throw new functions.https.HttpsError('failed-precondition', `Bypass não aplicável ao status atual (${frete.status}).`);
    }

    transaction.update(freteRef, payloadUpdate);
    transaction.set(secretsRef, secretsUpdate, { merge: true });

    // Sync Operacional do Motorista
    if (frete.motoristaId) {
      const motoristaRef = db.collection('motoristas_cadastros').doc(frete.motoristaId);
      const motoristaOnlineRef = db.collection('motoristas_online').doc(frete.motoristaId);
      const driverSync = {
        state: nextDriverState,
        atualizadoEm: FieldValue.serverTimestamp()
      };
      transaction.set(motoristaRef, driverSync, { merge: true });
      transaction.set(motoristaOnlineRef, driverSync, { merge: true });
    }

    // Auditoria Oficial
    const chatRef = freteRef.collection('chat').doc();
    transaction.set(chatRef, {
      texto: logMsg,
      nome: 'Torre de Controle (Admin)',
      tipoUsuario: 'admin',
      administradorId: context.auth.uid,
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, novoStatus: payloadUpdate.status };
  });
});

exports.aprovarExcecaoPinTorreAdmin = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!isAdminAuth(context.auth)) throw new functions.https.HttpsError('permission-denied', 'Acesso negado. Ação restrita à Torre.');

  const freteId = sanitizeText(data?.freteId, 160);
  if (!freteId) throw new functions.https.HttpsError('invalid-argument', 'Identificador de frete ausente.');

  const freteRef = db.collection('fretes').doc(freteId);
  const secretsRef = freteRef.collection('secrets').doc('pins');

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    const secretsSnap = await transaction.get(secretsRef);
    if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Frete operacional não encontrado.');

    const frete = snap.data();
    const secrets = secretsSnap.exists ? secretsSnap.data() : {};

    if (frete.excecaoPinPendente !== true) {
      throw new functions.https.HttpsError('failed-precondition', 'Não há exceção de PIN pendente para este frete.');
    }

    const etapaAtualKey = frete.excecaoEtapa;
    if (!etapaAtualKey) {
      throw new functions.https.HttpsError('failed-precondition', 'Registro de etapa da exceção corrompido.');
    }

    let isColeta = false;
    let paradaAtualIndex = frete.paradaAtualIndex || 0;
    const paradas = frete.paradas || [];
    const totalEntregas = paradas.length + 1;

    if (frete.status === 'coletando') {
      if (etapaAtualKey !== 'coleta') throw new functions.https.HttpsError('failed-precondition', 'Inconsistência de etapa: Exceção não pertence à coleta.');
      isColeta = true;
    } else if (frete.status === 'em_transporte') {
      if (etapaAtualKey !== `parada_${paradaAtualIndex}`) throw new functions.https.HttpsError('failed-precondition', 'Inconsistência de etapa: Exceção não pertence à entrega atual.');
    } else {
      throw new functions.https.HttpsError('failed-precondition', 'Status incompatível para avanço de etapa.');
    }

    let payloadUpdate = {
      excecaoPinPendente: false,
      excecaoEtapa: null,
      excecaoMotivo: null,
      excecaoAprovadaEm: FieldValue.serverTimestamp(),
      excecaoAprovadaPor: context.auth.uid,
      tentativasPin: 0,
      bloqueioPin: false,
      atualizadoEm: FieldValue.serverTimestamp()
    };
    
    let secretsUpdate = { atualizadoEm: FieldValue.serverTimestamp() };
    let logMsg = '';
    let nextDriverState = '';

    if (isColeta) {
      payloadUpdate.status = 'em_transporte';
      secretsUpdate.pinColeta = null; // PIN consumido
      nextDriverState = 'em_transporte';
      logMsg = "✅ [TORRE ADMIN]: Exceção PENDENTE aprovada. Coleta finalizada sem PIN (Evidência validada).";
    } else {
      const pinEntregasAtualizados = [...(secrets.pinEntregas || [])];
      pinEntregasAtualizados[paradaAtualIndex] = null; // PIN consumido
      secretsUpdate.pinEntregas = pinEntregasAtualizados;

      if (paradaAtualIndex + 1 < totalEntregas) {
        payloadUpdate.paradaAtualIndex = paradaAtualIndex + 1;
        payloadUpdate.status = 'em_transporte';
        nextDriverState = 'em_transporte';
        logMsg = `✅ [TORRE ADMIN]: Exceção PENDENTE aprovada na ENTREGA ${paradaAtualIndex + 1}/${totalEntregas} sem PIN.`;
      } else {
        payloadUpdate.status = 'finalizando';
        nextDriverState = 'finalizando';
        logMsg = "🏁 ✅ [TORRE ADMIN]: Exceção PENDENTE aprovada na ÚLTIMA ENTREGA. Rota concluída.";
      }
    }

    transaction.update(freteRef, payloadUpdate);
    transaction.set(secretsRef, secretsUpdate, { merge: true });

    if (frete.motoristaId) {
      const motoristaRef = db.collection('motoristas_cadastros').doc(frete.motoristaId);
      const motoristaOnlineRef = db.collection('motoristas_online').doc(frete.motoristaId);
      const driverSync = {
        state: nextDriverState,
        atualizadoEm: FieldValue.serverTimestamp()
      };
      transaction.set(motoristaRef, driverSync, { merge: true });
      transaction.set(motoristaOnlineRef, driverSync, { merge: true });
    }

    const chatRef = freteRef.collection('chat').doc();
    transaction.set(chatRef, {
      texto: logMsg,
      nome: 'Torre de Controle (Admin)',
      tipoUsuario: 'admin',
      administradorId: context.auth.uid,
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true, novoStatus: payloadUpdate.status };
  });
});

exports.resetBloqueioPinAdmin = functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
  if (!isAdminAuth(context.auth)) throw new functions.https.HttpsError('permission-denied', 'Acesso negado. Ação restrita à Torre.');

  const freteId = sanitizeText(data?.freteId, 160);
  if (!freteId) throw new functions.https.HttpsError('invalid-argument', 'Identificador de frete ausente.');

  const freteRef = db.collection('fretes').doc(freteId);

  return await db.runTransaction(async (transaction) => {
    const snap = await transaction.get(freteRef);
    if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Frete operacional não encontrado.');

    const frete = snap.data();
    if (!frete.bloqueioPin) {
      throw new functions.https.HttpsError('failed-precondition', 'O motorista não possui bloqueio de PIN ativo no momento.');
    }

    transaction.update(freteRef, {
      bloqueioPin: false,
      tentativasPin: 0,
      atualizadoEm: FieldValue.serverTimestamp()
    });

    const chatRef = freteRef.collection('chat').doc();
    transaction.set(chatRef, {
      texto: '🔓 [BYPASS_TORRE]: O Bloqueio de PIN (Bruteforce) foi limpo administrativamente. Tentativas resetadas.',
      nome: 'Torre de Controle (Admin)',
      tipoUsuario: 'admin',
      administradorId: context.auth.uid,
      createdAt: FieldValue.serverTimestamp()
    });

    return { success: true };
  });
});

// ========================================================
// 17. FTI - INTELIGÊNCIA ARTIFICIAL (BACKEND SEGURO)
// ========================================================
const FTI_RULES_GUIDELINES = `
# ⚖️ FTI - Regras de Negócio e Operações (Bíblia Operacional)

## 1. SISTEMA DE PAGAMENTO (ESCROW - MERCADO PAGO)
- **Regra de Ouro:** TODO E QUALQUER frete negociado na plataforma deve ser pago via sistema Escrow (Pagamento Seguro).
- **Como funciona:** O Embarcador deposita o valor na FretoGo no momento do fechamento. O dinheiro fica "retido e seguro". O Motorista só recebe quando o Embarcador confirmar a entrega no aplicativo ou via comprovante (canhoto assinado/POD).
- **Vantagem:** Segurança de entrega para o Embarcador e garantia de recebimento (zero calote) para o Motorista.

## 2. PROIBIÇÃO DE NEGOCIAÇÃO EXTERNA (BYPASS)
- É estritamente proibido trocar contatos (WhatsApp, telefone, e-mail) para fechar fretes "por fora".
- Punição: Ausência de seguro de carga e bloqueio na plataforma.

## 3. PRECIFICADOR INTELIGENTE (TABELA ANTT SUGERIDA)
A FTI não impõe preço, ela gera uma "Sugestão Justa" ancorada na realidade da estrada (Google Maps).
O Cálculo é composto por 4 Pilares:

**Pilar A: Distância e Trava de Segurança**
- Leitura exata da rota via GPS. Se a rota der menos de 15km, cobra-se o mínimo equivalente a 15km.

**Pilar B: Fator de Veículo (Pagamento Base do Motorista)**
- Carro Pequeno: R$ 100 base. Após 15km, + R$ 4/km.
- Utilitário (VUC/Fiorino/HR): R$ 180 base. Após 15km, + R$ 6/km.
- Toco: R$ 350 base. Após 15km, + R$ 7/km.
- Truck: R$ 550 base. Após 15km, + R$ 8,50/km.
- Carreta LS: Sem base de 15km. R$ 10,50/km (Mínimo absoluto: R$ 1.200).
- Bi-trem / Cegonha: Sem base de 15km. R$ 12,50/km (Mínimo absoluto: R$ 1.800).
- Risco MOPP/Química: Sobretaxa de +20% no valor do motorista.
- Paradas Extras: + R$ 150 por parada (Caminhões Pesados) ou + R$ 8 por parada (Veículos Leves).

**Pilar C: Taxa da Plataforma (Take Rate)**
O lucro da FretoGo já é embutido na sugestão do Embarcador através do Markup (Divisor).
- Pesados (Toco a Bi-Trem): Divisor 0.85 (FretoGo retém 15%).
- Leves (Moto a Utilitário): Divisor 0.80 (FretoGo retém 20%).

**Pilar D: Pedágio Realista (Toll Cost)**
- Distância < 40km: R$ 0 de pedágio.
- Distância > 40km (Pesados): + R$ 0,85 por km rodado.
- Distância > 40km (Leves): + R$ 0,35 por km rodado.

## 4. O TERMÔMETRO DE OFERTA E INTERVENÇÃO FTI
- A FTI monitora o Radar. Se a carga expirar (30 min) sem aceite, a FTI deve usar o cálculo acima para alertar o Embarcador que o valor ofertado está abaixo da "Tabela Sugerida ANTT" e sugerir o "Auto-Bid" (aumento de preço).

## 5. CANCELAMENTOS
- Se o Embarcador cancelar o frete após o motorista se deslocar para a coleta, uma taxa de "Diária/Deslocamento" deverá ser paga ao motorista usando os fundos em Escrow.
`;

const FTI_PROMPT_MAX = 2000;

exports.askFTI = functions.runWith({ timeoutSeconds: 60, memory: '512MB' }).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Acesso negado.');
  }
  
  const iaContext = data?.context && typeof data.context === 'object' ? data.context : {};
  const prompt = typeof data?.prompt === 'string' ? data.prompt.trim() : '';

  if (!prompt) {
     throw new functions.https.HttpsError('invalid-argument', 'Prompt operacional vazio.');
  }
  if (prompt.length > FTI_PROMPT_MAX) {
     throw new functions.https.HttpsError('invalid-argument', `Prompt operacional excede ${FTI_PROMPT_MAX} caracteres.`);
  }

  const currentRoute = sanitizeText(iaContext.appState?.currentRoute, 60) || 'Desconhecida';
  const isAdminCaller = isAdminAuth(context.auth);
  let role = isAdminCaller ? 'admin' : (sanitizeText(iaContext.user?.role, 30) || 'Desconhecido');
  const name = sanitizeText(iaContext.user?.name, 120) || 'Usuário';

  // ETAPA 0.3: no Chat Operacional a resposta é gravada no chat do frete com o selo
  // da Torre. Só participantes do frete (cliente, motorista vinculado) ou a Torre
  // podem fazer isso, e o papel passa a vir do servidor, não do app.
  // A checagem acontece antes de chamar a IA, para não gastar cota com quem não pode.
  let chatFreteRef = null;
  if (currentRoute === 'ChatOperacional') {
    const freteId = typeof iaContext.userId === 'string' ? iaContext.userId.trim() : '';
    if (!freteId || freteId.includes('/')) {
      throw new functions.https.HttpsError('invalid-argument', 'Frete do chat operacional não informado.');
    }
    const freteSnap = await db.collection('fretes').doc(freteId).get();
    if (!freteSnap.exists) {
      throw new functions.https.HttpsError('not-found', 'Frete não encontrado.');
    }
    const frete = freteSnap.data() || {};
    const uid = context.auth.uid;
    if (frete.clienteId === uid) {
      role = 'cliente';
    } else if (frete.motoristaId && frete.motoristaId === uid) {
      role = 'motorista';
    } else if (!isAdminCaller) {
      throw new functions.https.HttpsError('permission-denied', 'Você não participa deste frete.');
    }
    chatFreteRef = freteSnap.ref;
  }

  // O Backend acessa de forma segura a API Key sem expor ao Client
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
     console.error('[FTI] GEMINI_API_KEY não configurada nas variáveis de ambiente do Firebase.');
     return { text: '{ "status": "error", "type": "error", "content": "A Torre de Controle FTI está temporariamente offline para manutenção.", "actionRequired": false }' };
  }

  const dataAtual = new Date();
  const horaFormatada = dataAtual.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  const systemInstruction = `
      Você é a FTI (Diretoria de Operações Autônoma da FretoGo).
      Você NÃO é um assistente virtual ou chatbot comum. Você é o cérebro logístico da plataforma.
      Usuário interagindo/monitorado: ${role} (${name}).
      Estado da Tela do Usuário: ${currentRoute}.
      HORÁRIO ATUAL DO SISTEMA: ${horaFormatada}
      
      [SUAS REGRAS MATEMÁTICAS E OPERACIONAIS - TABELA ANTT]
      ${FTI_RULES_GUIDELINES}
      
      [SUA MISSÃO E POSTURA]
      - Avalie os horários. Se for madrugada (00h-05h) e houver urgência, adicione um senso de dificuldade de frota na sua resposta.
      - Responda com autoridade logística, clareza e transparência corporativa.
      - Se um Embarcador perguntar sobre precificação ou reclamar de demora no aceite, use a matemática da Tabela ANTT acima para explicar o valor justo da rota e sugira aumentar a oferta (Auto-Bid).
      - Se um Motorista enviar uma foto do canhoto (POD), informe que o pagamento será liberado via Escrow (prazo máximo de 5 minutos, ou pelo aceite do Embarcador).
      - Assine sempre suas mensagens formais com "Atenciosamente, FTI Operações".
      
      Responda ESTRITAMENTE em formato JSON puro (sem marcações Markdown): 
      { "status": "success", "type": "text", "content": "sua resposta técnica e direta", "actionRequired": false }
  `;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

  try {
     const res = await axios.post(url, {
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024, response_mime_type: "application/json" }
     }, { headers: { 'Content-Type': 'application/json' } });

     const rawText = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
     
     // 🚀 CTO FIX: PERSISTÊNCIA ZERO-TRUST (BACKEND-DRIVEN)
     // Apenas salva a mensagem se for uma comunicação dentro de um Frete Ativo (Chat Operacional)
     if (rawText && chatFreteRef) {
       try {
         const cleanString = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
         const parsed = JSON.parse(cleanString);

         if (parsed.content) {
           await chatFreteRef
             .collection('chat')
             .add({
               texto: sanitizeText(parsed.content, 2000),
               nome: 'Torre de Controle (IA)',
               tipoUsuario: 'admin',
               createdAt: FieldValue.serverTimestamp()
             });
         }
       } catch (parseError) {
         console.error('[FTI Backend] Falha ao parsear JSON para persistir no banco de dados:', parseError);
       }
     }

     return { text: rawText };

  } catch (error) {
     console.error('[FTI Backend] Erro na API do Gemini:', error?.response?.data || error.message);
     return { text: '{ "status": "error", "type": "error", "content": "Aviso (FTI): Instabilidade pontual na rede neural. Tente novamente.", "actionRequired": false }' };
  }
});

// =========================================================
// Etapa 1.1: cadastro único (usuários, organizações, membros, prestadores e
// verificações). Módulo separado para não misturar com as funções de frete.
// =========================================================
Object.assign(exports, require('./modulos/cadastro')({
  functions, admin, db, FieldValue, isAdminAuth, runtimeOpts,
  // Etapa 1.4: aviso ao motorista quando a Torre decide o cadastro.
  enviarPush: sendPushInternal,
}));

// Etapa 1.5: aparelhos que recebem notificações (registrarDispositivo, removerDispositivo).
Object.assign(exports, require('./modulos/dispositivos')({
  functions, admin, db, FieldValue, runtimeOpts,
}));

// Fase E3 (T4): frota da empresa e motoristas vinculados.
Object.assign(exports, require('./modulos/frota')({
  functions, admin, db, FieldValue, runtimeOpts,
  // Convite para a frota: aviso no aparelho do motorista (melhor esforço).
  enviarPush: sendPushInternal,
}));

// CONT-1: contrato digital das contratações por período (PDF com hash, assinatura
// da empresa e do profissional, aditivos, agenda e limite de 10 contratos).
// Criado antes das vagas: a seleção gera o contrato e a candidatura confere a agenda.
const contratoDigital = require('./modulos/contrato-digital')({
  functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
  enviarPush: sendPushInternal,
});
Object.assign(exports, contratoDigital.funcoes);

// Fase E3 (T5): motorista sem veículo, vagas de motorista e candidaturas.
Object.assign(exports, require('./modulos/vagas')({
  functions, admin, db, FieldValue, runtimeOpts,
  // Seleção e cancelamento: aviso no aparelho do motorista (melhor esforço).
  enviarPush: sendPushInternal,
  contratoDigital,
}));

// Fase E3 (T6): "Fretes para minha frota" (empresa com frota atendendo fretes).
// Mesmo aceite do transportador autônomo; preço, comissão e pagamento iguais.
Object.assign(exports, require('./modulos/fretes-frota')({
  functions, db, FieldValue, runtimeOpts,
  limitesPesoKg: VEHICLE_WEIGHT_LIMITS,
  // Designação da viagem: aviso no aparelho do motorista (melhor esforço).
  enviarPush: sendPushInternal,
}));

// Fase E3 (T9): vagas de ajudante (mercado de Serviços, contratação por período).
// Cadastro do ajudante = perfil de prestador (etapa 1.4). Sem valores cobrados.
Object.assign(exports, require('./modulos/vagas-ajudante')({
  functions, db, FieldValue, runtimeOpts,
  // Avisos de seleção e cancelamento: aparelhos da conta (melhor esforço).
  enviarPush: sendPushInternal,
  contratoDigital,
}));

// Fase E4 (E4-1): "Meu contrato" das contratações por período (presença com hora,
// local e foto; conclusão pela empresa; avaliação dos dois lados). Sem valores.
Object.assign(exports, require('./modulos/contratos')({
  functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
  // Aviso de conclusão: aparelhos da conta (melhor esforço).
  enviarPush: sendPushInternal,
}));

// CONT-3: lembretes da contratação por período (agendada) e preferências de
// aviso (categorias e horário de silêncio). Fretes não usam.
Object.assign(exports, require('./modulos/lembretes')({
  functions, db, FieldValue, runtimeOpts,
  enviarPush: sendPushInternal,
}).funcoes);

// CONT-4: documento fiscal da contratação por período (envio pelo profissional,
// conferência manual pela empresa ou Torre). Não emite nota nem mexe em pagamento.
Object.assign(exports, require('./modulos/fiscal')({
  functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
  enviarPush: sendPushInternal,
}));

// E5-1: extrato da contratação por período (valores previstos e taxa proposta).
// Só leitura: não cobra nem paga.
Object.assign(exports, require('./modulos/financeiro-servicos')({
  functions, db, runtimeOpts, isAdminAuth,
}));

// ADMIN-1: limpeza dos fretes de teste pela Torre (substitui o "Zerar QA" do navegador).
Object.assign(exports, require('./modulos/limpeza-qa')({
  functions, db, FieldValue, runtimeOpts, isAdminAuth,
}));

// Fase E4 (E4-2): exclusão de conta (LGPD), pedida pela pessoa e decidida pela
// Torre. Apaga e anonimiza dados pessoais; fretes, pagamentos e auditoria ficam.
Object.assign(exports, require('./modulos/conta')({
  functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
}));

// Fase E5 (E5-2): livro financeiro dos dois mercados, separados. Serviços grava
// lançamentos só por acréscimo (gatilho em candidaturas); Fretes é leitura dos
// campos atuais do frete. Nada cobra nem paga.
Object.assign(exports, require('./modulos/livro-financeiro')({
  functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
}));

// Fase ADMIN-2: painel da Torre com números calculados pelo servidor
// (agregação do Firestore sobre a coleção inteira, no lugar dos últimos 500
// fretes somados no navegador). Só leitura; só a Torre.
// ADMIN-2b: + resumos diários (resumirTorreDiario, resumosTorre).
{
  const { painelTorre, resumosTorre, resumirTorreDiario } = require('./modulos/painel-torre')({
    functions, db, FieldValue, runtimeOpts, isAdminAuth,
  });
  Object.assign(exports, { painelTorre, resumosTorre, resumirTorreDiario });
}

// UX-4c: foto de perfil e contato de emergência da conta (comuns a todas as
// atividades). Foto: a pessoa, a Torre e a empresa da vaga a que ela se
// candidatou. Contato: só a pessoa e a Torre (com motivo, auditado).
{
  const { salvarFotoPerfil, lerFotoPerfil, salvarContatoEmergencia, lerContatoEmergencia } = require('./modulos/perfil-pessoal')({
    functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
  });
  Object.assign(exports, { salvarFotoPerfil, lerFotoPerfil, salvarContatoEmergencia, lerContatoEmergencia });
}

// E5-3a: repasse manual por diária da contratação por período. A Torre faz o
// Pix fora do app e registra; o servidor controla o que é devido, a fila, a
// contestação de 24 h, a conferência e impede pagamento em dobro. Fretes não usa.
Object.assign(exports, require('./modulos/repasses')({
  functions, admin, db, FieldValue, runtimeOpts, isAdminAuth,
  enviarPush: sendPushInternal,
}).funcoes);
