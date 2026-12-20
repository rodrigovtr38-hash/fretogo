# Etapa 0.4 — Segurança administrativa, auditoria financeira e código antigo

Registro da etapa 0.4. Fatos verificados no código e em testes; **[HIPÓTESE]** marca o que depende dos painéis (Firebase, Vercel, Mercado Pago), aos quais o desenvolvimento não tem acesso.

## 1. Segurança administrativa

### Antes
| Camada | Como identificava a Torre | Como identificava QA |
|---|---|---|
| `firestore.rules` | UID fixo | 2 e-mails fixos (verificados) |
| Cloud Functions da Torre (`bypassPinEtapaAdmin`, `aprovarExcecaoPinTorreAdmin`, `resetBloqueioPinAdmin`) e `askFTI` | só claim `admin` | cadastro (`isQA` no motorista) |
| `api/reembolso.js` | UID fixo ou claim `admin` | 2 e-mails fixos |
| `api/pagamento.js` | — | 2 e-mails fixos |
| `src/services/paymentService.ts` | UID fixo | — |
| `src/pages/Motorista.tsx` | — | 2 e-mails fixos (sem checar verificação) |
| `src/pages/Admin.tsx` | nenhuma: qualquer usuário logado abria o painel (os dados eram negados pelas regras) | — |

Nenhum código atribuía o claim `admin`. Se a conta da Torre não tiver o claim em produção, as funções da Torre negam acesso — e, após a 0.3, toda exceção sem PIN depende de `aprovarExcecaoPinTorreAdmin`. **[HIPÓTESE]** o claim existe; o console do Firebase não mostra claims.

### Depois
- Fonte principal: claims `admin: true` (Torre) e `isQA: true` (homologação).
- Transição: o UID e os e-mails que já estavam no código continuam aceitos, para não bloquear a Torre. Remover depois de confirmar os claims em produção.
- Um módulo por camada, com as mesmas listas: `functions/lib/autorizacao.js`, `api/_lib/autorizacao.js`, `src/lib/autorizacao.ts` e as funções `isAdmin()`/`isQATester()` em `firestore.rules`. `tests/unit/autorizacao.test.ts` falha se divergirem ou se algum outro arquivo voltar a ter o UID ou os e-mails.
- `/admin` só abre para a Torre; os demais veem "sem permissão" e o painel não abre nenhuma consulta.
- `scripts/permissoes-admin.mjs`: consulta e atribui claims. Só lê por padrão; grava apenas com `--confirmar --operador`, preserva os outros claims e registra cada alteração em `auditoria_permissoes` (coleção inacessível pelo app).
- Mudança de comportamento: no app, QA por e-mail passa a exigir e-mail verificado (as regras e o `/api` já exigiam).

### Observação (fora do escopo, sem alteração)
`isQATester()` tem poderes próximos aos da Torre nas regras (atualizar e apagar fretes, ler cadastros). Rever na Fase 1, com papéis por organização.

## 2. Auditoria financeira (`api/pagamento.js`, `api/webhook.js`, `api/reembolso.js`)

Nada foi alterado em tarifas, comissões, repasses ou fluxo de pagamento. Testes em `tests/integracao/pagamentos.test.ts` (emuladores; Mercado Pago simulado).

### O que está correto e foi coberto por teste
- **Checkout Pro**: preferência criada no servidor com o valor do banco (o valor enviado pelo navegador é ignorado), `external_reference` = id do frete, `metadata` com frete e cliente, `X-Idempotency-Key` derivado de frete + tentativa, expiração de 15 min, lock de 30 s contra cliques duplos, reaproveitamento do link válido.
- **Webhook**: não confia no corpo da notificação; consulta `GET /v1/payments/{id}` com o token do servidor e confere id, `external_reference`, `metadata.frete_id`, `metadata.cliente_id`, valor (±0,01) e moeda. Idempotente para notificação repetida. Valor divergente → frete cancelado e reembolso pendente. Pagamento após o encerramento → cancelado e reembolso pendente. Estorno/chargeback com operação ativa → operação interrompida e motorista liberado.
- **Reembolso**: só dono ou Torre; bloqueado com motorista vinculado ou operação ativa; lock de 2 min; idempotência no Mercado Pago e no banco; pagamento de QA nunca chama o Mercado Pago.
- **QA**: aprovação simulada (`QA_BYPASS_*`) marca `isQA: true`; o servidor isola QA no aceite.

