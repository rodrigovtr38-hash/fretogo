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

## Próximo (ADMIN-2 em diante)
- Casca modular `src/pages/admin/`, um módulo por área sob demanda, sem mudar `/admin`.
- Resumos diários gravados pelo servidor, no lugar do `limit(500)`.
- Consultas paginadas no lugar dos `onSnapshot` sobre coleções inteiras.
