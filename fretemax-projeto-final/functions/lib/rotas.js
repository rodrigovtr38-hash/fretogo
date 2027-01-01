'use strict';
// =========================================================
// Distância de rota no servidor (cotação de frete).
//
// Dois fornecedores com a MESMA saída, para o preço nunca depender de qual foi usado:
//   - 'legado': Directions e Distance Matrix (APIs legadas desde 01/03/2025; é o que a
//     produção usa hoje e continua usando enquanto MAPS_ROTAS não for 'routes');
//   - 'routes': Routes API (computeRoutes e computeRouteMatrix), para projetos novos
//     como a homologação.
// A saída é sempre { distanciaMetros, ordemParadas } (cotação) ou metros (matriz).
// O preço continua calculado só a partir da distância em km, no index.js, sem mudança.
// =========================================================

const URL_ROUTES = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const URL_MATRIZ = 'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix';
const MASCARA_ROTA = 'routes.distanceMeters,routes.legs.distanceMeters,routes.optimizedIntermediateWaypointIndex';
const MASCARA_MATRIZ = 'originIndex,destinationIndex,distanceMeters,status,condition';

/** 'routes' só quando pedido explicitamente; qualquer outro valor = legado (produção). */
function fornecedorDeRotas(env = process.env) {
  return String(env.MAPS_ROTAS || '').trim().toLowerCase() === 'routes' ? 'routes' : 'legado';
}

const ponto = (p) => ({ location: { latLng: { latitude: Number(p.lat), longitude: Number(p.lng) } } });

/** Pedido da cotação: origem, destino final e paradas intermediárias (otimizadas, como no legado). */
function pedidoRoutes(origem, entregas) {
  const destino = entregas[entregas.length - 1];
  const intermediarias = entregas.slice(0, -1);
  const corpo = { origin: ponto(origem), destination: ponto(destino), travelMode: 'DRIVE' };
  if (intermediarias.length > 0) {
    corpo.intermediates = intermediarias.map(ponto);
    corpo.optimizeWaypointOrder = true;
  }
  return { url: URL_ROUTES, mascara: MASCARA_ROTA, corpo };
}

/** URL do pedido legado (Directions), idêntica à que o index.js montava. */
function urlDirections(origem, entregas, chave) {
  const destino = entregas[entregas.length - 1];
  let url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origem.lat},${origem.lng}&destination=${destino.lat},${destino.lng}&key=${chave}`;
  if (entregas.length > 1) {
    url += `&waypoints=optimize:true|${entregas.slice(0, -1).map((wp) => `${wp.lat},${wp.lng}`).join('|')}`;
  }
  return url;
}

/** Erro sem rota: o chamador transforma em HttpsError (mesma mensagem de antes). */
class SemRota extends Error {}

function metrosValidos(m) {
  const n = Number(m);
  if (!Number.isFinite(n) || n < 0) throw new SemRota('distância inválida');
  return n;
}

/** Resposta do Directions (legado) → { distanciaMetros, ordemParadas }. Soma as pernas, como antes. */
function lerDirections(dados) {
  const rota = Array.isArray(dados?.routes) ? dados.routes[0] : null;
  if (!rota || !Array.isArray(rota.legs)) throw new SemRota(dados?.status || 'sem rota');
  const distanciaMetros = rota.legs.reduce((s, perna) => s + metrosValidos(perna?.distance?.value), 0);
  return { distanciaMetros, ordemParadas: Array.isArray(rota.waypoint_order) ? rota.waypoint_order : [] };
}

/**
 * Resposta do computeRoutes → mesma forma. Soma as pernas (igual ao legado); sem pernas, usa
 * a distância total da rota. Resposta sem rota vem como objeto vazio.
 */
function lerRoutes(dados) {
  const rota = Array.isArray(dados?.routes) ? dados.routes[0] : null;
  if (!rota) throw new SemRota('sem rota');
  const pernas = Array.isArray(rota.legs) ? rota.legs : [];
  const distanciaMetros = pernas.length > 0
    ? pernas.reduce((s, perna) => s + metrosValidos(perna?.distanceMeters ?? 0), 0)
    : metrosValidos(rota.distanceMeters);
  const ordem = rota.optimizedIntermediateWaypointIndex;
  // A Routes API devolve [-1] quando não houve otimização (sem intermediárias).
  const ordemParadas = Array.isArray(ordem) && !(ordem.length === 1 && ordem[0] === -1) ? ordem : [];
  return { distanciaMetros, ordemParadas };
}

/** Entrada da matriz: "lat,lng" vira coordenada; o resto vai como endereço. */
function waypointDaMatriz(texto) {
  const partes = String(texto).split(',');
  if (partes.length === 2) {
    const lat = parseFloat(partes[0].trim());
    const lng = parseFloat(partes[1].trim());
    if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { waypoint: ponto({ lat, lng }) };
    }
  }
  return { waypoint: { address: String(texto) } };
}

function pedidoMatriz(origem, destino) {
  return {
    url: URL_MATRIZ,
    mascara: MASCARA_MATRIZ,
    corpo: { origins: [waypointDaMatriz(origem)], destinations: [waypointDaMatriz(destino)], travelMode: 'DRIVE' },
  };
}

/** Distance Matrix legado → metros. */
function lerDistanceMatrix(dados) {
  const el = dados?.rows?.[0]?.elements?.[0];
  if (dados?.status !== 'OK' || !el || el.status !== 'OK') throw new SemRota(el?.status || dados?.status || 'sem rota');
  return metrosValidos(el.distance?.value);
}

/** computeRouteMatrix → metros (a resposta é uma lista de elementos). */
function lerMatriz(dados) {
  const lista = Array.isArray(dados) ? dados : [];
  const el = lista.find((e) => (e.originIndex ?? 0) === 0 && (e.destinationIndex ?? 0) === 0);
  if (!el || el.condition !== 'ROUTE_EXISTS') throw new SemRota(el?.condition || 'sem rota');
  return metrosValidos(el.distanceMeters ?? 0);
}

module.exports = {
  URL_ROUTES, URL_MATRIZ, MASCARA_ROTA, MASCARA_MATRIZ,
  fornecedorDeRotas, pedidoRoutes, urlDirections, lerDirections, lerRoutes,
  pedidoMatriz, waypointDaMatriz, lerDistanceMatrix, lerMatriz, SemRota,
};
