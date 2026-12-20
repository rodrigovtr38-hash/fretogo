// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/BannerRotativo.tsx
// Etapa COM-2: banner da Home com até três destaques.
//
// - Troca a cada 6 s; pausa com o botão, ao passar o mouse ou ao focar.
// - Com "reduzir movimento" no aparelho, não troca sozinho.
// - Cada destaque tem botões com destino real (react-router).
// - Ilustração feita com CSS e ícones locais: nenhuma imagem externa.
// =========================================================

import { useEffect, useRef, useState } from 'react';
import { Package, Pause, Play, ShieldCheck, Truck, Users } from 'lucide-react';
import { BotaoLink, Selo } from '../../ui';
import type { Destaque } from '../conteudoHome';

const INTERVALO_MS = 6000;

function prefereMenosMovimento(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const ILUSTRACOES: Record<string, JSX.Element> = {
  plataforma: <><Truck size={56} /><Users size={56} /></>,
  empresas: <><Package size={56} /><ShieldCheck size={56} /></>,
  motoristas: <Truck size={72} />,
};

export default function BannerRotativo({ destaques }: { destaques: ReadonlyArray<Destaque> }) {
  const [atual, setAtual] = useState(0);
  const [pausadoPeloUsuario, setPausadoPeloUsuario] = useState(() => prefereMenosMovimento());
  const [emFoco, setEmFoco] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  const total = destaques.length;
  const rodando = !pausadoPeloUsuario && !emFoco && total > 1;

  useEffect(() => {
    if (!rodando) return undefined;
    const id = window.setInterval(() => setAtual(i => (i + 1) % total), INTERVALO_MS);
    return () => window.clearInterval(id);
  }, [rodando, total]);

  const destaque = destaques[atual];

  return (
    <section
      ref={raiz}
      aria-roledescription="carrossel"
      aria-label="Destaques do FRETOGO"
      className="relative overflow-hidden bg-marinho text-white"
      onMouseEnter={() => setEmFoco(true)}
      onMouseLeave={() => setEmFoco(false)}
      onFocus={() => setEmFoco(true)}
      onBlur={e => { if (!raiz.current?.contains(e.relatedTarget as Node)) setEmFoco(false); }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-marinho-800 opacity-70" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-marinho-950 opacity-60" />

      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
        <div
          key={destaque.id}
          role="group"
          aria-roledescription="destaque"
          aria-label={`${atual + 1} de ${total}`}
          className="fg-surgir"
        >
          <Selo tom="destaque">{destaque.selo}</Selo>
          {/* O título da página é sempre o primeiro destaque, para leitores de tela e buscadores. */}
          {atual === 0
            ? <h1 className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{destaque.titulo}</h1>
            : <p className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{destaque.titulo}</p>}
          <p className="mt-5 max-w-xl text-lg text-marinho-100">{destaque.texto}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <BotaoLink to={destaque.principal.para} variante="principal" tamanho="grande">{destaque.principal.rotulo}</BotaoLink>
            <BotaoLink to={destaque.secundario.para} variante="contorno" tom="escuro" tamanho="grande">{destaque.secundario.rotulo}</BotaoLink>
          </div>
        </div>

        <div aria-hidden="true" className="hidden justify-center lg:flex">
          <div key={destaque.id} className="fg-surgir flex h-72 w-72 items-center justify-center gap-4 rounded-[2.5rem] border border-white/15 bg-white/5 text-amarelo shadow-2xl">
            {ILUSTRACOES[destaque.id] ?? <Truck size={72} />}
          </div>
        </div>
      </div>

      {total > 1 && (
        <div className="relative mx-auto flex max-w-6xl items-center gap-3 px-4 pb-8 sm:px-6">
          <button
            type="button"
            onClick={() => setPausadoPeloUsuario(p => !p)}
            aria-label={pausadoPeloUsuario ? 'Retomar troca automática dos destaques' : 'Pausar troca automática dos destaques'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/30 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo"
          >
            {pausadoPeloUsuario ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
          </button>
          <div className="flex gap-1">
            {destaques.map((d, i) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setAtual(i)}
                aria-label={`Mostrar destaque ${i + 1} de ${total}: ${d.selo}`}
                aria-current={i === atual ? 'true' : undefined}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo"
              >
                <span aria-hidden="true" className={`block h-2.5 rounded-full transition-[width] duration-300 fg-sem-movimento-reduzido ${i === atual ? 'w-8 bg-amarelo' : 'w-2.5 bg-white/40'}`} />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
