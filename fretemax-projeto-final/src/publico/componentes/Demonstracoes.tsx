// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/Demonstracoes.tsx
// Etapa COM-6: demonstrações visuais do que o app já faz.
//
// - Desenhos de tela (moldura de celular), não capturas: mostram só etapas
//   que existem hoje. Nada aqui chama o Firebase, grava ou paga.
// - Rotulados como ilustração; os campos de exemplo não são dados reais.
// - A etapa ativa avança sozinha a cada 2,2 s; com "reduzir movimento" no
//   aparelho, todas as etapas aparecem de uma vez, sem animação.
// =========================================================

import { useEffect, useState, type ReactNode } from 'react';
import { Camera, CheckCircle2, CreditCard, KeyRound, MapPinned, Truck } from 'lucide-react';
import { FUNCOES_PRESTADOR, NOME_DIA, NOME_FUNCAO, NOME_TRANSPORTE, DIAS_SEMANA } from '../../lib/prestador';
import { IconeVeiculo } from './Ilustracoes';

const INTERVALO_MS = 2200;

function prefereMenosMovimento(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Etapas reais do frete rápido (pagamento antecipado, aceite, PIN, mapa, foto). */
export const ETAPAS_VIAGEM = Object.freeze([
  { id: 'pago', titulo: 'Pagamento aprovado', texto: 'O frete vai para os motoristas da categoria.', icone: CreditCard },
  { id: 'aceito', titulo: 'Motorista aceitou', texto: 'Peso conferido com a capacidade do veículo.', icone: Truck },
  { id: 'coleta', titulo: 'Coleta com PIN', texto: 'O código confirma que a carga saiu.', icone: KeyRound },
  { id: 'rota', titulo: 'Em rota', texto: 'A empresa acompanha pelo mapa.', icone: MapPinned },
  { id: 'entrega', titulo: 'Entregue', texto: 'PIN de entrega e foto do comprovante.', icone: Camera },
] as const);

function useEtapaAtual(total: number): { atual: number; estatico: boolean } {
  const [estatico] = useState(prefereMenosMovimento);
  const [atual, setAtual] = useState(0);
  useEffect(() => {
    if (estatico) return undefined;
    const id = window.setInterval(() => setAtual(i => (i + 1) % total), INTERVALO_MS);
    return () => window.clearInterval(id);
  }, [estatico, total]);
  return { atual: estatico ? total - 1 : atual, estatico };
}

function MolduraCelular({ titulo, children, legenda }: { titulo: string; children: ReactNode; legenda: string }) {
  return (
    <figure className="mx-auto w-full max-w-[19rem]">
      <div className="rounded-[2.5rem] bg-marinho-950 p-3 shadow-2xl ring-1 ring-black/10">
        <div className="overflow-hidden rounded-[2rem] bg-white">
          <div className="flex items-center justify-between bg-marinho px-5 pb-3 pt-4 text-white">
            <span className="font-titulo text-sm font-bold">FRETOGO</span>
            <span className="text-xs text-marinho-100">{titulo}</span>
          </div>
          <div className="min-h-[22rem] bg-nevoa p-4">{children}</div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-slate-500">{legenda}</figcaption>
    </figure>
  );
}

export function DemoViagem() {
  const { atual, estatico } = useEtapaAtual(ETAPAS_VIAGEM.length);
  return (
    <MolduraCelular titulo="Acompanhar frete" legenda="Ilustração das etapas de um frete no app. Os dados são de exemplo.">
      <div className="rounded-2xl bg-white p-3 shadow-sm">
        <div className="flex items-center gap-3">
          <IconeVeiculo categoria="truck" className="h-8 w-14 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-marinho">Origem → Destino</p>
            <p className="text-xs text-slate-500">Truck · até 12 t</p>
          </div>
        </div>
      </div>
      <ol className="mt-4 flex flex-col gap-2" aria-label="Etapas do frete">
        {ETAPAS_VIAGEM.map((e, i) => {
          const feita = i < atual || (estatico && i <= atual);
          const ativa = i === atual && !estatico;
          const Icone = e.icone;
          return (
            <li
              key={e.id}
              aria-current={ativa ? 'step' : undefined}
              className={`flex items-start gap-3 rounded-xl border p-2.5 transition-colors duration-300 fg-sem-movimento-reduzido ${ativa ? 'border-amarelo bg-amarelo-claro' : 'border-transparent bg-white'}`}
            >
              <span aria-hidden="true" className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${feita ? 'bg-marinho text-white' : ativa ? 'bg-amarelo text-marinho' : 'bg-marinho-100 text-marinho'}`}>
                {feita ? <CheckCircle2 size={16} /> : <Icone size={15} />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-marinho">{e.titulo}</span>
                <span className="block text-xs text-slate-600">{e.texto}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </MolduraCelular>
  );
}

/** Perfil do prestador com as opções reais de src/lib/prestador.ts. */
export function DemoPerfilPrestador() {
  const funcoesMarcadas = new Set<string>(['carga_descarga', 'conferente']);
  const diasMarcados = new Set<string>(['seg', 'ter', 'qua', 'sex']);
  return (
    <MolduraCelular titulo="Meu perfil" legenda="Ilustração do perfil do prestador. As opções são as do app; as marcações são de exemplo.">
      <section className="rounded-2xl bg-white p-3 shadow-sm">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Funções</h3>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {FUNCOES_PRESTADOR.map(f => (
            <li key={f} className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${funcoesMarcadas.has(f) ? 'border-marinho bg-marinho text-white' : 'border-slate-200 text-slate-600'}`}>
              {NOME_FUNCAO[f]}
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-3 rounded-2xl bg-white p-3 shadow-sm">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Dias disponíveis</h3>
        <ul className="mt-2 grid grid-cols-7 gap-1">
          {DIAS_SEMANA.map(d => (
            <li key={d} className={`rounded-lg py-1.5 text-center text-[11px] font-bold ${diasMarcados.has(d) ? 'bg-amarelo text-marinho' : 'bg-nevoa text-slate-500'}`}>
              {NOME_DIA[d].slice(0, 3)}
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-3 rounded-2xl bg-white p-3 shadow-sm">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Como chego ao serviço</h3>
        <p className="mt-1 text-sm font-semibold text-marinho">{NOME_TRANSPORTE.proprio}</p>
      </section>
      <p className="mt-3 rounded-xl bg-marinho-100 p-2.5 text-xs text-marinho">Perfil enviado para análise da Torre de Controle.</p>
    </MolduraCelular>
  );
}
