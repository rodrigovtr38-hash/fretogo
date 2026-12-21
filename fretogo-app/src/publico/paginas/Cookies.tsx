// =========================================================
// NOME DO ARQUIVO: src/publico/paginas/Cookies.tsx
// Etapa COM-1: o que o site guarda no navegador, por categoria, e o botão
// para mudar a escolha. Só descreve o que o código realmente usa.
// O texto jurídico completo (Aviso de privacidade) depende do jurídico (J6).
// =========================================================

import { Botao, BotaoLink, Cartao, Logo, Selo } from '../../ui';
import { useConsentimento } from '../consentimento/consentimentoContexto';
import { usePaginaPublica } from '../seo';

const LINHAS: ReadonlyArray<{ categoria: string; tipo: 'essencial' | 'opcional'; itens: string[] }> = [
  {
    categoria: 'Essenciais',
    tipo: 'essencial',
    itens: [
      'Sessão de login do Google e do Firebase (manter você conectado com segurança).',
      'Preferências do aplicativo guardadas no aparelho (por exemplo, sons e avisos).',
      'Arquivos do aplicativo guardados pelo navegador para abrir mais rápido e funcionar sem internet. Dados de pagamentos, documentos e conversas não são guardados.',
      'A sua escolha sobre cookies (chave "fretogo_consentimento").',
    ],
  },
  {
    categoria: 'Análise',
    tipo: 'opcional',
    itens: ['Nenhuma ferramenta de análise é usada hoje. Se for adotada, só funcionará com a sua permissão.'],
  },
  {
    categoria: 'Publicidade',
    tipo: 'opcional',
    itens: ['Google AdSense, apenas na página inicial pública. Só carrega se você permitir. Nunca aparece nas áreas logadas.'],
  },
];

function rotuloEscolha(analise: boolean, publicidade: boolean) {
  if (analise && publicidade) return 'Todos os cookies permitidos';
  if (!analise && !publicidade) return 'Somente os essenciais';
  return publicidade ? 'Essenciais e publicidade' : 'Essenciais e análise';
}

export default function PaginaCookies() {
  const { consentimento, abrirPreferencias } = useConsentimento();

  usePaginaPublica({
    titulo: 'Cookies | FRETOGO',
    descricao: 'O que o FRETOGO guarda no seu navegador, por categoria, e como mudar a sua escolha.',
    caminho: '/cookies',
  });

  return (
    <div className="min-h-[100dvh] bg-nevoa text-tinta">
      <header className="bg-marinho">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo tom="escuro" />
          <BotaoLink to="/" variante="fantasma" tom="escuro" tamanho="pequeno">Voltar ao início</BotaoLink>
        </div>
      </header>
      <main id="conteudo" className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-titulo text-3xl font-bold text-marinho">Cookies e armazenamento</h1>
        <p className="mt-3 text-slate-600">
          O que o FRETOGO guarda no seu navegador e para quê. O essencial é necessário para o site funcionar;
          o resto só com a sua permissão.
        </p>

        <Cartao className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-semibold text-marinho">Sua escolha atual: </span>
            {consentimento ? rotuloEscolha(consentimento.categorias.analise, consentimento.categorias.publicidade) : 'nenhuma escolha registrada'}
          </p>
          <Botao variante="secundario" tamanho="pequeno" onClick={abrirPreferencias}>Mudar preferências</Botao>
        </Cartao>

        <div className="mt-6 flex flex-col gap-4">
          {LINHAS.map(l => (
            <Cartao key={l.categoria}>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold text-marinho">{l.categoria}</h2>
                <Selo tom={l.tipo === 'essencial' ? 'neutro' : 'destaque'}>{l.tipo === 'essencial' ? 'Sempre ativos' : 'Opcional'}</Selo>
              </div>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
                {l.itens.map(i => <li key={i}>{i}</li>)}
              </ul>
            </Cartao>
          ))}
        </div>

        <p className="mt-8 text-sm text-slate-600">
          O Aviso de privacidade completo será publicado após a revisão jurídica.
        </p>
      </main>
    </div>
  );
}
