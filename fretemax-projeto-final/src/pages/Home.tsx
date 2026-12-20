// =========================================================
// NOME DO ARQUIVO: src/pages/Home.tsx
// Etapa COM-2: Home pública com a identidade da logo (src/ui).
//
// Substitui a landing antiga (tema escuro e ciano). Mantido da versão
// anterior:
// - destinos: /cliente (publicar frete), /motorista, /inicio (entrar);
// - suporte pelo WhatsApp de PLATFORM_LINKS e o grupo de motoristas;
// - AdSense só com consentimento (useScriptOpcional, etapa COM-1);
// - "Cookies" e "Preferências de cookies" no rodapé;
// - identificação da empresa no rodapé.
// Textos e dados em src/publico/conteudoHome.ts: só o que o app faz hoje.
// =========================================================

import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Building2, Camera, CreditCard, HardHat, KeyRound, MapPinned, MessageCircle,
  ShieldCheck, Smartphone, Truck, UserRound,
} from 'lucide-react';
import { PLATFORM_LINKS, openExternalLink } from '../config/platformLinks';
import { useScriptOpcional } from '../publico/consentimento/useScriptOpcional';
import { useConsentimento } from '../publico/consentimento/consentimentoContexto';
import BannerRotativo from '../publico/componentes/BannerRotativo';
import { usePaginaPublica } from '../publico/seo';
import {
  CATEGORIAS_VEICULO, DESTAQUES, DESTINOS, FUNCOES_SERVICOS, PERGUNTAS, formatarPeso,
} from '../publico/conteudoHome';
import {
  BotaoLink, Cabecalho, Cartao, CartaoLink, Logo, Perguntas, Selo,
} from '../ui';

const DRIVER_GROUP_URL = 'https://chat.whatsapp.com/IGylgsZPYhsDfMZDKzVjHT';

const MENU = [
  { rotulo: 'Fretes', para: '/#fretes' },
  { rotulo: 'Serviços', para: '/#servicos' },
  { rotulo: 'Como funciona', para: '/#como-funciona' },
  { rotulo: 'Perguntas', para: '/#perguntas' },
] as const;

/** Leva à seção pedida no endereço (/#fretes...), também ao navegar pelo menu. */
function useRolarParaAncora() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const alvo = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!alvo) return;
    const reduzido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    alvo.scrollIntoView({ behavior: reduzido ? 'auto' : 'smooth', block: 'start' });
  }, [hash]);
}

function TituloSecao({ id, sobretitulo, titulo, texto, claro = false }: { id: string; sobretitulo: string; titulo: string; texto?: string; claro?: boolean }) {
  return (
    <div className="max-w-2xl">
      <p className={`text-sm font-bold uppercase tracking-wider ${claro ? 'text-amarelo' : 'text-marinho-800'}`}>{sobretitulo}</p>
      <h2 id={id} className={`mt-2 font-titulo text-3xl font-bold tracking-tight sm:text-4xl ${claro ? 'text-white' : 'text-marinho'}`}>{titulo}</h2>
      {texto && <p className={`mt-4 text-lg ${claro ? 'text-marinho-100' : 'text-slate-600'}`}>{texto}</p>}
    </div>
  );
}

function Passo({ numero, titulo, texto }: { numero: number; titulo: string; texto: string }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amarelo font-bold text-marinho">{numero}</span>
      <div>
        <h3 className="font-bold text-marinho">{titulo}</h3>
        <p className="mt-1 text-sm text-slate-600">{texto}</p>
      </div>
    </li>
  );
}

