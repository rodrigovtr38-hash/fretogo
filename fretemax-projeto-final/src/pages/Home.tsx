// =========================================================
// NOME DO ARQUIVO: src/pages/Home.tsx
// Etapa COM-2: Home pública com a identidade da logo (src/ui).
// Etapa COM-6: ilustrações próprias, ícones das 7 categorias e a seção
// "Por dentro do app" (demonstrações em src/publico/componentes/Demonstracoes.tsx).
// Etapa COM-3: cabeçalho, rodapé e suporte passaram para
// src/publico/componentes/EstruturaPublica.tsx (comum às páginas públicas).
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

import {
  Building2, Camera, CreditCard, HardHat, KeyRound, MapPinned,
  ShieldCheck, Smartphone, Truck, UserRound,
} from 'lucide-react';
import { useScriptOpcional } from '../publico/consentimento/useScriptOpcional';
import BannerRotativo from '../publico/componentes/BannerRotativo';
import CartaoPerfil from '../publico/componentes/CartaoPerfil';
import { ORDEM_PROFISSIONAIS } from '../publico/conteudoProfissionais';
import { DemoPerfilPrestador, DemoViagem } from '../publico/componentes/Demonstracoes';
import { IconeVeiculo } from '../publico/componentes/Ilustracoes';
import { SeloDisponibilidade } from '../publico/componentes/Disponibilidade';
import EstruturaPublica, { Passo, TituloSecao } from '../publico/componentes/EstruturaPublica';
import { usePaginaPublica } from '../publico/seo';
import {
  CATEGORIAS_VEICULO, DESTAQUES, DESTINOS, FUNCOES_SERVICOS, PERGUNTAS, formatarPeso,
} from '../publico/conteudoHome';
import {
  BotaoLink, Cartao, CartaoLink, Perguntas,
} from '../ui';

