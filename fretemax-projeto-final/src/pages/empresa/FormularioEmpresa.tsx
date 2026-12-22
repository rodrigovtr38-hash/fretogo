// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/FormularioEmpresa.tsx
// Etapa 1.3: formulário dos dados da empresa, usado no cadastro
// (/empresa/nova) e nas configurações (/empresa/:id/configuracoes).
// Quem valida de verdade é o servidor (validarDadosOrganizacao); aqui só
// evitamos enviar o que com certeza está incompleto.
// =========================================================

import { FormEvent, useState } from 'react';

import { CAPACIDADES, INFO_CAPACIDADE, type Capacidade, type Capacidades } from '../../lib/capacidades';
import type { DadosOrganizacao, EntradaOrganizacao } from '../../lib/empresa';
import { Aviso, Campo, Marcacao, Secao, Selecao, estiloBotao } from './ui';

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
const digitos = (v: string) => v.replace(/\D/g, '');
const ouNulo = (v: string) => (v.trim() ? v.trim() : null);

// Empresa nova começa contratando fretes (o que já funciona hoje); dá para mudar depois.
const CAPACIDADES_INICIAIS: Capacidades = {
  contrataFrete: true, contrataMotorista: false, contrataAjudante: false, prestaFrete: false, prestaServico: false,
};

export type EnvioEmpresa = EntradaOrganizacao & { tipoDocumento?: 'CNPJ' | 'CPF'; documento?: string };

interface Props {
  criacao: boolean;
  inicial?: DadosOrganizacao | null;
  rotuloEnviar: string;
  aoEnviar: (dados: EnvioEmpresa) => Promise<void>;
  erro: string | null;
}

