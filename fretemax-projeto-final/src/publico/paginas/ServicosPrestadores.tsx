// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/ServicosPrestadores.tsx
// Etapa COM-4: página comercial /servicos/prestadores, para quem presta serviço.
// O perfil do prestador e o envio de documentos existem (etapa 1.4); o feed de
// serviços e a candidatura são da Fase 3 e aparecem "Em breve", sem link.
// A empresa prestadora usa o cadastro da empresa ("Presta serviços").
// =========================================================

import { Building2, HardHat, ShieldCheck } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from '../componentes/EstruturaPublica';
import { DemoPerfilPrestador } from '../componentes/Demonstracoes';
import { IlustracaoHero } from '../componentes/Ilustracoes';
import { DESTINOS, FUNCOES_SERVICOS } from '../conteudoHome';
import { PASSOS_PRESTADOR, PERFIL_PRESTADOR, PERGUNTAS_PRESTADOR } from '../conteudoServicos';
import { usePaginaPublica } from '../seo';
import { BotaoLink, Cartao, Perguntas, Selo } from '../../ui';

export default function ServicosPrestadores() {
  usePaginaPublica({
    titulo: 'Trabalhe como ajudante ou com a sua equipe | FRETOGO Serviços',
    descricao: 'Crie o seu perfil com funções, região, distância e dias disponíveis. Autônomo ou por empresa prestadora. As oportunidades de serviço estão em construção.',
    caminho: '/servicos/prestadores',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-prestadores" className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <Selo tom="destaque">FRETOGO Serviços · para prestadores</Selo>
              <h1 id="titulo-prestadores" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Serviços perto de você, do jeito que você trabalha.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                Crie o seu perfil com as funções, a região, a distância e os dias em que pode trabalhar. As oportunidades de serviço estão em construção; com o perfil analisado, você já estará pronto.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.perfilPrestador} variante="principal" tamanho="grande">Criar meu perfil</BotaoLink>
                <BotaoLink to={DESTINOS.cadastrarEmpresaPrestadora} variante="contorno" tom="escuro" tamanho="grande">Sou empresa prestadora</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="prestadores" />
          </div>
        </section>

        <section aria-labelledby="perfil-prestador" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="perfil-prestador" sobretitulo="Seu perfil" titulo="Você define onde e quando trabalha" texto="Esses dados vão servir para mostrar só os serviços que combinam com você." />
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {PERFIL_PRESTADOR.map(p => (
                <li key={p.titulo}>
                  <Cartao className="h-full">
                    <h3 className="font-bold text-marinho">{p.titulo}</h3>
                    <p className="mt-1 text-sm text-slate-600">{p.texto}</p>
                  </Cartao>
                </li>
              ))}
            </ul>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Funções disponíveis no perfil">
              {FUNCOES_SERVICOS.map(f => (
                <li key={f} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm font-semibold text-marinho">{f}</li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="como-comecar-prestador" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <TituloSecao id="como-comecar-prestador" sobretitulo="Passo a passo" titulo="Como começar" texto="Leva poucos minutos. Tenha um documento com foto para fotografar." />
              <div className="mt-8"><BotaoLink to={DESTINOS.perfilPrestador} variante="secundario">Criar meu perfil</BotaoLink></div>
              <div className="mt-10"><DemoPerfilPrestador /></div>
            </div>
            <ol className="flex flex-col gap-6">
              {PASSOS_PRESTADOR.map((p, i) => <Passo key={p.titulo} numero={i + 1} titulo={p.titulo} texto={p.texto} />)}
            </ol>
          </div>
        </section>

        <section aria-labelledby="formas-atuar" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="formas-atuar" sobretitulo="Como atuar" titulo="Sozinho ou com a sua equipe" />
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Cartao className="h-full">
                <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><HardHat size={22} /></span>
                <h3 className="mt-4 font-bold text-marinho">Autônomo</h3>
                <p className="mt-1 text-sm text-slate-600">Você cria o seu perfil e atua por conta própria. Não precisa de CNPJ para se cadastrar.</p>
                <div className="mt-4"><BotaoLink to={DESTINOS.perfilPrestador} variante="fantasma">Criar meu perfil</BotaoLink></div>
              </Cartao>
              <Cartao className="h-full">
                <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Building2 size={22} /></span>
                <h3 className="mt-4 font-bold text-marinho">Empresa prestadora</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Cadastre a empresa marcando &quot;Presta serviços&quot; e monte a equipe. Cada pessoa da equipe cria o próprio perfil e escolhe atuar pela empresa.
                </p>
                <div className="mt-4"><BotaoLink to={DESTINOS.cadastrarEmpresaPrestadora} variante="fantasma">Cadastrar empresa prestadora</BotaoLink></div>
              </Cartao>
            </div>
          </div>
        </section>

        <section aria-labelledby="analise-prestador" className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="analise-prestador" sobretitulo="Segurança" titulo="O que acontece depois do cadastro" />
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Cartao como="article" className="h-full">
                <div className="flex items-start justify-between gap-3">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><ShieldCheck size={22} /></span>
                  <Selo tom="ok">Disponível</Selo>
                </div>
                <h3 className="mt-4 font-bold text-marinho">Análise da Torre de Controle</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Os documentos ficam em área privada e só a Torre consegue abrir. Ela aprova ou explica o que falta. Nenhum documento é exigência legal enquanto a lista não for validada pelo jurídico.
                </p>
              </Cartao>
              <Cartao como="article" className="h-full">
                <div className="flex items-start justify-between gap-3">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><HardHat size={22} /></span>
                  <Selo tom="embreve">Em breve</Selo>
                </div>
                <h3 className="mt-4 font-bold text-marinho">Oportunidades de serviço</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Serviços compatíveis com a sua região, distância, funções e dias, candidatura, confirmação, registro de chegada e saída e pagamento. Tudo isso está em construção.
                </p>
              </Cartao>
            </div>
          </div>
        </section>

        <section aria-labelledby="perguntas-prestador" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <TituloSecao id="perguntas-prestador" sobretitulo="Dúvidas" titulo="Perguntas de prestadores" />
            <div className="mt-8"><Perguntas itens={PERGUNTAS_PRESTADOR} /></div>
          </div>
        </section>

        <section aria-labelledby="chamada-prestador" className="px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="chamada-prestador" className="font-titulo text-3xl font-bold">Deixe o seu perfil pronto</h2>
              <p className="mt-2 text-marinho-100">Crie o perfil e envie os documentos para a análise da Torre de Controle.</p>
            </div>
            <BotaoLink to={DESTINOS.perfilPrestador} variante="principal" tamanho="grande">Criar meu perfil</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
