// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/PublicarOportunidade.tsx
// Fase E3 (T9): /empresa/:orgId/publicar ("Publicar oportunidade").
// Entrada única para as três modalidades de contratação da empresa. Cada uma
// abre o formulário próprio, com campos e regras próprios, e chega a um feed só:
//   - Publicar frete           -> /cliente?org=<id> (fluxo atual, Mercado Pago)
//   - Motorista sem veículo    -> /empresa/<id>/vagas (T5)
//   - Solicitar ajudantes      -> /empresa/<id>/ajudantes (T9)
// O que a pessoa não pode usar aparece com o motivo, sem link
// (opcoesDePublicacao em src/lib/empresa.ts).
// =========================================================

import { Link } from 'react-router-dom';

import { nomeDaEmpresa, opcoesDePublicacao } from '../../lib/empresa';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Pagina, estiloBotao } from './ui';

export default function PublicarOportunidade() {
  const { orgId, leitura, recarregar } = useOrganizacao();
  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const opcoes = opcoesDePublicacao(org);
  return (
    <Pagina titulo="Publicar oportunidade" subtitulo="O que a empresa precisa agora? Cada opção tem o seu formulário e chega só a quem faz esse trabalho." voltar={{ para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) }}>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {opcoes.map(o => (
          <li key={o.id} aria-label={o.titulo} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="text-lg font-bold text-white">{o.titulo}</h2>
            <p className="text-sm text-slate-300">{o.descricao}</p>
            <p className="text-xs text-slate-400">Quem vê: {o.publico}</p>
            <div className="mt-auto flex flex-col gap-2">
              {o.destino ? (
                <Link to={o.destino} className={estiloBotao.principal}>Continuar</Link>
              ) : (
                <>
                  <p className="text-sm text-amber-200">{o.motivo}</p>
                  {o.podeAtivar && <Link to={`/empresa/${org.id}/dados`} className={estiloBotao.secundario}>Ativar nos dados da empresa</Link>}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Pagina>
  );
}
