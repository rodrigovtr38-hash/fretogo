// =========================================================
// NOME DO ARQUIVO: src/pages/empresa/FormularioEmpresa.tsx
// Etapa 1.3: formulário dos dados da empresa, usado no cadastro
// (/empresa/nova) e nas configurações (/empresa/:id/configuracoes).
// CAD-1: no cadastro, o formulário vira 4 passos (documento, contato,
// atividades e revisão). O rascunho fica só na memória da tela: nada vai para
// o aparelho, e o servidor recebe uma única chamada no fim. A edição continua
// numa tela só.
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

const PASSOS = ['Empresa', 'Contato', 'Atividades', 'Revisar'] as const;

interface Props {
  criacao: boolean;
  inicial?: DadosOrganizacao | null;
  /** CAD-1: atividades já marcadas no cadastro (ex.: link "Sou empresa prestadora"). */
  capacidadesIniciais?: Partial<Capacidades>;
  rotuloEnviar: string;
  aoEnviar: (dados: EnvioEmpresa) => Promise<void>;
  erro: string | null;
}

export default function FormularioEmpresa({ criacao, inicial, capacidadesIniciais, rotuloEnviar, aoEnviar, erro }: Props) {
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
  const [capacidades, setCapacidades] = useState<Capacidades>(() => {
    if (inicial) return { ...inicial.capacidades };
    if (capacidadesIniciais && CAPACIDADES.some(chave => capacidadesIniciais[chave])) {
      return { ...CAPACIDADES_INICIAIS, contrataFrete: false, ...capacidadesIniciais };
    }
    return CAPACIDADES_INICIAIS;
  });
  const [passo, setPasso] = useState(0);
  const marcar = (chave: Capacidade, valor: boolean) => setCapacidades(atual => ({ ...atual, [chave]: valor }));
  const [enviando, setEnviando] = useState(false);

  const tamanhoDocumento = tipoDocumento === 'CNPJ' ? 14 : 11;
  const telefoneDigitos = digitos(telefone).replace(/^55(?=\d{10,11}$)/, '');
  // O que falta em cada passo (o último passo é a revisão).
  const faltandoPorPasso: string[][] = [[], [], [], []];
  if (criacao && digitos(documento).length !== tamanhoDocumento) faltandoPorPasso[0].push(tipoDocumento);
  if (razaoSocial.trim().length < 2) faltandoPorPasso[0].push(tipoDocumento === 'CPF' && criacao ? 'nome' : 'razão social');
  if (telefoneDigitos.length < 10 || telefoneDigitos.length > 11) faltandoPorPasso[1].push('telefone');
  if (!CAPACIDADES.some(chave => capacidades[chave])) faltandoPorPasso[2].push('o que a empresa faz');
  const faltando = faltandoPorPasso.flat();
  const faltandoAqui = criacao && passo < 3 ? faltandoPorPasso[passo] : faltando;

  const aoSubmeter = async (evento: FormEvent) => {
    evento.preventDefault();
    if (criacao && passo < 3) {
      if (faltandoPorPasso[passo].length === 0) setPasso(passo + 1);
      return;
    }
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

  const blocoEmpresa = (
    <>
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
    </>
  );
  const blocoContato = (
    <>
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
    </>
  );
  const blocoAtividades = (
    <>
      <Secao titulo="O que a empresa vai fazer no FRETOGO">
        <div className="flex flex-col gap-5">
          <p className="text-sm text-slate-600">Marque tudo o que fizer sentido. Dá para ativar ou desativar depois em Configurações.</p>
          {(['contratar', 'oferecer'] as const).map(grupo => (
            <fieldset key={grupo} className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-semibold text-slate-800">{grupo === 'contratar' ? 'Contratar' : 'Oferecer'}</legend>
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
          <p className="text-xs text-slate-600">Hoje já funciona a publicação de fretes. Motoristas, ajudantes e frota chegam nas próximas etapas.</p>
        </div>
      </Secao>
    </>
  );
  const ativas = CAPACIDADES.filter(chave => capacidades[chave]);
  const blocoRevisao = (
    <Secao titulo="Confira antes de cadastrar">
      <dl className="flex flex-col gap-3 text-sm">
        <div><dt className="text-slate-600">{tipoDocumento}</dt><dd className="font-semibold text-tinta">{digitos(documento)}</dd></div>
        <div><dt className="text-slate-600">{tipoDocumento === 'CPF' ? 'Nome' : 'Razão social'}</dt><dd className="break-words font-semibold text-tinta">{razaoSocial.trim()}{nomeFantasia.trim() ? ` (${nomeFantasia.trim()})` : ''}</dd></div>
        <div><dt className="text-slate-600">Telefone</dt><dd className="font-semibold text-tinta">{telefoneDigitos}</dd></div>
        <div>
          <dt className="text-slate-600">O que a empresa vai fazer</dt>
          <dd><ul className="mt-1 list-disc pl-5 text-tinta">{ativas.map(chave => <li key={chave}>{INFO_CAPACIDADE[chave].titulo}</li>)}</ul></dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-slate-600">Você será o dono da empresa. A verificação começa em análise pela equipe FRETOGO.</p>
    </Secao>
  );

  const rodape = (
    <>
      {faltandoAqui.length > 0 && <p className="text-sm text-slate-600">Para continuar, preencha: {faltandoAqui.join(', ')}.</p>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}
    </>
  );

  if (!criacao) {
    return (
      <form onSubmit={aoSubmeter} noValidate className="flex flex-col gap-4">
        {blocoEmpresa}
        {blocoContato}
        {blocoAtividades}
        {rodape}
        <button type="submit" disabled={faltando.length > 0 || enviando} className={estiloBotao.principal}>
          {enviando ? 'Salvando...' : rotuloEnviar}
        </button>
      </form>
    );
  }

  const ultimo = passo === PASSOS.length - 1;
  return (
    <form onSubmit={aoSubmeter} noValidate className="flex flex-col gap-4" aria-label="Cadastro da empresa">
      <div>
        <p className="text-sm font-semibold text-slate-700" aria-live="polite">Etapa {passo + 1} de {PASSOS.length}: {PASSOS[passo]}</p>
        <ol className="mt-2 grid grid-cols-4 gap-2" aria-hidden="true">
          {PASSOS.map((nome, i) => <li key={nome} className={`h-1.5 rounded-full ${i <= passo ? 'bg-amarelo-escuro' : 'bg-slate-100'}`} />)}
        </ol>
      </div>
      {passo === 0 && blocoEmpresa}
      {passo === 1 && blocoContato}
      {passo === 2 && blocoAtividades}
      {passo === 3 && blocoRevisao}
      {rodape}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        {passo > 0 && (
          <button type="button" onClick={() => setPasso(passo - 1)} disabled={enviando} className={estiloBotao.secundario}>Voltar</button>
        )}
        <button type="submit" disabled={faltandoAqui.length > 0 || enviando} className={`${estiloBotao.principal} sm:flex-1`}>
          {ultimo ? (enviando ? 'Salvando...' : rotuloEnviar) : 'Continuar'}
        </button>
      </div>
    </form>
  );
}
