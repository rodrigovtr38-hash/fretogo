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
- **Agora:** `painelTorre({ periodo, atualizar? })` (só Torre; `functions/modulos/painel-torre.js`) faz cada número com uma consulta de agregação do Firestore (`count()` ou `sum()`) sobre a coleção inteira. Nenhum documento é baixado. (Escala: ver ADMIN-2b abaixo; nada foi medido com volume real.)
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

## ADMIN-2b: resumos diários de "Desde o início" (30/12/2026)
**Problema.** Na ADMIN-2, "Desde o início" conta a coleção inteira a cada atualização: o custo e o tempo crescem com o histórico, e o painel tem 30 s de limite.

**Como ficou.**
- **Janela ao vivo de 35 dias** (`JANELA_DIAS`). O que muda depois de criado (pagamento, entrega, cancelamento, aditivo, repasse, estorno) quase sempre muda nas primeiras semanas, então os últimos 35 dias continuam contados ao vivo. Hoje, Este mês e Últimos 30 dias cabem nela e **não mudaram**.
- **Dias antigos vêm do resumo.** `torre_resumos/{AAAA-MM-DD}` guarda os números brutos (os mesmos da ADMIN-2) dos registros criados naquele dia de São Paulo. A soma de todos fica em `torre_resumos_controle/estado.acumulado`, e o painel lê 1 documento no lugar de contar o histórico.
- **"Desde o início" = acumulado + registros sem data + janela ao vivo.** Os cadastros e os fretes de teste continuam ao vivo: os de teste somem com a limpeza de QA sem reconstruir nada.
- **Registros antigos sem `createdAt`** (app antigo) não caem em nenhum dia. Eles entram como "sem data" (todos − os com data), calculados na primeira vez e regravados na conferência semanal.
- **Serviços e Fretes** continuam em números separados. Volume contratado nunca vira faturamento; o recebido de Fretes continua sendo o do Mercado Pago.

**Funções (exports 92 → 94).**
- `resumirTorreDiario`, às 00:20 de São Paulo: resume os dias que saíram da janela, no máximo 93 por vez, para preencher o histórico antigo aos poucos. Uma vez por semana, confere os resumos com a contagem completa ao vivo e grava as diferenças.
- `resumosTorre({ acao })`, só a Torre:
  - `estado`;
  - `avancar` (o mesmo da tarefa, para preencher sem esperar a noite);
  - `conferir`;
  - `reconstruir` (`de`, `ate`, até 93 dias, registrado em `auditoria_torre`).
- As duas usam 540 s de limite; o painel continua com 30 s.

**Garantias, cobertas por teste de integração.**
- **Sem duplicidade:** cada dia é um documento com id fixo e é regravado inteiro. Rodar de novo dá os mesmos documentos e os mesmos números.
- **Mudança recente** entra sozinha. **Mudança tardia** num dia já resumido é acusada pela conferência, e a Torre reconstrói o dia. O teste cobre um repasse tardio e o cancelamento com aditivo de um contrato antigo.
- **Dia com falha:** um indicador que falha num dia deixa o dia sem resumo válido, e a parte ao vivo começa antes dele. Os números nunca ficam errados, só mais caros.
- **Histórico longo:** com 300 dias, a primeira passada resume 93 dias, e o painel já mostra o número certo no meio do caminho.
- **Sem resumo completo**, "Desde o início" volta a ser contado ao vivo, como na ADMIN-2. A tela diz de onde vêm os números e o resultado da última conferência.
- Nada altera fretes, contratos ou valores. As coleções novas ficam fechadas ao app, inclusive à Torre (teste de regras).

**Medição** (`tests/medicao/painel-torre.medicao.test.ts`, fora do CI). No emulador, 400 dias de histórico:

| Volume | Ao vivo | Com resumos | Preencher 400 dias | Tarefa da noite | Leituras estimadas por atualização (ao vivo → resumos) |
|---|---|---|---|---|---|
| 3.000 fretes + 600 contratos | 449 ms | 94 ms | 25,6 s (4 passadas) | 0,3 s | 124 → 32 |
| 12.000 fretes + 3.000 contratos | 1.809 ms | 365 ms | 116,9 s (4 passadas) | 1,6 s | 465 → 63 |

- O emulador **não** representa a velocidade nem a cobrança da produção. Os tempos só comparam os dois caminhos.
- As leituras são estimadas pela regra oficial: 1 leitura a cada lote de até 1.000 entradas de índice, com mínimo de 1 por agregação, e cerca de 31 agregações por atualização. Com resumos, o custo depende só da janela de 35 dias, não do histórico.
- Preço de referência na página oficial: US$ 0,03 por 100 mil leituras além da cota grátis de 50 mil por dia. A página não confirma a região; conferir o preço da região do projeto.
- O limite de 60 s por agregação **não foi confirmado** na documentação oficial (a página não abriu daqui).
- **Escala para milhões continua não declarada:** falta repetir a medição no projeto de homologação.

**Índices em produção.** Os resumos por dia usam data com início e fim e os mesmos campos dos períodos da ADMIN-2, então pedem os mesmos índices compostos. A lista de resumos usa índice simples. Criar os índices junto com a P1.

## Próximo (ADMIN-3 em diante)
- Casca modular `src/pages/admin/`, um módulo por área sob demanda, sem mudar `/admin`.
- Consultas paginadas no lugar dos `onSnapshot` sobre coleções inteiras.