### Achados (corrigidos na etapa 0.5; os `it.fails` viraram testes obrigatórios)
| # | Achado | Efeito | Evidência |
|---|---|---|---|
| A1 | Pagamento recusado numa tentativa marca o frete como `expirado`; a aprovação seguinte (o cliente tenta outro cartão no mesmo checkout) cai em "aprovação tardia" | Cliente paga, frete é cancelado e fica com reembolso pendente | `webhook.js`, ramo `REJECTED_PAYMENT_STATUSES` (`wasAwaitingPayment` → `expirado`) e ramo `frete.status !== 'aguardando_pagamento'` |
| A2 | `atualizarFreteB2B` muda o valor mas não limpa `checkoutUrl`; `pagamento.js` reaproveita o link antigo | Pagamento com valor antigo → webhook cancela por divergência | `pagamento.js`, ramo `reuse`; `functions/index.js`, `updatePayload` de `atualizarFreteB2B` |
| A3 | `reembolso.js` confere o motorista antes da chamada ao Mercado Pago, mas `finalizeRefund` não confere de novo | Um aceite no intervalo é cancelado e o cadastro do motorista fica preso à viagem | `reembolso.js`, `finalizeRefund`; o aceite (`alterarStatusOperacionalMotorista`) não olha `statusReembolso` |
| A4 | Webhook sem validação da assinatura `x-signature` | Mitigado pela consulta ao Mercado Pago; resta o reprocessamento sob demanda de pagamentos reais | `webhook.js`, comentário "Rebaixamos a trava de assinatura" |
| A5 | Notificação de frete inexistente responde 500 | O Mercado Pago reenvia indefinidamente | `webhook.js`, `throw new Error('FRETE_NAO_ENCONTRADO')` |

Correções sugeridas na 0.4: A1 — recusa não encerra o frete enquanto o checkout estiver válido; A2 — guardar o valor do checkout e descartar o link se mudou (ou limpar o checkout na edição); A3 — reconfirmar na finalização e bloquear aceite com reembolso em processamento; A4 — validar `x-signature` com o segredo do painel (**[HIPÓTESE]** configurado: MP6); A5 — responder 200 e registrar.

### Etapa 0.5: como cada achado foi corrigido
Tarifas, comissões, valores, split, repasse e o fluxo de QA não mudaram.

| # | Correção | Onde |
|---|---|---|
| A1 | Pagamento `rejected`/`cancelled` com o frete em `aguardando_pagamento` não encerra mais o frete: grava `pagamentoStatus: 'recusado'`, libera o lock, apaga `pagamentoId`/`transactionId` e registra `ultimoPagamentoRecusadoId`, `ultimoPagamentoRecusadoStatus` e `tentativasRecusadas`. O link continua e pode ser usado de novo. Se outra tentativa estiver em análise (`processando`), a recusa só é registrada. O frete só expira pelo prazo real (`watchdogLimpezaFretesExpirados`) ou por cancelamento. `refunded`/`charged_back` seguem a lógica anterior. | `api/webhook.js` |
| A2 | O link guarda `checkoutValor`. Só é reaproveitado se o valor for o mesmo do banco (±0,01); link sem `checkoutValor` (anterior à 0.5) é refeito. `atualizarFreteB2B` e `reprecificarFreteB2B` apagam `checkoutUrl`, `checkoutPreferenceId`, `checkoutExpiraEm` e `checkoutValor`. Se o valor mudar enquanto o link é criado, a resposta é 409 `VALOR_DO_FRETE_ALTERADO` e o link não é guardado. O webhook continua cancelando pagamento com valor divergente. | `api/pagamento.js`, `functions/index.js` |
| A3 | O aceite recusa frete com `statusReembolso: 'processing'` ou `reembolsado: true` (`motivo: 'reembolso_em_andamento'`). As duas gravações são transações no mesmo documento, então o Firestore as ordena. Se, mesmo assim, o estorno terminar com motorista vinculado ou status fora dos reembolsáveis, `finalizeRefund` não cancela: grava `reembolsado: true`, `statusReembolso: 'manual_review'` e `revisaoTorre` com o motivo, sem mexer em `status`, `motoristaId` ou `pagamentoStatus`. | `functions/index.js`, `api/reembolso.js` |
| A4 | `x-signature` conferido com HMAC-SHA256 sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` e a variável `MERCADO_PAGO_WEBHOOK_SECRET`. Assinatura errada → 401. Sem a variável → comportamento anterior (só a consulta ao Mercado Pago). Sem o cabeçalho → segue, a menos que `MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA=true`. | `api/_lib/assinaturaMercadoPago.js`, `api/webhook.js` |
| A5 | Frete inexistente → 200 e registro em `auditoria_pagamentos` (`tipo: 'webhook_frete_inexistente'`), coleção fechada ao app. | `api/webhook.js` |

Dependências que só o painel confirma: a "assinatura secreta" do Webhooks do Mercado Pago (MP6) copiada para `MERCADO_PAGO_WEBHOOK_SECRET` na Vercel; e se todas as notificações chegam assinadas (só então ligar `MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA`). O link antigo de uma preferência continua abrindo no Mercado Pago (não há como invalidá-lo do nosso lado); um pagamento nele é barrado pela conferência de valor do webhook.

### Dependências do Mercado Pago (verificar no painel)
`MERCADO_PAGO_ACCESS_TOKEN` (Vercel), URL de notificação `https://www.fretogo.com.br/api/webhook`, `PUBLIC_APP_URL`, `FIREBASE_ADMIN_CREDENTIAL`, `WHATSAPP_API_URL`/`WHATSAPP_TOKEN` (opcionais). Endpoints usados: `POST /checkout/preferences`, `GET /v1/payments/{id}`, `POST /v1/payments/{id}/refunds`. Não há uso de split, marketplace, assinaturas ou transferências.

