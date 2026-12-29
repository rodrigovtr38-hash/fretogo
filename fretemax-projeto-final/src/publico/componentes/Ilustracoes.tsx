// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/Ilustracoes.tsx
// Etapa COM-6: ilustrações próprias do FRETOGO para as páginas públicas.
//
// - Desenhadas em SVG no próprio código, com as cores da logo: nenhuma
//   imagem baixada de outro site, nenhum banco de fotos, nenhum material
//   de terceiros. Pesam poucos KB e não fazem requisição extra.
// - Cada cena tem texto alternativo (role="img" + aria-label) e pode ser
//   trocada por fotografia própria quando houver (decisão D-C3), sem mudar
//   as páginas: basta trocar o conteúdo de IlustracaoHero.
// - Os ícones de veículo seguem as 7 categorias de VEHICLE_WEIGHT_LIMITS.
// =========================================================

const MARINHO = '#08294f';
const MARINHO_ESCURO = '#041629';
const MARINHO_MEDIO = '#0d3a6b';
const AMARELO = '#fece02';
const AMARELO_CLARO = '#fff3b8';
const NEVOA = '#e3eaf3';

export type CenaId = 'plataforma' | 'fretes' | 'motoristas' | 'servicos' | 'prestadores' | 'empresas' | 'ajudantes' | 'motoristaSemVeiculo' | 'sobre';

export const TEXTO_ALTERNATIVO: Record<CenaId, string> = {
  plataforma: 'Ilustração: um caminhão na estrada e uma equipe de ajudantes no armazém, os dois mercados do FRETOGO.',
  fretes: 'Ilustração: caminhão na estrada seguindo a rota entre o ponto de coleta e o ponto de entrega.',
  motoristas: 'Ilustração: caminhão na estrada com a rota marcada no mapa, do ponto de coleta à entrega.',
  servicos: 'Ilustração: dois ajudantes com capacete e colete no armazém, um carregando caixa e outro conferindo a carga.',
  prestadores: 'Ilustração: ajudante com capacete e colete carregando uma caixa, com a região de atendimento marcada no mapa.',
  empresas: 'Ilustração: prédio da empresa ligado a um caminhão e a uma equipe de ajudantes.',
  ajudantes: 'Ilustração: ajudante com capacete e colete carregando uma caixa no armazém, ao lado de um calendário com os dias de trabalho marcados.',
  motoristaSemVeiculo: 'Ilustração: motorista com o cartão da habilitação ao lado do caminhão da empresa, estacionado na frente do prédio da empresa.',
  sobre: 'Ilustração: a empresa no centro, ligada a um caminhão na estrada e a uma equipe de ajudantes no armazém.',
};

// ---------- peças ----------

