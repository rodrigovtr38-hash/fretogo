// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/ServicosEmpresas.tsx
// Etapa COM-4: página comercial /servicos, para quem contrata ajudantes.
// O mercado de Serviços ainda não existe (Fase 3): a página mostra o que já
// funciona (cadastro da empresa, equipe, documentos) e o ciclo previsto,
// com cada etapa marcada como "Disponível" ou "Em breve", sem link.
// =========================================================

import { Building2, CheckCircle2, Clock3, Truck } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from '../componentes/EstruturaPublica';
import { IlustracaoHero } from '../componentes/Ilustracoes';
import { DESTINOS, FUNCOES_SERVICOS } from '../conteudoHome';
import { CICLO_SERVICOS, HOJE_EMPRESA, PERGUNTAS_EMPRESA_SERVICOS } from '../conteudoServicos';
import { usePaginaPublica } from '../seo';
import { BotaoLink, Cartao, Perguntas, Selo } from '../../ui';

export default function ServicosEmpresas() {
  usePaginaPublica({
    titulo: 'Ajudantes e equipes para empresas | FRETOGO Serviços',
    descricao: 'Carga e descarga, conferência, separação de pedidos e mais. Cadastre a sua empresa no FRETOGO; a solicitação de ajudantes está em construção.',
    caminho: '/servicos',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-servicos" className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <div className="flex flex-wrap gap-2">
                <Selo tom="destaque">FRETOGO Serviços · para empresas</Selo>
                <Selo tom="embreve">Lançamento em breve</Selo>
              </div>
              <h1 id="titulo-servicos" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Ajudantes e equipes para a sua operação, com a mesma conta dos fretes.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                A solicitação de ajudantes está em construção. A sua empresa já pode criar o cadastro, marcar o módulo Serviços e organizar a equipe.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="principal" tamanho="grande">Cadastrar minha empresa</BotaoLink>
                <BotaoLink to="/servicos#como-vai-funcionar" variante="contorno" tom="escuro" tamanho="grande">Como vai funcionar</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="servicos" />
          </div>
        </section>

        <section aria-labelledby="funcoes-servicos" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="funcoes-servicos" sobretitulo="Atividades" titulo="Funções que os prestadores já cadastram" texto="São as funções do perfil do prestador. A lista pode crescer conforme a demanda das empresas." />
            <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {FUNCOES_SERVICOS.map(f => (
                <li key={f} className="flex items-center rounded-2xl border border-slate-200 bg-white p-4 font-bold text-marinho">{f}</li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="como-vai-funcionar" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="como-vai-funcionar" sobretitulo="Do pedido ao pagamento" titulo="Como vai funcionar" texto="O ciclo completo do mercado de Serviços. Só o cadastro já está disponível; as outras etapas chegam nas próximas versões." />
            <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {CICLO_SERVICOS.map((e, i) => (
                <li key={e.titulo}>
                  <Cartao como="article" className="h-full">
                    <div className="flex items-start justify-between gap-3">
                      <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marinho-100 font-bold text-marinho">{i + 1}</span>
                      {e.disponivel ? <Selo tom="ok">Disponível</Selo> : <Selo tom="embreve">Em breve</Selo>}
                    </div>
                    <h3 className="mt-4 font-bold text-marinho">{e.titulo}</h3>
                    <p className="mt-1 text-sm text-slate-600">{e.texto}</p>
                  </Cartao>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="hoje-empresa" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <TituloSecao id="hoje-empresa" sobretitulo="Já disponível" titulo="O que a sua empresa pode fazer hoje" texto="Deixe o cadastro pronto: quando a solicitação de ajudantes abrir, a empresa e a equipe já estarão analisadas." />
              <div className="mt-8"><BotaoLink to={DESTINOS.cadastrarEmpresa} variante="secundario">Cadastrar minha empresa</BotaoLink></div>
            </div>
            <ol className="flex flex-col gap-6">
              {HOJE_EMPRESA.map((p, i) => <Passo key={p.titulo} numero={i + 1} titulo={p.titulo} texto={p.texto} />)}
            </ol>
          </div>
        </section>

        <section aria-labelledby="conta-unica" className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="conta-unica" sobretitulo="Conta única" titulo="Um cadastro, dois mercados" />
            <ul className="mt-10 grid gap-4 md:grid-cols-3">
              <li>
                <Cartao className="h-full">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Building2 size={22} /></span>
                  <h3 className="mt-4 font-bold text-marinho">Contrata e presta</h3>
                  <p className="mt-1 text-sm text-slate-600">A mesma empresa pode contratar ajudantes e também oferecer a própria equipe para outras empresas.</p>
                </Cartao>
              </li>
              <li>
                <Cartao className="h-full">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Truck size={22} /></span>
                  <h3 className="mt-4 font-bold text-marinho">Fretes no mesmo lugar</h3>
                  <p className="mt-1 text-sm text-slate-600">Quem já publica fretes usa a mesma conta e a mesma equipe.</p>
                  <div className="mt-4"><BotaoLink to={DESTINOS.paginaFretes} variante="fantasma">Conhecer Fretes</BotaoLink></div>
                </Cartao>
              </li>
              <li>
                <Cartao className="h-full">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><CheckCircle2 size={22} /></span>
                  <h3 className="mt-4 font-bold text-marinho">Regras separadas</h3>
                  <p className="mt-1 text-sm text-slate-600">Valores, contratos e pagamentos de Serviços são próprios e não se misturam com os de Fretes.</p>
                </Cartao>
              </li>
            </ul>
          </div>
        </section>

        <section aria-labelledby="perguntas-servicos" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <TituloSecao id="perguntas-servicos" sobretitulo="Dúvidas" titulo="Perguntas sobre Serviços" />
            <div className="mt-8"><Perguntas itens={PERGUNTAS_EMPRESA_SERVICOS} /></div>
          </div>
        </section>

        <section aria-labelledby="chamada-servicos" className="px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="chamada-servicos" className="flex items-center gap-2 font-titulo text-3xl font-bold"><Clock3 size={28} aria-hidden="true" /> Saia na frente</h2>
              <p className="mt-2 text-marinho-100">Cadastre a empresa agora e esteja pronto quando a solicitação de ajudantes abrir.</p>
            </div>
            <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="principal" tamanho="grande">Cadastrar minha empresa</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
