// Caminho do Maps no navegador: produção no legado; o atual só com VITE_MAPS_NOVO=true.
// O lugar do Places (New) chega ao formulário no mesmo formato do legado.
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { usarMapsNovo, lugarParaFormatoAntigo, deveBuscar, pedidoDeSugestoes, CAMPOS_DO_LUGAR } from '../../src/lib/mapsNavegador';

const RAIZ = path.resolve(__dirname, '../..');

describe('mapsNavegador', () => {
  it('sem VITE_MAPS_NOVO=true, fica no legado (produção)', () => {
    expect(usarMapsNovo({})).toBe(false);
    expect(usarMapsNovo({ VITE_MAPS_NOVO: 'false' })).toBe(false);
    expect(usarMapsNovo({ VITE_MAPS_NOVO: '1' })).toBe(false);
    expect(usarMapsNovo({ VITE_MAPS_NOVO: ' TRUE ' })).toBe(true);
  });

  it('o lugar novo vira o formato antigo que handlePlaceSelected lê', () => {
    const antigo = lugarParaFormatoAntigo({
      location: { lat: () => -23.5614, lng: () => -46.6559 },
      formattedAddress: 'Av. Paulista, 1000 - Bela Vista, São Paulo - SP, 01310-100, Brasil',
      addressComponents: [
        { longText: '1000', shortText: '1000', types: ['street_number'] },
        { longText: 'Avenida Paulista', shortText: 'Av. Paulista', types: ['route'] },
        { longText: 'Bela Vista', shortText: 'Bela Vista', types: ['sublocality_level_1', 'sublocality', 'political'] },
        { longText: 'São Paulo', shortText: 'São Paulo', types: ['administrative_area_level_2', 'political'] },
        { longText: 'São Paulo', shortText: 'SP', types: ['administrative_area_level_1', 'political'] },
        { longText: '01310-100', shortText: '01310-100', types: ['postal_code'] },
      ],
    })!;
    expect(antigo.geometry.location.lat()).toBe(-23.5614);
    expect(antigo.geometry.location.lng()).toBe(-46.6559);
    expect(antigo.formatted_address).toContain('Av. Paulista, 1000');
    // A mesma leitura que Cliente.tsx faz (extract / extractShort).
    const extract = (t: string) => antigo.address_components.find(c => c.types.includes(t))?.long_name || '';
    const extractShort = (t: string) => antigo.address_components.find(c => c.types.includes(t))?.short_name || '';
    expect(extract('route')).toBe('Avenida Paulista');
    expect(extract('street_number')).toBe('1000');
    expect(extract('sublocality')).toBe('Bela Vista');
    expect(extract('administrative_area_level_2')).toBe('São Paulo');
    expect(extractShort('administrative_area_level_1')).toBe('SP');
    expect(extract('postal_code')).toBe('01310-100');
  });

  it('aceita coordenada como número e recusa coordenada inválida (cai na geocodificação)', () => {
    expect(lugarParaFormatoAntigo({ location: { lat: -10, lng: -40 } })!.geometry.location.lng()).toBe(-40);
    expect(lugarParaFormatoAntigo({ location: null })).toBeNull();
    expect(lugarParaFormatoAntigo({ location: { lat: 200, lng: 0 } })).toBeNull();
    expect(lugarParaFormatoAntigo({ location: { lat: () => NaN, lng: () => 0 } })).toBeNull();
    expect(lugarParaFormatoAntigo(undefined)).toBeNull();
  });

  it('busca só a partir de 4 letras, restrita ao Brasil, e pede só os campos usados', () => {
    expect(deveBuscar('Av ')).toBe(false);
    expect(deveBuscar('Av P')).toBe(true);
    expect(pedidoDeSugestoes('  Rua X  ', 't')).toEqual({ input: 'Rua X', sessionToken: 't', includedRegionCodes: ['br'], language: 'pt-BR', region: 'br' });
    expect([...CAMPOS_DO_LUGAR]).toEqual(['location', 'formattedAddress', 'addressComponents']);
  });

  it('as telas só saem do legado pela variável; a cotação não muda de lugar', () => {
    const cliente = fs.readFileSync(path.join(RAIZ, 'src/pages/Cliente.tsx'), 'utf8');
    expect(cliente).toContain('usarMapsNovo() ? <EnderecoAutocompleteNovo');
    expect(cliente).toContain('places.Autocomplete'); // o legado continua para produção
    expect(cliente).toContain("callWithRetryAndTimeout<any>('calcularRotaB2B'"); // cotação segue no servidor
    const mapa = fs.readFileSync(path.join(RAIZ, 'src/components/MapaCliente.tsx'), 'utf8');
    expect(mapa).toContain('if (!activeRouting || usarMapsNovo())');
    const novo = fs.readFileSync(path.join(RAIZ, 'src/components/client/EnderecoAutocompleteNovo.tsx'), 'utf8');
    expect(novo).not.toMatch(/places\.Autocomplete|DirectionsService|DistanceMatrixService/);
  });
});