### Reaproveitamento para os dois mercados
| Peça existente | Fretes (mural e negociação) | Serviços operacionais |
|---|---|---|
| Criação de preferência no servidor com valor do banco, idempotência e lock | Cobrança de plano mensal, publicação avulsa ou destaque (item = produto do plano) | Cobrança da contratação: valor dos profissionais × diárias + taxa da plataforma (itens separados) |
| `external_reference` + `metadata` conferidos no webhook | Referência passa a ser um `pagamentoId` próprio (`payments/{id}`) com `modulo: 'fretes'` | Mesma estrutura com `modulo: 'servicos'` e referência ao contrato |
| Webhook com consulta autoritativa e conferência de valor | Reaproveitado como está, despachando por `modulo` | Idem; libera a contratação só após aprovação |
| Reembolso idempotente com lock | Cancelamento de publicação/plano conforme política | Cancelamento antes do check-in; parcial exige confirmar reembolso parcial (MP3) |
| Fluxo QA isolado | Mantido | Mantido |
| Falta desenvolver | Assinatura recorrente (MP4) ou cobrança manual mensal; cota de publicações | Ledger com valor do prestador separado da receita, liberação após conclusão + nota fiscal, repasse (MP1/MP2) e extrato |

A comissão atual do F-Rápido (15% pesados / 20% leves, `functions/index.js`) segue inalterada.

## 3. Código antigo de matching

Candidatos a remoção (nada foi excluído):

| Arquivo | Linhas | Quem importa | No bundle de produção | Histórico | Observação |
|---|---|---|---|---|---|
| `src/services/driverMatchingService.ts` | 251 | ninguém | não | 2 commits, último 2026-10-05 | Lê `motoristas_online` pelo navegador: negado pelas regras desde a 0.2 |
| `src/services/matchingEngine.ts` | 170 | só `dispatchQueueService.ts` | não | 1 commit (2026-09-22) | Idem |
| `src/services/dispatchQueueService.ts` | 154 | ninguém | não | 1 commit (2026-09-22) | 5 dos 16 erros antigos de TypeScript (chama `TripLifecycleService.alterarStatusViagem`, que não existe) |
| `src/services/orchestrator.ts` | 28 | ninguém | não | 1 commit (2026-09-22) | Só funções que avisam "obsoleto" |

Evidências: busca de `import`/`import()` em `src`, `api`, `functions`, `tests`; mensagens de log únicas de cada arquivo ausentes de `dist/` após `npm run build`, com controle positivo (`validarPinDaEtapa` presente). O despacho real é feito pelas Cloud Functions (`iniciarDespachoAutomatico`, `avancarDispatchParaProximoMotorista`, `watchdogOfertasExpiradas`). Remover os quatro tira 5 erros da linha de base de TypeScript.
