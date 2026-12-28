// =========================================================
// NOME DO ARQUIVO: functions/lib/lembretes.js
// CONT-3: lembretes da contratação por período (ajudante e motorista sem
// veículo). Regras puras: quais avisos são devidos agora para um contrato,
// preferências da pessoa e horário de silêncio. Quem envia, confere o que
// depende do banco (entrada, PIN, ponto) e evita repetição é
// functions/modulos/lembretes.js. Fretes não usam este módulo.
// Hora sempre de São Paulo (mesma regra da presença).
// =========================================================

const cd = require('./contrato-digital');
const { momentoLocal } = require('./contratos');

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

// Categorias que a pessoa pode desligar.
const CATEGORIAS = Object.freeze(['lembretes', 'assinaturas', 'pendencias']);
const PREFERENCIAS_PADRAO = Object.freeze({
  lembretes: true,
  assinaturas: true,
  pendencias: true,
  silencio: Object.freeze({ ativo: false, inicio: '22:00', fim: '07:00' }),
});

// Janelas (provisórias, como os parâmetros da presença).
const VESPERA_A_PARTIR_DE = '18:00'; // "começa amanhã": na véspera, a partir das 18h
const TURNO_ANTES_MIN = 120; // "seu turno começa às…": até 2 h antes
const SAIDA_DEPOIS_MIN = 60; // "registre a saída": 1 h depois do fim do turno…
const SAIDA_ATE_MIN = 12 * 60; // …por até 12 h
const PIN_ANTES_MIN = 60; // empresa: "gere o PIN" de 1 h antes…
const PIN_DEPOIS_MIN = 60; // …até 1 h depois do início
const PONTO_ANTES_MIN = 24 * 60; // empresa: ponto de chegada sem marcar, até 24 h antes do 1º dia
const ASSINATURA_PROFISSIONAL_ANTES_MS = 12 * 3600 * 1000; // prazo de assinatura acabando
const ASSINATURA_EMPRESA_DEPOIS_MS = 12 * 3600 * 1000; // empresa sem assinar há 12 h
const RETENCAO_ENVIADOS_MS = 30 * 86400 * 1000; // registro de "já enviado"

class ErroLembretes extends Error {
  constructor(mensagem, campo) {
    super(mensagem);
    this.name = 'ErroLembretes';
    this.campo = campo || null;
  }
}

/** Preferências gravadas → completas (o que falta vale o padrão). */
function preferenciasDe(gravadas) {
  const p = gravadas && typeof gravadas === 'object' ? gravadas : {};
  const s = p.silencio && typeof p.silencio === 'object' ? p.silencio : {};
  const resultado = { silencio: {
    ativo: s.ativo === true,
    inicio: HORARIO.test(s.inicio) ? s.inicio : PREFERENCIAS_PADRAO.silencio.inicio,
    fim: HORARIO.test(s.fim) ? s.fim : PREFERENCIAS_PADRAO.silencio.fim,
  } };
  for (const c of CATEGORIAS) resultado[c] = p[c] !== false;
  return resultado;
}

/** Valida o que o app envia; recusa campo desconhecido. */
function validarPreferencias(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new ErroLembretes('Preferências inválidas.');
  for (const k of Object.keys(entrada)) {
    if (!CATEGORIAS.includes(k) && k !== 'silencio') throw new ErroLembretes(`Campo não permitido: ${k}.`, k);
  }
  for (const c of CATEGORIAS) {
    if (typeof entrada[c] !== 'boolean') throw new ErroLembretes('Escolha ligar ou desligar cada tipo de aviso.', c);
  }
  const s = entrada.silencio;
  if (!s || typeof s !== 'object' || typeof s.ativo !== 'boolean') throw new ErroLembretes('Horário de silêncio inválido.', 'silencio');
  for (const k of Object.keys(s)) if (!['ativo', 'inicio', 'fim'].includes(k)) throw new ErroLembretes(`Campo não permitido: silencio.${k}.`, 'silencio');
  if (!HORARIO.test(s.inicio) || !HORARIO.test(s.fim)) throw new ErroLembretes('Use horários no formato 22:00.', 'silencio');
  if (s.inicio === s.fim) throw new ErroLembretes('O silêncio precisa começar e terminar em horários diferentes.', 'silencio');
  const r = { silencio: { ativo: s.ativo, inicio: s.inicio, fim: s.fim } };
  for (const c of CATEGORIAS) r[c] = entrada[c];
  return r;
}

