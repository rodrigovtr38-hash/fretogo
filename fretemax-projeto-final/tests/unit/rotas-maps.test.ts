// =========================================================
// Distância da cotação de frete: Directions/Distance Matrix (legado, produção) e
// Routes API (projetos novos). A mesma rota precisa dar a MESMA cotação assinada, porque
// o preço do frete é calculado só da distância em km (calcularReferenciaFretoGo, sem mudança).
// =========================================================
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import crypto from 'crypto';
import path from 'path';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres-aqui';
process.env.GCLOUD_PROJECT = 'demo-fretogo';
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'demo-fretogo' });
process.env.APP_SECRET = SEGREDO;
process.env.GOOGLE_MAPS_API_KEY = 'AIza' + 'T'.repeat(35);

const requireFn = createRequire(path.resolve(__dirname, '../../functions/index.js'));
const rotas = requireFn('./lib/rotas.js');
let fns: any;
let axios: any;
beforeAll(() => {
  fns = requireFn('./index.js');
  axios = requireFn('axios');
});
afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.MAPS_ROTAS;
});

const ctx = { auth: { uid: 'empresa-teste', token: {} } };
const ORIGEM = { lat: -23.5614, lng: -46.6559 };
const UMA = [{ lat: -25.4284, lng: -49.2733 }];
const TRES = [{ lat: -23.1, lng: -46.9 }, { lat: -22.9, lng: -47.06 }, { lat: -25.4284, lng: -49.2733 }];

// A mesma rota nos dois formatos: pernas de 12.345 m, 6.789 m e 400.000 m; paradas reordenadas [1, 0].
const DIRECTIONS = { status: 'OK', routes: [{ legs: [{ distance: { value: 12345 } }, { distance: { value: 6789 } }, { distance: { value: 400000 } }], waypoint_order: [1, 0] }] };
const ROUTES = { routes: [{ distanceMeters: 419134, legs: [{ distanceMeters: 12345 }, { distanceMeters: 6789 }, { distanceMeters: 400000 }], optimizedIntermediateWaypointIndex: [1, 0] }] };

const semValidade = (r: any) => ({ ...r, cotacaoPayload: { ...r.cotacaoPayload, expiraEm: 0 }, cotacaoToken: undefined });
const assinado = (payload: unknown) => crypto.createHmac('sha256', SEGREDO).update(JSON.stringify(payload)).digest('hex');
const erroDe = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as any; } throw new Error('não falhou'); };