export default function HomePage() {
  useScriptOpcional('adsense');
  useRolarParaAncora();
  const { abrirPreferencias } = useConsentimento();

  usePaginaPublica({
    titulo: 'FRETOGO | Fretes e serviços operacionais',
    descricao: 'Publique fretes, encontre cargas compatíveis com o seu veículo e, em breve, contrate ajudantes e equipes. Uma conta para empresas, motoristas e prestadores.',
    caminho: '/',
  });

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-white text-tinta">
      <Cabecalho
        itens={MENU}
        acoes={(
          <>
            <BotaoLink to={DESTINOS.entrar} variante="contorno" tom="escuro" tamanho="pequeno">Entrar</BotaoLink>
            <BotaoLink to={DESTINOS.publicarFrete} variante="principal" tamanho="pequeno">Publicar frete</BotaoLink>
          </>
        )}
      />

      <main id="conteudo">
        <BannerRotativo destaques={DESTAQUES} />

        {/* Escolha do caminho */}
        <section aria-labelledby="titulo-caminhos" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="titulo-caminhos" sobretitulo="Comece por aqui" titulo="O que você precisa hoje?" />
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <CartaoLink destaque para={DESTINOS.publicarFrete} icone={<Truck size={24} />} titulo="Enviar uma carga" descricao="Publique o frete, veja o preço na hora e acompanhe a entrega." rotuloAcao="Publicar frete" />
              <CartaoLink para={DESTINOS.cadastrarEmpresa} icone={<Building2 size={24} />} titulo="Cadastrar minha empresa" descricao="Uma conta para a empresa, com a equipe e o papel de cada pessoa." rotuloAcao="Cadastrar empresa" />
              <CartaoLink para={DESTINOS.areaMotorista} icone={<UserRound size={24} />} titulo="Sou motorista" descricao="Receba fretes compatíveis com a categoria do seu veículo." rotuloAcao="Encontrar fretes" />
              <CartaoLink para={DESTINOS.perfilPrestador} icone={<HardHat size={24} />} titulo="Sou prestador" descricao="Crie o perfil com funções, região e dias disponíveis." rotuloAcao="Criar meu perfil" />
            </div>
          </div>
        </section>

        {/* Fretes */}
        <section aria-labelledby="fretes" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="fretes" sobretitulo="FRETOGO Fretes" titulo="Do pedido à entrega, sem planilha nem grupo de mensagem." texto="Para empresas que precisam enviar cargas e motoristas que procuram fretes." />
            <div className="mt-10 grid gap-10 lg:grid-cols-2">
              <Cartao como="article">
                <h3 className="flex items-center gap-2 text-xl font-bold text-marinho"><Building2 size={22} aria-hidden="true" /> Para empresas</h3>
                <ol className="mt-6 flex flex-col gap-5">
                  <Passo numero={1} titulo="Informe a rota e a carga" texto="Origem, destino, peso e a categoria do veículo." />
                  <Passo numero={2} titulo="Veja o preço na hora" texto="O valor é calculado pela plataforma antes do pagamento." />
                  <Passo numero={3} titulo="Pague pelo Mercado Pago" texto="Com o pagamento aprovado, o frete vai para os motoristas compatíveis." />
                  <Passo numero={4} titulo="Acompanhe até a entrega" texto="Mapa, PIN de coleta e de entrega e foto do comprovante." />
                </ol>
                <div className="mt-8"><BotaoLink to={DESTINOS.publicarFrete} variante="secundario" larguraTotal>Publicar frete</BotaoLink></div>
              </Cartao>
              <Cartao como="article">
                <h3 className="flex items-center gap-2 text-xl font-bold text-marinho"><UserRound size={22} aria-hidden="true" /> Para motoristas</h3>
                <ol className="mt-6 flex flex-col gap-5">
                  <Passo numero={1} titulo="Entre com a conta Google" texto="Sem senha nova para lembrar." />
                  <Passo numero={2} titulo="Cadastre o veículo e os documentos" texto="A Torre de Controle analisa o cadastro." />
                  <Passo numero={3} titulo="Fique on-line e receba fretes" texto="Só aparecem fretes da sua categoria e dentro da capacidade do veículo." />
                  <Passo numero={4} titulo="Faça a viagem pelo app" texto="Navegação, confirmação por PIN e foto na entrega." />
                </ol>
                <div className="mt-8"><BotaoLink to={DESTINOS.areaMotorista} variante="secundario" larguraTotal>Encontrar fretes</BotaoLink></div>
              </Cartao>
            </div>

            <h3 className="mt-16 text-xl font-bold text-marinho">Categorias de veículo</h3>
            <p className="mt-2 text-slate-600">O peso da carga é conferido contra a capacidade da categoria antes do aceite.</p>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {CATEGORIAS_VEICULO.map(c => (
                <li key={c.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
                  <span className="font-bold text-marinho">{c.nome}</span>
                  <span className="mt-1 text-sm font-semibold text-slate-700">{formatarPeso(c.pesoMaxKg)}</span>
                  <span className="mt-2 text-xs text-slate-500">{c.exemplo}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Serviços operacionais */}
        <section aria-labelledby="servicos" className="scroll-mt-20 bg-marinho py-16 text-white sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TituloSecao claro id="servicos" sobretitulo="FRETOGO Serviços" titulo="Ajudantes e equipes para a sua operação." texto="Carga e descarga, conferência, separação de pedidos e mais, com profissionais da sua região." />
            </div>
            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6">
                <h3 className="flex items-center gap-2 text-xl font-bold"><HardHat size={22} aria-hidden="true" /> Prestadores: já dá para começar</h3>
                <p className="mt-3 text-marinho-100">Crie o seu perfil com as funções, a região, a distância e os dias em que pode trabalhar. Você pode atuar sozinho ou por uma empresa prestadora.</p>
                <ul className="mt-5 flex flex-wrap gap-2" aria-label="Funções disponíveis no perfil">
                  {FUNCOES_SERVICOS.map(f => (
                    <li key={f} className="rounded-full border border-white/25 px-3 py-1 text-sm">{f}</li>
                  ))}
                </ul>
                <div className="mt-6"><BotaoLink to={DESTINOS.perfilPrestador} variante="principal">Criar meu perfil</BotaoLink></div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6">
                <h3 className="flex items-center gap-2 text-xl font-bold"><Building2 size={22} aria-hidden="true" /> Empresas: solicitar ajudantes</h3>
                <p className="mt-3 text-marinho-100">A publicação de vagas, a escolha dos candidatos e o acompanhamento do serviço estão em construção. A sua empresa já pode criar o cadastro e organizar a equipe.</p>
                <p className="mt-5"><Selo tom="embreve">Em breve: solicitar ajudantes</Selo></p>
                <div className="mt-6"><BotaoLink to={DESTINOS.cadastrarEmpresa} variante="contorno" tom="escuro">Cadastrar minha empresa</BotaoLink></div>
              </div>
            </div>
          </div>
        </section>

        {/* Como funciona */}
        <section aria-labelledby="como-funciona" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="como-funciona" sobretitulo="Como funciona" titulo="Uma conta, várias atividades." texto="A mesma pessoa pode ser motorista, prestador e fazer parte de uma ou mais empresas, sem criar outra conta." />
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              <li><Cartao className="h-full"><Passo numero={1} titulo="Entre com o Google" texto="Uma conta só, no celular ou no computador." /></Cartao></li>
              <li><Cartao className="h-full"><Passo numero={2} titulo="Escolha o que vai fazer" texto="Empresa, motorista ou prestador. Dá para ativar mais de uma atividade." /></Cartao></li>
              <li><Cartao className="h-full"><Passo numero={3} titulo="Publique ou encontre oportunidades" texto="Cada atividade tem a sua área, com o que interessa a ela." /></Cartao></li>
            </ol>
          </div>
        </section>

        {/* Segurança: só o que existe */}
        <section aria-labelledby="titulo-seguranca" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="titulo-seguranca" sobretitulo="Segurança" titulo="Cada etapa registrada." />
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { icone: <CreditCard size={22} />, titulo: 'Pagamento pelo Mercado Pago', texto: 'O frete só vai para os motoristas depois do pagamento aprovado.' },
                { icone: <KeyRound size={22} />, titulo: 'PIN na coleta e na entrega', texto: 'Códigos que confirmam que a carga saiu e chegou ao lugar certo.' },
                { icone: <Camera size={22} />, titulo: 'Foto do comprovante', texto: 'Registro fotográfico na entrega.' },
                { icone: <MapPinned size={22} />, titulo: 'Acompanhamento no mapa', texto: 'A empresa vê a viagem em andamento.' },
                { icone: <ShieldCheck size={22} />, titulo: 'Cadastros analisados', texto: 'A Torre de Controle analisa motoristas, prestadores e empresas. Documentos ficam guardados em área privada.' },
                { icone: <Smartphone size={22} />, titulo: 'Funciona no celular', texto: 'Abre no navegador e pode ser instalado na tela inicial.' },
              ].map(b => (
                <li key={b.titulo}>
                  <Cartao className="h-full">
                    <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marinho-100 text-marinho">{b.icone}</span>
                    <h3 className="mt-4 font-bold text-marinho">{b.titulo}</h3>
                    <p className="mt-1 text-sm text-slate-600">{b.texto}</p>
                  </Cartao>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Perguntas */}
        <section aria-labelledby="perguntas" className="scroll-mt-20 py-16 sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <TituloSecao id="perguntas" sobretitulo="Dúvidas" titulo="Perguntas frequentes" />
            <div className="mt-8"><Perguntas itens={PERGUNTAS} /></div>
          </div>
        </section>

        {/* Chamada final */}
        <section aria-labelledby="titulo-chamada" className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="titulo-chamada" className="font-titulo text-3xl font-bold">Pronto para começar?</h2>
              <p className="mt-2 text-marinho-100">Entre com a sua conta Google e escolha a sua atividade.</p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <BotaoLink to={DESTINOS.publicarFrete} variante="principal" tamanho="grande">Publicar frete</BotaoLink>
              <BotaoLink to={DESTINOS.areaMotorista} variante="contorno" tom="escuro" tamanho="grande">Sou motorista</BotaoLink>
            </div>
          </div>
        </section>
      </main>

      <Rodape aoAbrirCookies={abrirPreferencias} />

      <button
        type="button"
        onClick={() => openExternalLink(PLATFORM_LINKS.SUPPORT_WHATSAPP)}
        aria-label="Falar com o suporte pelo WhatsApp"
        className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#1f9d55] text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho focus-visible:ring-offset-2 fg-sem-movimento-reduzido [margin-bottom:env(safe-area-inset-bottom)]"
      >
        <MessageCircle size={26} aria-hidden="true" />
      </button>
    </div>
  );
}

function LinkRodape({ para, children }: { para: string; children: ReactNode }) {
  return <Link to={para} className="text-sm text-marinho-100 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">{children}</Link>;
}

/** Item ainda não disponível: texto e selo, sem link. */
function EmBreveRodape({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm text-marinho-100">
      {children}
      <span className="rounded-full border border-dashed border-marinho-100/60 px-2 py-0.5 text-xs font-bold">Em breve</span>
    </span>
  );
}

function Rodape({ aoAbrirCookies }: { aoAbrirCookies: () => void }) {
  return (
    <footer className="bg-marinho-950 pb-24 pt-14 text-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo tom="escuro" />
            <p className="mt-4 max-w-xs text-sm text-marinho-100">Fretes e serviços operacionais em uma só plataforma.</p>
          </div>
          <nav aria-label="Empresas">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Empresas</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li><LinkRodape para={DESTINOS.publicarFrete}>Publicar frete</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.cadastrarEmpresa}>Cadastrar empresa</LinkRodape></li>
              <li><EmBreveRodape>Solicitar ajudantes</EmBreveRodape></li>
            </ul>
          </nav>
          <nav aria-label="Motoristas">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Motoristas</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li><LinkRodape para={DESTINOS.areaMotorista}>Encontrar fretes</LinkRodape></li>
              <li>
                <a href={DRIVER_GROUP_URL} target="_blank" rel="noopener noreferrer" className="text-sm text-marinho-100 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">
                  Grupo de motoristas parceiros
                </a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Prestadores">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Prestadores</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li><LinkRodape para={DESTINOS.perfilPrestador}>Criar meu perfil</LinkRodape></li>
              <li><EmBreveRodape>Encontrar serviços</EmBreveRodape></li>
            </ul>
          </nav>
          <nav aria-label="Ajuda e privacidade">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Ajuda</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li>
                <a href={PLATFORM_LINKS.SUPPORT_WHATSAPP} target="_blank" rel="noopener noreferrer" className="text-sm text-marinho-100 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">
                  Suporte pelo WhatsApp
                </a>
              </li>
              <li><LinkRodape para={DESTINOS.cookies}>Cookies</LinkRodape></li>
              <li>
                <button type="button" onClick={aoAbrirCookies} className="text-left text-sm text-marinho-100 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">
                  Preferências de cookies
                </button>
              </li>
              <li><EmBreveRodape>Aviso de privacidade</EmBreveRodape></li>
              <li><EmBreveRodape>Termos de uso</EmBreveRodape></li>
            </ul>
          </nav>
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-marinho-100 sm:flex-row sm:justify-between">
          <p>FretoGo Tecnologia · CNPJ 64.172.243/0001-90</p>
          <p>© {new Date().getFullYear()} FRETOGO. Todos os direitos reservados.</p>
        </div>
      </div>
    </footer>
  );
}
