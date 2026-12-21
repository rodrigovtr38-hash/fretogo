// =========================================================
// NOME DO ARQUIVO: src/components/motorista/DriverHeader.tsx
// CTO-Log: FASE 2 - Homologação Operacional.
// Status: PWA Prompt verificado e Single Source of Truth atestada no 'score' e 'categoria'.
// =========================================================

import { signOut } from 'firebase/auth';
import { Truck, Star, Download, LogOut } from 'lucide-react';
import { auth } from '../../firebase';
import { NotificationService } from '../../services/notificationService';
import { useState, useEffect } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: Array<string>;
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface DriverHeaderProps {
  user: {
    uid: string;
    email: string | null;
  } | null;
  driverData?: Record<string, unknown> | any;
}

export default function DriverHeader({ user, driverData }: DriverHeaderProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstallable(true);
    };
    
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstallable(false);
    }
    setDeferredPrompt(null);
  };

  const handleLogout = async () => {
    if (!window.confirm("Deseja desconectar sua conta?")) return;
    // Etapa 1.5: este aparelho deixa de receber as notificações da conta.
    await NotificationService.desvincularAparelho();
    await signOut(auth);
  };

  const score = driverData?.score ? Number(driverData.score).toFixed(1) : '5.0';

  return (
    <header className="relative z-50 w-full h-20 border-b border-white/5 bg-slate-950/80 backdrop-blur-xl shadow-sm">
      <nav className="mx-auto flex w-full h-full max-w-[1440px] items-center justify-between px-4 lg:px-8 relative">
        
        {/* PERFIL DO MOTORISTA */}
        <div className="flex items-center gap-3 z-10">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-cyan-500/30 bg-slate-900 shadow-[0_0_15px_rgba(6,182,212,0.1)]">
            <Truck className="h-5 w-5 text-cyan-400" />
          </div>
          <div className="hidden sm:flex flex-col">
            <span className="text-sm font-black uppercase tracking-tight text-white truncate max-w-[120px] md:max-w-[200px]">
              {driverData?.nome || 'Motorista Parceiro'}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <div className="flex items-center gap-0.5">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span className="text-xs font-bold text-slate-300">{score}</span>
              </div>
              <span className="h-3 w-px bg-white/10" />
              <span className="text-[10px] font-bold text-cyan-500 uppercase tracking-widest truncate max-w-[100px]">
                {driverData?.categoria?.replace('_', ' ') || 'Veículo'}
              </span>
            </div>
          </div>
        </div>

        {/* CENTRO: MARCA FRETOGO */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center gap-2 pointer-events-none">
           <img 
             src="/icon-192.png" 
             alt="Logo" 
             width="40"
             height="40"
             loading="eager"
             className="w-10 h-10 object-contain rounded-md shadow-lg"
           />
           <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tighter uppercase italic drop-shadow-md">
             Freto<span className="text-amber-400">Go</span>
           </h1>
        </div>

        {/* LADO DIREITO: PWA E LOGOUT */}
        <div className="flex items-center gap-2 z-10">
          {isInstallable && (
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-black transition-all hover:bg-cyan-400 active:scale-95 shadow-[0_0_20px_rgba(6,182,212,0.3)] shrink-0"
            >
              <Download size={14} />
              <span className="hidden sm:inline">Instalar App</span>
            </button>
          )}

          {user && (
            <button
              onClick={handleLogout}
              className="flex items-center justify-center h-10 w-10 shrink-0 rounded-xl border border-white/10 bg-white/5 text-slate-400 transition-all hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 active:scale-95"
              title="Desconectar"
            >
              <LogOut size={18} />
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
