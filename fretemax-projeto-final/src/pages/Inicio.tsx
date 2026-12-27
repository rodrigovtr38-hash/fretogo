// =========================================================
// NOME DO ARQUIVO: src/pages/Inicio.tsx
// Etapa 1.2: área inicial da conta única. Mostra as opções conforme as
// atividades da pessoa (motorista, prestador, empresas, Torre), calculadas em
// src/lib/conta.ts (opcoesDoInicio). Quem ainda não tem usuarios/{uid}
// completa o cadastro aqui (Cloud Function registrarUsuario).
// =========================================================

import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';

import { useConta } from '../context/contaContexto';
import { opcoesDoInicio, type AcaoInicio, type GrupoInicio } from '../lib/conta';
import { TelaCarregando } from '../components/RotaProtegida';

const somenteDigitos = (valor: string) => valor.replace(/\D/g, '');

function mensagemDoServidor(erro: unknown): string {
  const e = erro as { code?: string; message?: string };
  const codigo = String(e?.code || '').replace(/^functions\//, '');
  if ((codigo === 'invalid-argument' || codigo === 'failed-precondition') && e?.message) return e.message;
  if (codigo === 'unavailable' || codigo === 'deadline-exceeded') return 'Sem conexão com o servidor. Tente de novo em instantes.';
  return 'Não foi possível salvar seu cadastro agora. Tente de novo em instantes.';
}

function CompletarCadastro() {
  const { conta, registrar, sair } = useConta();
  const [nome, setNome] = useState(conta.motorista?.nome || conta.nomeExibicao || '');
  const [telefone, setTelefone] = useState(conta.motorista?.telefone || '');
  const [aceite, setAceite] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const digitos = somenteDigitos(telefone).replace(/^55(?=\d{10,11}$)/, '');
  const valido = nome.trim().length >= 2 && digitos.length >= 10 && digitos.length <= 11 && aceite;

  const aoEnviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!valido || enviando) return;
    setErro(null);
    setEnviando(true);
    try {
      await registrar({ nome: nome.trim(), telefone: digitos, aceiteTermos: true });
    } catch (e) {
      setErro(mensagemDoServidor(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="relative z-10 mx-auto w-full max-w-md px-5 py-10 [padding-top:max(2.5rem,env(safe-area-inset-top))]">
      <h1 className="text-2xl font-black text-white">Complete seu cadastro</h1>
      <p className="mt-2 text-sm text-slate-300">
        {conta.motorista
          ? 'Encontramos seu cadastro de motorista. Confirme seus dados para usar a mesma conta em todo o FRETOGO.'
          : 'Só falta isso para você usar o FRETOGO.'}
      </p>

      <form onSubmit={aoEnviar} className="mt-8 flex flex-col gap-5" noValidate>
        <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
          Seu nome
          <input
            name="nome"
            autoComplete="name"
            value={nome}
            onChange={e => setNome(e.target.value)}
            maxLength={120}
            className="min-h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-base text-white outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold text-slate-200">
          Celular com DDD
          <input
            name="telefone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(11) 98888-7777"
            value={telefone}
            onChange={e => setTelefone(e.target.value)}
            maxLength={20}
            className="min-h-12 rounded-xl border border-white/10 bg-white/5 px-4 text-base text-white outline-none focus:border-cyan-400"
          />
        </label>

        <label className="flex items-start gap-3 text-sm text-slate-300">
          <input
            name="aceite"
            type="checkbox"
            checked={aceite}
            onChange={e => setAceite(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-cyan-500"
          />
          <span>Li e aceito os Termos de uso e a Política de privacidade do FRETOGO.</span>
        </label>

        {erro && (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{erro}</p>
        )}

        <button
          type="submit"
          disabled={!valido || enviando}
          className="inline-flex min-h-14 items-center justify-center rounded-xl bg-cyan-600 px-5 text-base font-bold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          {enviando ? 'Salvando...' : 'Continuar'}
        </button>
      </form>

      <button type="button" onClick={() => void sair()} className="mt-6 text-sm font-semibold text-slate-400 hover:text-white">
        Sair e entrar com outra conta
      </button>
    </main>
  );
}

function BotaoAcao({ acao }: { acao: AcaoInicio }) {
  const base = 'inline-flex min-h-12 w-full items-center justify-center rounded-xl px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300';
  if (!acao.destino) {
    return (
      <span aria-disabled="true" className={`${base} cursor-not-allowed border border-white/10 bg-white/5 text-slate-400`}>
        {acao.rotulo} · em breve
      </span>
    );
  }
  const estilo = acao.situacao === 'disponivel'
    ? 'bg-cyan-600 text-white hover:bg-cyan-500'
    : 'border border-white/15 bg-white/5 text-white hover:bg-white/10';
  return (
    <Link to={acao.destino} className={`${base} ${estilo}`}>
      {acao.rotulo}
    </Link>
  );
}

function CartaoGrupo({ grupo }: { grupo: GrupoInicio }) {
  return (
    <section aria-labelledby={`grupo-${grupo.id}`} className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
      <h2 id={`grupo-${grupo.id}`} className="text-lg font-black text-white">{grupo.titulo}</h2>
      <p className="mt-1 text-sm text-slate-300">{grupo.descricao}</p>
      {grupo.aviso && (
        <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{grupo.aviso}</p>
      )}
      <div className="mt-4 flex flex-col gap-2">
        {grupo.acoes.map(acao => <BotaoAcao key={acao.id} acao={acao} />)}
      </div>
    </section>
  );
}

export default function Inicio() {
  const { conta, sair } = useConta();

  if (conta.estado === 'carregando') return <TelaCarregando />;
  if (conta.estado === 'sem_registro') return <CompletarCadastro />;

  const grupos = opcoesDoInicio(conta);
  const primeiroNome = (conta.nomeExibicao || '').split(' ')[0];

  return (
    <main className="relative z-10 mx-auto w-full max-w-2xl px-5 py-8 [padding-top:max(2rem,env(safe-area-inset-top))] [padding-bottom:max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">FRETOGO</p>
          <h1 className="text-2xl font-black text-white">{primeiroNome ? `Olá, ${primeiroNome}` : 'Olá'}</h1>
        </div>
        <button
          type="button"
          onClick={() => void sair()}
          className="min-h-11 rounded-xl border border-white/10 px-4 text-sm font-semibold text-slate-300 hover:bg-white/5 hover:text-white"
        >
          Sair
        </button>
      </header>

      {conta.estado === 'indisponivel' && (
        <p role="status" className="mt-6 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          Seu cadastro completo ainda não está disponível. Enquanto isso, use os atalhos abaixo normalmente.
        </p>
      )}

      <p className="mt-6 text-sm text-slate-300">O que você quer fazer agora?</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {grupos.map(grupo => <CartaoGrupo key={grupo.id} grupo={grupo} />)}
      </div>
    </main>
  );
}
