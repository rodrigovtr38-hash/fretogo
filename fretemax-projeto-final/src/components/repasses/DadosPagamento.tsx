// =========================================================
// E5-3a: "Dados para receber" em /conta. Chave Pix do profissional (ajudante,
// motorista sem veículo e transportador). Fica em área privada: a empresa nunca
// vê; a Torre lê só para fazer o Pix, com registro. O app não faz Pix.
// =========================================================

import { FormEvent, useEffect, useState } from 'react';

import { Aviso, Campo, Selecao, estiloBotao } from '../../pages/empresa/ui';
import { useServicosRepasses, type DadosPagamentoLidos } from '../../context/repassesContexto';
import { TIPOS_CHAVE_PIX, normalizarChave, cpfValido, cnpjValido, type TipoChavePix } from '../../lib/repasses';
import { mensagemDeErro } from '../../lib/empresa';

const OPCOES = Object.entries(TIPOS_CHAVE_PIX).map(([valor, rotulo]) => ({ valor, rotulo }));

export default function DadosPagamento() {
  const servicos = useServicosRepasses();
  const [atual, setAtual] = useState<DadosPagamentoLidos | null | undefined>(undefined);
  const [editando, setEditando] = useState(false);
  const [tipoChave, setTipoChave] = useState<TipoChavePix>('cpf');
  const [chave, setChave] = useState('');
  const [nomeTitular, setNomeTitular] = useState('');
  const [documentoTitular, setDocumentoTitular] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    let vivo = true;
    servicos.lerMeusDados().then(d => { if (vivo) setAtual(d); }).catch(() => { if (vivo) setAtual(null); });
    return () => { vivo = false; };
  }, [servicos]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(false);
    const n = normalizarChave(tipoChave, chave);
    if (n.ok === false) return setErro(n.erro);
    const doc = documentoTitular.replace(/\D/g, '');
    if (!(doc.length === 11 ? cpfValido(doc) : doc.length === 14 && cnpjValido(doc))) return setErro('CPF ou CNPJ do titular inválido.');
    if (nomeTitular.trim().length < 3) return setErro('Informe o nome do titular da conta.');
    setSalvando(true);
    try {
      await servicos.salvarMeusDados({ tipoChave, chave, nomeTitular, documentoTitular: doc });
      setAtual(await servicos.lerMeusDados());
      setEditando(false);
      setSalvo(true);
    } catch (erroSalvar) {
      setErro(mensagemDeErro(erroSalvar));
    } finally {
      setSalvando(false);
    }
  }

  if (atual === undefined) return <p className="mt-3 text-sm text-slate-600">Carregando…</p>;

  return (
    <div className="mt-3 space-y-3 text-sm">
      <p className="text-slate-600">
        Para receber os dias trabalhados por Pix. A empresa não vê esses dados. A Torre do FRETOGO usa a chave só para fazer o seu pagamento.
      </p>
      {salvo && <Aviso tom="ok">Chave Pix salva.</Aviso>}
      {atual && !editando && (
        <dl className="grid gap-2" aria-label="Chave Pix cadastrada">
          <div><dt className="font-semibold text-slate-600">Chave ({TIPOS_CHAVE_PIX[atual.tipoChave]})</dt><dd className="break-all text-tinta">{atual.chave}</dd></div>
          <div><dt className="font-semibold text-slate-600">Titular</dt><dd className="text-tinta">{atual.nomeTitular} · {atual.documentoMascarado}</dd></div>
        </dl>
      )}
      {!atual && !editando && <Aviso>Você ainda não cadastrou uma chave Pix. Sem ela, os dias trabalhados ficam aguardando para serem pagos.</Aviso>}
      {!editando && (
        <button type="button" className={estiloBotao.secundario} onClick={() => { setEditando(true); setSalvo(false); }}>
          {atual ? 'Trocar chave Pix' : 'Cadastrar chave Pix'}
        </button>
      )}
      {editando && (
        <form onSubmit={salvar} className="space-y-3" aria-label="Chave Pix para receber">
          <Selecao rotulo="Tipo da chave" nome="tipoChave" valor={tipoChave} aoMudar={v => setTipoChave(v as TipoChavePix)} opcoes={OPCOES} />
          <Campo rotulo="Chave Pix" name="chave" value={chave} onChange={e => setChave(e.target.value)} autoComplete="off" required />
          <Campo rotulo="Nome do titular da conta" name="nomeTitular" value={nomeTitular} onChange={e => setNomeTitular(e.target.value)} required />
          <Campo rotulo="CPF ou CNPJ do titular" name="documentoTitular" inputMode="numeric" value={documentoTitular} onChange={e => setDocumentoTitular(e.target.value)} required />
          {atual && <p className="text-xs text-slate-600">Dias que já estão na fila de pagamento continuam com a chave anterior; peça à Torre para trocar, se precisar.</p>}
          {erro && <Aviso tom="erro">{erro}</Aviso>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={estiloBotao.principal} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar chave Pix'}</button>
            <button type="button" className={estiloBotao.secundario} onClick={() => { setEditando(false); setErro(null); }}>Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