const minutosDe = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** A hora local (HH:MM) está dentro do silêncio? Aceita silêncio que vira a noite. */
function emSilencio(preferencias, horaLocal) {
  const s = preferencias && preferencias.silencio;
  if (!s || !s.ativo) return false;
  const agora = minutosDe(horaLocal);
  const ini = minutosDe(s.inicio);
  const fim = minutosDe(s.fim);
  return ini < fim ? agora >= ini && agora < fim : agora >= ini || agora < fim;
}

const minutosAbsolutos = (data, hhmm) => Math.round(Date.parse(`${data}T00:00:00Z`) / 60000) + minutosDe(hhmm);
const somarDias = (data, n) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const textoHorario = h => `${h.inicio} às ${h.fim}`;
const dataCurta = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const paraMs = v => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : null);

/**
 * Lembretes devidos agora para uma candidatura. Cada item diz para quem
 * (`para`), a categoria (preferência), a chave de repetição e, quando
 * preciso, o que o módulo ainda tem de conferir no banco (`exige`):
 * - 'sem_entrada': só se o dia ainda não tem entrada;
 * - 'entrada_sem_saida': só se o dia tem entrada e não tem saída;
 * - 'sem_pin': só se a empresa ainda não gerou o PIN do dia;
 * - 'sem_ponto': só se a vaga não tem ponto de chegada.
 */
