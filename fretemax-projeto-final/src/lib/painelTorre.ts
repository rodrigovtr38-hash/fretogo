// =========================================================
// NOME DO ARQUIVO: src/lib/painelTorre.ts
// Fase ADMIN-2: textos do painel da Torre. Cópia de functions/lib/painel-torre.js
// (períodos, grupos e indicadores), comparada em tests/unit/painel-torre-app.test.tsx.
// Os números vêm do servidor (painelTorre); aqui só há rótulos e formatação.
// =========================================================

export type Periodo = 'hoje' | 'mes_atual' | '30_dias' | 'tudo';
export type Grupo = 'cadastros' | 'servicos' | 'fretes';

export const PERIODOS: Readonly<Record<Periodo, string>> = Object.freeze({
  "hoje": "Hoje",
  "mes_atual": "Este mês",
  "30_dias": "Últimos 30 dias",
  "tudo": "Desde o início"
});

export const GRUPOS: Readonly<Record<Grupo, string>> = Object.freeze({
  "cadastros": "Cadastros e filas",
  "servicos": "Serviços (ajudante e motorista sem veículo)",
  "fretes": "Fretes (transportadores e frotas)"
});

export interface DefinicaoIndicador {
  id: string;
  grupo: Grupo;
  tipo: 'contagem' | 'centavos';
  periodo: boolean;
  rotulo: string;
  explicacao: string;
}

export const INDICADORES: ReadonlyArray<DefinicaoIndicador> = Object.freeze([
  {
    "id": "motoristas_pendentes",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Transportadores aguardando análise",
    "explicacao": "Cadastros de motorista com veículo com situação pendente."
  },
  {
    "id": "motoristas_aprovados",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Transportadores aprovados",
    "explicacao": "Cadastros de motorista com veículo aprovados pela Torre."
  },
  {
    "id": "verificacoes_pendentes",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Documentos na fila",
    "explicacao": "Ajudantes, motoristas sem veículo, empresas e veículos aguardando a Torre."
  },
  {
    "id": "exclusoes_pendentes",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Pedidos de exclusão de conta",
    "explicacao": "Pedidos (LGPD) aguardando decisão."
  },
  {
    "id": "empresas",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Empresas cadastradas",
    "explicacao": "Organizações criadas na plataforma."
  },
  {
    "id": "ajudantes",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Perfis de ajudante",
    "explicacao": "Perfis de prestador (ajudante) criados."
  },
  {
    "id": "motoristas_sem_veiculo",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Motoristas sem veículo",
    "explicacao": "Cadastros de motorista sem veículo criados."
  },
  {
    "id": "vagas_ajudante_abertas",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Vagas de ajudante abertas",
    "explicacao": "Publicadas e recebendo candidaturas agora."
  },
  {
    "id": "vagas_motorista_abertas",
    "grupo": "cadastros",
    "tipo": "contagem",
    "periodo": false,
    "rotulo": "Vagas de motorista abertas",
    "explicacao": "Vagas de motorista sem veículo recebendo candidaturas agora."
  },
  {
    "id": "servicos_contratos",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Contratos assinados",
    "explicacao": "Contratos assinados pelas duas partes e registrados no livro financeiro."
  },
  {
    "id": "servicos_volume",
    "grupo": "servicos",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Volume contratado",
    "explicacao": "Diárias combinadas mais a taxa proposta. Não é faturamento: nada é cobrado nesta fase."
  },
  {
    "id": "servicos_profissionais",
    "grupo": "servicos",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Valor dos profissionais",
    "explicacao": "Soma das diárias combinadas com os profissionais."
  },
  {
    "id": "servicos_taxa_proposta",
    "grupo": "servicos",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Taxa FRETOGO (proposta, não cobrada)",
    "explicacao": "Quanto a taxa proposta daria. Não é receita: a cobrança está desligada."
  },
  {
    "id": "servicos_em_andamento",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Em andamento",
    "explicacao": "Contratos confirmados ainda não concluídos."
  },
  {
    "id": "servicos_concluidos",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Concluídos",
    "explicacao": "Contratos concluídos pela empresa."
  },
  {
    "id": "servicos_cancelados",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Cancelados depois de assinados",
    "explicacao": "Cancelamento ou desistência depois da assinatura."
  },
  {
    "id": "servicos_pend_dias",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Pendência: dias divergentes",
    "explicacao": "Concluídos com menos dias comprovados do que o contrato. A Torre decide o valor (E5-4)."
  },
  {
    "id": "servicos_pend_fiscal",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Pendência: documento fiscal",
    "explicacao": "Concluídos sem documento fiscal conferido."
  },
  {
    "id": "servicos_pend_cancelado",
    "grupo": "servicos",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Pendência: cancelado depois de assinar",
    "explicacao": "A Torre decide se há valor devido pelos dias comprovados."
  },
  {
    "id": "fretes_publicados",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Fretes publicados",
    "explicacao": "Fretes criados no período. Os de teste (isQA) ficam fora de todos os números de Fretes."
  },
  {
    "id": "fretes_teste",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Fretes de teste (fora das contas)",
    "explicacao": "Marcados como teste. Podem ser apagados em \"Limpar fretes de teste\"."
  },
  {
    "id": "fretes_aguardando_pagamento",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Aguardando pagamento",
    "explicacao": "Publicados e ainda sem pagamento aprovado."
  },
  {
    "id": "fretes_pagos",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Fretes pagos",
    "explicacao": "Pagamento aprovado pelo Mercado Pago."
  },
  {
    "id": "fretes_recebido",
    "grupo": "fretes",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Recebido (Mercado Pago)",
    "explicacao": "Valor dos fretes com pagamento aprovado, antes da tarifa do Mercado Pago (gravada a partir da E5-3)."
  },
  {
    "id": "fretes_comissao",
    "grupo": "fretes",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Comissão FRETOGO dos fretes pagos",
    "explicacao": "Comissão gravada em cada frete pago, pelas taxas atuais de Fretes."
  },
  {
    "id": "fretes_entregues",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Entregues",
    "explicacao": "Entrega concluída com PIN e liquidação pedida pelo motorista."
  },
  {
    "id": "fretes_a_repassar",
    "grupo": "fretes",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "A repassar aos motoristas",
    "explicacao": "Valor dos motoristas nos fretes entregues menos o que já foi marcado como repassado."
  },
  {
    "id": "fretes_repassado",
    "grupo": "fretes",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Repassado aos motoristas",
    "explicacao": "Fretes marcados como repassados pela Torre."
  },
  {
    "id": "fretes_reembolsados",
    "grupo": "fretes",
    "tipo": "centavos",
    "periodo": true,
    "rotulo": "Reembolsado",
    "explicacao": "Valor dos fretes estornados ao cliente."
  },
  {
    "id": "fretes_em_revisao",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Estornos em revisão",
    "explicacao": "Estorno concluído com viagem aceita: depende da Torre."
  },
  {
    "id": "fretes_cancelados",
    "grupo": "fretes",
    "tipo": "contagem",
    "periodo": true,
    "rotulo": "Cancelados",
    "explicacao": "Fretes cancelados."
  }
] as DefinicaoIndicador[]);

