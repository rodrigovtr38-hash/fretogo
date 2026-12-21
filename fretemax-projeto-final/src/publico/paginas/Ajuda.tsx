// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/Ajuda.tsx
// Etapa COM-5: central de ajuda pública (/ajuda).
// Perguntas por assunto (reaproveitadas das páginas comerciais), busca
// local nas perguntas e o canal humano atual (link de platformLinks.ts).
// O suporte configurado pela Torre e o assistente automático são da UX-6.
// =========================================================

import { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import EstruturaPublica, { TituloSecao } from '../componentes/EstruturaPublica';
import { ASSUNTOS_AJUDA } from '../conteudoAjuda';
import { usePaginaPublica } from '../seo';
import { PLATFORM_LINKS } from '../../config/platformLinks';
import { BotaoExterno, BotaoLink, Perguntas } from '../../ui';

/** Compara sem acento e sem diferença de maiúsculas. */
export function normalizarBusca(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export default function Ajuda() {
  usePaginaPublica({
    titulo: 'Central de ajuda | FRETOGO',
    descricao: 'Respostas sobre conta, fretes, motoristas, serviços e prestadores no FRETOGO, e como falar com o suporte.',
    caminho: '/ajuda',
  });

  const [busca, setBusca] = useState('');
  const termo = normalizarBusca(busca);

  const assuntos = useMemo(() => ASSUNTOS_AJUDA.map(a => ({
    ...a,
    perguntas: termo
      ? a.perguntas.filter(p => normalizarBusca(`${p.pergunta} ${p.resposta}`).includes(termo))
      : a.perguntas,
  })).filter(a => a.perguntas.length > 0), [termo]);

  const total = assuntos.reduce((n, a) => n + a.perguntas.length, 0);

  return (
    <EstruturaPublica>
      <main id="conteudo">
        <section aria-labelledby="titulo-ajuda" className="bg-marinho text-white">
          <div className="mx-auto max-w-4xl px-4 pb-12 pt-12 sm:px-6 lg:pb-16 lg:pt-16">
            <div className="fg-surgir">
              <h1 id="titulo-ajuda" className="font-titulo text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Como podemos ajudar?</h1>
              <p className="mt-4 max-w-2xl text-lg text-marinho-100">Procure a sua dúvida ou escolha um assunto.</p>
              <label htmlFor="busca-ajuda" className="sr-only">Buscar nas perguntas</label>
              <div className="relative mt-8">
                <Search size={20} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  id="busca-ajuda"
                  type="search"
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  placeholder="Ex.: pagamento, documentos, categoria"
                  className="h-14 w-full rounded-2xl border-0 bg-white pl-12 pr-4 text-base text-tinta shadow-sm placeholder:text-slate-500 focus:outline-none focus:ring-4 focus:ring-amarelo"
                />
              </div>
              <p className="mt-3 text-sm text-marinho-100" aria-live="polite">
                {termo ? (total ? `${total} ${total === 1 ? 'resposta encontrada' : 'respostas encontradas'}` : 'Nenhuma resposta encontrada.') : ''}
              </p>
            </div>
          </div>
        </section>

        {!termo && (
          <nav aria-label="Assuntos" className="border-b border-slate-200 bg-white">
            <ul className="mx-auto flex max-w-4xl gap-2 overflow-x-auto px-4 py-4 sm:flex-wrap sm:px-6">
              {ASSUNTOS_AJUDA.map(a => (
                <li key={a.id} className="shrink-0">
                  <a href={`#${a.id}`} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-marinho hover:border-marinho focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho">
                    {a.titulo}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
          {assuntos.map(a => (
            <section key={a.id} aria-labelledby={a.id} className="scroll-mt-24 pb-12">
              <TituloSecao id={a.id} sobretitulo="Assunto" titulo={a.titulo} texto={a.resumo} />
              <div className="mt-6"><Perguntas itens={a.perguntas} /></div>
              {a.pagina && <div className="mt-4"><BotaoLink to={a.pagina.para} variante="fantasma">{a.pagina.rotulo}</BotaoLink></div>}
            </section>
          ))}
          {termo && total === 0 && (
            <p className="rounded-2xl border border-slate-200 bg-nevoa p-6 text-slate-700">
              Não achamos nada com &quot;{busca}&quot;. Tente outra palavra ou fale com o suporte.
            </p>
          )}
        </div>

        <section aria-labelledby="falar-suporte" className="px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="mx-auto flex max-w-4xl flex-col gap-6 rounded-3xl bg-marinho p-8 text-white sm:p-10">
            <div>
              <h2 id="falar-suporte" className="flex items-center gap-2 font-titulo text-2xl font-bold"><MessageCircle size={26} aria-hidden="true" /> Não encontrou a resposta?</h2>
              <p className="mt-2 text-marinho-100">Fale com o suporte pelo WhatsApp. Para agilizar, informe:</p>
              <ul className="mt-3 list-disc pl-5 text-marinho-100">
                <li>se é sobre Fretes, Serviços ou a sua conta;</li>
                <li>o número do frete, se houver;</li>
                <li>o código do erro que apareceu na tela, se houver.</li>
              </ul>
            </div>
            <div><BotaoExterno href={PLATFORM_LINKS.SUPPORT_WHATSAPP} variante="principal" tamanho="grande">Falar com o suporte</BotaoExterno></div>
          </div>
        </section>
      </main>
    </EstruturaPublica>
  );
}
