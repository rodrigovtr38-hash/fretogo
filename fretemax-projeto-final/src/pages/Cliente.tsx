import { useState, useEffect, useRef, useMemo } from 'react';
import { db, auth } from '../firebase';
import { collection, addDoc, serverTimestamp, onSnapshot, doc, Timestamp, updateDoc, getDoc } from 'firebase/firestore'; 
import { getDatabase, ref, onValue, query, orderByChild, equalTo } from 'firebase/database';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { ArrowLeft, Zap, Truck, Loader2, CheckCircle, MapPin, AlertTriangle, ShieldCheck, Building2, Package, CalendarDays, Plus, Trash2, Flame, DollarSign, Activity, Eye, BrainCircuit, BarChart3, TrendingUp, AlertOctagon, Download, FileText, Lock, Scale, Clock3, Clock, Chrome, User } from 'lucide-react'; 
import MapaCliente from '../components/MapaCliente';
import ChatFrete from '../components/ChatFrete';
import ClientStatusCard from '../components/client/ClientStatusCard';
import ClientCancelModal from '../components/client/ClientCancelModal';
import { paymentService } from '../services/paymentService'; 
import { useClientFreight } from '../hooks/useClientFreight';
import { clientFreightService } from '../services/clientFreightService';

import { mapsLoader } from '../services/mapsLoader';
import EnderecoAutocompleteNovo from '../components/client/EnderecoAutocompleteNovo';
import { usarMapsNovo } from '../lib/mapsNavegador';
import { locationService } from '../services/locationService'; 
import { NotificationService } from '../services/notificationService'; 
// Etapa 1.5: frete publicado em nome da empresa (cadastro único).
import EmpresaDaPublicacao from '../components/client/EmpresaDaPublicacao';
import { lerEmpresaDoLink, useEmpresaDaPublicacao } from '../hooks/useEmpresaDaPublicacao';
import { listarEmpresasParaPublicar } from '../services/publicacaoFreteService';

interface AddressData { cep: string; bairro: string; rua: string; num: string; cidade?: string; uf?: string; lat?: number; lng?: number; formatted_address?: string; }
interface Coords { lat: number; lng: number; }
interface OrderData { 
  status: string; 
  motoristaNome?: string; 
  motoristaZap?: string; 
  rotaInteligente?: boolean; 
  motoristaId?: string; 
  veiculo?: string; 
  motoristaPlaca?: string;
  distancia?: number; 
  valorTotal?: number; 
  origemLat?: number; 
  origemLng?: number; 
  destinoLat?: number; 
  destinoLng?: number; 
  paradas?: any[]; 
  pinColeta?: string; 
  pinEntregas?: string[] | string; 
  fotosPod?: Record<string, string>;
  multiplasEntregas?: boolean; 
  paradaAtualIndex?: number; 
  pagamentoStatus?: string; 
  createdAt?: any; 
  valorFreteBruto?: number; 
  valorLiquidoMotorista?: number; 
  visualizacoes?: number; 
  motoristasNotificados?: number; 
  interessados?: number; 
  motoristaLat?: number; 
  motoristaLng?: number; 
  tipoMaterial?: string; 
  qtdVolumes?: string; 
  peso?: string; 
  pesoKg?: string; 
  reservadoEm?: number; 
  transactionId?: string; 
  pagamentoId?: string;
  valorPedagio?: number; 
  distanciaRealKm?: number; 
  tipoFrete?: string;
  dataAgendada?: any;
  todasEntregas?: any[];
}

type VehicleType = 'moto' | 'carro' | 'utilitarios' | 'toco' | 'truck' | 'carreta' | 'bitrem';

const VEHICLE_CONFIG: Record<VehicleType, { nome: string; fator: number }> = {
  moto: { nome: 'Moto', fator: 0.6 }, 
  carro: { nome: 'Carro', fator: 1.0 },
  utilitarios: { nome: 'Utilitários', fator: 1.6 }, 
  toco: { nome: 'Caminhão Toco', fator: 2.9 },
  truck: { nome: 'Caminhão Truck', fator: 3.8 }, 
  carreta: { nome: 'Carreta', fator: 5.5 },
  bitrem: { nome: 'Bitrem / Cegonha', fator: 7.2 },
};
const LIMITES_PESO: Record<VehicleType, number> = { moto: 30, carro: 250, utilitarios: 800, toco: 4000, truck: 12000, carreta: 30000, bitrem: 45000 };

const callWithRetryAndTimeout = async <T,>(callableName: string, payload: unknown, maxRetries = 2, timeoutMs = 8000): Promise<T> => {
  const functions = getFunctions();
  const fn = httpsCallable(functions, callableName);
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT_API')), timeoutMs));
      const result = (await Promise.race([fn(payload), timeoutPromise])) as { data: T };
      if (!result || typeof result.data === 'undefined') throw new Error('INVALID_API_RESPONSE');
      return result.data;
    } catch (error) { if (attempt === maxRetries) throw error; }
  }
  throw new Error('MAX_RETRIES_EXCEEDED');
};

// Produção: autocompletar legado (places.Autocomplete). Com VITE_MAPS_NOVO=true (projeto
// novo, como a homologação): Places (New), com o lugar entregue no mesmo formato.
const EnderecoAutocomplete = (props: any) => (usarMapsNovo() ? <EnderecoAutocompleteNovo {...props} /> : <EnderecoAutocompleteLegado {...props} />);

const EnderecoAutocompleteLegado = ({ mapsReady, value, placeholder, className, onPlaceSelected, onChangeText, onBlur }: any) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<any>(null);

  useEffect(() => {
    if (!mapsReady || !inputRef.current || autocompleteRef.current) return;
    autocompleteRef.current = new (window as any).google.maps.places.Autocomplete(inputRef.current, {
      componentRestrictions: { country: 'br' }
    });
    autocompleteRef.current.addListener('place_changed', () => {
      const place = autocompleteRef.current.getPlace();
      if (place && place.geometry) {
        onPlaceSelected(place);
      }
    });
  }, [mapsReady, onPlaceSelected]);

  return (
    <input
      ref={inputRef}
      type="text"
      className={className}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChangeText(e.target.value)}
      onBlur={onBlur}
    />
  );
};