function Caminhao({ x = 0, y = 0, escala = 1 }: { x?: number; y?: number; escala?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${escala})`}>
      <rect x="0" y="0" width="150" height="70" rx="6" fill="#ffffff" />
      <rect x="0" y="48" width="150" height="8" fill={AMARELO} />
      <rect x="14" y="14" width="56" height="6" rx="3" fill={NEVOA} />
      <rect x="14" y="26" width="36" height="6" rx="3" fill={NEVOA} />
      <path d="M154 20 h34 l18 22 v28 h-52 z" fill={AMARELO} />
      <path d="M162 27 h22 l12 15 h-34 z" fill={MARINHO_MEDIO} />
      <rect x="-4" y="70" width="214" height="8" rx="2" fill={MARINHO_ESCURO} />
      {[30, 62, 182].map(cx => (
        <g key={cx}>
          <circle cx={cx} cy="82" r="14" fill={MARINHO_ESCURO} />
          <circle cx={cx} cy="82" r="6" fill={NEVOA} />
        </g>
      ))}
    </g>
  );
}

function Pino({ x, y, cor = AMARELO }: { x: number; y: number; cor?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 c-12 -16 -14 -22 -14 -28 a14 14 0 0 1 28 0 c0 6 -2 12 -14 28 z" fill={cor} />
      <circle cx="0" cy="-28" r="5" fill={MARINHO} />
    </g>
  );
}

function Pessoa({ x, y, carregando = false, prancheta = false }: { x: number; y: number; carregando?: boolean; prancheta?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-11" y="-38" width="9" height="38" rx="3" fill={MARINHO_ESCURO} />
      <rect x="2" y="-38" width="9" height="38" rx="3" fill={MARINHO_ESCURO} />
      <rect x="-15" y="-80" width="30" height="46" rx="9" fill={AMARELO} />
      <rect x="-15" y="-62" width="30" height="4" fill="#ffffff" />
      <rect x="-15" y="-52" width="30" height="4" fill="#ffffff" />
      <circle cx="0" cy="-92" r="11" fill="#c98d5a" />
      <path d="M-13 -94 a13 13 0 0 1 26 0 z" fill={AMARELO} />
      <rect x="-15" y="-96" width="30" height="4" rx="2" fill={AMARELO} />
      {carregando ? (
        <>
          <rect x="-24" y="-74" width="48" height="34" rx="3" fill="#d9a441" />
          <rect x="-24" y="-60" width="48" height="5" fill="#b8862e" />
        </>
      ) : prancheta ? (
        <>
          <rect x="12" y="-72" width="22" height="30" rx="3" fill="#ffffff" />
          <rect x="16" y="-64" width="14" height="3" fill={MARINHO} />
          <rect x="16" y="-57" width="14" height="3" fill={MARINHO} />
          <rect x="16" y="-50" width="9" height="3" fill={MARINHO} />
        </>
      ) : null}
    </g>
  );
}

function Caixas({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-4" y="-8" width="108" height="8" fill="#8a6a3a" />
      {[[0, -44], [50, -44], [25, -80]].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <rect x={cx} y={cy} width="48" height="36" rx="3" fill="#d9a441" />
          <rect x={cx} y={cy + 14} width="48" height="5" fill="#b8862e" />
        </g>
      ))}
    </g>
  );
}

function Estante({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity="0.55">
      <rect x="0" y="0" width="6" height="150" fill={NEVOA} />
      <rect x="114" y="0" width="6" height="150" fill={NEVOA} />
      {[30, 80, 130].map(yy => <rect key={yy} x="0" y={yy} width="120" height="5" fill={NEVOA} />)}
      {[[10, 8], [44, 8], [14, 58], [62, 58], [30, 108], [74, 108]].map(([bx, by]) => (
        <rect key={`${bx}-${by}`} x={bx} y={by} width="30" height="22" rx="2" fill={AMARELO_CLARO} />
      ))}
    </g>
  );
}

function Predio({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width="90" height="120" rx="6" fill="#ffffff" />
      {[0, 1, 2, 3].map(l => [0, 1, 2].map(c => (
        <rect key={`${l}-${c}`} x={12 + c * 26} y={14 + l * 24} width="16" height="14" rx="2" fill={NEVOA} />
      )))}
      <rect x="34" y="96" width="22" height="24" rx="2" fill={AMARELO} />
    </g>
  );
}

function Fundo({ largura = 400, altura = 300 }: { largura?: number; altura?: number }) {
  return (
    <>
      <rect width={largura} height={altura} rx="28" fill={MARINHO_MEDIO} />
      <g stroke="#ffffff" strokeOpacity="0.06" strokeWidth="1">
        {Array.from({ length: 9 }, (_, i) => <line key={`v${i}`} x1={i * 50} y1="0" x2={i * 50} y2={altura} />)}
        {Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1="0" y1={i * 50} x2={largura} y2={i * 50} />)}
      </g>
    </>
  );
}

function Estrada() {
  return (
    <>
      <rect x="0" y="236" width="400" height="44" fill={MARINHO_ESCURO} />
      <line x1="0" y1="258" x2="400" y2="258" stroke={AMARELO} strokeWidth="4" strokeDasharray="22 16" />
    </>
  );
}

function Rota() {
  return (
    <>
      <path d="M58 120 C 140 40, 250 40, 340 100" fill="none" stroke={AMARELO} strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" />
      <Pino x={58} y={122} cor="#ffffff" />
      <Pino x={340} y={102} />
    </>
  );
}

function Calendario({ x, y }: { x: number; y: number }) {
  // UX-4a: dias de trabalho marcados (contratação por período).
  const marcados = new Set([1, 2, 3, 8, 9]);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width="120" height="104" rx="10" fill="#ffffff" />
      <rect x="0" y="0" width="120" height="24" rx="10" fill={AMARELO} />
      <rect x="0" y="14" width="120" height="10" fill={AMARELO} />
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={12 + (i % 4) * 26} y={34 + Math.floor(i / 4) * 22} width="18" height="14" rx="3"
          fill={marcados.has(i) ? MARINHO : NEVOA} />
      ))}
    </g>
  );
}

function Cnh({ x, y }: { x: number; y: number }) {
  // UX-4a: cartão da habilitação (motorista sem veículo).
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width="92" height="58" rx="8" fill="#ffffff" />
      <rect x="0" y="0" width="92" height="14" rx="8" fill={AMARELO} />
      <rect x="0" y="8" width="92" height="6" fill={AMARELO} />
      <rect x="10" y="22" width="24" height="28" rx="4" fill={NEVOA} />
      <circle cx="22" cy="32" r="6" fill="#c98d5a" />
      <rect x="42" y="24" width="40" height="5" rx="2" fill={MARINHO} />
      <rect x="42" y="34" width="30" height="5" rx="2" fill={MARINHO} />
      <rect x="42" y="44" width="36" height="5" rx="2" fill={NEVOA} />
    </g>
  );
}

// ---------- cenas ----------

const CENAS: Record<CenaId, () => JSX.Element> = {
  fretes: () => (<><Rota /><Estrada /><Caminhao x={86} y={146} /></>),
  motoristas: () => (<><Rota /><Estrada /><Caminhao x={110} y={146} /></>),
  servicos: () => (
    <>
      <Estante x={20} y={60} />
      <rect x="0" y="236" width="400" height="44" fill={MARINHO_ESCURO} />
      <Caixas x={250} y={236} />
      <Pessoa x={170} y={236} carregando />
      <Pessoa x={225} y={236} prancheta />
    </>
  ),
  prestadores: () => (
    <>
      <circle cx="250" cy="120" r="90" fill="none" stroke={AMARELO} strokeOpacity="0.5" strokeWidth="3" strokeDasharray="6 10" />
      <circle cx="250" cy="120" r="50" fill={AMARELO} fillOpacity="0.12" />
      <Pino x={250} y={128} />
      <rect x="0" y="236" width="400" height="44" fill={MARINHO_ESCURO} />
      <Pessoa x={120} y={236} carregando />
    </>
  ),
  empresas: () => (
    <>
      <path d="M160 150 C 190 90, 210 80, 240 80" fill="none" stroke={AMARELO} strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      <path d="M160 190 C 200 220, 240 220, 280 205" fill="none" stroke={AMARELO} strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      <rect x="0" y="236" width="400" height="44" fill={MARINHO_ESCURO} />
      <Predio x={40} y={116} />
      <Caminhao x={236} y={40} escala={0.6} />
      <Pessoa x={286} y={236} prancheta />
      <Pessoa x={352} y={236} carregando />
    </>
  ),
  ajudantes: () => (
    <>
      <Estante x={14} y={60} />
      <Calendario x={262} y={40} />
      <rect x="0" y="236" width="400" height="44" fill={MARINHO_ESCURO} />
      <Caixas x={150} y={236} />
      <Pessoa x={110} y={236} carregando />
    </>
  ),
  motoristaSemVeiculo: () => (
    <>
      <Predio x={290} y={116} />
      <Cnh x={30} y={40} />
      <Estrada />
      <Caminhao x={36} y={150} escala={0.85} />
      <Pessoa x={252} y={252} prancheta />
    </>
  ),
  sobre: () => (
    <>
      <path d="M200 120 C 150 120, 120 150, 90 170" fill="none" stroke={AMARELO} strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      <path d="M245 140 C 280 160, 300 190, 318 205" fill="none" stroke={AMARELO} strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
      <rect x="0" y="236" width="400" height="44" fill={MARINHO_ESCURO} />
      <Predio x={160} y={30} />
      <Caminhao x={8} y={166} escala={0.55} />
      <Pessoa x={300} y={236} carregando />
      <Pessoa x={350} y={236} prancheta />
    </>
  ),
  plataforma: () => (
    <>
      <Estrada />
      <Caminhao x={20} y={146} escala={0.85} />
      <Caixas x={262} y={236} />
      <Pessoa x={232} y={236} carregando />
      <Pino x={330} y={90} />
      <Pino x={70} y={100} cor="#ffffff" />
      <path d="M70 80 C 150 20, 260 20, 330 70" fill="none" stroke={AMARELO} strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" />
    </>
  ),
};

export function Cena({ cena, className = '' }: { cena: CenaId; className?: string }) {
  const Conteudo = CENAS[cena];
  return (
    <svg
      viewBox="0 0 400 280"
      role="img"
      aria-label={TEXTO_ALTERNATIVO[cena]}
      className={className}
      preserveAspectRatio="xMidYMid meet"
      data-cena={cena}
    >
      <Fundo altura={280} />
      <Conteudo />
    </svg>
  );
}

/** Ilustração do topo das páginas: grande no computador, compacta no celular. */
export function IlustracaoHero({ cena }: { cena: CenaId }) {
  return (
    <div className="fg-surgir w-full">
      <Cena cena={cena} className="mx-auto h-auto w-full max-w-sm rounded-[1.75rem] shadow-2xl ring-1 ring-white/10 lg:max-w-none" />
    </div>
  );
}

// ---------- veículos das 7 categorias ----------

export function IconeVeiculo({ categoria, className = '' }: { categoria: string; className?: string }) {
  const roda = (cx: number) => (
    <g key={cx}>
      <circle cx={cx} cy="40" r="6" fill={MARINHO} />
      <circle cx={cx} cy="40" r="2.5" fill="#ffffff" />
    </g>
  );
  const desenhos: Record<string, JSX.Element> = {
    moto: (
      <>
        <path d="M40 38 l8 -12 h10 l6 6 h-8 l-6 6 z" fill={MARINHO} />
        <rect x="46" y="20" width="10" height="8" rx="2" fill={AMARELO} />
        {roda(36)}{roda(66)}
      </>
    ),
    carro: (
      <>
        <path d="M24 38 v-8 l10 -10 h24 l12 10 h8 v8 z" fill={MARINHO} />
        <path d="M37 22 h9 v8 h-17 z M50 22 h7 l8 8 h-15 z" fill={NEVOA} />
        {roda(34)}{roda(68)}
      </>
    ),
    utilitarios: (
      <>
        <path d="M20 38 v-22 h40 l12 10 h8 v12 z" fill={MARINHO} />
        <path d="M62 19 l8 7 h-8 z" fill={NEVOA} />
        <rect x="20" y="30" width="40" height="3" fill={AMARELO} />
        {roda(32)}{roda(70)}
      </>
    ),
    toco: (
      <>
        <rect x="14" y="12" width="48" height="24" rx="2" fill={MARINHO} />
        <path d="M64 18 h10 l8 10 v10 h-18 z" fill={AMARELO} />
        <rect x="12" y="36" width="72" height="3" fill={MARINHO} />
        {roda(26)}{roda(74)}
      </>
    ),
    truck: (
      <>
        <rect x="8" y="10" width="56" height="26" rx="2" fill={MARINHO} />
        <path d="M66 16 h10 l8 10 v12 h-18 z" fill={AMARELO} />
        <rect x="6" y="36" width="80" height="3" fill={MARINHO} />
        {roda(18)}{roda(32)}{roda(76)}
      </>
    ),
    carreta: (
      <>
        <rect x="2" y="10" width="66" height="26" rx="2" fill={MARINHO} />
        <path d="M72 16 h10 l8 10 v12 h-18 z" fill={AMARELO} />
        <rect x="2" y="36" width="88" height="3" fill={MARINHO} />
        {roda(12)}{roda(24)}{roda(36)}{roda(80)}
      </>
    ),
    bitrem: (
      <>
        <rect x="0" y="12" width="34" height="24" rx="2" fill={MARINHO} />
        <rect x="37" y="12" width="34" height="24" rx="2" fill={MARINHO} />
        <path d="M74 16 h10 l8 10 v12 h-18 z" fill={AMARELO} />
        <rect x="0" y="36" width="92" height="3" fill={MARINHO} />
        {roda(8)}{roda(24)}{roda(46)}{roda(60)}{roda(84)}
      </>
    ),
  };
  return (
    <svg viewBox="0 0 92 48" aria-hidden="true" className={className} data-veiculo={categoria}>
      {desenhos[categoria] ?? desenhos.truck}
    </svg>
  );
}
