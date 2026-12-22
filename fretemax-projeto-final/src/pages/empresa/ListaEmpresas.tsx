// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/ListaEmpresas.tsx
// Etapa 1.3: /empresa. Empresas em que a pessoa é membro ativo
// (lidas pelo ContaProvider) e o atalho para cadastrar uma empresa.
// =========================================================

import { Link } from 'react-router-dom';

import { useConta } from '../../context/contaContexto';
import { TelaCarregando } from '../../components/RotaProtegida';
import { nomePapel, situacaoVerificacao } from '../../lib/empresa';
import { Pagina, Selo, estiloBotao } from './ui';
import { selosDasCapacidades } from '../../lib/capacidades';

export default function ListaEmpresas() {
  const { conta } = useConta();
  if (conta.estado === 'carregando') return <TelaCarregando />;

  const empresas = conta.organizacoes.filter(org => org.statusMembro === 'ativo');

  return (
    <Pagina titulo="Minha empresa" subtitulo="Empresas que você administra ou das quais participa." voltar={{ para: '/inicio', rotulo: 'Início' }}>
      {empresas.length === 0 && (
        <p className="text-sm text-slate-300">
          Você ainda não faz parte de nenhuma empresa. Cadastre a sua para publicar fretes e, em breve, solicitar ajudantes com a mesma conta.
        </p>
      )}

      {empresas.map(org => {
        const situacao = situacaoVerificacao(org.verificacao);
        return (
          <Link
            key={org.id}
            to={`/empresa/${org.id}`}
            className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-900/70 p-5 transition hover:border-cyan-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <span className="break-words text-lg font-black text-white">{org.nome}</span>
            <span className="flex flex-wrap gap-2">
              <Selo>{nomePapel(org.papel)}</Selo>
              {selosDasCapacidades(org.capacidades).map(selo => <Selo key={selo}>{selo}</Selo>)}
              <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
            </span>
          </Link>
        );
      })}

      <Link to="/empresa/nova" className={empresas.length ? estiloBotao.secundario : estiloBotao.principal}>
        {empresas.length ? 'Cadastrar outra empresa' : 'Cadastrar minha empresa'}
      </Link>
    </Pagina>
  );
}