export default function Cliente() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const [step, setStep] = useState<'form' | 'preview' | 'oferta' | 'busca'>('form');
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [localCancelling, setLocalCancelling] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'error' | 'success' | 'warning'; } | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isAutoFilled, setIsAutoFilled] = useState(false);

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);

  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [documento, setDocumento] = useState('');
  const [coleta, setColeta] = useState<AddressData>({ cep: '', bairro: '', rua: '', num: '' });
  const [entregas, setEntregas] = useState<AddressData[]>([{ cep: '', bairro: '', rua: '', num: '' }]);
  const [peso, setPeso] = useState('');
  const [vehicle, setVehicle] = useState<VehicleType>('moto'); 
  const [tipoFrete, setTipoFrete] = useState<'imediato' | 'agendado'>('imediato');
  const [dataAgendada, setDataAgendada] = useState('');
  const [valorOferta, setValorOferta] = useState('');

  const [tipoMaterial, setTipoMaterial] = useState('Caixas Secas');
  const [qtdVolumes, setQtdVolumes] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const [orderData, setOrderData] = useState<OrderData | null>(null);
  const [distanciaReal, setDistanciaReal] = useState(0);
  
  const [cotacaoToken, setCotacaoToken] = useState<string | null>(null);
  const [cotacaoPayload, setCotacaoPayload] = useState<any>(null);

  const [simViews, setSimViews] = useState(0);
  const [liveEta, setLiveEta] = useState<number | null>(null);
  
  const [origemGPS, setOrigemGPS] = useState<Coords | null>(null);
  const [destinoGPS, setDestinoGPS] = useState<Coords | null>(null);
  const [paradasGPS, setParadasGPS] = useState<Coords[]>([]);
  const [mapsReady, setMapsReady] = useState(false); 
  
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
  const [realDriversCount, setRealDriversCount] = useState(0); 

  const coordsCache = useRef<Record<string, Coords>>({});
  const rotaCache = useRef<Record<string, { distanciaKm: number, payload: any, token: string, waypointOrder?: number[] }>>({});
  const isProcessingPayment = useRef(false);

  const { createFreight, cancelFreight } = useClientFreight();

  // Etapa 1.5: empresa responsável pelo frete. O link /cliente?org=<id> vem do
  // painel da empresa e do /inicio. O servidor confere vínculo, papel e módulo.
  const [empresaDoLink] = useState(() => lerEmpresaDoLink(window.location.search));
  const publicacao = useEmpresaDaPublicacao(user?.uid ?? null, listarEmpresasParaPublicar, empresaDoLink);
  const empresaEscolhida = publicacao.escolhida;

  useEffect(() => {
    if (!empresaEscolhida) return;
    setNome(empresaEscolhida.nome);
    setDocumento(empresaEscolhida.documento);
    if (empresaEscolhida.telefone) setWhatsapp(empresaEscolhida.telefone);
  }, [empresaEscolhida]);

  const loadingMessages = [
    "Calculando melhor rota...",
    "Aplicando inteligência de mercado...",
    "Conectando Central FretoGo..."
  ];

  const showToast = (msg: string, type: 'error' | 'success' | 'warning' = 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      
      if (currentUser?.uid) {
        NotificationService.solicitarPermissao(currentUser.uid, 'cliente').catch(console.error);
      }
    });
    return () => unsubscribe();
  }, []);

  const vehicleTypeToListen = useMemo(() => orderData?.veiculo || vehicle, [orderData?.veiculo, vehicle]);

  useEffect(() => {
    try {
      const rtdb = getDatabase();
      const driversRef = ref(rtdb, 'drivers');
      const q = query(driversRef, orderByChild('online'), equalTo(true));

      const unsubscribe = onValue(q, (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val();
          let count = 0;
          const now = Date.now();
          
          Object.values(data).forEach((driver: any) => {
            const isAvailable = driver.disponivel === true;
            const matchesVehicle = driver.veiculo === vehicleTypeToListen;
            const hasRecentHeartbeat = driver.lastUpdate ? (now - driver.lastUpdate < 15 * 60 * 1000) : true; 

            if (isAvailable && matchesVehicle && hasRecentHeartbeat) {
              count++;
            }
          });
          setRealDriversCount(count);
        } else {
          setRealDriversCount(0);
        }
      }, (error) => {
        console.error("[CTO-LOG] Falha ao ler disponibilidade RTDB:", error);
      });

      return () => unsubscribe();
    } catch (error) {
       console.error("[CTO-LOG] Firebase RTDB não inicializado corretamente.", error);
    }
  }, [vehicleTypeToListen]);

  const handleGoogleLogin = async () => {
    if (isAuthenticating) return;
    setIsAuthenticating(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error("ERRO LOGIN EMBARCADOR:", error);
      if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') {
        showToast('Você fechou a janela de acesso. Se quiser continuar, tente novamente.', 'warning');
      } else if (error.code === 'auth/popup-blocked') {
        showToast('Seu navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.', 'error');
      } else {
        showToast('Não foi possível concluir o acesso agora. Tente novamente.', 'error');
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') setIsInstallable(false);
    setDeferredPrompt(null);
  };

  useEffect(() => {
    mapsLoader.load().then(() => setMapsReady(true)).catch(console.error);
  }, []);

  useEffect(() => {
    if (loadingPayment || loadingRoute) {
      const interval = setInterval(() => {
        setLoadingStep((prev) => (prev < 2 ? prev + 1 : 2));
      }, 1200);
      return () => clearInterval(interval);
    } else {
      setLoadingStep(0);
    }
  }, [loadingPayment, loadingRoute]);

  const validDistancia = useMemo(() => Number.isNaN(distanciaReal) || distanciaReal <= 0 ? 0.1 : distanciaReal, [distanciaReal]);

  const calculoFinanceiro = useMemo(() => {
    const isHeavy = ['toco', 'truck', 'carreta', 'bitrem'].includes(vehicle);
    const isMOPP = tipoMaterial.toLowerCase().includes('mopp') || 
                   tipoMaterial.toLowerCase().includes('químic') || 
                   tipoMaterial.toLowerCase().includes('perigo');

    let valorMotoristaBase = 0;
    let valorBaseCategoria = 0;
    let valorKmAdicionalBase = 0;

    const distanciaFinanceira = validDistancia <= 15 ? 15 : validDistancia;

    switch (vehicle) {
      case 'moto': valorBaseCategoria = 30; valorKmAdicionalBase = 2; valorMotoristaBase = distanciaFinanceira <= 15 ? 30 : 30 + (distanciaFinanceira - 15) * 2; break;
      case 'carro': valorBaseCategoria = 100; valorKmAdicionalBase = 4; valorMotoristaBase = distanciaFinanceira <= 15 ? 100 : 100 + (distanciaFinanceira - 15) * 4; break;
      case 'utilitarios': valorBaseCategoria = 180; valorKmAdicionalBase = 6; valorMotoristaBase = distanciaFinanceira <= 15 ? 180 : 180 + (distanciaFinanceira - 15) * 6; break;
      case 'toco': valorBaseCategoria = 350; valorKmAdicionalBase = 7; valorMotoristaBase = distanciaFinanceira <= 15 ? 350 : 350 + (distanciaFinanceira - 15) * 7; break;
      case 'truck': valorBaseCategoria = 550; valorKmAdicionalBase = 8.5; valorMotoristaBase = distanciaFinanceira <= 15 ? 550 : 550 + (distanciaFinanceira - 15) * 8.5; break;
      case 'carreta': valorBaseCategoria = 1200; valorKmAdicionalBase = 10.5; valorMotoristaBase = distanciaFinanceira <= 15 ? 1200 : 1200 + (distanciaFinanceira - 15) * 10.5; break;
      case 'bitrem': valorBaseCategoria = 1800; valorKmAdicionalBase = 12.5; valorMotoristaBase = distanciaFinanceira <= 15 ? 1800 : 1800 + (distanciaFinanceira - 15) * 12.5; break;
      default: valorBaseCategoria = 100; valorKmAdicionalBase = 4; valorMotoristaBase = 100;
    }

    const adicionalKm = valorMotoristaBase - valorBaseCategoria;

    const custoParadasExtras = Math.max(0, entregas.length - 1) * (isHeavy ? 150.0 : 8.0);
    let valorLiquidoMotorista = valorMotoristaBase + custoParadasExtras;

    let valorAdicionalMopp = 0;
    if (isMOPP) {
      const liquidoAntesMopp = valorLiquidoMotorista;
      valorLiquidoMotorista *= 1.20;
      valorAdicionalMopp = valorLiquidoMotorista - liquidoAntesMopp;
    }

    const divisorMargem = isHeavy ? 0.85 : 0.80;
    const percentualComissao = isHeavy ? 0.15 : 0.20;

    const precoFinalClienteCalculado = valorLiquidoMotorista / divisorMargem;
    const valorPlataformaCalculado = precoFinalClienteCalculado - valorLiquidoMotorista;
    
    const precisaPedagio = validDistancia > 40 && ['utilitarios', 'toco', 'truck', 'carreta', 'bitrem'].includes(vehicle);
    const valorPedagioCalculado = precisaPedagio ? validDistancia * (isHeavy ? 0.85 : 0.35) : 0;

    return {
      precoFinalCliente: Number(precoFinalClienteCalculado.toFixed(2)),
      tollCost: Number(valorPedagioCalculado.toFixed(2)),
      // BREAKDOWN FINANCEIRO E TELEMETRIA
      distanciaKm: Number(validDistancia.toFixed(2)),
      quantidadeEntregas: entregas.length,
      valorBase: Number(valorBaseCategoria.toFixed(2)),
      valorKmAdicional: Number(valorKmAdicionalBase.toFixed(2)),
      adicionalKm: Number(adicionalKm.toFixed(2)),
      adicionalParadas: Number(custoParadasExtras.toFixed(2)),
      adicionalMopp: Number(valorAdicionalMopp.toFixed(2)),
      percentualComissao: percentualComissao,
      valorLiquidoMotorista: Number(valorLiquidoMotorista.toFixed(2)),
      valorPlataforma: Number(valorPlataformaCalculado.toFixed(2))
    };
  }, [validDistancia, vehicle, entregas.length, tipoMaterial]);

  const valorSugeridoCalculado = calculoFinanceiro.precoFinalCliente + calculoFinanceiro.tollCost;
  const valorOfertaNum = Number(valorOferta.replace(/\./g, '').replace(',', '.')) || 0;
  
  const limitePisoOperacional = Number((valorSugeridoCalculado * 0.85).toFixed(2));
  const isOfertaAbaixoDoPiso = valorOfertaNum > 0 && valorOfertaNum < (limitePisoOperacional - 0.01);

  const formatCurrency = (val: string) => {
    let numeric = val.replace(/\D/g, '');
    if (!numeric) return '';
    numeric = (Number(numeric) / 100).toFixed(2).replace('.', ',');
    return numeric;
  };

  // CTO FIX: Controle de animação IA e Melhoria de Pré-preenchimento
  useEffect(() => {
    if (step === 'oferta') {
      setIsAiAnalyzing(true);
      const timeout = setTimeout(() => setIsAiAnalyzing(false), 1500);

      if (!valorOferta || valorOferta === '0,00' || valorOferta === '') {
         const sugerido = calculoFinanceiro.precoFinalCliente + calculoFinanceiro.tollCost;
         if (sugerido > 0) {
            setValorOferta(formatCurrency(sugerido.toFixed(2)));
         }
      }

      return () => clearTimeout(timeout);
    }
  }, [step]); 

  const iaChanceAceite = useMemo(() => {
    if (valorOfertaNum === 0) return null;
    if (isOfertaAbaixoDoPiso) return { status: 'Bloqueada: Abaixo do Mínimo', color: 'text-red-500', icon: <AlertOctagon size={16} /> };
    
    const diff = valorOfertaNum / valorSugeridoCalculado;
    if (diff >= 1.05) return { status: 'Muito Alta', color: 'text-emerald-500', icon: <Flame size={16} className="text-orange-500 animate-pulse" /> };
    if (diff >= 0.95) return { status: 'Alta', color: 'text-blue-500', icon: <CheckCircle size={16} /> };
    
    return { status: 'Abaixo do Mercado (Permitido)', color: 'text-amber-500', icon: <AlertTriangle size={16} /> };
  }, [valorOfertaNum, valorSugeridoCalculado, isOfertaAbaixoDoPiso]);

  const isOfertaValida = valorOfertaNum > 0 && !isOfertaAbaixoDoPiso;
  const isOfertaBoa = valorOfertaNum >= (valorSugeridoCalculado * 0.95);

  const pesoValido = useMemo(() => {
    const pesoNum = parseInt(peso.replace(/\D/g, ''), 10);
    return Number.isNaN(pesoNum) || pesoNum <= LIMITES_PESO[vehicle];
  }, [peso, vehicle]);

  const isFormValid = useMemo(() => {
    return (
      nome.trim() !== '' &&
      whatsapp.replace(/\D/g, '').length >= 10 &&
      documento.replace(/\D/g, '').length >= 11 &&
      coleta.lat !== undefined && 
      coleta.lng !== undefined && 
      coleta.num.trim() !== '' &&
      entregas.every(e => e.lat !== undefined && e.lng !== undefined && e.num.trim() !== '') &&
      peso.trim() !== '' &&
      pesoValido &&
      tipoMaterial.trim() !== '' && 
      observacoes.trim() !== '' &&
      (tipoFrete === 'imediato' || (tipoFrete === 'agendado' && dataAgendada.trim() !== ''))
    );
  }, [nome, whatsapp, documento, coleta, entregas, peso, pesoValido, tipoMaterial, observacoes, tipoFrete, dataAgendada]);

  useEffect(() => {
    if (step === 'busca' && orderData) {
      setSimViews(orderData.visualizacoes || 0);  
    }
  }, [step, orderData]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderFromUrl = params.get('order');

    if (orderFromUrl) {
      localStorage.removeItem('fretogo_pending_payment');
      localStorage.setItem('fretogo_current_order', orderFromUrl);
      setCurrentOrderId(orderFromUrl);
      setStep('busca');
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    const savedOrder = localStorage.getItem('fretogo_current_order');
    const savedForm = localStorage.getItem('fretogo_form_backup');
    
    if (savedForm) {
      try {
        const data = JSON.parse(savedForm);
        if (data.nome || data.documento) setIsAutoFilled(true);

        const initAddr = (addr: any) => ({
           ...addr,
           formatted_address: addr.formatted_address || (addr.rua ? `${addr.rua}, ${addr.num} - ${addr.bairro}` : '')
        });

        setNome(data.nome || ''); 
        setColeta(data.coleta ? initAddr(data.coleta) : coleta); 
        setEntregas(data.entregas ? data.entregas.map(initAddr) : (data.entrega ? [initAddr(data.entrega)] : [{ cep: '', bairro: '', rua: '', num: '' }]));
        setPeso(data.peso || ''); 
        
        setTipoMaterial(data.tipoMaterial || 'Caixas Secas'); 
        setQtdVolumes(data.qtdVolumes || ''); 
        setObservacoes(data.observacoes || ''); 
        
        setVehicle(data.vehicle || 'moto'); setTipoFrete(data.tipoFrete || 'imediato');
        setDataAgendada(data.dataAgendada || ''); setWhatsapp(data.whatsapp || ''); setDocumento(data.documento || '');
        setValorOferta(data.valorOferta || '');
      } catch { localStorage.removeItem('fretogo_form_backup'); }
    }
    if (savedOrder && savedOrder !== 'null') { setCurrentOrderId(savedOrder); setStep('busca'); }
  }, []);

  useEffect(() => {
    localStorage.setItem('fretogo_form_backup', JSON.stringify({ 
      nome, coleta, entregas, peso, tipoMaterial, qtdVolumes, observacoes, vehicle, tipoFrete, dataAgendada, whatsapp, documento, valorOferta 
    }));
  }, [nome, coleta, entregas, peso, tipoMaterial, qtdVolumes, observacoes, vehicle, tipoFrete, dataAgendada, whatsapp, documento, valorOferta]);

  // CTO FIX: Blindagem do onSnapshot para evitar recriação de referências e loops no Mapa
  useEffect(() => {
    if (!currentOrderId) return;
    const unsubscribe = onSnapshot(doc(db, 'fretes', currentOrderId), (snap) => {
      if (!snap.exists()) {
        localStorage.removeItem('fretogo_current_order'); 
        setCurrentOrderId(null); 
        setStep('form');
        return;
      }
      
      const data = snap.data() as OrderData;
      setOrderData(data);

      if (['disponivel', 'buscando_motorista', 'aceito', 'indo_coleta', 'chegou_coleta'].includes(data.status)) {
         setStep(prev => prev !== 'busca' ? 'busca' : prev);
      }

      if (data.origemLat && data.origemLng) {
        setOrigemGPS(prev => (prev?.lat === data.origemLat && prev?.lng === data.origemLng) ? prev : { lat: data.origemLat, lng: data.origemLng });
      }
      if (data.destinoLat && data.destinoLng) {
        setDestinoGPS(prev => (prev?.lat === data.destinoLat && prev?.lng === data.destinoLng) ? prev : { lat: data.destinoLat, lng: data.destinoLng });
      }
      if (data.paradas && data.paradas.length > 1) {
         setParadasGPS(prev => {
            const newParadas = data.paradas!.slice(0, -1).map((p: any) => ({ lat: p.lat, lng: p.lng }));
            return JSON.stringify(prev) === JSON.stringify(newParadas) ? prev : newParadas;
         });
      }

      if (data.status === 'finalizado') {
        showToast('Entrega Finalizada! Agradecemos pela parceria.', 'success');
      }

      if (['cancelado', 'erro_pagamento'].includes(data.status)) {
        showToast(data.status === 'cancelado' ? 'Postagem cancelada e estornada.' : 'Erro de pagamento.', 'warning');
        localStorage.removeItem('fretogo_current_order'); 
        setCurrentOrderId(null); 
        setStep('form');
      }
    });
    return () => unsubscribe();
  }, [currentOrderId]);

  const enriquecerEnderecoPorCep = async (cep: string, apply: (patch: Partial<AddressData>) => void) => {
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    try {
      const via = await locationService.buscarEnderecoPorCEP(digits);
      if (!via || (via as any).erro) return;
      apply({
        cep: via.cep || digits,
        rua: via.logradouro || undefined,
        bairro: via.bairro || undefined,
        cidade: via.localidade || undefined,
        uf: via.uf || undefined,
      });
    } catch (_) {
    }
  };

  const handlePlaceSelected = (place: any, isColeta: boolean, index?: number) => {
    const lat = place.geometry.location.lat();
    const lng = place.geometry.location.lng();
    const extract = (type: string) => place.address_components?.find((c: any) => c.types.includes(type))?.long_name || '';
    const extractShort = (type: string) => place.address_components?.find((c: any) => c.types.includes(type))?.short_name || '';

    const rua = extract('route');
    const num = extract('street_number');
    const bairro = extract('sublocality') || extract('sublocality_level_1') || extract('neighborhood');
    const cidade = extract('administrative_area_level_2') || extract('locality');
    const uf = extractShort('administrative_area_level_1');
    const cep = extract('postal_code');
    const formatted_address = place.formatted_address;

    const newData = { lat, lng, rua, num, bairro, cidade, uf, cep, formatted_address };

    if (isColeta) {
      setColeta(prev => ({ ...prev, ...newData }));
    } else if (index !== undefined) {
      setEntregas(prev => {
         const next = [...prev];
         next[index] = { ...next[index], ...newData };
         return next;
      });
    }
  };

  const handleAddressBlurFallback = (text: string, isColeta: boolean, index?: number) => {
    if (!mapsReady || !text || text.trim() === '') return;
    
    if (isColeta) {
      if (coleta.lat !== undefined && coleta.formatted_address === text) return;
    } else if (index !== undefined) {
      if (entregas[index].lat !== undefined && entregas[index].formatted_address === text) return;
    }

    try {
      const geocoder = new (window as any).google.maps.Geocoder();
      geocoder.geocode({ address: text + ', Brasil' }, (results: any, status: any) => {
        if (status === 'OK' && results && results[0]) {
          handlePlaceSelected(results[0], isColeta, index);
        }
      });
    } catch (err) {
      console.error("Erro no Geocoder fallback:", err);
    }
  };

  const calcularDistanciaReal = async () => {
    if (loadingRoute || loadingPayment || !isFormValid) return;
    if (!pesoValido) { showToast("O peso excede o limite da categoria.", 'error'); return; }

    if (!coleta.lat || !coleta.lng) {
       showToast("Selecione um endereço de coleta válido pela busca do Google.", 'error'); 
       return; 
    }
    for (let i = 0; i < entregas.length; i++) {
       if (!entregas[i].lat || !entregas[i].lng) {
          showToast(`Selecione o endereço do destino ${i + 1} válido pela busca.`, 'error');
          return;
       }
    }

    setLoadingRoute(true);
    setLoadingStep(0);
    
    try {
      const origCoords = { lat: coleta.lat, lng: coleta.lng };
      setOrigemGPS(origCoords);
      const pGPS: Coords[] = entregas.map(stop => ({ lat: stop.lat!, lng: stop.lng! }));
      
      const cacheKey = JSON.stringify({ 
          origem: { lat: origCoords.lat, lng: origCoords.lng }, 
          entregas: pGPS.map(p => ({ lat: p.lat, lng: p.lng })) 
      });

      if (rotaCache.current[cacheKey]) {
        const cached = rotaCache.current[cacheKey];

        let finalEntregas = [...entregas];
        if (cached.waypointOrder && cached.waypointOrder.length > 0) {
            const wps = finalEntregas.slice(0, -1);
            const dest = finalEntregas[finalEntregas.length - 1];
            finalEntregas = cached.waypointOrder.map(idx => wps[idx]);
            finalEntregas.push(dest);
            setEntregas(finalEntregas);
        }

        const newPGPS = finalEntregas.map(stop => ({ lat: stop.lat!, lng: stop.lng! }));

        setDistanciaReal(cached.distanciaKm);
        setCotacaoPayload(cached.payload);
        setCotacaoToken(cached.token);
        setParadasGPS(newPGPS);
        setDestinoGPS(newPGPS[newPGPS.length - 1]);
        setStep('preview');
        setLoadingRoute(false);
        return;
      }

      const result = await callWithRetryAndTimeout<any>('calcularRotaB2B', { 
        origem: origCoords, 
        entregas: pGPS 
      }, 2, 10000);

      let finalEntregas = [...entregas];
      if (result.waypointOrder && result.waypointOrder.length > 0) {
          const wps = finalEntregas.slice(0, -1);
          const dest = finalEntregas[finalEntregas.length - 1];
          finalEntregas = result.waypointOrder.map((idx: number) => wps[idx]);
          finalEntregas.push(dest);
          setEntregas(finalEntregas);
      }

      const newPGPS = finalEntregas.map(stop => ({ lat: stop.lat!, lng: stop.lng! }));
      const newCacheKey = JSON.stringify({ 
          origem: { lat: origCoords.lat, lng: origCoords.lng }, 
          entregas: newPGPS.map(p => ({ lat: p.lat, lng: p.lng }))
      });

      rotaCache.current[cacheKey] = {
        distanciaKm: result.distanciaKm,
        payload: result.cotacaoPayload,
        token: result.cotacaoToken,
        waypointOrder: result.waypointOrder
      };

      if (cacheKey !== newCacheKey) {
        rotaCache.current[newCacheKey] = {
          distanciaKm: result.distanciaKm,
          payload: result.cotacaoPayload,
          token: result.cotacaoToken,
          waypointOrder: []
        };
      }

      setDistanciaReal(result.distanciaKm);
      setCotacaoPayload(result.cotacaoPayload);
      setCotacaoToken(result.cotacaoToken);
      
      setParadasGPS(newPGPS);
      setDestinoGPS(newPGPS[newPGPS.length - 1]);
      
      setStep('preview');
    } catch (error: any) {
      console.error("[CÁLCULO ROTA ERROR]:", error);
      showToast(error.message || 'Erro de comunicação com os servidores do Google Maps. Tente novamente.', 'error');
    } finally { 
      setLoadingRoute(false); 
    }
  };

  const handleConfirmarEPagar = async () => {
    if (loadingRoute || loadingPayment || isProcessingPayment.current) return;
    
    if (valorOfertaNum <= 0) {
      showToast("Insira o valor da sua oferta oficial antes de confirmar.", "warning");
      return;
    }

    if (isOfertaAbaixoDoPiso) {
      showToast("A oferta está abaixo do limite permitido para esta operação. Ajuste o valor para continuar.", "warning");
      return;
    }

    if (!cotacaoPayload || !cotacaoToken) {
      showToast("A assinatura de cotação da rota está inválida. Por favor, volte e recalcule a rota.", "error");
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      showToast("Falha de Autenticação. Você precisa estar logado para publicar uma carga.", "error");
      return;
    }

    if (publicacao.estado === 'carregando') {
      showToast("Carregando os dados da sua empresa. Tente de novo em instantes.", "warning");
      return;
    }
    const organizacaoIdDaPublicacao = empresaEscolhida?.id ?? null;

    let isQAAccount = false;
    try {
      const tokenResult = await currentUser.getIdTokenResult();
      if (tokenResult.claims?.isQA || tokenResult.claims?.admin) {
        isQAAccount = true;
      } else {
        const userDoc = await getDoc(doc(db, 'clientes', currentUser.uid));
        if (userDoc.exists()) {
           const userData = userDoc.data();
           if (userData.isQA === true || userData.role === 'qa' || userData.role === 'admin') {
             isQAAccount = true;
           }
        }
      }
    } catch (e) {
      console.error("[QA Check] Erro ao verificar privilégios operacionais da conta:", e);
    }
    
    isProcessingPayment.current = true;
    setLoadingPayment(true);
    
    if (tipoFrete === 'agendado' && dataAgendada) {
      const agoraTimestamp = Date.now();
      const dataAlvoTimestamp = new Date(dataAgendada).getTime();
      const diferencaHorasJanela = (dataAlvoTimestamp - agoraTimestamp) / (1000 * 60 * 60);
      const isHeavy = ['toco', 'truck', 'carreta', 'bitrem'].includes(vehicle);

      if (isHeavy && diferencaHorasJanela < 12) {
        showToast("Janela inválida. Pesados exigem mín. 12 horas de antecedência.", "error");
        setLoadingPayment(false); isProcessingPayment.current = false; return;
      }
    }

    let createdFreteId = currentOrderId;
    let requiresNewDocument = !createdFreteId;

    try {
      if (createdFreteId) {
        const docRef = doc(db, 'fretes', createdFreteId);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          requiresNewDocument = true;
          createdFreteId = null;
        } else {
          const data = docSnap.data();
          const lockedStates = [
            'pago', 'disponivel', 'reservado', 'aceito', 'indo_coleta',
            'chegou_coleta', 'coletando', 'em_transporte', 'chegou_entrega',
            'entregando', 'finalizado', 'cancelado'
          ];

          if (lockedStates.includes(data.status) || data.pagamentoStatus === 'aprovado' || data.transactionId) {
            requiresNewDocument = true;
            createdFreteId = null; 
          } else if ((data.organizacaoId || null) !== organizacaoIdDaPublicacao) {
            // Etapa 1.5: a empresa de um frete não muda; outra escolha gera frete novo.
            requiresNewDocument = true;
            createdFreteId = null;
          }
        }
      }

      const c1 = { lat: coleta.lat!, lng: coleta.lng! };
      
      const coordsEntregas = entregas.map(e => ({ ...e, lat: e.lat!, lng: e.lng! }));
      const destinoFinal = coordsEntregas[coordsEntregas.length - 1];
      const documentoLimpo = documento.replace(/\D/g, ''); 
      
      const parsedDate = tipoFrete === 'agendado' && dataAgendada ? new Date(dataAgendada) : null;
      const dataAgendadaISO = parsedDate ? parsedDate.toISOString() : null;
      const valorPedagioOperacao = calculoFinanceiro.tollCost;
      
      const payload = {
        clienteId: currentUser.uid,
        categoria: vehicle,
        origem: { lat: c1.lat, lng: c1.lng, endereco: coleta.formatted_address || `${coleta.rua}, ${coleta.num} - ${coleta.bairro}` },
        destino: { lat: destinoFinal.lat, lng: destinoFinal.lng, endereco: destinoFinal.formatted_address || `${destinoFinal.rua}, ${destinoFinal.num} - ${destinoFinal.bairro}` },
        valorPedagio: valorPedagioOperacao,
        empresaId: currentUser.uid, 
        tipoConta: 'b2b',
        empresaNome: nome || 'Empresa Embarcadora',
        empresaDocumento: documentoLimpo,
        clienteNome: nome || 'Empresa Embarcadora', 
        clienteZap: whatsapp, 
        clienteDocumento: documentoLimpo,
        veiculo: vehicle, 
        peso: peso ? parseInt(peso.replace(/\D/g, ''), 10) || 0 : 0, 
        tipoMaterial: tipoMaterial,
        qtdVolumes: qtdVolumes,
        observacoes: observacoes,
        valorBrutoInput: valorOfertaNum,
        valorTotal: valorOfertaNum, 
        distanciaKm: calculoFinanceiro.distanciaKm,
        quantidadeEntregas: calculoFinanceiro.quantidadeEntregas,
        valorBase: calculoFinanceiro.valorBase,
        valorKmAdicional: calculoFinanceiro.valorKmAdicional,
        adicionalKm: calculoFinanceiro.adicionalKm,
        adicionalParadas: calculoFinanceiro.adicionalParadas,
        adicionalMopp: calculoFinanceiro.adicionalMopp,
        percentualComissao: calculoFinanceiro.percentualComissao,
        valorLiquidoMotorista: calculoFinanceiro.valorLiquidoMotorista,
        valorPlataforma: calculoFinanceiro.valorPlataforma,
        cidadeOrigem: coleta.bairro || coleta.cidade, 
        cidadeDestino: destinoFinal.bairro || destinoFinal.cidade,
        enderecoColetaTexto: coleta.formatted_address || `${coleta.rua}, ${coleta.num} - ${coleta.bairro}`, 
        enderecoEntregaTexto: destinoFinal.formatted_address || `${destinoFinal.rua}, ${destinoFinal.num} - ${destinoFinal.bairro}`,
        coleta, 
        entrega: destinoFinal, 
        paradas: coordsEntregas.length > 1 ? coordsEntregas.slice(0, -1) : [],
        todasEntregas: coordsEntregas,
        origemLat: c1.lat, 
        origemLng: c1.lng, 
        destinoLat: destinoFinal.lat, 
        destinoLng: destinoFinal.lng, 
        multiplasEntregas: entregas.length > 1,
        tipoFrete,
        dataAgendada: dataAgendadaISO,
        visualizacoes: 0,
        motoristasNotificados: 0,
        interessados: 0, 
        cotacaoPayload: cotacaoPayload,
        cotacaoToken: cotacaoToken,
        isQA: isQAAccount,
        isQAFreight: isQAAccount,
        // Etapa 1.5: só o id; nome, documento e telefone oficiais vêm do servidor.
        ...(organizacaoIdDaPublicacao ? { organizacaoId: organizacaoIdDaPublicacao } : {}),
      };

      if (requiresNewDocument) {
        let errorMessage = 'Falha estrutural ao registrar carga no servidor.';
        const freteId = await createFreight({ 
          freightData: payload,
          onError: (msg) => { errorMessage = msg; }
        });

        if (!freteId) throw new Error(errorMessage);
        
        createdFreteId = freteId;
        localStorage.setItem('fretogo_current_order', createdFreteId);
        setCurrentOrderId(createdFreteId);
      } else {
        const functions = getFunctions();
        const updateFreteB2B = httpsCallable(functions, 'atualizarFreteB2B');
        
        await updateFreteB2B({
          freteId: createdFreteId,
          freightData: payload
        });
      }

      const paymentPayload = {
        valor: valorOfertaNum, 
        descricao: `Postagem de Carga - ${vehicle ? VEHICLE_CONFIG[vehicle]?.nome : 'FretoGo'}`,
        clienteId: currentUser.uid,
        freteId: createdFreteId as string,
        returnUrl: `${window.location.origin}/cliente?order=${createdFreteId}`
      };

      const res = await paymentService.processarPagamento(paymentPayload);
      
      if (res.success && res.url) {
         window.open(res.url, '_blank'); 
         setStep('busca'); 
      } else {
         throw new Error(res.error || 'Falha ao gerar link de pagamento seguro.');
      }
    } catch (e: any) {
      showToast(`Falha na operação: ${e.message}`, 'error'); 
      if (createdFreteId) {
         setStep('busca'); 
      } else {
         localStorage.removeItem('fretogo_current_order'); 
         setCurrentOrderId(null);
      }
    } finally { 
      setLoadingPayment(false); 
      isProcessingPayment.current = false; 
    }
  };

  const handlePagarReserva = async () => {
    if (!currentOrderId || !orderData) return;
    try {
      setLoadingPayment(true);
      
      const payload = {
        valor: orderData.valorTotal || orderData.valorFreteBruto || 0,
        descricao: `Postagem de Carga - ${orderData.veiculo ? VEHICLE_CONFIG[orderData.veiculo as VehicleType]?.nome : 'FretoGo'}`,
        clienteId: auth.currentUser?.uid || 'cliente',
        freteId: currentOrderId,
        returnUrl: `${window.location.origin}/cliente?order=${currentOrderId}`
      };

      const res = await paymentService.processarPagamento(payload);
      
      if (res.success && res.url) {
         window.open(res.url, '_blank'); 
      } else {
         throw new Error(res.error || 'Falha ao gerar link de pagamento seguro.');
      }
    } catch (error: any) {
       showToast(error.message || "Erro ao processar pagamento.", "error");
    } finally {
       setLoadingPayment(false);
    }
  };

  const handleRepublicar = async () => {
    if (!currentOrderId) return;
    try {
      showToast('Limpando sistema e republicando...', 'warning');
      
      const response = await clientFreightService.republicarFrete(currentOrderId);
      
      if (!response.success) {
        throw new Error(response.error || 'Erro ao republicar frete no servidor.');
      }

      showToast('Carga republicada. Aberta para novos parceiros.', 'success');
    } catch (error: any) {
      console.error("Erro ao republicar frete:", error);
      showToast(error.message || 'Erro ao republicar.', 'error');
    }
  };

  const handleSmartPricing = async (valorAdicional: number) => {
    if (!currentOrderId || !orderData) return;
    try {
      showToast('Recalculando e injetando nova oferta...', 'warning');
      
      const baseValue = orderData.valorTotal ?? orderData.valorFreteBruto;
      
      if (baseValue === undefined || baseValue === null || isNaN(baseValue) || baseValue <= 0) {
        throw new Error('Erro de integridade financeira: Valor base ausente ou inválido.');
      }
      
      const novoBruto = baseValue + valorAdicional;
      
      const response = await clientFreightService.reprecificarFrete(currentOrderId, novoBruto);

      if (!response.success) {
        throw new Error(response.error || 'Erro ao reprecificar frete no servidor.');
      }
      
      showToast(`Sucesso! Oferta aumentada em R$ ${valorAdicional}.`, 'success');
    } catch (error: any) {
      console.error("Erro ao reprecificar frete:", error);
      showToast(error.message || 'Erro ao atualizar a oferta no banco.', 'error');
    }
  };

  const handleCancelarPedido = async () => {
    if (!currentOrderId || localCancelling) return;
    setLocalCancelling(true);
    
    try {
      if (orderData?.pagamentoStatus === 'aprovado' || orderData?.transactionId) {
         showToast('Iniciando estorno seguro junto ao banco...', 'warning');
         const transactionId = orderData.pagamentoId || orderData.transactionId || '';
         const refunded = await paymentService.processarReembolso(transactionId, currentOrderId);
         if (!refunded) throw new Error('Não foi possível concluir a devolução. Tente novamente ou fale com o suporte.');
         showToast('Estorno realizado! O PIX retornou para sua conta.', 'success');
         setShowCancelModal(false);
         resetFlow();
      } else {
         await cancelFreight(currentOrderId, () => {
            showToast('Operação cancelada com sucesso.', 'success');
            setShowCancelModal(false);
            resetFlow();
         }, (errorMsg) => {
            throw new Error(errorMsg);
         });
      }
    } catch (error: any) { 
      showToast(error.message, 'error'); 
      setShowCancelModal(false);
    } finally { 
      setLocalCancelling(false); 
    }
  };

  const resetFlow = () => {
    localStorage.removeItem('fretogo_current_order'); 
    setCurrentOrderId(null); 
    setOrderData(null); 
    setStep('form');
  };

  const handleAddEntrega = () => {
    if (entregas.length < 25) setEntregas([...entregas, { cep: '', bairro: '', rua: '', num: '' }]);
    else showToast('Limite máximo de 24 paradas intermediárias (25 entregas no total) atingido.', 'warning');
  };
  const handleRemoveEntrega = (index: number) => setEntregas(entregas.filter((_, i) => i !== index));
  
  const updateEntrega = (index: number, field: keyof AddressData, value: string) => {
    const newEntregas = [...entregas];
    newEntregas[index] = { ...newEntregas[index], [field]: value };
    setEntregas(newEntregas);
  };

  const formatTimeAgo = (timestamp: any) => {
    if (!timestamp) return 'Agora';
    const seconds = Math.floor((new Date().getTime() - timestamp.toDate().getTime()) / 1000);
    if (seconds < 60) return `${seconds}s atrás`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m atrás`;
    return `${Math.floor(seconds / 3600)}h atrás`;
  };

  const inputClass = "w-full rounded-2xl border-2 border-slate-200 bg-white p-5 text-base md:text-lg font-bold text-slate-900 transition-all placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none";
  const smallInputClass = "w-full rounded-2xl border-2 border-slate-200 bg-white p-4 text-sm font-bold text-slate-900 transition-all placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none";

  const motoristaGPS = useMemo(() => {
    if (orderData?.motoristaLat && orderData?.motoristaLng) {
      return { lat: Number(orderData.motoristaLat), lng: Number(orderData.motoristaLng) };
    }
    return undefined;
  }, [orderData?.motoristaLat, orderData?.motoristaLng]);

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative flex min-h-[100dvh] w-full flex-col bg-slate-50 font-sans">
        <header className="w-full border-b border-slate-200 bg-white px-6 py-4 flex justify-between items-center shadow-sm">
          <div className="flex items-center gap-3">
             <Building2 className="h-6 w-6 text-blue-600" />
             <span className="text-xl font-black italic tracking-tighter text-slate-900">PAINEL EMBARCADOR</span>
          </div>
        </header>

        <main className="flex-grow flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-[2.5rem] border border-slate-200 bg-white p-8 md:p-10 shadow-xl text-center">
             <div className="mb-6 mx-auto flex h-20 w-20 items-center justify-center rounded-[2rem] bg-blue-50 text-blue-600 border border-blue-100">
                <Building2 size={32} />
             </div>
             <h2 className="text-3xl font-black text-slate-900 mb-3 tracking-tight">Painel do Embarcador</h2>
             <p className="text-slate-500 text-sm leading-relaxed mb-8">
                Para publicar um frete, precisamos identificar sua conta. Assim sua operação fica vinculada a você e podemos manter seu histórico e acompanhamento.
             </p>
             
             <button
               onClick={handleGoogleLogin}
               disabled={isAuthenticating}
               className="group relative flex w-full h-[64px] items-center justify-center gap-3 overflow-hidden rounded-[1.5rem] bg-blue-600 text-sm font-black uppercase tracking-[0.2em] text-white transition-all hover:bg-blue-700 active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed shadow-[0_10px_20px_rgba(37,99,235,0.2)]"
             >
               {isAuthenticating ? (
                 <Loader2 className="animate-spin" size={20} />
               ) : (
                 <Chrome size={20} />
               )}
               {isAuthenticating ? 'Conectando...' : 'Continuar com Google'}
             </button>
             <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mt-6">
                Seu acesso identifica sua empresa com segurança.
             </p>
          </div>
        </main>
        
        {toast && (
          <div className="fixed bottom-8 left-1/2 z-[120] -translate-x-1/2 animate-in slide-in-from-bottom-5">
            <div className={`rounded-2xl border px-8 py-5 text-sm font-black uppercase tracking-widest shadow-2xl ${toast.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : toast.type === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
              {toast.msg}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col bg-slate-50 text-slate-800 font-sans selection:bg-blue-500/20">
      
      <div className="fixed inset-0 -z-10 bg-slate-50" style={{height: '100dvh'}}></div>

      {isInstallable && step === 'busca' && (
        <div className="sticky top-0 z-[100] w-full bg-cyan-600 px-4 py-3 flex items-center justify-between shadow-md">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-white">Acompanhe pelo App</p>
            <p className="text-[10px] text-cyan-100 font-medium mt-0.5">Instale a FretoGo e receba alertas na tela.</p>
          </div>
          <button onClick={handleInstallClick} className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-slate-800 transition-colors shrink-0">
            <Download size={14} /> Instalar
          </button>
        </div>
      )}

      <header className="relative z-50 w-full border-b border-slate-200 bg-white/80 backdrop-blur-xl shadow-sm">
        <nav className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-4 lg:px-8">
          <div className="flex items-center gap-4">
            <button onClick={() => { if (step === 'form') window.location.href = '/'; else resetFlow(); }} className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white transition-all duration-300 hover:bg-slate-100 hover:scale-105 active:scale-95">
              <ArrowLeft size={20} className="text-slate-600" />
            </button>
            <div className="flex items-center gap-3">
              <Building2 className="h-7 w-7 text-blue-600 drop-shadow-sm" />
              <span className="text-2xl font-black italic tracking-tighter text-slate-900">PAINEL EMBARCADOR</span>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border-2 border-emerald-100 bg-emerald-50 px-5 py-2 md:flex">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-800">Pagamento 100% Protegido</span>
          </div>
        </nav>
      </header>

      <main className="relative z-10 w-full max-w-6xl mx-auto flex flex-col justify-center px-4 py-8 pb-20 sm:px-6 lg:px-8">
        
        {step === 'form' && (
          <div className="w-full rounded-[2.5rem] border border-slate-200 bg-white p-6 shadow-xl animate-in fade-in slide-in-from-bottom-4 md:p-12">
            <div className="mb-10 text-center md:text-left">
              <h1 className="text-4xl font-black tracking-tight text-slate-900 md:text-5xl leading-tight">
                Publicar <span className="italic text-blue-600">Carga</span>
              </h1>
              <p className="mt-4 text-slate-500 font-medium max-w-2xl text-lg">Insira os dados da operação e a rota. O cálculo financeiro e sua oferta serão analisados na próxima etapa.</p>
            </div>

            <div className="space-y-6 lg:space-y-8">
              
              {/* 1. DADOS DA EMPRESA */}
              <div className="bg-slate-50 p-6 md:p-8 rounded-3xl border border-slate-100">
                <div className="flex items-center justify-between mb-6">
                   <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-500">
                     <Building2 className="h-5 w-5 text-blue-500" /> Dados da Empresa
                   </h2>
                   {isAutoFilled && (
                     <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-500 bg-emerald-50 px-2 py-1 rounded-md flex items-center gap-1">
                       <CheckCircle size={10}/> Preenchimento Automático
                     </span>
                   )}
                </div>
                <EmpresaDaPublicacao empresas={publicacao.empresas} escolhida={empresaEscolhida} aoEscolher={publicacao.escolher} />
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  <input className={inputClass} aria-label="Nome ou razão social" placeholder="Nome / Razão Social" value={nome} readOnly={Boolean(empresaEscolhida)} onChange={(e) => setNome(e.target.value)} />
                  <input className={inputClass} aria-label="WhatsApp de contato" placeholder="WhatsApp Contato" value={whatsapp} readOnly={Boolean(empresaEscolhida?.telefone)} onChange={(e) => setWhatsapp(e.target.value)} />
                  <input className={inputClass} aria-label="CNPJ ou CPF" placeholder="CNPJ / CPF" value={documento} readOnly={Boolean(empresaEscolhida)} onChange={(e) => setDocumento(e.target.value)} />
                </div>
              </div>

              {/* 2. ROTA DA CARGA */}
              <div className="bg-blue-50/30 p-6 md:p-8 rounded-3xl border border-blue-100">
                <h2 className="mb-6 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-blue-600">
                  <MapPin className="h-5 w-5 text-blue-600" /> Rota da Carga
                </h2>

                <div className="space-y-6">
                  {/* COLETA */}
                  <div className="relative">
                    <div className="absolute left-[15px] top-8 bottom-[-24px] w-0.5 bg-blue-200 border-dashed border-l-2 border-blue-300 z-0 hidden md:block"></div>
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-blue-500 mb-3 flex items-center gap-2 relative z-10">
                       <div className="h-8 w-8 rounded-full bg-blue-100 border-2 border-blue-500 flex items-center justify-center text-blue-600"><MapPin size={14}/></div>
                       Coleta
                    </h3>
                    <div className="pl-0 md:pl-12 relative z-10">
                        {coleta.lat ? (
                          <div className="p-5 bg-white rounded-2xl border border-blue-100 shadow-sm relative animate-in fade-in">
                            <button onClick={() => setColeta({ cep: '', bairro: '', rua: '', num: '', formatted_address: '' })} className="absolute right-4 top-4 text-blue-500 hover:text-blue-700 text-[10px] font-black uppercase tracking-widest">Alterar</button>
                            <p className="font-bold text-slate-800 pr-16">{coleta.formatted_address}</p>
                            <div className="mt-4 grid grid-cols-1 md:grid-cols-2">
                              <input className={smallInputClass} placeholder="Número / Complemento (Obrigatório)" value={coleta.num} onChange={e => setColeta({...coleta, num: e.target.value})} />
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                              <EnderecoAutocomplete
                                mapsReady={mapsReady}
                                value={coleta.formatted_address || ''}
                                onChangeText={(text: string) => setColeta({...coleta, formatted_address: text, lat: undefined, lng: undefined})}
                                onBlur={() => handleAddressBlurFallback(coleta.formatted_address || '', true)}
                                placeholder="🔍 Pesquise o endereço da coleta..."
                                className={inputClass}
                                onPlaceSelected={(place: any) => handlePlaceSelected(place, true)}
                              />
                              <p className="text-[10px] text-amber-500 font-bold uppercase tracking-widest px-2">Selecione uma opção da busca do Google</p>
                          </div>
                        )}
                    </div>
                  </div>

                  {/* ENTREGAS */}
                  {entregas.map((entrega, index) => (
                    <div key={index} className="relative">
                      {index < entregas.length - 1 && <div className="absolute left-[15px] top-8 bottom-[-24px] w-0.5 bg-blue-200 border-dashed border-l-2 border-blue-300 z-0 hidden md:block"></div>}
                      <h3 className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mb-3 flex items-center gap-2 relative z-10">
                         <div className="h-8 w-8 rounded-full bg-emerald-100 border-2 border-emerald-500 flex items-center justify-center text-emerald-600"><MapPin size={14}/></div>
                         Entrega {index + 1}
                      </h3>
                      <div className="pl-0 md:pl-12 relative z-10">
                          {entrega.lat ? (
                            <div className="p-5 bg-white rounded-2xl border border-emerald-100 shadow-sm relative animate-in fade-in">
                              <div className="absolute right-4 top-4 flex gap-4">
                                  <button onClick={() => {
                                     const newE = [...entregas];
                                     newE[index] = { cep: '', bairro: '', rua: '', num: '', formatted_address: '' };
                                     setEntregas(newE);
                                  }} className="text-emerald-500 hover:text-emerald-700 text-[10px] font-black uppercase tracking-widest">Alterar</button>
                                  {index > 0 && (
                                     <button onClick={() => handleRemoveEntrega(index)} className="text-red-400 hover:text-red-600 text-[10px] font-black uppercase tracking-widest">Remover</button>
                                  )}
                              </div>
                              <p className="font-bold text-slate-800 pr-32">{entrega.formatted_address}</p>
                              <div className="mt-4 grid grid-cols-1 md:grid-cols-2">
                                <input className={smallInputClass} placeholder="Número / Complemento (Obrigatório)" value={entrega.num} onChange={e => updateEntrega(index, 'num', e.target.value)} />
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                                <EnderecoAutocomplete
                                  mapsReady={mapsReady}
                                  value={entrega.formatted_address || ''}
                                  onChangeText={(text: string) => {
                                    const newE = [...entregas];
                                    newE[index] = { ...newE[index], formatted_address: text, lat: undefined, lng: undefined };
                                    setEntregas(newE);
                                  }}
                                  onBlur={() => handleAddressBlurFallback(entrega.formatted_address || '', false, index)}
                                  placeholder="🔍 Pesquise o endereço de destino..."
                                  className={inputClass}
                                  onPlaceSelected={(place: any) => handlePlaceSelected(place, false, index)}
                                />
                                <p className="text-[10px] text-amber-500 font-bold uppercase tracking-widest px-2">Selecione uma opção da busca</p>
                                {index > 0 && (
                                     <button onClick={() => handleRemoveEntrega(index)} className="mt-2 text-red-400 hover:text-red-600 text-[10px] font-black uppercase tracking-widest ml-2">Remover Parada</button>
                                )}
                            </div>
                          )}
                      </div>
                    </div>
                  ))}

                  {entregas.length < 25 && (
                    <div className="pl-0 md:pl-12 pt-4">
                        <button onClick={handleAddEntrega} className="w-full py-4 border-2 border-dashed border-blue-300 text-blue-600 font-bold rounded-2xl hover:bg-blue-100 transition-colors flex items-center justify-center gap-2 text-sm uppercase tracking-wider">
                          <Plus size={18}/> Adicionar Parada Extra
                        </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. DETALHES DA CARGA */}
              <div className="bg-slate-50 p-6 md:p-8 rounded-3xl border border-slate-100">
                <h2 className="mb-6 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-500">
                  <FileText className="h-5 w-5 text-slate-400" /> Detalhes da Carga
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                   <select className={`${inputClass} cursor-pointer`} value={tipoMaterial} onChange={e => setTipoMaterial(e.target.value)}>
                      <option value="Caixas Secas">Caixas Secas</option>
                      <option value="Documentos">Documentos / Envelopes</option>
                      <option value="Alimentação Seca">Alimentação Seca</option>
                      <option value="Produto Frágil">Produto Frágil</option>
                      <option value="Peças Automotivas">Peças / Equipamentos</option>
                      <option value="MOPP / Perigoso">MOPP / Carga Perigosa (+20%)</option>
                      <option value="Outros">Outros</option>
                   </select>
                   <input className={inputClass} placeholder="Qtd. de Volumes (Ex: 3 caixas)" value={qtdVolumes} onChange={e => setQtdVolumes(e.target.value)} />
                </div>
                <div className="grid grid-cols-1 gap-4">
                   <input className={inputClass} placeholder="Instruções Obrigatórias (Ex: Doca 3, Procurar João)" value={observacoes} onChange={e => setObservacoes(e.target.value)} />
                </div>
              </div>

              {/* 4. VEÍCULO E HORÁRIO */}
              <div className="bg-slate-50 p-6 md:p-8 rounded-3xl border border-slate-100">
                <h2 className="mb-6 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-500">
                  <Package className="h-5 w-5 text-amber-500" /> Especificações do Veículo
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
                  <select className={`col-span-1 md:col-span-2 ${inputClass} cursor-pointer`} value={vehicle} onChange={e => setVehicle(e.target.value as VehicleType)}>
                    {Object.entries(VEHICLE_CONFIG).map(([key, conf]) => (<option key={key} value={key}>{conf.nome}</option>))}
                  </select>
                  <input className={`col-span-1 md:col-span-2 ${inputClass}`} placeholder="Peso Bruto Estimado (Ex: 250kg)" value={peso} onChange={e => setPeso(e.target.value)} />
                </div>
                
                <div className="border-t border-slate-200 pt-8">
                  <div className="mb-4 flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-purple-500" />
                    <p className="text-xs font-black uppercase tracking-widest text-slate-600">Horário da Coleta</p>
                  </div>
                  <div className="flex w-full max-w-md bg-slate-100 p-2 rounded-2xl">
                    <button onClick={() => setTipoFrete('imediato')} className={`flex-1 rounded-xl py-4 text-sm font-black uppercase tracking-wider transition-all ${tipoFrete === 'imediato' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-200'}`}>Imediato</button>
                    <button onClick={() => setTipoFrete('agendado')} className={`flex-1 rounded-xl py-4 text-sm font-black uppercase tracking-wider transition-all ${tipoFrete === 'agendado' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-200'}`}>Agendar Data</button>
                  </div>
                  {tipoFrete === 'agendado' && <input type="datetime-local" className={`mt-4 max-w-md ${inputClass}`} value={dataAgendada} onChange={(e) => setDataAgendada(e.target.value)} />}
                </div>
              </div>
            </div>

            {!isFormValid && (
              <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
                <p className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest text-amber-600">
                  <AlertTriangle size={18}/> Preencha todos os campos obrigatórios e endereços válidos para avançar.
                </p>
              </div>
            )}

            <div className="mt-8">
              <button onClick={calcularDistanciaReal} disabled={loadingRoute || loadingPayment || !isFormValid} className={`flex w-full min-h-[72px] items-center justify-center gap-3 rounded-[2rem] text-lg font-black uppercase tracking-[0.2em] transition-all duration-300 ${!isFormValid ? 'cursor-not-allowed bg-slate-200 text-slate-400' : 'bg-blue-600 text-white shadow-2xl shadow-blue-600/40 hover:scale-[1.01] hover:bg-blue-700'}`}>
                {loadingRoute ? <><Loader2 className="h-6 w-6 animate-spin"/> {loadingMessages[loadingStep]}</> : <><Zap size={24}/> Validar Rota e Calcular</>}
              </button>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="w-full max-w-4xl mx-auto animate-in fade-in zoom-in duration-500">
            <div className="rounded-[2.5rem] border border-slate-200 bg-white p-8 shadow-xl">
              <div className="mb-8 flex items-center justify-between border-b border-slate-100 pb-6">
                <div>
                  <h2 className="text-3xl font-black text-slate-900">Resumo da Rota</h2>
                  <p className="text-sm text-slate-500 font-medium mt-1">Confira os detalhes operacionais antes de avançar.</p>
                </div>
                <div className="h-14 w-14 rounded-full bg-blue-50 flex items-center justify-center"><MapPin className="h-6 w-6 text-blue-600" /></div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
                 <div className="bg-slate-900 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-md">
                    <Truck size={18} className="text-cyan-400 mb-1" />
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Veículo</p>
                    <p className="text-sm font-bold text-white mt-1">{VEHICLE_CONFIG[vehicle].nome}</p>
                 </div>
                 <div className="bg-slate-900 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-md">
                    <Scale size={18} className="text-cyan-400 mb-1" />
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Peso Estimado</p>
                    <p className="text-sm font-bold text-white mt-1">{peso || 'N/A'}</p>
                 </div>
                 <div className="bg-slate-900 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-md">
                    <Package size={18} className="text-emerald-400 mb-1" />
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Carga</p>
                    <p className="text-sm font-bold text-white mt-1 truncate w-full px-2" title={tipoMaterial}>{tipoMaterial || 'Diversos'}</p>
                 </div>
                 <div className="bg-slate-900 rounded-2xl p-4 flex flex-col items-center justify-center text-center shadow-md">
                    <Clock3 size={18} className="text-amber-400 mb-1" />
                    <p className="text-[9px] font-black uppercase tracking-widest text-amber-500">Paradas/Km</p>
                    <p className="text-sm font-bold text-white mt-1">
                      {distanciaReal.toFixed(1)} km 
                      {entregas.length > 1 && <span className="text-cyan-400 ml-1">({entregas.length} entregas)</span>}
                    </p>
                 </div>
              </div>
        
              <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-3xl border border-slate-100 bg-slate-50 p-6">
                  <p className="text-[10px] font-black uppercase tracking-widest text-blue-500 mb-2">Origem</p>
                  <p className="text-lg font-bold text-slate-900">
                    {coleta.rua ? `${coleta.rua}, ${coleta.num}` : (coleta.formatted_address?.split(',')[0] || coleta.cidade || "Origem")}
                  </p>
                  <p className="text-sm text-slate-500">{coleta.bairro}</p>
                </div>
                <div className="rounded-3xl border border-slate-100 bg-slate-50 p-6">
                  <p className="text-[10px] font-black uppercase tracking-widest text-emerald-500 mb-2">Destino Final</p>
                  <p className="text-lg font-bold text-slate-900">
                    {entregas[entregas.length - 1].rua ? `${entregas[entregas.length - 1].rua}, ${entregas[entregas.length - 1].num}` : (entregas[entregas.length - 1].formatted_address?.split(',')[0] || entregas[entregas.length - 1].cidade || "Destino")}
                  </p>
                  <p className="text-sm text-slate-500">{entregas.length > 1 ? `+ ${entregas.length - 1} paradas no trajeto` : entregas[0].bairro}</p>
                </div>
              </div>

              <div className={`mb-8 rounded-3xl border p-4 flex items-center gap-4 shadow-sm ${tipoFrete === 'imediato' ? 'bg-blue-50/50 border-blue-100 text-blue-800' : 'bg-purple-50 border-purple-200 text-purple-900'}`}>
                 <Clock className={`h-8 w-8 ${tipoFrete === 'imediato' ? 'text-blue-500' : 'text-purple-600'}`} />
                 <div>
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-70">Previsão de Coleta</p>
                    <p className="text-lg font-black">
                       {tipoFrete === 'imediato' ? 'OPERAÇÃO IMEDIATA' : `AGENDADO PARA: ${new Date(dataAgendada).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`}
                    </p>
                 </div>
              </div>

              <div className="h-[300px] md:h-[450px] w-full overflow-hidden rounded-[2rem] border border-slate-200 bg-slate-100 relative">
                {mapsReady && origemGPS && destinoGPS ? (
                  <MapaCliente 
                    origem={origemGPS} 
                    destino={destinoGPS} 
                    paradasExtras={paradasGPS.length > 1 ? paradasGPS.slice(0, -1) : undefined} 
                    vehicleType={vehicle} 
                    operationalMessage={`Validando Trajeto B2B...`} 
                    realDriversCount={realDriversCount}
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-blue-500"><Loader2 className="h-8 w-8 animate-spin mb-3"/></div>
                )}
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-4">
                 <button onClick={() => setStep('form')} className="flex-1 py-4 text-xs font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors bg-slate-100 rounded-3xl">
                    Voltar para Edição
                 </button>
                 <button onClick={() => setStep('oferta')} className="flex-[2] flex min-h-[72px] items-center justify-center gap-3 rounded-[2rem] text-[15px] font-black uppercase tracking-[0.2em] transition-all duration-300 bg-blue-600 text-white shadow-xl shadow-blue-500/40 hover:bg-blue-700 hover:scale-[1.02]">
                    Continuar para Oferta <ArrowLeft className="rotate-180" size={22} />
                 </button>
              </div>
            </div>
          </div>
        )}

        {step === 'oferta' && (
          <div className="w-full grid grid-cols-1 gap-8 animate-in fade-in zoom-in duration-500 lg:grid-cols-[1fr_450px]">
            
            <div className="flex flex-col gap-6">
               <div className="text-center md:text-left mb-2">
                  <h2 className="text-3xl md:text-4xl font-black text-slate-900 mb-2">Seu frete está pronto</h2>
                  <p className="text-slate-500 text-lg">Confira os detalhes acima. Ao continuar, você será direcionado para o pagamento seguro.</p>
               </div>

               <div className="bg-blue-600 rounded-[2.5rem] p-8 shadow-2xl text-white relative overflow-hidden">
                  <h3 className="text-2xl font-black mb-4 flex items-center gap-3">
                     <CheckCircle size={28}/> DISPONIBILIDADE
                  </h3>
                  <p className="text-blue-100 mb-6 text-base font-medium leading-relaxed">
                     Encontramos motoristas parceiros disponíveis para atender essa região. Seu frete será enviado aos motoristas após a confirmação do pagamento.
                  </p>
                  {realDriversCount > 0 && (
                     <p className="inline-block bg-blue-500/50 px-4 py-3 rounded-xl text-white font-bold text-sm mb-0 shadow-inner">
                        {realDriversCount} motoristas disponíveis próximos à coleta
                     </p>
                  )}
               </div>

               <div className="h-[200px] w-full overflow-hidden rounded-[2.5rem] border-2 border-slate-200 bg-slate-100 relative shadow-sm hidden md:block">
                  {mapsReady && origemGPS && destinoGPS && (
                     <MapaCliente 
                       origem={origemGPS} 
                       destino={destinoGPS} 
                       paradasExtras={paradasGPS.length > 1 ? paradasGPS.slice(0, -1) : undefined} 
                       vehicleType={vehicle} 
                       operationalMessage={`Aguardando confirmação de pagamento...`} 
                       realDriversCount={realDriversCount}
                     />
                  )}
               </div>
            </div>

            <div className="flex flex-col gap-6">
              <div className="bg-white rounded-[2.5rem] border-2 border-slate-200 overflow-hidden shadow-xl">
                <div className="bg-slate-900 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 bg-cyan-500/10 rounded-xl flex items-center justify-center border border-cyan-500/20">
                        <BrainCircuit className="text-cyan-400 w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-white font-black uppercase tracking-widest text-sm">IA Operacional FretoGo</h3>
                        <p className="text-slate-400 text-[10px] uppercase font-bold">Análise preditiva de roteirização</p>
                      </div>
                    </div>
                    {isAiAnalyzing && <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />}
                </div>

                <div className="p-6 relative">
                  {isAiAnalyzing && (
                    <div className="absolute inset-0 z-10 bg-white/50 backdrop-blur-sm flex items-center justify-center">
                      <div className="bg-slate-900 text-cyan-400 px-6 py-3 rounded-full text-xs font-black uppercase tracking-widest flex items-center gap-3 shadow-2xl">
                         <Loader2 className="w-4 h-4 animate-spin" /> Analisando demanda e tráfego...
                      </div>
                    </div>
                  )}

                  <div className="space-y-6">
                     <div className="grid grid-cols-2 gap-3">
                        <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 flex items-center gap-3">
                           <TrendingUp className="w-5 h-5 text-emerald-500" />
                           <div>
                             <p className="text-[9px] uppercase font-black text-slate-400">Demanda Local</p>
                             <p className="text-sm font-bold text-slate-700">{['utilitarios', 'toco'].includes(vehicle) ? 'Alta' : 'Estável'}</p>
                           </div>
                        </div>
                        <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 flex items-center gap-3">
                           <BarChart3 className="w-5 h-5 text-blue-500" />
                           <div>
                             <p className="text-[9px] uppercase font-black text-slate-400">Valor Referência</p>
                             <p className="text-sm font-black text-blue-600">R$ {valorSugeridoCalculado.toFixed(2).replace('.', ',')}</p>
                           </div>
                        </div>
                     </div>

                     <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">Status da Operação</p>
                        {valorOfertaNum === 0 ? (
                          <div className="text-sm font-bold text-slate-400 flex items-center gap-2">
                            <AlertOctagon className="w-4 h-4" /> Insira seu valor de oferta abaixo.
                          </div>
                        ) : (
                          <div className={`flex items-center gap-2 text-[13px] sm:text-sm font-black uppercase tracking-widest ${iaChanceAceite?.color}`}>
                            {iaChanceAceite?.icon} {iaChanceAceite?.status}
                          </div>
                        )}
                     </div>

                     <div className="relative">
                        <p className="text-xs font-black uppercase tracking-widest text-slate-600 mb-3 ml-2 flex items-center gap-2">
                          <DollarSign className="w-4 h-4 text-emerald-600"/> Sua Oferta
                        </p>
                        <span className="absolute left-6 top-[38px] text-2xl font-black text-emerald-600">R$</span>
                        <input 
                          type="text" 
                          className={`w-full rounded-[2rem] border-4 ${
                            isOfertaAbaixoDoPiso ? 'border-red-400 bg-red-50 text-red-900' : 
                            (isOfertaValida && isOfertaBoa ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-900')
                          } py-6 pl-16 pr-6 text-3xl font-black transition-all focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/20 outline-none`} 
                          placeholder="0,00" 
                          value={valorOferta} 
                          onChange={e => setValorOferta(formatCurrency(e.target.value))} 
                        />
                     </div>

                     {isOfertaAbaixoDoPiso && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center mt-2">
                          <p className="flex items-center justify-center gap-2 text-[11px] font-black uppercase tracking-widest text-red-600">
                            <AlertTriangle size={16}/> A oferta está abaixo do limite permitido para esta operação. Ajuste o valor para continuar.
                          </p>
                        </div>
                     )}
                  </div>
                </div>
              </div>

              <div className="bg-slate-900 rounded-[2.5rem] p-8 shadow-2xl text-white">
                  <h3 className="text-lg font-black uppercase tracking-widest text-emerald-400 mb-6 flex items-center gap-2"><DollarSign size={20}/> Resumo Financeiro</h3>
                  <div className="space-y-4 mb-8">
                    <div className="flex justify-between items-center border-b border-white/10 pb-4">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sua Oferta</span>
                      <span className="text-sm font-black">R$ {valorOfertaNum.toFixed(2).replace('.', ',')}</span>
                    </div>
                    <div className="flex justify-between items-center border-b border-white/10 pb-4">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pedágio Estimado</span>
                      <span className="text-sm font-black text-slate-500">
                        {calculoFinanceiro.tollCost > 0 ? `R$ ${calculoFinanceiro.tollCost.toFixed(2).replace('.', ',')}` : 'Sem pedágio estimado'}
                      </span>
                    </div>
                  </div>
                  <div className="bg-slate-950 rounded-2xl p-6 border border-emerald-500/20 mb-6">
                    <p className="text-[10px] uppercase font-bold text-slate-500 tracking-widest mb-1">Total a Pagar</p>
                    <p className="text-3xl font-black text-emerald-400">R$ {(valorOfertaNum).toFixed(2).replace('.', ',')}</p>
                    <p className="text-[10px] text-slate-500 mt-3 font-medium leading-relaxed">
                      Seu pagamento fica protegido até a conclusão do serviço, conforme as regras da plataforma.
                    </p>
                  </div>
                  
                  <button 
                    onClick={handleConfirmarEPagar} 
                    disabled={loadingPayment || isProcessingPayment.current || isOfertaAbaixoDoPiso || valorOfertaNum === 0} 
                    className={`flex min-h-[72px] w-full items-center justify-center gap-3 rounded-[2rem] text-[15px] font-black uppercase tracking-[0.2em] transition-all duration-300 ${
                      loadingPayment || isOfertaAbaixoDoPiso || valorOfertaNum === 0
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed' 
                        : 'bg-blue-600 text-white shadow-xl shadow-blue-500/40 hover:bg-blue-700 hover:scale-[1.02]'
                    }`}
                  >
                    {loadingPayment ? <><Loader2 className="h-6 w-6 animate-spin" /> Aguarde...</> : <><Lock size={22} /> Confirmar e pagar</>}
                  </button>
                  <button onClick={() => setStep('preview')} className="w-full mt-4 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-colors">Voltar para Resumo</button>
              </div>
            </div>
          </div>
        )}

        {step === 'busca' && orderData && (
          <div className="mx-auto w-full animate-in fade-in slide-in-from-bottom-8 duration-700">

            {orderData?.status === 'finalizado' && (
              <div className="bg-emerald-600 rounded-[2.5rem] p-8 shadow-2xl text-white mb-6 text-center relative overflow-hidden">
                <CheckCircle size={48} className="mx-auto mb-4 text-emerald-200" />
                <h2 className="text-3xl font-black mb-2 uppercase tracking-tighter">Frete Concluído</h2>
                <p className="text-emerald-100 font-medium mb-8">
                  {orderData.todasEntregas?.length || (orderData.paradas ? orderData.paradas.length + 1 : 1)}/
                  {orderData.todasEntregas?.length || (orderData.paradas ? orderData.paradas.length + 1 : 1)} ENTREGAS REALIZADAS COM SUCESSO.
                </p>
                <button onClick={resetFlow} className="mx-auto bg-slate-900 hover:bg-black text-white text-sm font-black uppercase tracking-[0.2em] py-4 px-8 rounded-full shadow-xl transition-all">
                  Nova Operação
                </button>
              </div>
            )}

            <div className="flex flex-col gap-6 mb-8">
                {orderData?.status === 'aguardando_pagamento' && (
                  <div className="bg-blue-600 rounded-[2.5rem] p-8 shadow-2xl text-white mb-2 relative overflow-hidden">
                    {(() => {
                      // Verifica se o pagamento já foi iniciado (possui ID) e se NÃO está num estado de recusa/erro.
                      const checkoutIniciado = (orderData?.transactionId || orderData?.pagamentoId || orderData?.pagamentoStatus === 'pendente' || orderData?.pagamentoStatus === 'in_process') && !['recusado', 'cancelado', 'erro', 'erro_pagamento'].includes(orderData?.pagamentoStatus || '');

                      if (checkoutIniciado) {
                        return (
                          <>
                             <h3 className="text-3xl font-black mb-4 flex items-center gap-3">
                                <Loader2 className="animate-spin" size={32}/> Processando...
                             </h3>
                             <div className="flex flex-col items-center justify-center p-8 bg-slate-900/40 rounded-[1.5rem] border border-white/10 mt-4">
                                <Loader2 className="h-10 w-10 animate-spin text-cyan-400 mb-4" />
                                <p className="text-center font-bold text-xl text-white">Aguardando confirmação do pagamento.</p>
                                <p className="text-center text-sm text-blue-200 mt-2">Esta tela será atualizada automaticamente.</p>
                             </div>
                          </>
                        );
                      }

                      // Caso não tenha checkout ativo (ainda não clicou em pagar, ou pagamento anterior recusado)
                      return (
                        <>
                           <h3 className="text-3xl font-black mb-4 flex items-center gap-3">
                              <CheckCircle size={32}/> Seu frete está pronto
                           </h3>
                           <p className="text-blue-100 mb-6 text-base font-medium leading-relaxed">
                              Encontramos motoristas parceiros disponíveis para atender essa região. Seu frete será enviado aos motoristas após a confirmação do pagamento.
                           </p>
                           {realDriversCount > 0 && (
                              <p className="inline-block bg-blue-500/50 px-4 py-2 rounded-xl text-white font-bold text-sm mb-6">
                                 {realDriversCount} motoristas disponíveis próximos à coleta
                              </p>
                           )}
                           <button onClick={handlePagarReserva} disabled={loadingPayment} className="w-full bg-slate-900 hover:bg-black text-white text-lg font-black uppercase tracking-[0.2em] py-5 rounded-[1.5rem] flex items-center justify-center gap-3 transition-all shadow-xl disabled:opacity-50 disabled:cursor-not-allowed">
                              {loadingPayment ? <Loader2 className="animate-spin" /> : <Lock size={20}/>}
                              {loadingPayment ? 'Conectando...' : 'Confirmar e pagar'}
                           </button>
                           <p className="text-center text-[10px] text-blue-200 mt-4 font-bold uppercase tracking-widest">
                              Seu pagamento fica protegido até a conclusão do serviço, conforme as regras da plataforma.
                           </p>
                        </>
                      );
                    })()}
                  </div>
                )}

                <div className="bg-slate-900 rounded-[2.5rem] p-8 md:p-10 shadow-2xl text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-8 opacity-5"><Activity size={150} /></div>
                  <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-slate-800 pb-8 mb-8">
                    <div>
                      <div className="flex items-center gap-3 mb-3">
                        <span className="relative flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-cyan-500"></span></span>
                        <p className="text-cyan-400 font-bold tracking-widest uppercase text-xs">Carga no Sistema</p>
                      </div>
                      <h2 className="text-3xl md:text-4xl font-black">ID: #{currentOrderId?.slice(0,8).toUpperCase()}</h2>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/30">
                      <Eye className="w-5 h-5 text-blue-400 mb-2"/>
                      <p className="text-3xl font-black text-white">{simViews}</p>
                      <p className="text-[10px] text-slate-400 uppercase font-bold mt-1">Visualizações</p>
                    </div>
                    
                    <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/30">
                      <Package className="w-5 h-5 text-emerald-400 mb-2"/>
                      <p className="text-2xl font-black text-white mt-1">{orderData?.qtdVolumes || '--'} un</p>
                      <p className="text-[10px] text-slate-400 uppercase font-bold mt-1">Volumes (Qtd)</p>
                    </div>
                    
                    <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/30">
                      <FileText className="w-5 h-5 text-purple-400 mb-2"/>
                      <p className="text-sm font-black text-white mt-2 truncate">{orderData?.tipoMaterial || 'Diversos'}</p>
                      <p className="text-[10px] text-slate-400 uppercase font-bold mt-1">Especificação</p>
                    </div>
                    
                    <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/30">
                      <CalendarDays className="w-5 h-5 text-amber-400 mb-2"/>
                      {orderData?.tipoFrete === 'agendado' && orderData?.dataAgendada ? (
                        <>
                          <p className="text-lg font-black text-white mt-2 leading-tight">
                            {orderData.dataAgendada?.toDate 
                              ? orderData.dataAgendada.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) 
                              : new Date(orderData.dataAgendada).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                            }
                          </p>
                          <p className="text-[10px] text-purple-400 uppercase font-bold mt-1">Agendado para</p>
                        </>
                      ) : (
                        <>
                          <p className="text-xl font-black text-white mt-2">{formatTimeAgo(orderData?.createdAt)}</p>
                          <p className="text-[10px] text-slate-400 uppercase font-bold mt-1">No ar</p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-8">
              
              <div className="flex-1 flex flex-col gap-6 order-2 lg:order-1 min-w-0">
                  <div className="h-[400px] w-full rounded-[2.5rem] overflow-hidden border border-slate-200 shadow-xl relative">
                    {mapsReady ? (
                      <MapaCliente 
                        origem={origemGPS} 
                        destino={destinoGPS} 
                        motoristaId={orderData?.motoristaId} 
                        motoristaPos={motoristaGPS}
                        paradasExtras={paradasGPS} 
                        vehicleType={orderData?.veiculo || vehicle}
                        operationalMessage={orderData?.status ? orderData.status.replace('_', ' ') : undefined}
                        realDriversCount={realDriversCount} 
                        paradaAtualIndex={orderData?.paradaAtualIndex}
                        onRouteUpdate={(eta) => setLiveEta(eta)}
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-blue-500"><Loader2 className="h-8 w-8 animate-spin mb-3"/></div>
                    )}
                    
                    {['disponivel', 'buscando_motorista'].includes(orderData?.status || '') && (
                      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 bg-slate-900/95 backdrop-blur-md px-6 py-4 rounded-full shadow-2xl border border-cyan-500/50">
                        <span className="relative flex h-4 w-4">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-4 w-4 bg-cyan-500"></span>
                        </span>
                        <span className="text-xs font-black text-cyan-400 uppercase tracking-[0.2em]">Sinal Ativo no Radar</span>
                      </div>
                    )}
                  </div>

                  {['aceito', 'indo_coleta', 'chegou_coleta', 'coletando', 'em_transporte', 'chegou_entrega', 'entregando', 'finalizado'].includes(orderData?.status || '') && (
                    <div className="w-full pt-2">
                       <ChatFrete freteId={currentOrderId!} tipoUsuario="cliente" nome={nome || 'Embarcador'} />
                    </div>
                  )}
              </div>

              <div className="w-full lg:w-[380px] shrink-0 order-1 lg:order-2">
                  <ClientStatusCard 
                    orderData={orderData} 
                    onSmartPricing={handleSmartPricing}
                    onRepublicar={handleRepublicar}
                    onCancelar={() => setShowCancelModal(true)}
                    liveEta={liveEta}
                  />
              </div>

            </div>
          </div>
        )}
      </main>

      {toast && (
        <div className="fixed bottom-8 left-1/2 z-[120] -translate-x-1/2 animate-in slide-in-from-bottom-5">
          <div className={`rounded-2xl border px-8 py-5 text-sm font-black uppercase tracking-widest shadow-2xl ${toast.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : toast.type === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
            {toast.msg}
          </div>
        </div>
      )}

      <ClientCancelModal open={showCancelModal} isCancelling={localCancelling} onClose={() => setShowCancelModal(false)} onConfirm={handleCancelarPedido} />
    </div>
  );
}