export default function FormularioEmpresa({ criacao, inicial, rotuloEnviar, aoEnviar, erro }: Props) {
  const [tipoDocumento, setTipoDocumento] = useState<'CNPJ' | 'CPF'>('CNPJ');
  const [documento, setDocumento] = useState('');
  const [razaoSocial, setRazaoSocial] = useState(inicial?.razaoSocial || '');
  const [nomeFantasia, setNomeFantasia] = useState(inicial?.nomeFantasia || '');
  const [telefone, setTelefone] = useState(inicial?.telefone || '');
  const [email, setEmail] = useState(inicial?.email || '');
  const [cep, setCep] = useState(inicial?.endereco?.cep || '');
  const [logradouro, setLogradouro] = useState(inicial?.endereco?.logradouro || '');
  const [numero, setNumero] = useState(inicial?.endereco?.numero || '');
  const [bairro, setBairro] = useState(inicial?.endereco?.bairro || '');
  const [cidade, setCidade] = useState(inicial?.endereco?.cidade || '');
  const [uf, setUf] = useState(inicial?.endereco?.uf || '');
  const [capacidades, setCapacidades] = useState<Capacidades>(inicial ? { ...inicial.capacidades } : CAPACIDADES_INICIAIS);
  const marcar = (chave: Capacidade, valor: boolean) => setCapacidades(atual => ({ ...atual, [chave]: valor }));
  const [enviando, setEnviando] = useState(false);

  const tamanhoDocumento = tipoDocumento === 'CNPJ' ? 14 : 11;
  const telefoneDigitos = digitos(telefone).replace(/^55(?=\d{10,11}$)/, '');
  const faltando: string[] = [];
  if (criacao && digitos(documento).length !== tamanhoDocumento) faltando.push(tipoDocumento);
  if (razaoSocial.trim().length < 2) faltando.push(tipoDocumento === 'CPF' && criacao ? 'nome' : 'razão social');
  if (telefoneDigitos.length < 10 || telefoneDigitos.length > 11) faltando.push('telefone');
  if (!CAPACIDADES.some(chave => capacidades[chave])) faltando.push('o que a empresa faz');

  const aoSubmeter = async (evento: FormEvent) => {
    evento.preventDefault();
    if (faltando.length || enviando) return;
    setEnviando(true);
    const endereco = [cep, logradouro, numero, bairro, cidade, uf].some(v => v.trim())
      ? {
        cep: digitos(cep) || null, logradouro: ouNulo(logradouro), numero: ouNulo(numero),
        bairro: ouNulo(bairro), cidade: ouNulo(cidade), uf: ouNulo(uf),
      }
      : null;
    const dados: EnvioEmpresa = {
      razaoSocial: razaoSocial.trim(),
      nomeFantasia: ouNulo(nomeFantasia),
      telefone: telefoneDigitos,
      email: ouNulo(email),
      capacidades: { ...capacidades },
    };
    if (endereco || !criacao) dados.endereco = endereco;
    if (criacao) {
      dados.tipoDocumento = tipoDocumento;
      dados.documento = digitos(documento);
    }
    try {
      await aoEnviar(dados);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={aoSubmeter} noValidate className="flex flex-col gap-4">
      <Secao titulo="Identificação">
        <div className="flex flex-col gap-4">
          {criacao && (
            <>
              <Selecao
                nome="tipoDocumento"
                rotulo="Documento da empresa"
                valor={tipoDocumento}
                aoMudar={v => setTipoDocumento(v === 'CPF' ? 'CPF' : 'CNPJ')}
                opcoes={[{ valor: 'CNPJ', rotulo: 'CNPJ' }, { valor: 'CPF', rotulo: 'CPF (atuo sem CNPJ)' }]}
              />
              <Campo
                rotulo={tipoDocumento}
                name="documento"
                inputMode="numeric"
                value={documento}
                onChange={e => setDocumento(e.target.value)}
                maxLength={20}
                ajuda="Não pode ser trocado depois. Cada documento tem uma única empresa na plataforma."
              />
            </>
          )}
          <Campo
            rotulo={tipoDocumento === 'CPF' && criacao ? 'Nome completo' : 'Razão social'}
            name="razaoSocial"
            value={razaoSocial}
            onChange={e => setRazaoSocial(e.target.value)}
            maxLength={160}
          />
          <Campo rotulo="Nome fantasia (opcional)" name="nomeFantasia" value={nomeFantasia} onChange={e => setNomeFantasia(e.target.value)} maxLength={160} />
        </div>
      </Secao>

      <Secao titulo="Contato">
        <div className="flex flex-col gap-4">
          <Campo rotulo="Telefone com DDD" name="telefone" type="tel" inputMode="tel" autoComplete="tel" value={telefone} onChange={e => setTelefone(e.target.value)} maxLength={20} />
          <Campo rotulo="E-mail da empresa (opcional)" name="email" type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={160} />
        </div>
      </Secao>

      <Secao titulo="Endereço (opcional)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="CEP" name="cep" inputMode="numeric" value={cep} onChange={e => setCep(e.target.value)} maxLength={9} />
          <Campo rotulo="Rua" name="logradouro" value={logradouro} onChange={e => setLogradouro(e.target.value)} maxLength={160} />
          <Campo rotulo="Número" name="numero" value={numero} onChange={e => setNumero(e.target.value)} maxLength={20} />
          <Campo rotulo="Bairro" name="bairro" value={bairro} onChange={e => setBairro(e.target.value)} maxLength={120} />
          <Campo rotulo="Cidade" name="cidade" value={cidade} onChange={e => setCidade(e.target.value)} maxLength={120} />
          <Selecao
            nome="uf"
            rotulo="Estado"
            valor={uf}
            aoMudar={setUf}
            opcoes={[{ valor: '', rotulo: 'Selecione' }, ...UFS.map(u => ({ valor: u, rotulo: u }))]}
          />
        </div>
      </Secao>

      <Secao titulo="O que a empresa vai fazer no FRETOGO">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-slate-400">Marque tudo o que fizer sentido. Dá para ativar ou desativar depois em Configurações.</p>
          {(['contratar', 'oferecer'] as const).map(grupo => (
            <fieldset key={grupo} className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-slate-200">{grupo === 'contratar' ? 'Contratar' : 'Oferecer'}</legend>
              {CAPACIDADES.filter(chave => INFO_CAPACIDADE[chave].grupo === grupo).map(chave => (
                <Marcacao
                  key={chave}
                  nome={chave}
                  rotulo={INFO_CAPACIDADE[chave].titulo}
                  descricao={INFO_CAPACIDADE[chave].descricao}
                  marcado={capacidades[chave]}
                  aoMudar={valor => marcar(chave, valor)}
                />
              ))}
            </fieldset>
          ))}
          <p className="text-xs text-slate-500">Hoje já funciona a publicação de fretes. Motoristas, ajudantes e frota chegam nas próximas etapas.</p>
        </div>
      </Secao>

      {faltando.length > 0 && <p className="text-sm text-slate-400">Para continuar, preencha: {faltando.join(', ')}.</p>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}

      <button type="submit" disabled={faltando.length > 0 || enviando} className={estiloBotao.principal}>
        {enviando ? 'Salvando...' : rotuloEnviar}
      </button>
    </form>
  );
}