export default function HomePage() {
  useScriptOpcional('adsense');

  usePaginaPublica({
    titulo: 'FRETOGO | Fretes, motoristas e ajudantes para a sua operação',
    descricao: 'A FRETOGO conecta empresas a transportadores com veículo próprio, motoristas sem veículo e ajudantes operacionais. Uma conta para publicar fretes e contratar por diária.',
    caminho: '/',
  });

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <BannerRotativo destaques={DESTAQUES} />

        {/* Escolha do caminho */}
        <section aria-labelledby="titulo-caminhos" className="bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="titulo-caminhos" sobretitulo="Comece por aqui" titulo="O que você precisa hoje?" />
            {/* UX-4a: entrada separada para a empresa e para cada profissional, com ilustração própria. */}
            <h3 className="mt-10 text-sm font-bold uppercase tracking-wider text-slate-500">Para empresas</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <CartaoLink destaque para={DESTINOS.publicarFrete} icone={<Truck size={24} />} titulo="Enviar uma carga" descricao="Publique o frete, veja o preço na hora e acompanhe a entrega." rotuloAcao="Publicar frete" />
              <CartaoLink para={DESTINOS.cadastrarEmpresa} icone={<Building2 size={24} />} titulo="Cadastrar minha empresa" descricao="Uma conta para publicar fretes e contratar motoristas e ajudantes, com a equipe." rotuloAcao="Cadastrar empresa" />
              <CartaoLink para={DESTINOS.paginaEmpresas} icone={<HardHat size={24} />} titulo="Contratar por diária" descricao="Motoristas sem veículo e ajudantes, com contrato digital e presença registrada." rotuloAcao="Ver para empresas" />
            </div>
            <h3 className="mt-10 text-sm font-bold uppercase tracking-wider text-slate-500">Para profissionais</h3>
            <ul className="mt-4 grid gap-4 md:grid-cols-3">
              {ORDEM_PROFISSIONAIS.map(o => <li key={o}><CartaoPerfil perfil={o} /></li>)}
            </ul>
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
                <div className="mt-8 flex flex-col gap-3">
                  <BotaoLink to={DESTINOS.publicarFrete} variante="secundario" larguraTotal>Publicar frete</BotaoLink>
                  <BotaoLink to={DESTINOS.paginaFretes} variante="fantasma" larguraTotal>Como funciona para empresas</BotaoLink>
                </div>
              </Cartao>
              <Cartao como="article">
                <h3 className="flex items-center gap-2 text-xl font-bold text-marinho"><UserRound size={22} aria-hidden="true" /> Para motoristas</h3>
                <ol className="mt-6 flex flex-col gap-5">
                  <Passo numero={1} titulo="Entre com a conta Google" texto="Sem senha nova para lembrar." />
                  <Passo numero={2} titulo="Cadastre o veículo e os documentos" texto="A Torre de Controle analisa o cadastro." />
                  <Passo numero={3} titulo="Fique on-line e receba fretes" texto="Só aparecem fretes da sua categoria e dentro da capacidade do veículo." />
                  <Passo numero={4} titulo="Faça a viagem pelo app" texto="Navegação, confirmação por PIN e foto na entrega." />
                </ol>
                <div className="mt-8 flex flex-col gap-3">
                  <BotaoLink to={DESTINOS.areaMotorista} variante="secundario" larguraTotal>Encontrar fretes</BotaoLink>
                  <BotaoLink to={DESTINOS.paginaMotoristas} variante="fantasma" larguraTotal>Como funciona para motoristas</BotaoLink>
                </div>
              </Cartao>
            </div>

            <h3 className="mt-16 text-xl font-bold text-marinho">Categorias de veículo</h3>
            <p className="mt-2 text-slate-600">O peso da carga é conferido contra a capacidade da categoria antes do aceite.</p>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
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

        {/* Serviços operacionais */}
        <section aria-labelledby="servicos" className="scroll-mt-20 bg-marinho py-16 text-white sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TituloSecao claro id="servicos" sobretitulo="FRETOGO Serviços" titulo="Ajudantes e motoristas sem veículo para a sua operação." texto="Carga e descarga, conferência, separação de pedidos e motoristas para dirigir o veículo da empresa, por diária, com profissionais da sua região." />
            </div>
            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6">
                <h3 className="flex items-center gap-2 text-xl font-bold"><HardHat size={22} aria-hidden="true" /> Profissionais: ajudante ou motorista sem veículo</h3>
                <p className="mt-3 text-marinho-100">O perfil tem as funções ou a CNH, a região, a distância e os dias em que você pode trabalhar. Você pode atuar sozinho ou por uma empresa prestadora.</p>
                <p className="mt-4"><SeloDisponibilidade funcionalidade="servico-perfil-ajudante" /></p>
                <ul className="mt-5 flex flex-wrap gap-2" aria-label="Funções disponíveis no perfil">
                  {FUNCOES_SERVICOS.map(f => (
                    <li key={f} className="rounded-full border border-white/25 px-3 py-1 text-sm">{f}</li>
                  ))}
                </ul>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <BotaoLink to={DESTINOS.perfilPrestador} variante="principal">Criar meu perfil</BotaoLink>
                  <BotaoLink to={DESTINOS.paginaPrestadores} variante="contorno" tom="escuro">Como funciona para prestadores</BotaoLink>
                </div>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/5 p-6">
                <h3 className="flex items-center gap-2 text-xl font-bold"><Building2 size={22} aria-hidden="true" /> Empresas: contratar por diária</h3>
                <p className="mt-3 text-marinho-100">Vaga, candidatos compatíveis, contrato digital e presença com foto e PIN já foram desenvolvidos e estão em homologação. Documento fiscal e pagamento ainda estão em desenvolvimento.</p>
                <p className="mt-5"><SeloDisponibilidade funcionalidade="servico-publicar" /></p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <BotaoLink to={DESTINOS.cadastrarEmpresa} variante="contorno" tom="escuro">Cadastrar minha empresa</BotaoLink>
                  <BotaoLink to={DESTINOS.paginaServicos} variante="contorno" tom="escuro">Como vai funcionar</BotaoLink>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Por dentro do app: demonstrações das telas que já existem */}
        <section aria-labelledby="por-dentro" className="scroll-mt-20 bg-nevoa py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <TituloSecao id="por-dentro" sobretitulo="Por dentro do app" titulo="Veja como fica no celular." texto="Ilustração de duas telas do app: o acompanhamento do frete e o perfil do prestador." />
            <div className="mt-12 grid gap-12 md:grid-cols-2">
              <div className="flex flex-col items-center gap-6">
                <DemoViagem />
                <BotaoLink to={DESTINOS.paginaFretes} variante="fantasma">Como funciona o frete</BotaoLink>
              </div>
              <div className="flex flex-col items-center gap-6">
                <DemoPerfilPrestador />
                <BotaoLink to={DESTINOS.paginaPrestadores} variante="fantasma">Como funciona para prestadores</BotaoLink>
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
                  <Cartao className="fg-elevar h-full">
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
              <BotaoLink to={DESTINOS.areaMotorista} variante="contorno" tom="escuro" tamanho="grande">Sou transportador</BotaoLink>
            </div>
          </div>
        </section>
      </main>

    </EstruturaPublica>
  );
}
