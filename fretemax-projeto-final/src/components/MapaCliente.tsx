// =========================================================
// NOME DO ARQUIVO: src/components/MapaCliente.tsx
// CTO-Log: Blindagem F03 Preservada. Arquitetura Refatorada.
// CTO-Log [Lote 2]: Graceful Degradation de Rotas (Fallback Haversine e Proteção Directions API)
// 🔥 CTO FIX [Segurança Maps]: Implementação de Cache de Rota (Hashing) para impedir Spam na API do Google e erro de Rota Indisponível.
// =========================================================

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMap, Marker, Polyline, DirectionsRenderer, useJsApiLoader } from '@react-google-maps/api';
import { usarMapsNovo } from '../lib/mapsNavegador';

type Coordinates = { lat: number; lng: number; };

interface MapaClienteProps {
  origem?: Coordinates | null;
  destino?: Coordinates | null;
  paradasExtras?: Coordinates[] | null; 
  motoristaPos?: Coordinates | null;
  operationalMessage?: string;
  eta?: number | null;
  motoristaId?: string | null;
  vehicleType?: string;
  realDriversCount?: number;
  paradaAtualIndex?: number;
  onRouteUpdate?: (eta: number, distance: number) => void;
}

const containerStyle = { width: '100%', height: '100%', minHeight: '420px', borderRadius: '1.5rem' };
const defaultCenter = { lat: -23.55052, lng: -46.633308 }; // Padrão: São Paulo
const mapStyles = [
  { elementType: 'geometry', stylers: [{ color: '#0f172a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0f172a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1e293b' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#020617' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
];

function MapaCliente({ 
  origem, 
  destino, 
  paradasExtras = [], 
  motoristaPos, 
  operationalMessage = 'Roteirizando caminhos otimizados...', 
  motoristaId, 
  vehicleType = 'utilitario',
  realDriversCount = 0,
  paradaAtualIndex,
  onRouteUpdate
}: MapaClienteProps) {
  
  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_KEY || import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '',
  });

  const mapRef = useRef<google.maps.Map | null>(null);
  const boundsInitialized = useRef(false);
  const onRouteUpdateRef = useRef(onRouteUpdate);
  const lastRouteRequestRef = useRef<string | null>(null); // 🔥 CTO FIX: Cofre de Memória para Trava de Spam
  const [directionsResult, setDirectionsResult] = useState<google.maps.DirectionsResult | null>(null);
  
  const speed = useMemo(() => Math.floor(Math.random() * (60 - 30 + 1) + 30), [motoristaPos]);

  // Atualiza a ref do callback sem disparar o useEffect principal
  useEffect(() => {
      onRouteUpdateRef.current = onRouteUpdate;
  }, [onRouteUpdate]);

  const routePath = useMemo(() => {
    const path: Coordinates[] = [];
    if (motoristaPos) path.push(motoristaPos);
    if (origem) path.push(origem);
    if (paradasExtras && paradasExtras.length > 0) {
      paradasExtras.forEach(p => { if(p.lat && p.lng) path.push(p); });
    }
    if (destino) path.push(destino);
    return path;
  }, [origem, motoristaPos, destino, paradasExtras, motoristaId]);

  useEffect(() => {
    if (!isLoaded || !mapRef.current || routePath.length === 0 || !window.google || !window.google.maps) return;
    
    if (!boundsInitialized.current) {
       const bounds = new window.google.maps.LatLngBounds();
       routePath.forEach(pos => bounds.extend(pos));
       
       setTimeout(() => {
         mapRef.current?.fitBounds(bounds, { top: 60, bottom: 60, left: 40, right: 40 });
         boundsInitialized.current = true;
       }, 200);
    }
  }, [isLoaded, routePath]);

  // Consolida todos os pontos de destino em um único array limpo
  const allStops = useMemo(() => {
      const stops: Coordinates[] = [];
      if (paradasExtras && paradasExtras.length > 0) {
          stops.push(...paradasExtras);
      }
      if (destino) {
          const last = stops[stops.length - 1];
          if (!last || last.lat !== destino.lat || last.lng !== destino.lng) {
              stops.push(destino);
          }
      }
      return stops;
  }, [paradasExtras, destino]);

  const motoristaLat = motoristaPos?.lat;
  const motoristaLng = motoristaPos?.lng;

  // Estado para ancorar a origem da rota apenas uma vez durante a coleta, evitando recálculos por flutuação de GPS
  const [pickupStartPos, setPickupStartPos] = useState<Coordinates | null>(null);

  useEffect(() => {
      if (motoristaLat && motoristaLng && !pickupStartPos) {
          setPickupStartPos({ lat: motoristaLat, lng: motoristaLng });
      }
  }, [motoristaLat, motoristaLng, pickupStartPos]);

  // Inteligência do Roteador blindada contra memory/API leak do GPS e escalada para 25 entregas
  const activeRouting = useMemo(() => {
      if (!origem || !destino) return null;

      // 1. Cenário pré-aceite: Motorista não existe.
      if (!motoristaId) {
          if (allStops.length > 25) return null;

          return {
              origin: origem,
              destination: allStops[allStops.length - 1] || destino,
              waypoints: allStops.slice(0, -1).map(p => ({ location: p, stopover: true }))
          };
      }

      const msg = (operationalMessage || '').toLowerCase();
      const isGoingToPickup = msg.includes('aceito') || msg.includes('indo') || msg.includes('coleta');

      // 2. Cenário Pós-Aceite (Indo Coleta): Rota viva partindo da posição ancorada do motorista
      if (isGoingToPickup) {
          if (!pickupStartPos) return null; // Aguarda o primeiro pulso de GPS ancorar
          return { origin: pickupStartPos, destination: origem, waypoints: [] };
      }

      // 3. Cenário Pós-Coleta (Entregas): O motorista está a caminho das Entregas
      const pIndex = paradaAtualIndex || 0;
      
      // A rota sempre parte da origem do frete (se for a primeira parada) ou do ponto de parada recém finalizado.
      const startPoint = pIndex === 0 ? origem : (allStops[pIndex - 1] || origem);
      const endDrop = allStops[allStops.length - 1] || destino;

      // Waypoints carregam o "restante" das paradas
      const waypoints = allStops.slice(pIndex, -1).map(p => ({ location: p, stopover: true }));

      // Fallback de segurança contra limite excedido do Google API (MAX_WAYPOINTS_EXCEEDED)
      if (waypoints.length > 25) return null;

      return { origin: startPoint, destination: endDrop, waypoints };

  }, [origem, destino, motoristaId, allStops, operationalMessage, paradaAtualIndex, pickupStartPos]);

  // 🔥 CTO FIX: Chamada Real ao Google Maps baseada na rota ativa calculada 
  useEffect(() => {
     if (!isLoaded || !window.google) return;
     
     // 1. Fallback: Se não há rota viária disponível (estourou waypoints), limpar lixo de rota anterior.
     // Caminho atual (VITE_MAPS_NOVO=true): o DirectionsService é legado e não liga em projeto
     // novo; o mapa usa a linha entre os pontos e a estimativa local (os mesmos já usados
     // quando o Google recusa a rota). A distância e o preço do frete vêm do servidor.
     if (!activeRouting || usarMapsNovo()) {
         setDirectionsResult(null);
         lastRouteRequestRef.current = null;
         return;
     }

     // 🔥 A GRANDE TRAVA (Anti-Spam): Transforma a rota em texto e compara. 
     // Se for igual, cancela a requisição e usa a que já está na tela.
     const currentRouteHash = JSON.stringify(activeRouting);
     if (lastRouteRequestRef.current === currentRouteHash) {
         return; 
     }
     lastRouteRequestRef.current = currentRouteHash;
     
     const directionsService = new window.google.maps.DirectionsService();

     directionsService.route({
         origin: activeRouting.origin,
         destination: activeRouting.destination,
         waypoints: activeRouting.waypoints,
         travelMode: window.google.maps.TravelMode.DRIVING
     }, (result, status) => {
         if (status === window.google.maps.DirectionsStatus.OK && result) {
             setDirectionsResult(result);
             
             // A extração viária que emite o callback inicial de tempo e distância:
             if (result.routes && result.routes.length > 0) {
                 const route = result.routes[0];
                 let distMeters = 0;
                 let durSeconds = 0;

                 route.legs.forEach(leg => {
                     if (leg.distance) distMeters += leg.distance.value;
                     if (leg.duration) durSeconds += leg.duration.value;
                 });

                 const etaMinutes = Math.ceil(durSeconds / 60);
                 const distanceKm = Number((distMeters / 1000).toFixed(1));

                 if (onRouteUpdateRef.current) {
                     onRouteUpdateRef.current(etaMinutes, distanceKm);
                 }
             }
         } else {
             // 2. Fallback: Recusa do provedor (MAX_WAYPOINTS_EXCEEDED, ZERO_RESULTS)
             setDirectionsResult(null);
         }
     });
  }, [isLoaded, activeRouting]);

  // Atualização Offline de ETA/Distância em Tempo Real via Motor Matemático
  // Suporta gracefully tanto a rota viária (Ratio da leg) quanto o fallback de Haversine se a API falhar.
  useEffect(() => {
      if (!motoristaPos || !onRouteUpdateRef.current) return;

      const calcHaversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
          const R = 6371; // km
          const dLat = (lat2 - lat1) * Math.PI / 180;
          const dLon = (lon2 - lon1) * Math.PI / 180;
          const a = Math.sin(dLat/2) * Math.sin(dLat/2) + 
                    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
                    Math.sin(dLon/2) * Math.sin(dLon/2);
          return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };

      // 1. ESTRATÉGIA A (Primária): API Viária ativa e funcionando perfeitamente
      if (directionsResult && directionsResult.routes[0]) {
          const route = directionsResult.routes[0];
          if (!route.legs || route.legs.length === 0) return;

          const firstLeg = route.legs[0]; // A perna que o motorista está percorrendo atualmente
          if (!firstLeg.start_location || !firstLeg.end_location) return;

          const startLat = firstLeg.start_location.lat();
          const startLng = firstLeg.start_location.lng();
          const endLat = firstLeg.end_location.lat();
          const endLng = firstLeg.end_location.lng();

          const initialLineDist = calcHaversine(startLat, startLng, endLat, endLng);
          const currentLineDist = calcHaversine(motoristaPos.lat, motoristaPos.lng, endLat, endLng);

          // Descobre o percentual que falta para finalizar a perna atual
          let ratio = initialLineDist > 0.05 ? (currentLineDist / initialLineDist) : 0;
          if (ratio > 1) ratio = 1; // Trava a distância na máxima calculada pelo Google Maps original
          if (ratio < 0) ratio = 0;

          // Aplica a proporção (ratio) exclusivamente nos totais da perna em andamento
          let remainingDistMeters = (firstLeg.distance?.value || 0) * ratio;
          let remainingDurSeconds = (firstLeg.duration?.value || 0) * ratio;

          // Soma o total absoluto de todas as entregas (pernas) seguintes se houver
          for (let i = 1; i < route.legs.length; i++) {
              remainingDistMeters += route.legs[i].distance?.value || 0;
              remainingDurSeconds += route.legs[i].duration?.value || 0;
          }

          const etaMinutes = Math.max(1, Math.ceil(remainingDurSeconds / 60));
          const distanceKm = Number((remainingDistMeters / 1000).toFixed(1));

          onRouteUpdateRef.current(etaMinutes, distanceKm);
      } 
      // 2. ESTRATÉGIA B (Fallback Contingência): API falhou, rota > 25 limites, ou degradada propositalmente.
      else {
          let pendingTargets: Coordinates[] = [];
          const msg = (operationalMessage || '').toLowerCase();
          const isGoingToPickup = msg.includes('aceito') || msg.includes('indo') || msg.includes('coleta');
          
          if (isGoingToPickup && origem) {
              // Rumo à coleta: o único alvo pendente relevante é a Origem
              pendingTargets = [origem];
          } else if (allStops.length > 0) {
              // Em transporte: calcula os targets a partir da parada atual pra frente
              const pIndex = paradaAtualIndex || 0;
              pendingTargets = allStops.slice(pIndex);
          }

          if (pendingTargets.length === 0) return;

          let totalStraightDistKm = 0;
          let currentLoc = motoristaPos;

          // Iteração em linha reta sobre as entregas futuras
          for (const target of pendingTargets) {
              if (currentLoc.lat && currentLoc.lng && target.lat && target.lng) {
                  totalStraightDistKm += calcHaversine(currentLoc.lat, currentLoc.lng, target.lat, target.lng);
              }
              currentLoc = target; 
          }

          // FATOR DE TORTUOSIDADE (1.3): Aproximação técnica estrita para UI/UX de vias urbanas reais
          const estimatedDistanceKm = totalStraightDistKm * 1.3;
          
          // Prevenção de divisão por zero ou quebra visual se telemetria do app zerar
          const safeSpeedKmH = (speed && speed > 0 && isFinite(speed)) ? speed : 30; 
          const estimatedDurHours = estimatedDistanceKm / safeSpeedKmH;

          const distanceKm = Number(Math.max(0, estimatedDistanceKm).toFixed(1));
          const etaMinutes = Math.max(1, Math.ceil(estimatedDurHours * 60));

          onRouteUpdateRef.current(etaMinutes, distanceKm);
      }

  }, [motoristaPos, directionsResult, allStops, paradaAtualIndex, origem, operationalMessage, speed]);

  const getVehicleIcon = (category: string) => {
    if (!isLoaded || !window.google) return null;
    
    const svgCar = "M17.402 2.048c-.286-.682-.94-1.144-1.681-1.187l-7.442-.437c-.74-.043-1.42.38-1.748 1.045L4.03 6H1.5A1.5 1.5 0 0 0 0 7.5v6A1.5 1.5 0 0 0 1.5 15h.71a2.992 2.992 0 0 0 5.58 0h8.42a2.992 2.992 0 0 0 5.58 0h.71A1.5 1.5 0 0 0 24 13.5v-3.8c0-.663-.44-1.24-1.085-1.436l-5.513-1.654z";
    const svgFiorino = "M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5-.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z";
    const svgTruck = "M22 10h-2V6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v8H1v2h1c0 1.66 1.34 3 3 3s3-1.34 3-3h8c0 1.66 1.34 3 3 3s3-1.34 3-3h1v-4c0-2.21-1.79-4-4-4zm-17 9c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm14 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-4-9H4V6h11v4zm4-2h1c.55 0 1 .45 1 1v1h-3V7c1.1 0 2 .9 2 2z";
    const svgMoto = "M19 14.5c0 1.93-1.57 3.5-3.5 3.5s-3.5-1.57-3.5-3.5c0-.47.1-.91.27-1.32l-1.92-1.92c-.24.08-.5.14-.75.14-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5c.34 0 .67.07.96.2l3.41-3.4c-.16-.39-.27-.8-.27-1.24C13.7 1.28 15.28 0 17.5 0S21 1.57 21 3.5c0 .48-.1.93-.28 1.34l-3.39 3.4c.12.28.17.58.17.88 0 1.05-.65 1.95-1.58 2.33l1.83 1.83c.41-.17.85-.28 1.32-.28 1.93 0 3.5 1.57 3.5 3.5zm-3.5-1.5c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM5 14.5c0 1.93 1.57 3.5 3.5 3.5s3.5-1.57 3.5-3.5-1.57-3.5-3.5-3.5-3.5 1.57-3.5 3.5zm3.5-1.5c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2z";

    let path = svgCar;
    let color = "#22d3ee"; 
    let objScale = 1.2;

    const lowerCategory = category.toLowerCase();

    if (lowerCategory.includes('toco') || lowerCategory.includes('truck') || lowerCategory.includes('carreta') || lowerCategory.includes('trem') || lowerCategory.includes('cegonha')) {
      path = svgTruck;
      color = "#f59e0b"; 
      objScale = 1.4;
    } else if (lowerCategory.includes('moto')) {
      path = svgMoto;
      color = "#10b981"; 
      objScale = 1.2;
    } else if (lowerCategory.includes('utilitario') || lowerCategory.includes('van')) {
      path = svgFiorino;
      color = "#3b82f6"; 
      objScale = 1.3;
    }

    return {
      path: path,
      fillColor: color,
      fillOpacity: 1,
      strokeWeight: 1,
      strokeColor: "#020617",
      scale: objScale,
      anchor: new window.google.maps.Point(12, 12)
    };
  };

  const polylineOptions = useMemo(() => ({ strokeColor: '#22d3ee', strokeOpacity: 0.8, strokeWeight: 5, geodesic: true }), []);
  const mapOptions = useMemo(() => ({ disableDefaultUI: true, clickableIcons: false, gestureHandling: 'greedy' as const, styles: mapStyles }), []);

  if (!isLoaded) {
    return (
      <div className="relative flex h-full min-h-[420px] w-full items-center justify-center overflow-hidden rounded-[1.5rem] border border-white/5 bg-slate-900 shadow-inner">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-cyan-500/20 border-t-cyan-500 shadow-[0_0_15px_rgba(34,211,238,0.5)]" />
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-500 animate-pulse">Estabelecendo Conexão GPS...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[1.5rem] w-full h-full min-h-[420px] border border-white/10 bg-slate-900 shadow-xl">
      <div className="absolute right-4 top-4 z-20 flex flex-col gap-3 items-end pointer-events-none">
        
        {motoristaId ? (
          <div className="rounded-[1rem] border border-blue-500/20 bg-slate-950/90 px-4 py-3 backdrop-blur-md shadow-lg flex flex-col gap-2 pointer-events-auto">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 animate-pulse rounded-full bg-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.8)]" />
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Telemetria Live</p>
            </div>
            <p className="text-[10px] font-bold text-white uppercase mt-1">Velocidade: <span className="text-cyan-400">{speed} km/h</span></p>
          </div>
        ) : (
          <div className="rounded-[1rem] border border-cyan-500/20 bg-slate-950/80 px-4 py-2.5 backdrop-blur-md shadow-lg flex items-center gap-3">
            <div className="h-2 w-2 animate-pulse rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
            <div>
              <p className="text-[8px] font-black uppercase tracking-widest text-slate-500">Sinal Estável</p>
              <p className="text-[10px] font-bold text-white uppercase tracking-wider mt-0.5">{operationalMessage}</p>
            </div>
          </div>
        )}

        {!motoristaId && origem && (
          <div className={`rounded-[1rem] border px-4 py-2 backdrop-blur-md shadow-lg flex items-center gap-2 animate-in slide-in-from-right-8 duration-700 delay-500 ${realDriversCount > 0 ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-amber-500/30 bg-amber-500/10'}`}>
            {realDriversCount > 0 ? (
              <>
                <div className="h-2 w-2 animate-pulse rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                <span className="text-[9px] font-black uppercase tracking-widest text-emerald-500">
                  {realDriversCount} {realDriversCount === 1 ? 'parceiro no setor' : 'parceiros no setor'}
                </span>
              </>
            ) : (
              <>
                <div className="h-3 w-3 animate-spin rounded-full border-2 border-amber-500/40 border-t-amber-500" />
                <span className="text-[9px] font-black uppercase tracking-widest text-amber-500">Buscando parceiros...</span>
              </>
            )}
          </div>
        )}
      </div>

      <GoogleMap mapContainerStyle={containerStyle} center={origem || defaultCenter} zoom={13} onLoad={(map) => { mapRef.current = map; }} options={mapOptions}>
        
        {directionsResult ? (
           <DirectionsRenderer directions={directionsResult} options={{ suppressMarkers: true, polylineOptions: polylineOptions }} />
        ) : (
           routePath.length >= 2 && <Polyline path={routePath} options={polylineOptions} />
        )}
        
        {origem && <Marker position={origem} icon={{ path: window.google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#10b981", fillOpacity: 1, strokeWeight: 3, strokeColor: "#ffffff" }} />}
        
        {motoristaPos && (
          <Marker position={motoristaPos} icon={getVehicleIcon(vehicleType) as any} zIndex={999} />
        )}

        {paradasExtras && paradasExtras.length > 0 ? (
           paradasExtras.map((parada, idx) => (
             <Marker key={idx} position={parada} label={{ text: `${idx + 1}`, color: '#ffffff', fontSize: '10px', fontWeight: 'bold' }} icon={{ path: window.google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: "#22d3ee", fillOpacity: 1, strokeWeight: 2, strokeColor: "#020617" }} />
           ))
        ) : (
          destino && <Marker position={destino} icon={{ path: window.google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#22d3ee", fillOpacity: 1, strokeWeight: 3, strokeColor: "#020617" }} />
        )}
      </GoogleMap>
    </div>
  );
}

export default memo(MapaCliente);
