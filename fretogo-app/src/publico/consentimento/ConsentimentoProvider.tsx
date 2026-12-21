// =========================================================
// NOME DO ARQUIVO: src/publico/consentimento/ConsentimentoProvider.tsx
// Etapa COM-1: guarda a escolha de cookies, mostra o aviso (enquanto não há
// escolha) e o painel de preferências por categoria.
//
// Usado nas páginas públicas. As áreas logadas só usam cookies e
// armazenamento essenciais, então não precisam do aviso.
// =========================================================

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  criarConsentimento, gravarConsentimento, lerConsentimento,
  type CategoriaOpcional, type Consentimento, type Escolha,
} from '../../lib/consentimento';
import { Botao, Marcacao, Modal } from '../../ui';
import { ConsentimentoContexto } from './consentimentoContexto';

function armazenamentoLocal(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export default function ConsentimentoProvider({ children }: { children: ReactNode }) {
  const [consentimento, setConsentimento] = useState<Consentimento | null>(() => lerConsentimento(armazenamentoLocal()));
  const [painelAberto, setPainelAberto] = useState(false);

  const escolher = useCallback((escolha: Escolha) => {
    const novo = criarConsentimento(escolha);
    gravarConsentimento(armazenamentoLocal(), novo);
    setConsentimento(novo);
    setPainelAberto(false);
  }, []);

  const abrirPreferencias = useCallback(() => setPainelAberto(true), []);

  const valor = useMemo(() => ({ consentimento, escolher, abrirPreferencias }), [consentimento, escolher, abrirPreferencias]);

  return (
    <ConsentimentoContexto.Provider value={valor}>
      {children}
      {!consentimento && !painelAberto && <AvisoCookies aoEscolher={escolher} aoPersonalizar={abrirPreferencias} />}
      <PreferenciasCookies
        aberto={painelAberto}
        atual={consentimento}
        aoFechar={() => setPainelAberto(false)}
        aoSalvar={categorias => escolher({ tipo: 'personalizar', categorias })}
      />
    </ConsentimentoContexto.Provider>
  );
}

/**
 * Aviso no rodapé da tela. Não bloqueia a página; os três botões de
 * decisão têm o mesmo peso visual (nenhum é empurrado como "o certo").
 */
function AvisoCookies({ aoEscolher, aoPersonalizar }: { aoEscolher: (e: Escolha) => void; aoPersonalizar: () => void }) {
  return (
    <section
      aria-labelledby="aviso-cookies-titulo"
      className="fixed inset-x-0 bottom-0 z-[55] border-t border-slate-200 bg-white text-tinta shadow-[0_-8px_30px_rgba(8,41,79,0.12)] [padding-bottom:max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-4 sm:px-6 lg:flex-row lg:items-center lg:gap-8">
        <div className="text-sm">
          <h2 id="aviso-cookies-titulo" className="text-base font-bold text-marinho">Cookies neste site</h2>
          <p className="mt-1 text-slate-600">
            Usamos o essencial para o site e o app funcionarem. Publicidade e análise só com a sua permissão.{' '}
            <Link to="/cookies" className="font-semibold text-marinho underline underline-offset-2">Saiba o que usamos</Link>.
          </p>
        </div>
        <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:flex">
          <Botao variante="contorno" tamanho="pequeno" onClick={() => aoEscolher({ tipo: 'recusar_opcionais' })}>Recusar opcionais</Botao>
          <Botao variante="contorno" tamanho="pequeno" onClick={() => aoEscolher({ tipo: 'aceitar_essenciais' })}>Aceitar essenciais</Botao>
          <Botao variante="contorno" tamanho="pequeno" onClick={() => aoEscolher({ tipo: 'aceitar_todos' })}>Aceitar todos</Botao>
          <Botao variante="fantasma" tamanho="pequeno" onClick={aoPersonalizar}>Preferências</Botao>
        </div>
      </div>
    </section>
  );
}

const DESCRICOES: Record<CategoriaOpcional, { rotulo: string; texto: string }> = {
  analise: {
    rotulo: 'Análise',
    texto: 'Medir o uso do site para melhorá-lo. Hoje nenhuma ferramenta de análise é usada.',
  },
  publicidade: {
    rotulo: 'Publicidade',
    texto: 'Anúncios do Google AdSense nesta página pública. Podem usar cookies do Google.',
  },
};

function PreferenciasCookies({ aberto, atual, aoFechar, aoSalvar }: {
  aberto: boolean;
  atual: Consentimento | null;
  aoFechar: () => void;
  aoSalvar: (categorias: Record<CategoriaOpcional, boolean>) => void;
}) {
  return (
    <Modal aberto={aberto} titulo="Preferências de cookies" aoFechar={aoFechar} descricao="Escolha o que pode ser usado além do essencial. Você pode mudar quando quiser pelo rodapé do site.">
      {aberto && <FormularioPreferencias atual={atual} aoFechar={aoFechar} aoSalvar={aoSalvar} />}
    </Modal>
  );
}

function FormularioPreferencias({ atual, aoFechar, aoSalvar }: {
  atual: Consentimento | null;
  aoFechar: () => void;
  aoSalvar: (categorias: Record<CategoriaOpcional, boolean>) => void;
}) {
  const [categorias, setCategorias] = useState<Record<CategoriaOpcional, boolean>>(
    atual?.categorias ?? { analise: false, publicidade: false },
  );
  return (
    <form
      onSubmit={e => { e.preventDefault(); aoSalvar(categorias); }}
      className="flex flex-col gap-3"
    >
      <Marcacao
        nome="essenciais"
        rotulo="Essenciais (sempre ativos)"
        descricao="Entrada na conta, segurança, preferências do app e funcionamento offline."
        marcado
        desabilitado
        aoMudar={() => undefined}
      />
      {(Object.keys(DESCRICOES) as CategoriaOpcional[]).map(cat => (
        <Marcacao
          key={cat}
          nome={cat}
          rotulo={DESCRICOES[cat].rotulo}
          descricao={DESCRICOES[cat].texto}
          marcado={categorias[cat]}
          aoMudar={v => setCategorias(c => ({ ...c, [cat]: v }))}
        />
      ))}
      <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
        <Botao type="submit" variante="secundario">Salvar preferências</Botao>
      </div>
    </form>
  );
}
