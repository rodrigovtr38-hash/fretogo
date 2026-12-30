# ADMIN-2b: medição no emulador (30/12/2026)

`tests/medicao/painel-torre.medicao.test.ts`, 400 dias de histórico. Nos dois casos, os números com resumos foram **idênticos** aos ao vivo (o teste falha se não forem).

| Volume | Ao vivo | Com resumos | Preencher 400 dias | Tarefa da noite | Leituras estimadas por atualização |
|---|---|---|---|---|---|
| 3.000 fretes + 600 contratos | 449 ms | 94 ms | 25,6 s (4 passadas) | 0,3 s | 124 → 32 |
| 12.000 fretes + 3.000 contratos | 1.809 ms | 365 ms | 116,9 s (4 passadas) | 1,6 s | 465 → 63 |

O emulador não representa a velocidade nem a cobrança da produção. As leituras são estimadas pela regra oficial do Firestore: 1 leitura a cada lote de até 1.000 entradas de índice, com mínimo de 1 por agregação. É preciso repetir a medição no projeto de homologação.
