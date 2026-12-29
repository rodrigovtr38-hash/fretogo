// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/Empresas.tsx
// Etapa COM-5: página /empresas, a "conta única" para os dois mercados.
// Os papéis da equipe vêm de oQuePodeFazer (src/lib/empresa.ts), a mesma
// regra que a área da empresa usa, para a página nunca divergir do app.
// Fretes está disponível; Serviços aparece "Em breve" (sem promessa de recurso).
// =========================================================

import { Building2, HardHat, ShieldCheck, Truck, Users } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from '../componentes/EstruturaPublica';
import { IlustracaoHero } from '../componentes/Ilustracoes';
import { SeloDisponibilidade } from '../componentes/Disponibilidade';
import { DESTINOS } from '../conteudoHome';
import { usePaginaPublica } from '../seo';
import { oQuePodeFazer } from '../../lib/empresa';
import { PAPEIS_ORGANIZACAO } from '../../lib/permissoesOrganizacao';
import { BotaoLink, Cartao, Selo } from '../../ui';

const NOME_PAPEL: Record<(typeof PAPEIS_ORGANIZACAO)[number], string> = {
  dono: 'Dono',
  gestor: 'Gestor',
  operador: 'Operador',
  financeiro: 'Financeiro',
};

const PASSOS = [
  { titulo: 'Entre com a conta Google', texto: 'A pessoa que cria o cadastro vira dona da empresa no FRETOGO.' },
  { titulo: 'Cadastre a empresa', texto: 'Documento, nome, telefone e endereço. Marque se a empresa contrata, presta serviço ou as duas coisas, e os módulos que vai usar.' },
  { titulo: 'Monte a equipe', texto: 'Adicione quem já tem conta no FRETOGO e escolha o papel de cada um.' },
  { titulo: 'Envie os documentos', texto: 'A Torre de Controle analisa o cadastro. Enquanto isso, a publicação de fretes continua funcionando.' },
];

export default function Empresas() {
  usePaginaPublica({
    titulo: 'Conta da empresa | FRETOGO',
    descricao: 'Uma conta da empresa para publicar fretes e contratar ajudantes e motoristas sem veículo. Equipe com papéis, dados oficiais em cada publicação e análise da Torre de Controle.',
    caminho: '/empresas',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-empresas" className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <Selo tom="destaque">FRETOGO para empresas</Selo>
              <h1 id="titulo-empresas" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Uma conta da empresa para fretes e equipes.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                Cadastre a empresa uma vez, chame a equipe e use os mercados de que precisa. Cada frete publicado em nome da empresa leva os dados oficiais do cadastro.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="principal" tamanho="grande">Cadastrar minha empresa</BotaoLink>
                <BotaoLink to={DESTINOS.entrar} variante="contorno" tom="escuro" tamanho="grande">Já tenho conta</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="empresas" />
          </div>
        </section>

        <section aria-labelledby="mercados" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="mercados" sobretitulo="Dois mercados" titulo="Use um ou os dois" />
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Cartao como="article" className="flex h-full flex-col">
                <div className="flex items-start justify-between gap-3">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Truck size={22} /></span>
                  <SeloDisponibilidade funcionalidade="frete-publicar" />
                </div>
                <h3 className="mt-4 text-xl font-bold text-marinho">FRETOGO Fretes</h3>
                <p className="mt-1 flex-1 text-sm text-slate-600">Publique cargas com preço calculado na hora, pague pelo Mercado Pago e acompanhe a viagem até a entrega, com PIN e foto do comprovante.</p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <BotaoLink to={DESTINOS.publicarFrete} variante="secundario">Publicar frete</BotaoLink>
                  <BotaoLink to={DESTINOS.paginaFretes} variante="fantasma">Como funciona</BotaoLink>
                </div>
              </Cartao>
              <Cartao como="article" className="flex h-full flex-col">
                <div className="flex items-start justify-between gap-3">
                  <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><HardHat size={22} /></span>
                  <SeloDisponibilidade funcionalidade="servico-publicar" />
                </div>
                <h3 className="mt-4 text-xl font-bold text-marinho">FRETOGO Serviços</h3>
                <p className="mt-1 flex-1 text-sm text-slate-600">Ajudantes operacionais e motoristas sem veículo, por diária. Vagas, candidatos, contrato e presença estão em homologação; o cadastro da empresa serve para os dois mercados.</p>
                <div className="mt-5"><BotaoLink to={DESTINOS.paginaServicos} variante="fantasma">Como vai funcionar</BotaoLink></div>
              </Cartao>
            </div>
          </div>
        </section>

        <section aria-labelledby="como-atua" className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="como-atua" sobretitulo="Como a empresa atua" titulo="Contrata, presta serviço ou as duas coisas" texto="Uma empresa pode contratar e também oferecer a própria equipe para outras empresas, com o mesmo cadastro." />
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Cartao className="h-full">
                <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Building2 size={22} /></span>
                <h3 className="mt-4 font-bold text-marinho">Contratante</h3>
                <p className="mt-1 text-sm text-slate-600">Publica fretes e, quando o mercado de Serviços abrir, solicita ajudantes e equipes.</p>
              </Cartao>
              <Cartao className="h-full">
                <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho"><Users size={22} /></span>
                <h3 className="mt-4 font-bold text-marinho">Prestadora</h3>
                <p className="mt-1 text-sm text-slate-600">Reúne a própria equipe no FRETOGO. Cada pessoa cria o perfil de prestador e escolhe atuar pela empresa.</p>
                <div className="mt-4"><BotaoLink to={DESTINOS.paginaPrestadores} variante="fantasma">Ver a página de prestadores</BotaoLink></div>
              </Cartao>
            </div>
          </div>
        </section>

        <section aria-labelledby="papeis" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="papeis" sobretitulo="Equipe" titulo="Cada pessoa com o seu papel" texto="Os papéis valem para a empresa inteira. Quem pode o quê:" />
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PAPEIS_ORGANIZACAO.map(papel => (
                <li key={papel}>
                  <Cartao como="article" className="h-full">
                    <h3 className="font-bold text-marinho">{NOME_PAPEL[papel]}</h3>
                    <ul className="mt-3 flex flex-col gap-2 text-sm text-slate-600">
                      {oQuePodeFazer(papel).map(item => <li key={item} className="flex gap-2"><span aria-hidden="true" className="text-marinho">•</span>{item}</li>)}
                    </ul>
                  </Cartao>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-slate-600">As solicitações de Serviços chegam quando o mercado de Serviços abrir.</p>
          </div>
        </section>

        <section aria-labelledby="comecar-empresa" className="py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <TituloSecao id="comecar-empresa" sobretitulo="Passo a passo" titulo="Como começar" />
              <div className="mt-6 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5">
                <ShieldCheck size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-marinho" />
                <p className="text-sm text-slate-600">Os documentos da empresa ficam em área privada. Só a Torre de Controle abre, para analisar o cadastro.</p>
              </div>
            </div>
            <ol className="flex flex-col gap-6">
              {PASSOS.map((p, i) => <Passo key={p.titulo} numero={i + 1} titulo={p.titulo} texto={p.texto} />)}
            </ol>
          </div>
        </section>

        <section aria-labelledby="chamada-empresas" className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="chamada-empresas" className="font-titulo text-3xl font-bold">Comece pelo cadastro da empresa</h2>
              <p className="mt-2 text-marinho-100">Leva poucos minutos e vale para os dois mercados.</p>
            </div>
            <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="principal" tamanho="grande">Cadastrar minha empresa</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
