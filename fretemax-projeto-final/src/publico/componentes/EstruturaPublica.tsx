// =========================================================
// NOME DO ARQUIVO: src/publico/componentes/EstruturaPublica.tsx
// Etapa COM-3: cabeçalho, rodapé e botão de suporte comuns às páginas
// públicas (Home, /fretes, /fretes/motoristas...), além de títulos de seção
// e passos numerados. Veio da Home (COM-2), sem mudar o comportamento.
// =========================================================

import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { PLATFORM_LINKS, openExternalLink } from '../../config/platformLinks';
import { useConsentimento } from '../consentimento/consentimentoContexto';
import { DESTINOS } from '../conteudoHome';
import { BotaoLink, Cabecalho, Logo } from '../../ui';

const DRIVER_GROUP_URL = 'https://chat.whatsapp.com/IGylgsZPYhsDfMZDKzVjHT';

/**
 * Menu das páginas públicas (todas existem). UX-4a: organizado por público,
 * como nas páginas da PX: empresas e cada um dos três profissionais. As
 * páginas de Fretes e de Serviços para empresas seguem pela página Empresas
 * e pelo rodapé.
 */
export const MENU_PUBLICO = [
  { rotulo: 'Empresas', para: '/empresas' },
  { rotulo: 'Ajudantes', para: '/servicos/ajudantes' },
  { rotulo: 'Motorista sem veículo', para: '/servicos/motoristas' },
  { rotulo: 'Transportadores', para: '/fretes/motoristas' },
  { rotulo: 'Ajuda', para: '/ajuda' },
  { rotulo: 'Sobre', para: '/sobre' },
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

export function TituloSecao({ id, sobretitulo, titulo, texto, claro = false }: { id: string; sobretitulo: string; titulo: string; texto?: string; claro?: boolean }) {
  return (
    <div className="max-w-2xl">
      <p className={`text-sm font-bold uppercase tracking-wider ${claro ? 'text-amarelo' : 'text-marinho-800'}`}>{sobretitulo}</p>
      <h2 id={id} className={`mt-2 font-titulo text-3xl font-bold tracking-tight sm:text-4xl ${claro ? 'text-white' : 'text-marinho'}`}>{titulo}</h2>
      {texto && <p className={`mt-4 text-lg ${claro ? 'text-marinho-100' : 'text-slate-600'}`}>{texto}</p>}
    </div>
  );
}

export function Passo({ numero, titulo, texto }: { numero: number; titulo: string; texto: string }) {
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

export default function EstruturaPublica({ children }: { children: ReactNode }) {
  useRolarParaAncora();
  const { abrirPreferencias } = useConsentimento();
  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-white text-tinta">
      <Cabecalho
        itens={MENU_PUBLICO}
        acoes={(
          <>
            <BotaoLink to={DESTINOS.entrar} variante="contorno" tom="escuro" tamanho="pequeno">Entrar</BotaoLink>
            <BotaoLink to={DESTINOS.publicarFrete} variante="principal" tamanho="pequeno">Publicar frete</BotaoLink>
          </>
        )}
      />
      {children}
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
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo tom="escuro" />
            <p className="mt-4 max-w-xs text-sm text-marinho-100">Fretes e serviços operacionais em uma só plataforma.</p>
          </div>
          <nav aria-label="Empresas">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Empresas</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li><LinkRodape para={DESTINOS.paginaEmpresas}>Conta da empresa</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.paginaFretes}>Fretes para empresas</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.publicarFrete}>Publicar frete</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.paginaServicos}>Serviços para empresas</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.cadastrarEmpresa}>Cadastrar empresa</LinkRodape></li>
              <li><EmBreveRodape>Solicitar ajudantes</EmBreveRodape></li>
            </ul>
          </nav>
          <nav aria-label="Profissionais">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Profissionais</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li><LinkRodape para={DESTINOS.paginaAjudantes}>Ajudantes</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.paginaMotoristasSemVeiculo}>Motorista sem veículo</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.paginaMotoristas}>Transportadores</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.paginaPrestadores}>Prestadores e equipes</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.areaMotorista}>Encontrar fretes</LinkRodape></li>
              <li>
                <a href={DRIVER_GROUP_URL} target="_blank" rel="noopener noreferrer" className="text-sm text-marinho-100 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo">
                  Grupo de motoristas parceiros
                </a>
              </li>
            </ul>
          </nav>
          <nav aria-label="Ajuda e privacidade">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amarelo">Ajuda</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li><LinkRodape para={DESTINOS.paginaAjuda}>Central de ajuda</LinkRodape></li>
              <li><LinkRodape para={DESTINOS.paginaSobre}>Sobre a FRETOGO</LinkRodape></li>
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
