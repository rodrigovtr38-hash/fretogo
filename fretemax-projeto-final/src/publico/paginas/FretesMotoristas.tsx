// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/FretesMotoristas.tsx
// Etapa COM-3: página comercial /fretes/motoristas.
// (/motoristas é redirecionamento antigo para /motorista e não muda.)
// Os botões levam à área real do motorista (/motorista).
// =========================================================

import { BadgeCheck, MapPin, Wallet } from 'lucide-react';
import EstruturaPublica, { Passo, TituloSecao } from '../componentes/EstruturaPublica';
import { IconeVeiculo, IlustracaoHero } from '../componentes/Ilustracoes';
import { CATEGORIAS_VEICULO, DESTINOS, formatarPeso } from '../conteudoHome';
import { PASSOS_MOTORISTA, PERGUNTAS_MOTORISTA } from '../conteudoFretes';
import { usePaginaPublica } from '../seo';
import { BotaoLink, Cartao, Perguntas, Selo } from '../../ui';

const VANTAGENS = [
  { icone: <BadgeCheck size={22} />, titulo: 'Fretes compatíveis', texto: 'Só aparecem fretes da sua categoria e que cabem no seu veículo.' },
  { icone: <Wallet size={22} />, titulo: 'Frete já pago', texto: 'O frete só é oferecido depois que a empresa pagou. Você vê o seu valor antes de aceitar.' },
  { icone: <MapPin size={22} />, titulo: 'Tudo no celular', texto: 'Navegação até a coleta e a entrega, chat com a empresa, PIN e foto do comprovante.' },
];

export default function FretesMotoristas() {
  usePaginaPublica({
    titulo: 'Fretes para motoristas | FRETOGO',
    descricao: 'Receba fretes da sua categoria, já pagos, direto no celular. Moto, carro, utilitário, toco, truck, carreta e bitrem.',
    caminho: '/fretes/motoristas',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-motoristas" className="bg-marinho text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.3fr_1fr] lg:items-center lg:pb-20 lg:pt-16">
            <div className="fg-surgir max-w-3xl">
              <Selo tom="destaque">FRETOGO Fretes · para motoristas</Selo>
              <h1 id="titulo-motoristas" className="mt-5 font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
                Fretes da sua categoria, já pagos, direto no celular.
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-marinho-100">
                Cadastre o veículo, passe pela análise da Torre de Controle e receba fretes que cabem no seu veículo.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <BotaoLink to={DESTINOS.areaMotorista} variante="principal" tamanho="grande">Quero dirigir com o FRETOGO</BotaoLink>
                <BotaoLink to="/fretes/motoristas#como-comecar" variante="contorno" tom="escuro" tamanho="grande">Como começar</BotaoLink>
              </div>
            </div>
            <IlustracaoHero cena="motoristas" />
          </div>
        </section>

        <section aria-labelledby="vantagens" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="vantagens" sobretitulo="Por que o FRETOGO" titulo="Menos tempo procurando carga" />
            <ul className="mt-10 grid gap-4 md:grid-cols-3">
              {VANTAGENS.map(v => (
                <li key={v.titulo}>
                  <Cartao className="h-full">
                    <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho">{v.icone}</span>
                    <h3 className="mt-4 font-bold text-marinho">{v.titulo}</h3>
                    <p className="mt-1 text-sm text-slate-600">{v.texto}</p>
                  </Cartao>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="como-comecar" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <TituloSecao id="como-comecar" sobretitulo="Passo a passo" titulo="Como começar" texto="Tenha em mãos a CNH e o documento do veículo para fotografar." />
              <div className="mt-8"><BotaoLink to={DESTINOS.areaMotorista} variante="secundario">Fazer meu cadastro</BotaoLink></div>
            </div>
            <ol className="flex flex-col gap-6">
              {PASSOS_MOTORISTA.map((p, i) => <Passo key={p.titulo} numero={i + 1} titulo={p.titulo} texto={p.texto} />)}
            </ol>
          </div>
        </section>

        <section aria-labelledby="categorias-motorista" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="categorias-motorista" sobretitulo="Veículos aceitos" titulo="Escolha a sua categoria no cadastro" texto="Você recebe fretes da sua categoria com peso até o limite dela." />
            <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {CATEGORIAS_VEICULO.map(c => (
                <li key={c.id} className="fg-elevar flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
                  <IconeVeiculo categoria={c.id} className="mb-3 h-10 w-full max-w-[5.5rem]" />
                  <span className="font-bold text-marinho">{c.nome}</span>
                  <span className="mt-1 text-sm font-semibold text-slate-700">{formatarPeso(c.pesoMaxKg)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="perguntas-motorista" className="py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <TituloSecao id="perguntas-motorista" sobretitulo="Dúvidas" titulo="Perguntas de motoristas" />
            <div className="mt-8"><Perguntas itens={PERGUNTAS_MOTORISTA} /></div>
          </div>
        </section>

        <section aria-labelledby="chamada-motorista" className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="chamada-motorista" className="font-titulo text-3xl font-bold">Pronto para rodar?</h2>
              <p className="mt-2 text-marinho-100">Faça o cadastro e aguarde a aprovação da Torre de Controle.</p>
            </div>
            <BotaoLink to={DESTINOS.areaMotorista} variante="principal" tamanho="grande">Fazer meu cadastro</BotaoLink>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
