// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/NovaEmpresa.tsx
// Etapa 1.3: /empresa/nova. Cadastra a empresa pela Cloud Function
// criarOrganizacao; quem cadastra vira dono. A verificação começa "em análise".
// CAD-1: cadastro em passos; ?atividade=prestaServico (ou outra capacidade,
// separadas por vírgula) já deixa a opção marcada.
// =========================================================

import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useServicosEmpresa } from '../../context/empresaContexto';
import { capacidadesDoLink } from '../../lib/capacidades';
import { mensagemDeErro } from '../../lib/empresa';
import FormularioEmpresa, { type EnvioEmpresa } from './FormularioEmpresa';
import { Pagina } from './ui';

export default function NovaEmpresa() {
  const servicos = useServicosEmpresa();
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
  const [parametros] = useSearchParams();
  const [iniciais] = useState(() => capacidadesDoLink(parametros.get('atividade')));

  const aoEnviar = async (dados: EnvioEmpresa) => {
    setErro(null);
    try {
      const id = await servicos.criarOrganizacao({ ...dados, tipoDocumento: dados.tipoDocumento!, documento: dados.documento! });
      navigate(`/empresa/${id}`, { replace: true });
    } catch (e) {
      setErro(mensagemDeErro(e, 'Não foi possível cadastrar a empresa agora. Tente de novo em instantes.'));
    }
  };

  return (
    <Pagina
      titulo="Cadastrar minha empresa"
      subtitulo="Com um cadastro, sua empresa usa Fretes e Serviços. Você será o dono e poderá chamar sua equipe."
      voltar={{ para: '/empresa', rotulo: 'Minha empresa' }}
    >
      <FormularioEmpresa criacao capacidadesIniciais={iniciais} rotuloEnviar="Cadastrar empresa" aoEnviar={aoEnviar} erro={erro} />
    </Pagina>
  );
}
