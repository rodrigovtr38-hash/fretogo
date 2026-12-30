// =========================================================
// NOME DO ARQUIVO: src/pages/Inicio.tsx
// Etapa 1.2: área inicial da conta única. Mostra as opções conforme as
// atividades da pessoa (motorista, prestador, empresas, Torre), calculadas em
// src/lib/conta.ts (opcoesDoInicio). Quem ainda não tem usuarios/{uid}
// completa o cadastro aqui (Cloud Function registrarUsuario).
// Etapa UX-3: atividade da pessoa primeiro; contratar e ativar novas
// atividades ficam em "Outras opções" (separarGruposDoInicio).
// =========================================================

import { FormEvent, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';

import { useConta } from '../context/contaContexto';
import { deveEntrarAutomaticamente, entradaAutomatica, marcarEntradaFeita, opcoesDoInicio, separarGruposDoInicio, type AcaoInicio, type GrupoInicio } from '../lib/conta';
import { Alerta, BotaoLink, Logo, Selo } from '../ui';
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
      <h1 className="text-2xl font-black text-tinta">Complete seu cadastro</h1>
      <p className="mt-2 text-sm text-slate-700">
        {conta.motorista
          ? 'Encontramos seu cadastro de motorista. Confirme seus dados para usar a mesma conta em todo o FRETOGO.'
          : 'Só falta isso para você usar o FRETOGO.'}
      </p>

      <form onSubmit={aoEnviar} className="mt-8 flex flex-col gap-5" noValidate>
        <label className="flex flex-col gap-2 text-sm font-semibold text-slate-800">
          Seu nome
          <input
            name="nome"
            autoComplete="name"
            value={nome}
            onChange={e => setNome(e.target.value)}
            maxLength={120}
            className="min-h-12 rounded-xl border border-slate-200 bg-white px-4 text-base text-tinta outline-none focus:border-marinho"
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold text-slate-800">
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
            className="min-h-12 rounded-xl border border-slate-200 bg-white px-4 text-base text-tinta outline-none focus:border-marinho"
          />
        </label>

        <label className="flex items-start gap-3 text-sm text-slate-700">
          <input
            name="aceite"
            type="checkbox"
            checked={aceite}
            onChange={e => setAceite(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-marinho"
          />
          <span>Li e aceito os Termos de uso e a Política de privacidade do FRETOGO.</span>
        </label>

        {erro && (
          <p role="alert" className="rounded-xl border border-red-600/40 bg-red-50 px-4 py-3 text-sm text-red-800">{erro}</p>
        )}

        <button
          type="submit"
          disabled={!valido || enviando}
          className="inline-flex min-h-14 items-center justify-center rounded-xl bg-amarelo px-5 text-base font-bold text-marinho transition hover:bg-amarelo-escuro disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho"
        >
          {enviando ? 'Salvando...' : 'Continuar'}
        </button>
      </form>

      <button type="button" onClick={() => void sair()} className="mt-6 text-sm font-semibold text-slate-600 hover:text-tinta">
        Sair e entrar com outra conta
      </button>
    </main>
  );
}

function BotaoAcao({ acao, principal }: { acao: AcaoInicio; principal: boolean }) {
  if (!acao.destino) {
    return (
      <span aria-disabled="true" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 text-sm font-semibold text-slate-600">
        {acao.rotulo} <Selo tom="embreve">Em breve</Selo>
      </span>
    );
  }
  return (
    <BotaoLink to={acao.destino} variante={principal && acao.situacao === 'disponivel' ? 'principal' : 'contorno'} larguraTotal>
      {acao.rotulo}
    </BotaoLink>
  );
}

function CartaoGrupo({ grupo, destaque }: { grupo: GrupoInicio; destaque: boolean }) {
  return (
    <section aria-labelledby={`grupo-${grupo.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 id={`grupo-${grupo.id}`} className="font-titulo text-lg font-black text-marinho">{grupo.titulo}</h2>
      <p className="mt-1 text-sm text-slate-600">{grupo.descricao}</p>
      {grupo.aviso && <div className="mt-3"><Alerta tom="atencao">{grupo.aviso}</Alerta></div>}
      <div className="mt-4 flex flex-col gap-2">
        {grupo.acoes.map((acao, i) => <BotaoAcao key={acao.id} acao={acao} principal={destaque && i === 0} />)}
      </div>
    </section>
  );
}

function sessaoDoNavegador(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.sessionStorage; } catch { return null; }
}

export default function Inicio() {
  const { conta, sair } = useConta();
  const [params] = useSearchParams();
  // UX-4b: decidido uma vez, ao abrir a tela (a marca da sessão é gravada abaixo).
  const [podeEntrarSozinho] = useState(() => deveEntrarAutomaticamente(sessaoDoNavegador(), params.has('escolher')));

  if (conta.estado === 'carregando') return <TelaCarregando />;
  if (conta.estado === 'sem_registro') return <CompletarCadastro />;

  if (conta.estado === 'pronto') {
    // Espera as permissões e as empresas antes de decidir (senão a lista de atividades vem incompleta).
    if (podeEntrarSozinho && conta.carregandoDetalhes) return <TelaCarregando />;
    marcarEntradaFeita(sessaoDoNavegador());
    const destino = podeEntrarSozinho ? entradaAutomatica(conta) : null;
    if (destino) return <Navigate to={destino} replace />;
  }

  const { principais, outros } = separarGruposDoInicio(opcoesDoInicio(conta));
  const primeiroNome = (conta.nomeExibicao || '').split(' ')[0];

  return (
    <>
      <header className="bg-marinho text-white [padding-top:env(safe-area-inset-top)]">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4 px-5 py-3">
          <Logo tom="escuro" para="/inicio" />
          <button
            type="button"
            onClick={() => void sair()}
            className="min-h-11 rounded-xl border border-white/40 px-4 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amarelo"
          >
            Sair
          </button>
        </div>
        <div className="mx-auto w-full max-w-2xl px-5 pb-6 pt-2">
          <h1 className="font-titulo text-2xl font-black sm:text-3xl">{primeiroNome ? `Olá, ${primeiroNome}` : 'Olá'}</h1>
          <p className="mt-1 text-sm text-marinho-100">O que você quer fazer agora?</p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-6 [padding-bottom:max(2rem,env(safe-area-inset-bottom))]">
        {conta.estado === 'indisponivel' && (
          <div className="mb-4">
            <Alerta tom="atencao">Seu cadastro completo ainda não está disponível. Enquanto isso, use os atalhos abaixo normalmente.</Alerta>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {principais.map(grupo => <CartaoGrupo key={grupo.id} grupo={grupo} destaque />)}
        </div>

        {outros.length > 0 && (
          <details className="group mt-6 rounded-2xl border border-slate-200 bg-white [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 font-bold text-marinho focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marinho">
              Outras opções: contratar frete e novas atividades
              <span aria-hidden="true" className="text-xl transition-transform duration-200 group-open:rotate-45 fg-sem-movimento-reduzido">+</span>
            </summary>
            <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
              {outros.map(grupo => <CartaoGrupo key={grupo.id} grupo={grupo} destaque={false} />)}
            </div>
          </details>
        )}

        {conta.estado === 'pronto' && (
          <p className="mt-6 text-center text-sm">
            <Link to="/conta" className="font-semibold text-marinho underline underline-offset-2">Minha conta e privacidade</Link>
          </p>
        )}
      </main>
    </>
  );
}
