// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/PaginaProfissional.tsx
// Etapa UX-4a: modelo único das três páginas de profissional (ajudante,
// motorista sem veículo, transportador), no formato das páginas públicas da
// PX: apresentação, como você ganha, vantagens, 3 passos, o que você
// precisa, o que já funciona, outros perfis, perguntas e chamada final.
// O conteúdo vem de src/publico/conteudoProfissionais.ts.
// =========================================================

import type { ReactNode } from 'react';
import { BadgeCheck, CalendarDays, CheckCircle2, ClipboardCheck, Star, Truck } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from './EstruturaPublica';
import { IlustracaoHero } from './Ilustracoes';
import CartaoPerfil from './CartaoPerfil';
import { LegendaDisponibilidade, SeloDisponibilidade } from './Disponibilidade';
import { ORDEM_PROFISSIONAIS, PAGINAS_PROFISSIONAIS, type IdProfissional } from '../conteudoProfissionais';
import { DESTINOS } from '../conteudoHome';
import { usePaginaPublica } from '../seo';
import { BotaoLink, Cartao, Perguntas, Selo } from '../../ui';

const ICONES_VANTAGEM = [<BadgeCheck key="a" size={22} />, <CalendarDays key="b" size={22} />, <ClipboardCheck key="c" size={22} />, <Star key="d" size={22} />];

export default function PaginaProfissional({ perfil, extra }: { perfil: IdProfissional; extra?: ReactNode }) {
  const p = PAGINAS_PROFISSIONAIS[perfil];
  usePaginaPublica({ titulo: p.seo.titulo, descricao: p.seo.descricao, caminho: p.caminho });
  const id = (sufixo: string) => `${sufixo}-${p.id}`;
  const outros = ORDEM_PROFISSIONAIS.filter(o => o !== perfil);

  return (
    <EstruturaPublica>
      <main id="conteudo" data-perfil={p.id}>
        <section aria-labelledby={id('titulo')} className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <Selo tom="destaque">{p.selo}</Selo>
              <h1 id={id('titulo')} className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{p.titulo}</h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">{p.texto}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={p.principal.para} variante="principal" tamanho="grande">{p.principal.rotulo}</BotaoLink>
                <BotaoLink to={p.secundario.para} variante="contorno" tom="escuro" tamanho="grande">{p.secundario.rotulo}</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena={p.cena} />
          </div>
        </section>

        <section aria-labelledby={id('ganho')} className="bg-white py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <TituloSecao id={id('ganho')} sobretitulo={`${p.mercado} · ${p.ganho.modelo}`} titulo={p.ganho.titulo} />
            <ul className="flex flex-col gap-3">
              {p.ganho.itens.map(item => (
                <li key={item} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-nevoa p-4 text-slate-700">
                  <CheckCircle2 aria-hidden="true" size={20} className="mt-0.5 shrink-0 text-marinho" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby={id('vantagens')} className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id={id('vantagens')} sobretitulo="Por que o FRETOGO" titulo={`Feito para quem é ${p.nome.toLowerCase()}`} />
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {p.vantagens.map((v, i) => (
                <li key={v.titulo}>
                  <Cartao className="fg-elevar h-full">
                    <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho">{ICONES_VANTAGEM[i % ICONES_VANTAGEM.length]}</span>
                    <h3 className="mt-4 font-bold text-marinho">{v.titulo}</h3>
                    <p className="mt-1 text-sm text-slate-600">{v.texto}</p>
                  </Cartao>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby={id('como-comecar')} id={id('como-comecar')} className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <TituloSecao id={`${id('como-comecar')}-titulo`} sobretitulo="Em 3 passos" titulo={`Como se tornar ${p.nome.toLowerCase()} no FRETOGO`} />
              <div className="mt-8"><BotaoLink to={p.principal.para} variante="secundario">{p.principal.rotulo}</BotaoLink></div>
              <Cartao className="mt-10">
                <h3 className="font-bold text-marinho">O que você precisa</h3>
                <p className="mt-1 text-sm text-slate-600">{p.requisitos.texto}</p>
                <ul className="mt-3 flex flex-col gap-2" aria-label="O que você precisa">
                  {p.requisitos.itens.map(r => (
                    <li key={r} className="flex items-start gap-2 text-sm text-slate-700">
                      <CheckCircle2 aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-marinho" />{r}
                    </li>
                  ))}
                </ul>
              </Cartao>
            </div>
            <ol className="flex flex-col gap-6">
              {p.passos.map((s, i) => <Passo key={s.titulo} numero={i + 1} titulo={s.titulo} texto={s.texto} />)}
            </ol>
          </div>
        </section>

        {extra}

        <section aria-labelledby={id('recursos')} className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id={id('recursos')} sobretitulo="Situação de cada recurso" titulo="O que já funciona" texto="Atualizado a cada etapa. Nada aqui aparece como disponível antes da homologação no ambiente oficial." />
            <LegendaDisponibilidade />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2" aria-label="Recursos para este perfil">
              {p.recursos.map(r => (
                <li key={r.funcionalidade} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <span className="font-semibold text-marinho">{r.titulo}</span>
                  <SeloDisponibilidade funcionalidade={r.funcionalidade} />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby={id('outros')} className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id={id('outros')} sobretitulo="Outros perfis" titulo="Uma conta, várias atividades" texto="A mesma conta pode ter outras atividades, cada uma com o seu cadastro e as suas oportunidades." />
            <ul className="mt-10 grid gap-4 md:grid-cols-3">
              {outros.map(o => (
                <li key={o}>
                  <CartaoPerfil perfil={o} />
                </li>
              ))}
              <li>
                <Cartao className="flex h-full flex-col">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Truck size={22} /></span>
                  <h3 className="mt-4 font-bold text-marinho">Sou empresa</h3>
                  <p className="mt-1 flex-1 text-sm text-slate-600">Publique fretes e contrate motoristas e ajudantes com a mesma conta.</p>
                  <div className="mt-4"><BotaoLink to={DESTINOS.paginaEmpresas} variante="fantasma">Ver para empresas</BotaoLink></div>
                </Cartao>
              </li>
            </ul>
          </div>
        </section>

        <section aria-labelledby={id('perguntas')} className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <TituloSecao id={id('perguntas')} sobretitulo="Dúvidas" titulo="Perguntas frequentes" />
            <div className="mt-8"><Perguntas itens={p.perguntas} /></div>
          </div>
        </section>

        <section aria-labelledby={id('chamada')} className="px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id={id('chamada')} className="font-titulo text-3xl font-bold">{p.chamada.titulo}</h2>
              <p className="mt-2 text-marinho-100">{p.chamada.texto}</p>
            </div>
            <BotaoLink to={p.principal.para} variante="principal" tamanho="grande">{p.principal.rotulo}</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
