# Livro financeiro dos dois mercados (E5-2)

Etapa E5-2 do plano da E5 (`docs/E5-0-especificacao.md`, seção 11). **Nada é cobrado nem pago.** O livro registra os valores combinados e a situação de cada operação. Cobrança (E5-3) e repasse (E5-4) são as próximas etapas e dependem de aprovação.

## 1. Regra principal: dois livros, nunca somados

| | Serviços (ajudante e motorista sem veículo) | Fretes (transportador, agregado, frota) |
|---|---|---|
| Unidade | contratação (candidatura confirmada) | frete |
| Onde fica | `financeiro_servicos/{candidaturaId}` + `lancamentos/{id}` | os próprios campos do frete (leitura, sem cópia) |
| Quem grava | gatilho `espelharFinanceiroServicos` (servidor) | ninguém novo: continuam `criarFreteB2B`, `api/pagamento.js`, `api/webhook.js`, `api/reembolso.js` |
| Taxa | política versionada da E5-1 (`servicos-v1`, **proposta**, 15%, não cobrada) | a atual de Fretes, gravada no frete (20% leves, 15% pesados), **sem mudança** |
| Regra pura | `functions/lib/livro-servicos.js` | `functions/lib/livro-fretes.js` |

A tela da empresa mostra os dois em **abas separadas**. Não existe total que some Fretes com Serviços.

## 2. Serviços

### Quando começa
Só depois que **as duas partes assinam** o contrato digital (candidatura `confirmada`). Seleção e candidatura não geram registro.

### Lançamentos (só acréscimo)
O identificador de cada lançamento é fixo por evento, então recalcular nunca duplica. Cada lançamento é gravado com `create()`, e um lançamento existente nunca é alterado nem apagado.

| Id | Quando | Valor |
|---|---|---|
| `contratado_v1` | contrato assinado | diária × dias × 1 pessoa, taxa proposta e total, em centavos |
| `aditivo_v{n}` | aditivo assinado pelo profissional | **só a diferença** para a versão anterior (pode ser negativa) |
| `cancelamento` | cancelado depois de confirmado | zero; guarda o **valor sugerido** pelos dias comprovados |
| `conclusao` | empresa concluiu | zero; guarda o **valor sugerido** pelos dias comprovados |

Cancelamento e conclusão não mudam o valor devido sozinhos. Quando os dias comprovados não batem com os previstos, o registro ganha uma **pendência**, e quem decide é a Torre (E5-4).

### Resumo (`financeiro_servicos/{id}`)
O resumo traz:
- a política e a taxa gravadas na vaga (`politicaVersao`, `politicaStatus`, `taxaBp`);
- a versão do contrato em vigor;
- a diária;
- os dias previstos e os comprovados;
- o valor devido (`profissionalCentavos`, `taxaCentavos`, `totalCentavos`);
- três situações independentes: `cobranca`, `repasse` e `fiscal`;
- as `pendencias`.

O resumo só é regravado quando algo financeiro muda (`chave`).

### Estados
- **Cobrança**: `sem_cobranca` (hoje: a política é proposta), `pendente`, `recebida`, `estornada`, `em_analise`.
- **Repasse**: `fora_da_plataforma` (hoje: a empresa paga o profissional direto), `aguardando_execucao`, `aguardando_pagamento`, `em_analise`, `a_repassar`, `autorizado`, `pago`, `nao_se_aplica`. Os caminhos depois de `sem_cobranca` estão prontos e testados para a E5-3, mas nada leva a eles ainda.
- **E5-3a (02/01/2027):** a cobrança passa para `recebida` quando `candidaturas/{id}.pagamentoEmpresa.status === 'confirmado'` (hoje só pela simulação da homologação). O pagamento de cada dia fica em `repasses/{candidaturaId}_{dia}`, fora do livro, e nunca é somado ao de Fretes (`E5-3-4-arquitetura-financeira-comercial.md`).
- **Fiscal**: `nao_exigido_ainda`, `pendente`, `em_conferencia`, `conferido`, `recusado`. Ele vem do documento da CONT-4. A falta do documento conferido aparece como pendência, mas **não bloqueia nada**: a exigência para pagar depende da decisão contábil C1.

### Quem vê
| Quem | Vê |
|---|---|
| Profissional | só o valor dele, os dias e as situações; nunca taxa, total ou política |
| Membro ativo com `operacoes.publicar` ou `financeiro.ver` | tudo, com a taxa marcada como proposta |
| Torre | tudo |
| Outros, membro removido, sem login | recusado |

`financeiro_servicos` é fechado ao app nas regras (inclusive para a Torre). Só sai por `lerFinanceiro` e `listarFinanceiro`.

## 3. Fretes

