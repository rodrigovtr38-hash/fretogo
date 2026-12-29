// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/ServicosEmpresas.tsx
// Etapa COM-4: página comercial /servicos, para quem contrata ajudantes e
// motoristas sem veículo. COM-7: os três mercados e a situação de cada etapa
// vêm de src/publico/disponibilidade.ts (nenhum selo escrito à mão).
// =========================================================

import { Building2, CheckCircle2, Clock3, IdCard, Truck } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from '../componentes/EstruturaPublica';
import { IlustracaoHero } from '../componentes/Ilustracoes';
import { LegendaDisponibilidade, SeloDisponibilidade, TresMercados } from '../componentes/Disponibilidade';
import { DESTINOS, FUNCOES_SERVICOS } from '../conteudoHome';
import { CICLO_SERVICOS, HOJE_EMPRESA, PERGUNTAS_EMPRESA_SERVICOS } from '../conteudoServicos';
import { usePaginaPublica } from '../seo';
import { BotaoLink, Cartao, Perguntas, Selo } from '../../ui';

export default function ServicosEmpresas() {
  usePaginaPublica({
    titulo: 'Ajudantes e motoristas sem veículo para empresas | FRETOGO Serviços',
    descricao: 'Contrate ajudantes operacionais e motoristas sem veículo por diária, com a mesma conta dos fretes. Vagas, candidatos, contrato digital e presença com foto e PIN, em homologação.',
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
                <SeloDisponibilidade funcionalidade="servico-publicar" />
              </div>
              <h1 id="titulo-servicos" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Ajudantes e motoristas para a sua operação, com a mesma conta dos fretes.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                Publique a vaga com datas, turno e diária, receba candidatos compatíveis, assine o contrato digital e acompanhe a chegada de cada pessoa. Essas etapas já foram desenvolvidas e estão em homologação; o documento fiscal e o pagamento ainda estão em desenvolvimento.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="principal" tamanho="grande">Cadastrar minha empresa</BotaoLink>
                <BotaoLink to="/servicos#como-vai-funcionar" variante="contorno" tom="escuro" tamanho="grande">Como vai funcionar</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="servicos" />
          </div>
        </section>

        <TresMercados />

        <section aria-labelledby="funcoes-servicos" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="funcoes-servicos" sobretitulo="Ajudantes" titulo="Funções que os ajudantes cadastram" texto="São as funções do perfil do ajudante. A lista pode crescer conforme a demanda das empresas." />
            <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {FUNCOES_SERVICOS.map(f => (
                <li key={f} className="flex items-center rounded-2xl border border-slate-200 bg-white p-4 font-bold text-marinho">{f}</li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="motoristas-sem-veiculo" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
            <div>
              <TituloSecao id="motoristas-sem-veiculo" sobretitulo="Motoristas sem veículo" titulo="Motorista para dirigir o veículo da sua empresa" texto="Você informa o veículo da sua frota e o servidor calcula a CNH exigida. Só motoristas com a CNH analisada pela Torre e da categoria certa veem a vaga." />
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <SeloDisponibilidade funcionalidade="servico-perfil-motorista" />
                <span className="text-sm text-slate-600">Cadastro do motorista, vaga, candidatura e contrato.</span>
              </div>
            </div>
            <Cartao como="article">
              <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><IdCard size={22} /></span>
              <h3 className="mt-4 font-bold text-marinho">Diferente do transportador</h3>
              <p className="mt-1 text-sm text-slate-600">O motorista sem veículo trabalha por diária no veículo da empresa. O transportador trabalha com o próprio veículo e recebe por viagem, no mercado de Fretes.</p>
              <div className="mt-4"><BotaoLink to={DESTINOS.paginaFretes} variante="fantasma">Conhecer Fretes</BotaoLink></div>
            </Cartao>
          </div>
        </section>

        <section aria-labelledby="como-vai-funcionar" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="como-vai-funcionar" sobretitulo="Da vaga ao pagamento" titulo="Como funciona a contratação por período" texto="O mesmo ciclo para ajudantes e motoristas sem veículo. Cada etapa mostra a sua situação hoje." />
            <LegendaDisponibilidade />
            <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {CICLO_SERVICOS.map((e, i) => (
                <li key={e.titulo}>
                  <Cartao como="article" className="h-full">
                    <div className="flex items-start justify-between gap-3">
                      <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marinho-100 font-bold text-marinho">{i + 1}</span>
                      <SeloDisponibilidade funcionalidade={e.funcionalidade} />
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
              <TituloSecao id="hoje-empresa" sobretitulo="Primeiros passos" titulo="Como a sua empresa começa" texto="Tudo começa pelo cadastro da empresa, que serve para os três mercados. Ele também está em homologação e abre junto com a nova plataforma." />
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
              <p className="mt-2 text-marinho-100">Comece pelo cadastro da empresa: o mesmo serve para fretes, motoristas sem veículo e ajudantes.</p>
            </div>
            <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="principal" tamanho="grande">Cadastrar minha empresa</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
