// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/FretesEmpresas.tsx
// Etapa COM-3: página comercial /fretes, para quem envia cargas.
// Os botões levam ao fluxo real (/cliente) e ao cadastro da empresa.
// =========================================================

import { Building2, CheckCircle2, Clock3, Truck } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from '../componentes/EstruturaPublica';
import { DemoViagem } from '../componentes/Demonstracoes';
import { IconeVeiculo, IlustracaoHero } from '../componentes/Ilustracoes';
import { SeloDisponibilidade } from '../componentes/Disponibilidade';
import { CATEGORIAS_VEICULO, DESTINOS, formatarPeso } from '../conteudoHome';
import { ACOMPANHAMENTO, PASSOS_EMPRESA, PERGUNTAS_EMPRESA } from '../conteudoFretes';
import { usePaginaPublica } from '../seo';
import { BotaoLink, Cartao, Perguntas, Selo } from '../../ui';

export default function FretesEmpresas() {
  usePaginaPublica({
    titulo: 'Fretes para empresas | FRETOGO',
    descricao: 'Publique o frete, veja o preço na hora, pague pelo Mercado Pago e acompanhe a entrega com mapa, PIN e foto. Do carro ao bitrem.',
    caminho: '/fretes',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-fretes" className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <Selo tom="destaque">FRETOGO Fretes · para empresas</Selo>
              <h1 id="titulo-fretes" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Envie a sua carga com preço na hora e entrega confirmada.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                Do documento que vai de moto à carga que precisa de bitrem. Você publica, paga pelo Mercado Pago e acompanha até a entrega.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.publicarFrete} variante="principal" tamanho="grande">Publicar frete</BotaoLink>
                <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="contorno" tom="escuro" tamanho="grande">Cadastrar minha empresa</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="fretes" />
          </div>
        </section>

        <section aria-labelledby="como-publicar" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
            <div className="flex flex-col gap-10">
              <TituloSecao id="como-publicar" sobretitulo="Passo a passo" titulo="Como publicar um frete" texto="Sem cotação por telefone e sem procurar motorista em grupo de mensagem." />
              <DemoViagem />
            </div>
            <ol className="flex flex-col gap-6">
              {PASSOS_EMPRESA.map((p, i) => <Passo key={p.titulo} numero={i + 1} titulo={p.titulo} texto={p.texto} />)}
            </ol>
          </div>
        </section>

        <section aria-labelledby="modalidades" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="modalidades" sobretitulo="Modalidades" titulo="Como o frete chega ao motorista" />
            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              <Cartao como="article" className="border-marinho">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-xl font-bold text-marinho"><Truck size={22} aria-hidden="true" /> Frete rápido</h3>
                  <SeloDisponibilidade funcionalidade="frete-publicar" />
                </div>
                <ul className="mt-5 flex flex-col gap-3 text-sm text-slate-700">
                  {['Preço calculado pela plataforma, sem negociação.', 'Pagamento antes de o frete ir para os motoristas.', 'Oferecido aos motoristas aprovados da categoria certa.', 'O primeiro motorista compatível que aceitar leva o frete.'].map(t => (
                    <li key={t} className="flex gap-2"><CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-marinho" />{t}</li>
                  ))}
                </ul>
                <div className="mt-6"><BotaoLink to={DESTINOS.publicarFrete} variante="secundario">Publicar frete rápido</BotaoLink></div>
              </Cartao>
              <Cartao como="article">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="flex items-center gap-2 text-xl font-bold text-marinho"><Clock3 size={22} aria-hidden="true" /> Mural de cargas</h3>
                  <SeloDisponibilidade funcionalidade="frete-mural" />
                </div>
                <p className="mt-5 text-sm text-slate-700">
                  Para cargas que pedem negociação: a empresa publica, os motoristas compatíveis mostram interesse ou enviam proposta, e a empresa escolhe com quem fechar. Ainda em desenvolvimento e não aceita publicações.
                </p>
              </Cartao>
            </div>
          </div>
        </section>

        <section aria-labelledby="categorias" className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="categorias" sobretitulo="Veículos" titulo="Sete categorias, do leve ao pesado" texto="O peso da carga é conferido contra a capacidade da categoria antes de o motorista aceitar." />
            <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {CATEGORIAS_VEICULO.map(c => (
                <li key={c.id} className="fg-elevar flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
                  <IconeVeiculo categoria={c.id} className="mb-3 h-10 w-full max-w-[5.5rem]" />
                  <span className="font-bold text-marinho">{c.nome}</span>
                  <span className="mt-1 text-sm font-semibold text-slate-700">{formatarPeso(c.pesoMaxKg)}</span>
                  <span className="mt-2 text-xs text-slate-500">{c.exemplo}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="acompanhamento" className="bg-marinho py-16 text-white sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao claro id="acompanhamento" sobretitulo="Depois de publicar" titulo="O que você acompanha" />
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {ACOMPANHAMENTO.map(a => (
                <li key={a.titulo} className="rounded-2xl border border-white/15 bg-white/5 p-5">
                  <h3 className="font-bold text-amarelo">{a.titulo}</h3>
                  <p className="mt-2 text-sm text-marinho-100">{a.texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="empresa-equipe" className="py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
            <TituloSecao id="empresa-equipe" sobretitulo="Para a sua equipe" titulo="Publique em nome da empresa" texto="Cadastre a empresa uma vez e convide a equipe. Cada pessoa tem um papel: dono, gestor e operador publicam fretes; o financeiro consulta. Os fretes ficam reunidos em nome da empresa." />
            <Cartao>
              <h3 className="flex items-center gap-2 font-bold text-marinho"><Building2 size={20} aria-hidden="true" /> Uma conta para os dois mercados</h3>
              <p className="mt-3 text-sm text-slate-600">A mesma empresa vai poder contratar ajudantes e equipes no FRETOGO Serviços, sem outro cadastro.</p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="secundario">Cadastrar minha empresa</BotaoLink>
                <BotaoLink to="/#servicos" variante="fantasma">Conhecer Serviços</BotaoLink>
              </div>
            </Cartao>
          </div>
        </section>

        <section aria-labelledby="perguntas-fretes" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <TituloSecao id="perguntas-fretes" sobretitulo="Dúvidas" titulo="Perguntas sobre fretes" />
            <div className="mt-8"><Perguntas itens={PERGUNTAS_EMPRESA} /></div>
          </div>
        </section>

        <section aria-labelledby="chamada-fretes" className="px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="chamada-fretes" className="font-titulo text-3xl font-bold">Tem uma carga para enviar?</h2>
              <p className="mt-2 text-marinho-100">Publique agora e veja o preço antes de pagar.</p>
            </div>
            <BotaoLink to={DESTINOS.publicarFrete} variante="principal" tamanho="grande">Publicar frete</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
