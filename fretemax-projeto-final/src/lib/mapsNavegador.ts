// =========================================================
// Google Maps no navegador: caminho legado (produção) e caminho atual (projetos novos).
//
// Produção usa places.Autocomplete e DirectionsService, que o Google mantém para quem já
// os tinha ligados. Projeto criado depois de 01/03/2025 (a homologação) não liga essas
// APIs: lá o autocompletar usa o Places (New) e o mapa não pede rota ao DirectionsService.
// O caminho atual só liga com VITE_MAPS_NOVO=true (só no Preview da homologação).
//
// Nada aqui calcula distância de frete nem preço: a cotação é sempre do servidor.
// =========================================================

/** Caminho atual só quando pedido explicitamente; sem a variável, comportamento antigo. */
export function usarMapsNovo(env: Record<string, unknown> = import.meta.env): boolean {
  return String(env.VITE_MAPS_NOVO ?? '').trim().toLowerCase() === 'true';
}

/** Campos pedidos ao Places (New): os mesmos dados que o formulário já lia do legado. */
export const CAMPOS_DO_LUGAR = ['location', 'formattedAddress', 'addressComponents'] as const;

type ComponenteNovo = { longText?: string | null; shortText?: string | null; types?: string[] };
type LatLngLike = { lat: () => number; lng: () => number } | { lat: number; lng: number };
export type LugarNovo = {
  location?: LatLngLike | null;
  formattedAddress?: string | null;
  addressComponents?: ComponenteNovo[] | null;
};

/** Lugar no formato que o legado entregava (getPlace()), lido por handlePlaceSelected. */
export type LugarNoFormatoAntigo = {
  geometry: { location: { lat: () => number; lng: () => number } };
  formatted_address: string;
  address_components: { long_name: string; short_name: string; types: string[] }[];
};

const numero = (v: unknown) => (typeof v === 'function' ? Number((v as () => number)()) : Number(v));

/**
 * Converte o lugar do Places (New) para o formato antigo. Sem coordenada válida devolve
 * null: o formulário continua sem lat/lng e cai na geocodificação de sempre (onBlur).
 */
export function lugarParaFormatoAntigo(lugar: LugarNovo | null | undefined): LugarNoFormatoAntigo | null {
  const loc = lugar?.location as Record<string, unknown> | null | undefined;
  if (!loc) return null;
  const lat = numero(loc.lat);
  const lng = numero(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    geometry: { location: { lat: () => lat, lng: () => lng } },
    formatted_address: String(lugar?.formattedAddress ?? ''),
    address_components: (lugar?.addressComponents ?? []).map((c) => ({
      long_name: String(c.longText ?? ''),
      short_name: String(c.shortText ?? c.longText ?? ''),
      types: Array.isArray(c.types) ? c.types : [],
    })),
  };
}

/** Texto mínimo para buscar sugestões (evita uma consulta por letra digitada). */
export const MINIMO_PARA_BUSCAR = 4;
export const ESPERA_BUSCA_MS = 300;

export function deveBuscar(texto: string): boolean {
  return texto.trim().length >= MINIMO_PARA_BUSCAR;
}

/** Pedido de sugestões do Places (New), restrito ao Brasil como o legado. */
export function pedidoDeSugestoes(texto: string, sessionToken: unknown) {
  return { input: texto.trim(), sessionToken, includedRegionCodes: ['br'], language: 'pt-BR', region: 'br' };
}
