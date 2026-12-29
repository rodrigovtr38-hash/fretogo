# ADMIN-1: limpeza segura dos fretes de teste (Torre)

> Primeira entrega da evolução da Torre (plano ADMIN-1 a ADMIN-6 em `E5-0-especificacao.md`, seção 8).

## Problema corrigido
O botão "Zerar QA" (`src/pages/Admin.tsx`) fazia três coisas perigosas:
- lia **todos** os fretes pelo navegador;
- apagava todo frete **sem `transactionId`**;
- dependia de uma regra do Firestore que deixava a Torre e o QA apagarem fretes.

Um frete real ainda não pago também não tem `transactionId`, então em produção ele seria apagado.

## Como ficou

| Peça | O quê |
|---|---|
| `functions/lib/limpeza-qa.js` | Regra pura. Só sai o frete com `isQA` ou `isQAFreight === true` **e** sem pagamento real (sem identificador, ou só `QA_BYPASS_`). Qualquer dúvida: fica. |
| `functions/modulos/limpeza-qa.js` → `limparFretesQA` (export 88) | Só a Torre (claim `admin`; o QA não apaga). Sem `confirmar`: só simula. Com `confirmar: 'ZERAR'`: relê cada frete antes de apagar e apaga junto chat e PINs. No máximo 200 por execução. Registra em `auditoria_torre` (fechada ao app). |
| `firestore.rules` | `fretes`: `allow delete: if false` (antes: Torre e QA). **Ainda não publicada**: entra com o plano P1. |
| `Admin.tsx` | O botão virou "Limpar fretes de teste". Primeiro mostra o que vai sair e o que fica, depois pede ZERAR e chama o servidor. Nenhuma leitura da coleção inteira no navegador. |

O plano da E5-0 previa deixar o botão só no modo demo. Como agora quem decide é o servidor e nada real pode sair, o botão continua para a Torre também em produção, onde a conta de QA cria fretes de teste. Enquanto a função não estiver publicada, o botão só mostra uma mensagem de erro.

## Testes
- `tests/unit/limpeza-qa.test.ts`: regra e textos.
- `tests/integracao/limpeza-qa.test.ts`:
  - simulação;
  - apaga só os de teste, com chat e PINs;
  - os reais ficam, inclusive o não pago;
  - teste com pagamento real fica;
  - repetir não apaga mais nada;
  - QA, pessoa comum, sem login e palavra errada são recusados.
- Regras:
  - a Torre e o QA não apagam frete pelo app;
  - controle negativo: com a regra antiga, o teste falha.
- Pelas telas (etapa 31 da homologação): a Torre limpa 2 fretes de teste e os 2 reais ficam, inclusive o não pago.

## ADMIN-2: painel e financeiro calculados pelo servidor (29/12/2026)
- **Antes:** a aba Dashboard somava no navegador os últimos 500 fretes (`limit(500)`). Com mais de 500, os números ficavam errados, e Serviços não aparecia.
- **Agora:** `painelTorre({ periodo, atualizar? })` (só Torre; `functions/modulos/painel-torre.js`) faz cada número com uma consulta de agregação do Firestore (`count()` ou `sum()`) sobre a coleção inteira. Nenhum documento é baixado, e o número vale com milhões de registros.
- **Blocos separados, que nunca se somam:**
  - Serviços: contratos, volume contratado, valor dos profissionais, taxa proposta (não cobrada), situações e pendências.
  - Fretes: publicados, aguardando pagamento, pagos, recebido, comissão, entregues, a repassar, repassado, reembolsado, estornos em revisão, cancelados e fretes de teste.
  - Cadastros e filas, sempre a situação de agora.
- **Fretes de teste:** como o painel antigo, os números de Fretes não contam os fretes de teste. Cada número é o total menos o dos marcados `isQA`, porque o Firestore não filtra "diferente de true" incluindo os documentos sem o campo.
- **Períodos:** hoje, este mês, últimos 30 dias e desde o início, no fuso de São Paulo.
- **Cache:** o resultado fica 5 minutos em `painel_torre_cache/{periodo}`, fechado ao app. "Atualizar números" recalcula na hora.
- **Indicador que falha** aparece como "Indisponível", e os outros continuam valendo.
- **Financeiro por mercado na Torre:** `FinanceiroTorre.tsx` usa `listarFinanceiro` sem empresa, paginado. A Torre vê a comissão de Fretes e o valor do motorista; a taxa de Serviços aparece marcada como proposta.
- **Telas:** `src/pages/torre/PainelTorre.tsx` e `FinanceiroTorre.tsx`, carregadas sob demanda pelo `Admin.tsx`, com serviços em `painelTorreContexto`. O `Admin.tsx` perdeu o cálculo antigo e ficou menor. O filtro "Hoje / Histórico" da lista de operações foi para a aba Operação, onde ele age.
- **Nomes:** "volume contratado" nunca é chamado de faturamento.
- **Índices em produção:** "desde o início" usa só índices simples. Os outros períodos combinam a data com outro campo, e o Firestore pode pedir índices compostos (por exemplo `pagamentoStatus + createdAt` em `fretes` e `status + criadoEm` em `financeiro_servicos`). O número aparece como indisponível, e o log da função traz o link do Firestore para criar o índice. Criar os índices junto com a publicação P1.
- Exports 91 → 92. Testes: `tests/unit/painel-torre-app.test.tsx`, `tests/integracao/painel-torre.test.ts` (525 fretes, centavos, período, cache, só leitura) e a etapa da Torre na homologação pelas telas.

## Próximo (ADMIN-3 em diante)
- Casca modular `src/pages/admin/`, um módulo por área sob demanda, sem mudar `/admin`.
- Consultas paginadas no lugar dos `onSnapshot` sobre coleções inteiras.
