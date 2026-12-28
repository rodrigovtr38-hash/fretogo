// =========================================================
// NOME DO ARQUIVO: src/lib/avisos.ts
// CONT-3: preferências de aviso da contratação por período. Cópia de
// preferenciasDe e das regras de validação do servidor
// (functions/lib/lembretes.js), comparada em tests/unit/agenda.test.ts.
// Valem só para os lembretes da contratação por período; avisos de Fretes
// e avisos imediatos (seleção, contrato para assinar) não mudam.
// =========================================================

export type CategoriaAviso = 'lembretes' | 'assinaturas' | 'pendencias';
export const CATEGORIAS_AVISO: readonly CategoriaAviso[] = ['lembretes', 'assinaturas', 'pendencias'];

export interface PreferenciasAvisos {
  lembretes: boolean;
  assinaturas: boolean;
  pendencias: boolean;
  silencio: { ativo: boolean; inicio: string; fim: string };
}

export const PREFERENCIAS_PADRAO: PreferenciasAvisos = {
  lembretes: true,
  assinaturas: true,
  pendencias: true,
  silencio: { ativo: false, inicio: '22:00', fim: '07:00' },
};

export const DESCRICAO_CATEGORIA: Record<CategoriaAviso, { titulo: string; texto: string }> = {
  lembretes: { titulo: 'Lembretes do serviço', texto: 'Na véspera do primeiro dia e até 2 h antes de cada turno.' },
  assinaturas: { titulo: 'Contratos para assinar', texto: 'Quando o prazo de assinatura está acabando (profissional) ou o contrato espera a empresa há 12 h.' },
  pendencias: { titulo: 'Pendências do dia', texto: 'Saída sem registro, PIN de entrada e ponto de chegada sem marcar.' },
};

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Preferências gravadas → completas (o que falta vale o padrão). */
export function preferenciasDe(gravadas: unknown): PreferenciasAvisos {
  const p = (gravadas && typeof gravadas === 'object' ? gravadas : {}) as Record<string, any>;
  const s = (p.silencio && typeof p.silencio === 'object' ? p.silencio : {}) as Record<string, any>;
  return {
    lembretes: p.lembretes !== false,
    assinaturas: p.assinaturas !== false,
    pendencias: p.pendencias !== false,
    silencio: {
      ativo: s.ativo === true,
      inicio: HORARIO.test(s.inicio) ? s.inicio : PREFERENCIAS_PADRAO.silencio.inicio,
      fim: HORARIO.test(s.fim) ? s.fim : PREFERENCIAS_PADRAO.silencio.fim,
    },
  };
}

/** Motivo para não salvar (o servidor confere de novo) ou null. */
export function motivoPreferenciasInvalidas(p: PreferenciasAvisos): string | null {
  if (!HORARIO.test(p.silencio.inicio) || !HORARIO.test(p.silencio.fim)) return 'Use horários no formato 22:00.';
  if (p.silencio.inicio === p.silencio.fim) return 'O silêncio precisa começar e terminar em horários diferentes.';
  return null;
}