Fretes já guarda os valores no frete: bruto, pedágio, `taxaFreto`, comissão e valor do motorista, além do pagamento, do reembolso, da entrega e do repasse manual. O livro de Fretes é uma **leitura** desses campos (`projecaoFrete`):
- não grava nada no frete;
- não recalcula a comissão;
- não muda o Mercado Pago;
- fretes antigos aparecem como estão, sem migração.

**Por que não há gatilho em `fretes`?** A coleção já tem 4 gatilhos (`workerNotificacoes`, `iniciarDespachoAutomatico`, `notificarEntregaConcluida`, `recalcularAutoBid`). Ela também recebe a posição do motorista a cada poucos segundos, então um quinto gatilho rodaria em cada uma dessas gravações. O registro gravado de Fretes (`financeiro_fretes`) entra na E5-3, escrito por quem recebe o evento do pagamento (webhook e reembolso).

### Estados
- **Cobrança**: `pendente`, `recusada` (o link continua válido, etapa 0.5), `recebida`, `em_analise` (estorno em `manual_review`), `estornada`, `cancelada`.
- **Repasse**: `aguardando_pagamento`, `aguardando_execucao`, `a_repassar`, `pago` (`repasseEfetuado`), `em_analise`, `nao_se_aplica`.

### Quem vê
| Quem | Vê |
|---|---|
| Quem publicou (`clienteId`) e membro ativo da empresa com papel que vê valores | valor do frete, pedágio e situações; **não** vê comissão nem valor do motorista |
| Motorista do frete | valor dele e o repasse |
| Torre | tudo, inclusive a comissão |

A tarifa do Mercado Pago não é gravada no frete hoje (`tarifaMeioPagamentoCentavos: null`). Ela entra na E5-3, a partir de `fee_details`.

## 4. Funções (exports 88 → 91)
- `espelharFinanceiroServicos`: gatilho `onWrite` em `candidaturas/{id}`.
- `lerFinanceiro({ mercado: 'servicos', vagaId, uid? })` ou `lerFinanceiro({ mercado: 'fretes', freteId })`.
- `listarFinanceiro({ mercado, organizacaoId?, cursor?, limite? })`: paginada por id do documento (até 50 por página), sem índice composto. A Torre pode listar sem empresa.

## 5. Tela
- `/empresa/:orgId/financeiro` (`src/pages/empresa/FinanceiroEmpresa.tsx`): o cartão "Financeiro" do painel, antes "Em breve", agora leva para cá.
- Uma aba por mercado em que a empresa contrata.
- Cada contrato mostra valores, situação, dias comprovados e pendências.
- "Carregar mais" busca a próxima página.
- Erro com "Tentar de novo".
- Aviso fixo: nada é cobrado nem pago nesta fase.

Textos dos estados: `src/lib/livroFinanceiro.ts`, cópia do servidor comparada em `tests/unit/livro-financeiro-app.test.tsx`.

## 6. O que **não** muda
- As taxas de Fretes e o cálculo das 4 cópias em `functions/index.js`.
- O Mercado Pago, o webhook, o reembolso, o despacho e a liquidação.
- O valor assinado dos contratos e a diária anunciada ao profissional.
- Nenhuma regra publicada.

A regra nova de `financeiro_servicos` só nega: ela entra junto com a publicação P1.

## 7. Para a ADMIN-2 (próximo passo)
A ADMIN-2 deve calcular os números do painel da Torre a partir de `listarFinanceiro`, e não dos últimos 500 fretes lidos no navegador:
- Volume contratado e taxa proposta de Serviços: a partir de `financeiro_servicos`.
- Recebido, a repassar e repassado de Fretes: a partir da projeção do frete.
- Pendências de Serviços: `dias_divergentes`, `cancelado_apos_confirmar` e `documento_fiscal`.

Para somar todos os registros sem baixar tudo, a ADMIN-2 vai precisar de totais agregados no servidor, por mercado e por mês.

## 8. Testes
- `tests/unit/livro-financeiro.test.ts` (19): valores, centavos, aditivo para cima e para baixo, cancelamento, conclusão, fiscal, estados separados, vaga sem diária e o que cada lado vê nos dois mercados.
- `tests/unit/livro-financeiro-app.test.tsx` (7): cópia dos textos e a tela pela rota real.
- `tests/integracao/livro-financeiro.test.ts` (10): fluxo real (seleção, assinatura das duas partes, aditivo, conclusão, cancelamento e fiscal), repetição sem duplicar, permissões, paginação e Fretes sem gravar nada.
- `tests/rules`: `financeiro_servicos` fechado ao app, inclusive à Torre.
- Homologação pelas telas: etapa nova "Abre o Financeiro".
