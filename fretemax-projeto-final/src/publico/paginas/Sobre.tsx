// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/Sobre.tsx
// Etapa UX-4a: página /sobre. Só o que a plataforma é e como funciona hoje.
// Sem fundadores, números, prêmios ou certificações: eles só entram aqui se
// forem reais e comprovados (docs/referencias-px-telas.md, seção 1).
// =========================================================

import { Building2, Eye, Lock, ShieldCheck, Split, UserRound } from 'lucide-react';
import EstruturaPublica, { TituloSecao } from '../componentes/EstruturaPublica';
import { IlustracaoHero } from '../componentes/Ilustracoes';
import CartaoPerfil from '../componentes/CartaoPerfil';
import { TresMercados } from '../componentes/Disponibilidade';
import { ORDEM_PROFISSIONAIS } from '../conteudoProfissionais';
import { DESTINOS } from '../conteudoHome';
import { usePaginaPublica } from '../seo';
import { PLATFORM_LINKS } from '../../config/platformLinks';
import { BotaoExterno, BotaoLink, Cartao, Selo } from '../../ui';

export const PRINCIPIOS = Object.freeze([
  { icone: <UserRound size={22} />, titulo: 'Uma conta por pessoa', texto: 'A mesma conta pode ser empresa, transportador, motorista sem veículo e ajudante. Cada atividade tem o seu cadastro.' },
  { icone: <ShieldCheck size={22} />, titulo: 'Torre de Controle', texto: 'Uma equipe analisa os cadastros, os documentos e os veículos antes da aprovação, e registra cada decisão.' },
  { icone: <Lock size={22} />, titulo: 'Documentos privados', texto: 'Documentos e fotos ficam em área privada, sem link público. Endereços exatos só aparecem para quem foi contratado.' },
  { icone: <Split size={22} />, titulo: 'Dois mercados separados', texto: 'Frete por viagem e contratação por diária têm regras, contratos e valores próprios, que nunca se misturam.' },
  { icone: <Eye size={22} />, titulo: 'Sem prometer o que não existe', texto: 'Cada recurso mostra a sua situação real: em homologação, em breve ou disponível.' },
  { icone: <Building2 size={22} />, titulo: 'Para empresas de todos os tamanhos', texto: 'A empresa monta a equipe com papéis (dono, gestor, operador, financeiro) e usa os dois mercados.' },
]);

export default function Sobre() {
  usePaginaPublica({
    titulo: 'Sobre a FRETOGO | Fretes, motoristas e ajudantes',
    descricao: 'O que é a FRETOGO: uma plataforma que conecta empresas a transportadores, motoristas sem veículo e ajudantes, com uma conta só e análise da Torre de Controle.',
    caminho: '/sobre',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-sobre" className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <Selo tom="destaque">Sobre a FRETOGO</Selo>
              <h1 id="titulo-sobre" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Fretes e equipes para a operação das empresas, em um só lugar.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                A FRETOGO nasceu como uma plataforma de fretes e cresceu para atender a operação inteira: quem transporta a carga, quem dirige o veículo da empresa e quem ajuda na carga, na descarga e no armazém.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.paginaEmpresas} variante="principal" tamanho="grande">Para empresas</BotaoLink>
                <BotaoLink to="/sobre#perfis" variante="contorno" tom="escuro" tamanho="grande">Para profissionais</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="sobre" />
          </div>
        </section>

        <section aria-labelledby="principios" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="principios" sobretitulo="Como trabalhamos" titulo="O que guia a plataforma" />
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PRINCIPIOS.map(p => (
                <li key={p.titulo}>
                  <Cartao className="h-full">
                    <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho">{p.icone}</span>
                    <h3 className="mt-4 font-bold text-marinho">{p.titulo}</h3>
                    <p className="mt-1 text-sm text-slate-600">{p.texto}</p>
                  </Cartao>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <TresMercados id="tres-mercados-sobre" />

        <section aria-labelledby="perfis" id="perfis" className="scroll-mt-20 bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="perfis-titulo" sobretitulo="Para profissionais" titulo="Escolha como você quer trabalhar" />
            <ul className="mt-10 grid gap-4 md:grid-cols-3">
              {ORDEM_PROFISSIONAIS.map(o => <li key={o}><CartaoPerfil perfil={o} /></li>)}
            </ul>
          </div>
        </section>

        <section aria-labelledby="contato-sobre" className="px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="contato-sobre" className="font-titulo text-3xl font-bold">Fale com a gente</h2>
              <p className="mt-2 text-marinho-100">Dúvidas sobre a plataforma? Veja a central de ajuda ou fale com o suporte.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <BotaoLink to={DESTINOS.paginaAjuda} variante="contorno" tom="escuro" tamanho="grande">Central de ajuda</BotaoLink>
              <BotaoExterno href={PLATFORM_LINKS.SUPPORT_WHATSAPP} variante="principal" tamanho="grande">Falar com o suporte</BotaoExterno>
            </div>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