export interface IndicadorCalculado { id: string; grupo: Grupo; tipo: 'contagem' | 'centavos'; valor: number | null; disponivel: boolean }

export interface PainelCalculado {
  periodo: Periodo;
  desde: string | null;
  calculadoEm: string;
  doCache: boolean;
  indicadores: IndicadorCalculado[];
  /** ADMIN-2b: "Desde o início" somando resumos diários + janela ao vivo, ou tudo ao vivo. */
  fonte?: 'ao_vivo' | 'resumos';
  resumosAte?: string;
  conferencia?: { em: string | null; divergencias: number | null; falhou: boolean } | null;
}

/** AAAA-MM-DD para DD/MM/AAAA. */
const dataBR = (dia: string) => dia.split('-').reverse().join('/');

/**
 * ADMIN-2b: frase sobre de onde vêm os números de "Desde o início". Nos outros
 * períodos tudo é contado ao vivo e não há frase.
 */
export function textoDaFonte(painel: PainelCalculado): string | null {
  if (painel.periodo !== 'tudo') return null;
  if (painel.fonte !== 'resumos' || !painel.resumosAte) return 'Contado ao vivo sobre todos os registros (os resumos diários ainda não estão prontos).';
  const base = `Até ${dataBR(painel.resumosAte)}, somado dos resumos diários; depois, contado ao vivo.`;
  const c = painel.conferencia;
  if (!c || !c.em) return `${base} Ainda sem conferência semanal.`;
  if (c.falhou) return `${base} A última conferência não terminou: confira de novo.`;
  if (c.divergencias) return `${base} A última conferência achou ${c.divergencias} número(s) diferente(s): reconstrua os resumos.`;
  return `${base} Última conferência sem diferença.`;
}

export function formatarIndicador(tipo: 'contagem' | 'centavos', valor: number | null): string {
  if (valor === null) return 'Indisponível';
  if (tipo === 'centavos') return (valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return valor.toLocaleString('pt-BR');
}

/** Hora do cálculo no fuso de São Paulo (HH:MM). */
export function horaDoCalculo(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
}

/** Indicadores do grupo, na ordem definida, com o valor calculado. */
export function indicadoresDoGrupo(painel: PainelCalculado, grupo: Grupo): Array<DefinicaoIndicador & { valor: number | null; disponivel: boolean }> {
  const porId = new Map(painel.indicadores.map(i => [i.id, i]));
  return INDICADORES.filter(d => d.grupo === grupo).map(d => {
    const c = porId.get(d.id);
    return { ...d, valor: c ? c.valor : null, disponivel: Boolean(c && c.disponivel) };
  });
}
