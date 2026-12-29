// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/Disponibilidade.tsx
// Etapa COM-7: selo de situação de um recurso e a seção dos três mercados.
// O selo vem sempre de src/publico/disponibilidade.ts, nunca escrito à mão.
// =========================================================

import { Building2, IdCard, HardHat, Truck } from 'lucide-react';
import { TituloSecao } from './EstruturaPublica';
import { EXPLICACAO_SELO, FUNCIONALIDADES, seloDe, type SeloPublico } from '../disponibilidade';
import { TRES_MERCADOS } from '../conteudoServicos';
import { BotaoLink, Cartao, Selo } from '../../ui';

const TOM: Readonly<Record<SeloPublico, 'ok' | 'homologacao' | 'embreve'>> = { 'Disponível': 'ok', 'Em homologação': 'homologacao', 'Em breve': 'embreve' };

export function SeloDisponibilidade({ funcionalidade }: { funcionalidade: string }) {
  const selo = seloDe(funcionalidade);
  return <span title={EXPLICACAO_SELO[selo]}><Selo tom={TOM[selo]}>{selo}</Selo></span>;
}

/** Só os selos que alguma funcionalidade usa hoje (sem "Disponível" enquanto nada estiver em produção). */
export function selosEmUso(): SeloPublico[] {
  const usados = new Set(FUNCIONALIDADES.map(f => seloDe(f.id)));
  return (Object.keys(TOM) as SeloPublico[]).filter(s => usados.has(s));
}

/** Legenda dos selos, para quem lê a página pela primeira vez. */
export function LegendaDisponibilidade() {
  return (
    <ul aria-label="O que cada selo quer dizer" className="mt-6 flex flex-col gap-2 text-sm text-slate-600 sm:flex-row sm:flex-wrap sm:gap-x-6">
      {selosEmUso().map(s => (
        <li key={s} className="flex items-start gap-2"><span className="shrink-0 whitespace-nowrap"><Selo tom={TOM[s]}>{s}</Selo></span> <span>{EXPLICACAO_SELO[s]}</span></li>
      ))}
    </ul>
  );
}

const ICONE = { ajudantes: HardHat, 'motoristas-sem-veiculo': IdCard, transportadores: Truck } as const;

/** Os três mercados lado a lado: o que é, o modelo e os dois caminhos (empresa e profissional). */
export function TresMercados({ id = 'tres-mercados' }: { id?: string }) {
  return (
    <section aria-labelledby={id} className="py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <TituloSecao
          id={id}
          sobretitulo="Um ecossistema"
          titulo="Empresas, profissionais e transportadores na mesma plataforma"
          texto="A mesma conta da empresa contrata nos três mercados. Cada profissional tem o seu cadastro, a sua análise e as suas oportunidades, sem misturar uma atividade com a outra."
        />
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {TRES_MERCADOS.map(m => {
            const Icone = ICONE[m.id as keyof typeof ICONE] ?? Building2;
            return (
              <li key={m.id}>
                <Cartao como="article" className="flex h-full flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Icone size={22} /></span>
                    <SeloDisponibilidade funcionalidade={m.funcionalidade} />
                  </div>
                  <p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">{m.modelo}</p>
                  <h3 className="mt-1 font-bold text-marinho">{m.titulo}</h3>
                  <p className="mt-1 flex-1 text-sm text-slate-600">{m.texto}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <BotaoLink to={m.empresa.para} variante="secundario">{m.empresa.rotulo}</BotaoLink>
                    <BotaoLink to={m.profissional.para} variante="fantasma">{m.profissional.rotulo}</BotaoLink>
                  </div>
                </Cartao>
              </li>
            );
          })}
        </ul>
        <LegendaDisponibilidade />
      </div>
    </section>
  );
}