function lembretesDevidos({ candidatura, agora }) {
  if (!candidatura || typeof candidatura !== 'object') return [];
  const titulo = (candidatura.vaga && candidatura.vaga.titulo) || 'serviço';
  const nome = (candidatura.perfil && candidatura.perfil.nome) || 'O profissional';
  const contrato = candidatura.contratoDigital || null;
  const devidos = [];

  if (candidatura.status === 'selecionada' && contrato) {
    if (contrato.status === 'aguardando_profissional') {
      const expira = paraMs(contrato.expiraEm);
      if (expira && expira > agora && expira - agora <= ASSINATURA_PROFISSIONAL_ANTES_MS) {
        const { data, hora } = momentoLocal(expira);
        devidos.push({
          tipo: 'assinatura_profissional', para: 'profissional', categoria: 'assinaturas', chave: `v${contrato.versao || 1}`,
          titulo: 'Contrato esperando a sua assinatura',
          corpo: `Assine o contrato de "${titulo}" até ${dataCurta(data)} às ${hora}, senão a vaga é liberada.`,
        });
      }
    }
    if (contrato.status === 'aguardando_empresa') {
      const gerado = paraMs(contrato.geradoEm);
      if (gerado && agora - gerado >= ASSINATURA_EMPRESA_DEPOIS_MS) {
        devidos.push({
          tipo: 'assinatura_empresa', para: 'empresa', categoria: 'assinaturas', chave: `v${contrato.versao || 1}`,
          titulo: 'Contrato esperando a assinatura da empresa',
          corpo: `${nome} foi escolhido(a) em "${titulo}". Assine o contrato para ele(a) poder confirmar.`,
        });
      }
    }
    return devidos;
  }

  if (candidatura.status !== 'confirmada') return devidos;
  const termos = contrato && contrato.termos && contrato.termos.inicio && contrato.termos.horario
    ? contrato.termos
    : (candidatura.vaga && candidatura.vaga.inicio && (candidatura.vaga.turno || candidatura.vaga.horario) ? cd.termosDaVaga(candidatura.vaga) : null);
  if (!termos) return devidos;

  const { data: hoje, hora } = momentoLocal(agora);
  const agoraAbs = minutosAbsolutos(hoje, hora);
  const datas = cd.datasDeTrabalho(termos);
  if (datas.length === 0) return devidos;
  const primeiro = datas[0];
  const h = termos.horario;
  const virada = minutosDe(h.fim) <= minutosDe(h.inicio);

  // Véspera do primeiro dia.
  if (somarDias(hoje, 1) === primeiro && hora >= VESPERA_A_PARTIR_DE) {
    devidos.push({
      tipo: 'inicio_amanha', para: 'profissional', categoria: 'lembretes', chave: primeiro, dia: primeiro,
      titulo: 'Seu serviço começa amanhã',
      corpo: `"${titulo}" começa amanhã, ${dataCurta(primeiro)}, das ${textoHorario(h)}. Leve documento e o que o contrato pede.`,
    });
  }
  // Ponto de chegada: a empresa precisa marcar antes do primeiro dia.
  const iniPrimeiro = minutosAbsolutos(primeiro, h.inicio);
  if (agoraAbs >= iniPrimeiro - PONTO_ANTES_MIN && agoraAbs < iniPrimeiro) {
    devidos.push({
      tipo: 'ponto_pendente', para: 'empresa', categoria: 'pendencias', chave: 'vaga', exige: 'sem_ponto', porVaga: true,
      titulo: 'Marque o ponto de chegada',
      corpo: `"${titulo}" começa em ${dataCurta(primeiro)} às ${h.inicio}. Sem o ponto de chegada, ninguém consegue registrar a entrada.`,
    });
  }

  // Dias de ontem, hoje e amanhã (o turno que vira a noite termina no dia seguinte).
  for (const dia of [somarDias(hoje, -1), hoje, somarDias(hoje, 1)]) {
    if (!datas.includes(dia)) continue;
    const de = minutosAbsolutos(dia, h.inicio);
    const ate = minutosAbsolutos(virada ? somarDias(dia, 1) : dia, h.fim);
    if (agoraAbs >= de - TURNO_ANTES_MIN && agoraAbs < de) {
      devidos.push({
        tipo: 'turno_em_breve', para: 'profissional', categoria: 'lembretes', chave: dia, dia, exige: 'sem_entrada',
        titulo: 'Seu turno começa logo',
        corpo: `"${titulo}" hoje das ${textoHorario(h)}. Ao chegar: foto, localização ligada e o PIN que a empresa mostra no local.`,
      });
    }
    if (agoraAbs >= de - PIN_ANTES_MIN && agoraAbs < de + PIN_DEPOIS_MIN) {
      devidos.push({
        tipo: 'pin_pendente', para: 'empresa', categoria: 'pendencias', chave: dia, dia, exige: 'sem_pin',
        titulo: 'Gere o PIN de entrada',
        corpo: `${nome} começa "${titulo}" às ${h.inicio}. Gere o PIN de entrada de hoje no FRETOGO e mostre no local.`,
      });
    }
    if (agoraAbs >= ate + SAIDA_DEPOIS_MIN && agoraAbs < ate + SAIDA_ATE_MIN) {
      devidos.push({
        tipo: 'saida_pendente', para: 'profissional', categoria: 'pendencias', chave: dia, dia, exige: 'entrada_sem_saida',
        titulo: 'Falta registrar a saída',
        corpo: `O turno de "${titulo}" de ${dataCurta(dia)} terminou às ${h.fim}. Registre a saída para o dia contar como completo.`,
      });
    }
  }
  return devidos;
}

/** Id do registro de "já enviado" (uma vez por destinatário, tipo, contrato e chave). */
function idEnviado({ destinatario, tipo, referencia, chave }) {
  return `${destinatario}_${tipo}_${referencia}_${chave}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 1400);
}

module.exports = {
  CATEGORIAS,
  PREFERENCIAS_PADRAO,
  VESPERA_A_PARTIR_DE,
  TURNO_ANTES_MIN,
  SAIDA_DEPOIS_MIN,
  SAIDA_ATE_MIN,
  PIN_ANTES_MIN,
  PIN_DEPOIS_MIN,
  PONTO_ANTES_MIN,
  ASSINATURA_PROFISSIONAL_ANTES_MS,
  ASSINATURA_EMPRESA_DEPOIS_MS,
  RETENCAO_ENVIADOS_MS,
  ErroLembretes,
  preferenciasDe,
  validarPreferencias,
  emSilencio,
  lembretesDevidos,
  idEnviado,
};
