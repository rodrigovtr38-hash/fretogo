// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/DadosEmpresa.tsx
// Etapa 1.3:
// - /empresa/:orgId/dados          → "Minha empresa": consulta dos dados.
// - /empresa/:orgId/configuracoes  → edição (Cloud Function atualizarOrganizacao),
//   só para quem tem org.editar. Documento e verificação não são editáveis.
// Etapa 1.4: quem tem verificacao.solicitar envia os documentos da empresa
// para a análise da Torre (EnvioDocumentos).
// =========================================================

import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useConta } from '../../context/contaContexto';
import { useServicosEmpresa } from '../../context/empresaContexto';
import { temPermissaoOrganizacao } from '../../lib/permissoesOrganizacao';
import {
  formatarDocumento,
  formatarTelefone,
  mensagemDeErro,
  nomeDaEmpresa,
  situacaoVerificacao,
  type DadosOrganizacao,
} from '../../lib/empresa';
import EnvioDocumentos from '../../components/EnvioDocumentos';
import FormularioEmpresa, { type EnvioEmpresa } from './FormularioEmpresa';
import { EstadoDaLeitura, useOrganizacao } from './useOrganizacao';
import { Aviso, Pagina, Secao, Selo, estiloBotao } from './ui';

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-white/5 py-2 last:border-0 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{rotulo}</dt>
      <dd className="break-words text-sm text-white sm:text-right">{valor || 'Não informado'}</dd>
    </div>
  );
}

function enderecoEmTexto(org: DadosOrganizacao): string | null {
  const e = org.endereco;
  if (!e) return null;
  const rua = [e.logradouro, e.numero].filter(Boolean).join(', ');
  const local = [e.bairro, e.cidade && e.uf ? `${e.cidade}/${e.uf}` : e.cidade || e.uf].filter(Boolean).join(' · ');
  return [rua, local, e.cep].filter(Boolean).join(' · ') || null;
}

export default function DadosEmpresa({ modo }: { modo: 'ver' | 'editar' }) {
  const { orgId, leitura, recarregar } = useOrganizacao();
  const servicos = useServicosEmpresa();
  const { recarregarOrganizacoes } = useConta();
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  if (leitura.estado !== 'ok') return <EstadoDaLeitura leitura={leitura} aoTentarDeNovo={recarregar} />;
  const { org } = leitura;
  const podeEditar = temPermissaoOrganizacao(org.meuPapel, 'org.editar');
  const voltar = { para: `/empresa/${orgId}`, rotulo: nomeDaEmpresa(org) };

  if (modo === 'editar') {
    if (!podeEditar) {
      return (
        <Pagina titulo="Configurações" voltar={voltar}>
          <p className="text-sm text-slate-300">Seu papel nesta empresa não permite editar os dados. Fale com um dono ou gestor.</p>
        </Pagina>
      );
    }
    const aoEnviar = async (dados: EnvioEmpresa) => {
      setErro(null);
      setSalvo(false);
      try {
        await servicos.atualizarOrganizacao(orgId, dados);
        setSalvo(true);
        recarregar();
        recarregarOrganizacoes?.();
      } catch (e) {
        setErro(mensagemDeErro(e, 'Não foi possível salvar agora. Tente de novo em instantes.'));
      }
    };
    return (
      <Pagina titulo="Configurações" subtitulo="Dados, módulos e como a empresa atua." voltar={voltar}>
        <p className="text-sm text-slate-400">
          {org.tipoDocumento} {formatarDocumento(org.tipoDocumento, org.documento)}. O documento não pode ser alterado.
        </p>
        {salvo && <Aviso tom="ok">Alterações salvas.</Aviso>}
        <FormularioEmpresa key={`${org.id}-${org.razaoSocial}`} criacao={false} inicial={org} rotuloEnviar="Salvar alterações" aoEnviar={aoEnviar} erro={erro} />
      </Pagina>
    );
  }

  const situacao = situacaoVerificacao(org.verificacao.status);
  return (
    <Pagina titulo="Minha empresa" subtitulo={nomeDaEmpresa(org)} voltar={voltar}>
      <Secao titulo="Verificação">
        <div className="flex flex-col gap-3">
          <Selo tom={situacao.tom}>{situacao.rotulo}</Selo>
          <p className="text-sm text-slate-300">{situacao.texto}</p>
          {org.verificacao.motivo && <p className="text-sm text-slate-300">Motivo: {org.verificacao.motivo}</p>}
          {(org.verificacao.status === 'pendente' || org.verificacao.status === 'recusada') && (
            org.verificacao.emAnalise
              ? <p className="text-sm text-slate-300">Documentos enviados. A Torre está analisando.</p>
              : temPermissaoOrganizacao(org.meuPapel, 'verificacao.solicitar')
                ? <EnvioDocumentos alvo={{ tipo: 'organizacao', id: orgId }} aoEnviar={recarregar} />
                : <p className="text-xs text-slate-400">Um dono ou gestor pode enviar os documentos da empresa.</p>
          )}
        </div>
      </Secao>

      <Secao titulo="Dados de cadastro">
        <dl>
          <Linha rotulo={org.tipoDocumento} valor={formatarDocumento(org.tipoDocumento, org.documento)} />
          <Linha rotulo={org.tipoDocumento === 'CPF' ? 'Nome' : 'Razão social'} valor={org.razaoSocial} />
          <Linha rotulo="Nome fantasia" valor={org.nomeFantasia} />
          <Linha rotulo="Telefone" valor={formatarTelefone(org.telefone)} />
          <Linha rotulo="E-mail" valor={org.email} />
          <Linha rotulo="Endereço" valor={enderecoEmTexto(org)} />
        </dl>
      </Secao>

      <Secao titulo="Módulos e atuação">
        <div className="flex flex-wrap gap-2">
          <Selo tom={org.modulos.fretes ? 'ok' : 'neutro'}>Fretes: {org.modulos.fretes ? 'ativo' : 'desativado'}</Selo>
          <Selo tom={org.modulos.servicos ? 'ok' : 'neutro'}>Serviços: {org.modulos.servicos ? 'ativo' : 'desativado'}</Selo>
          {org.papeis.contratante && <Selo>Contrata</Selo>}
          {org.papeis.prestadora && <Selo>Presta serviços</Selo>}
        </div>
      </Secao>

      {podeEditar && (
        <Link to={`/empresa/${orgId}/configuracoes`} className={estiloBotao.secundario}>Editar dados</Link>
      )}
    </Pagina>
  );
}
