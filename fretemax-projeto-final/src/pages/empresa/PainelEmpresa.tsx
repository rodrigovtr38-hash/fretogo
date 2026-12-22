// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/PainelEmpresa.tsx
// Etapa 1.3: /empresa/:orgId. Painel da empresa: situação, módulos, o papel
// da pessoa e os atalhos permitidos (src/lib/empresa.ts, cartoesDoPainel).
// "Publicar frete" leva ao fluxo atual (/cliente), sem duplicá-lo.
// =========================================================

import { Link } from 'react-router-dom';

import { cartoesDoPainel, nomeDaEmpresa, nomePapel, oQuePodeFazer, situacaoVerificacao, type CartaoPainel } from '../../lib/empresa';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Pagina, Secao, Selo } from './ui';
import { selosDasCapacidades } from '../../lib/capacidades';

function Cartao({ cartao }: { cartao: CartaoPainel }) {
  const corpo = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="text-base font-black text-white">{cartao.titulo}</span>
        {!cartao.destino && <Selo>Em breve</Selo>}
      </span>
      <span className="mt-1 block text-sm text-slate-300">{cartao.descricao}</span>
    </>
  );
  const base = 'block min-h-12 rounded-2xl border p-5';
  if (!cartao.destino) {
    return <div aria-disabled="true" data-cartao={cartao.id} className={`${base} border-white/5 bg-slate-900/40 opacity-80`}>{corpo}</div>;
  }
  return (
    <Link
      to={cartao.destino}
      data-cartao={cartao.id}
      className={`${base} border-white/10 bg-slate-900/70 transition hover:border-cyan-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300`}
    >
      {corpo}
    </Link>
  );
}

export default function PainelEmpresa() {
  const { leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;

  const { org } = leitura;
  const situacao = situacaoVerificacao(org.verificacao.status);
  const cartoes = cartoesDoPainel(org);
  const disponiveis = cartoes.filter(c => c.destino);
  const emBreve = cartoes.filter(c => !c.destino);

  return (
    <Pagina titulo={nomeDaEmpresa(org)} voltar={{ para: '/empresa', rotulo: 'Minha empresa' }}>
      <div className="flex flex-wrap gap-2">
        <Selo>Você: {nomePapel(org.meuPapel)}</Selo>
        {selosDasCapacidades(org.capacidades).map(selo => <Selo key={selo}>{selo}</Selo>)}
        <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
      </div>

      {org.verificacao.status !== 'aprovada' && <Aviso tom={situacao.tom}>{situacao.texto}</Aviso>}

      <div className="grid gap-3 sm:grid-cols-2">
        {disponiveis.map(c => <Cartao key={c.id} cartao={c} />)}
      </div>

      {emBreve.length > 0 && (
        <Secao titulo="Chegando em breve">
          <div className="grid gap-3 sm:grid-cols-2">
            {emBreve.map(c => <Cartao key={c.id} cartao={c} />)}
          </div>
        </Secao>
      )}

      <Secao titulo={`Seu papel: ${nomePapel(org.meuPapel)}`} id="papel">
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-slate-300">
          {oQuePodeFazer(org.meuPapel).map(item => <li key={item}>{item}</li>)}
        </ul>
      </Secao>
    </Pagina>
  );
}