describe('fornecedor de rotas', () => {
  it('produção fica no legado; a Routes API só com MAPS_ROTAS=routes', () => {
    expect(rotas.fornecedorDeRotas({})).toBe('legado');
    expect(rotas.fornecedorDeRotas({ MAPS_ROTAS: '' })).toBe('legado');
    expect(rotas.fornecedorDeRotas({ MAPS_ROTAS: 'routes-api' })).toBe('legado');
    expect(rotas.fornecedorDeRotas({ MAPS_ROTAS: ' Routes ' })).toBe('routes');
  });

  it('legado: a URL do Directions é a mesma que o index.js montava antes', () => {
    const chave = 'K';
    expect(rotas.urlDirections(ORIGEM, UMA, chave)).toBe('https://maps.googleapis.com/maps/api/directions/json?origin=-23.5614,-46.6559&destination=-25.4284,-49.2733&key=K');
    expect(rotas.urlDirections(ORIGEM, TRES, chave)).toBe('https://maps.googleapis.com/maps/api/directions/json?origin=-23.5614,-46.6559&destination=-25.4284,-49.2733&key=K&waypoints=optimize:true|-23.1,-46.9|-22.9,-47.06');
  });

  it('Routes API: pedido com destino final, paradas intermediárias otimizadas e carro', () => {
    const p = rotas.pedidoRoutes(ORIGEM, TRES);
    expect(p.url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    expect(p.corpo.travelMode).toBe('DRIVE');
    expect(p.corpo.optimizeWaypointOrder).toBe(true);
    expect(p.corpo.origin).toEqual({ location: { latLng: { latitude: -23.5614, longitude: -46.6559 } } });
    expect(p.corpo.destination.location.latLng).toEqual({ latitude: -25.4284, longitude: -49.2733 });
    expect(p.corpo.intermediates).toHaveLength(2);
    expect(p.mascara).toContain('routes.optimizedIntermediateWaypointIndex');
    const uma = rotas.pedidoRoutes(ORIGEM, UMA);
    expect(uma.corpo.intermediates).toBeUndefined();
    expect(uma.corpo.optimizeWaypointOrder).toBeUndefined();
  });

  it('as duas respostas da mesma rota dão a mesma distância e a mesma ordem', () => {
    expect(rotas.lerRoutes(ROUTES)).toEqual(rotas.lerDirections(DIRECTIONS));
    expect(rotas.lerRoutes(ROUTES)).toEqual({ distanciaMetros: 419134, ordemParadas: [1, 0] });
    // Sem paradas a Routes API pode devolver [-1]: equivale a "sem reordenação".
    expect(rotas.lerRoutes({ routes: [{ legs: [{ distanceMeters: 1000 }], optimizedIntermediateWaypointIndex: [-1] }] })).toEqual({ distanciaMetros: 1000, ordemParadas: [] });
  });

  it('resposta sem rota ou com distância inválida falha fechada (nunca vira preço)', () => {
    expect(() => rotas.lerRoutes({})).toThrow(rotas.SemRota);
    expect(() => rotas.lerRoutes({ routes: [{ legs: [{ distanceMeters: 'x' }] }] })).toThrow(rotas.SemRota);
    expect(() => rotas.lerDirections({ status: 'OK', routes: [{ legs: [{ distance: {} }] }] })).toThrow(rotas.SemRota);
    expect(() => rotas.lerMatriz([{ originIndex: 0, destinationIndex: 0, condition: 'ROUTE_NOT_FOUND' }])).toThrow(rotas.SemRota);
  });
});

describe('calcularRotaB2B: a mesma cotação pelos dois caminhos', () => {
  const casos = [
    { nome: 'uma entrega', entregas: UMA,
      legado: { status: 'OK', routes: [{ legs: [{ distance: { value: 419134 } }] }] },
      routes: { routes: [{ distanceMeters: 419134, legs: [{ distanceMeters: 419134 }] }] } },
    { nome: 'três entregas (paradas otimizadas)', entregas: TRES, legado: DIRECTIONS, routes: ROUTES },
  ];
  for (const caso of casos) {
    it(caso.nome, async () => {
      const get = vi.spyOn(axios, 'get').mockResolvedValue({ status: 200, data: caso.legado });
      const legado = await fns.calcularRotaB2B.run({ origem: ORIGEM, entregas: caso.entregas }, ctx);
      expect(String(get.mock.calls[0][0])).toContain('maps.googleapis.com/maps/api/directions/json');
      vi.restoreAllMocks();

      process.env.MAPS_ROTAS = 'routes';
      const getNovo = vi.spyOn(axios, 'get');
      const post = vi.spyOn(axios, 'post').mockResolvedValue({ status: 200, data: caso.routes });
      const novo = await fns.calcularRotaB2B.run({ origem: ORIGEM, entregas: caso.entregas }, ctx);
      expect(getNovo).not.toHaveBeenCalled();
      const [url, corpo, opcoes] = post.mock.calls[0] as any[];
      expect(url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
      expect(corpo.travelMode).toBe('DRIVE');
      expect(opcoes.headers['X-Goog-Api-Key']).toBe(process.env.GOOGLE_MAPS_API_KEY);
      expect(opcoes.headers['X-Goog-FieldMask']).toBe(rotas.MASCARA_ROTA);

      // Mesma distância, mesma ordem das entregas e de paradas: o preço sai igual.
      expect(semValidade(novo)).toEqual(semValidade(legado));
      expect(novo.distanciaKm).toBe(419.134);
      expect(novo.cotacaoToken).toBe(assinado(novo.cotacaoPayload));
      expect(legado.cotacaoToken).toBe(assinado(legado.cotacaoPayload));
      if (caso.entregas.length > 1) expect(novo.cotacaoPayload.entregas).toEqual([TRES[1], TRES[0], TRES[2]]);
    });
  }

  it('Routes API sem rota: mesma recusa do legado', async () => {
    process.env.MAPS_ROTAS = 'routes';
    vi.spyOn(axios, 'post').mockResolvedValue({ status: 200, data: {} });
    const e = await erroDe(fns.calcularRotaB2B.run({ origem: ORIGEM, entregas: UMA }, ctx));
    expect(e.code).toBe('failed-precondition');
    expect(e.message).toBe('Não foi possível traçar uma rota rodoviária para os pontos selecionados.');
  });

  it('chave recusada pelo Google (HTTP 403): erro de serviço, sem cotação', async () => {
    process.env.MAPS_ROTAS = 'routes';
    vi.spyOn(axios, 'post').mockRejectedValue(Object.assign(new Error('Request failed with status code 403'), { response: { status: 403, data: {} } }));
    const e = await erroDe(fns.calcularRotaB2B.run({ origem: ORIGEM, entregas: UMA }, ctx));
    expect(e.code).toBe('internal');
  });
});

describe('getDistance: mesma distância pelos dois caminhos', () => {
  it('coordenadas e endereço', async () => {
    vi.spyOn(axios, 'get').mockResolvedValue({ status: 200, data: { status: 'OK', rows: [{ elements: [{ status: 'OK', distance: { value: 25300 } }] }] } });
    const legado = await fns.getDistance.run({ origin: '-23.55,-46.63', destination: 'Rua Fictícia, 100, Guarulhos' }, ctx);
    vi.restoreAllMocks();
    process.env.MAPS_ROTAS = 'routes';
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ status: 200, data: [{ originIndex: 0, destinationIndex: 0, status: {}, condition: 'ROUTE_EXISTS', distanceMeters: 25300 }] });
    const novo = await fns.getDistance.run({ origin: '-23.55,-46.63', destination: 'Rua Fictícia, 100, Guarulhos' }, ctx);
    expect(novo).toBe(legado);
    expect(novo).toBe(25.3);
    const [url, corpo] = post.mock.calls[0] as any[];
    expect(url).toBe('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix');
    expect(corpo.origins[0].waypoint.location.latLng).toEqual({ latitude: -23.55, longitude: -46.63 });
    expect(corpo.destinations[0].waypoint).toEqual({ address: 'Rua Fictícia, 100, Guarulhos' });
  });

  it('sem rota: mesma recusa do legado', async () => {
    process.env.MAPS_ROTAS = 'routes';
    vi.spyOn(axios, 'post').mockResolvedValue({ status: 200, data: [{ originIndex: 0, destinationIndex: 0, condition: 'ROUTE_NOT_FOUND' }] });
    const e = await erroDe(fns.getDistance.run({ origin: '-23.55,-46.63', destination: '-10,-40' }, ctx));
    expect(e.code).toBe('failed-precondition');
    expect(e.message).toBe('Não foi possível calcular uma rota rodoviária válida.');
  });
});
