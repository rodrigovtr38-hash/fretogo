# E5-1: valores da contratação por período (Serviços)

> Só cálculo e extrato. **Nada é cobrado nem pago.** Fretes não usa nada daqui.
> Desenho geral: `E5-0-especificacao.md` (seção 3 e plano da seção 11).

## O que existe

| Peça | Arquivo | O que faz |
|---|---|---|
| Regras puras | `functions/lib/financeiro-servicos.js` (cópia: `src/lib/financeiroServicos.ts`) | Política versionada, cálculo em centavos inteiros, extrato |
| Extrato | `functions/modulos/financeiro-servicos.js` → `lerExtratoContrato` (export 87) | Só leitura |
| Política na vaga | `vagas.politicaServicos` gravado por `publicarVagaAjudante` e `publicarVagaMotorista` | A taxa do contrato nunca muda depois da publicação |
| Diária do motorista sem veículo | `valorDiaria` opcional em `validarVagaMotorista` | Sem ela, o valor continua combinado fora do FRETOGO, como antes |
| Telas | `SimulacaoValores` (publicação, nas duas modalidades) e `ExtratoContrato` ("Meu contrato" e contrato na empresa) | Mostram valores; nenhum botão de pagar |

## Política (`servicos-v1`)

| Campo | Valor |
|---|---|
| status | `proposta` |
| taxa padrão | 15% (1500 pontos-base) |
| taxa promocional | 10% (1000 pontos-base), `promocaoAtiva: false` |
| cobrança | `cobrancaAtiva: false` |
| origem | CD1 e CD2 (`decisoes-comerciais.md`), E5-0 aprovada em 29/12/2026 |

Regras da política:
- Uma versão publicada nunca muda. Toda mudança é uma versão nova no fim da lista, e o teste de cópia obriga app e servidor a terem a mesma lista.
- A vaga guarda só o identificador da versão, sem percentual: o profissional que lê a vaga não vê taxa.
- Vaga sem versão gravada (anterior à E5-1) aparece para a empresa como "simulação", calculada com a política atual.

## Cálculo

```
diária (centavos) = round(diária × 100)
profissional      = diária × dias × pessoas
taxa              = floor((profissional × pontos-base + 5000) / 10000)   // meio centavo para cima
total da empresa  = profissional + taxa
```

O extrato de um contrato usa:
- a diária da versão **assinada** do contrato (`contrato_versoes/v{n}`, que só o servidor lê). Um aditivo aceito muda o valor; um aditivo pendente, não;
- os dias de trabalho dos termos em vigor;
- os dias completos do resumo de presença.

## Quem vê o quê

| Quem | Vê |
|---|---|
| Profissional | Diária, dias, quanto recebe (previsto e pelos dias registrados), "Sem cobrança nesta fase". **Não vê a taxa.** |
| Membro ativo com `operacoes.publicar` ou `financeiro.ver`, ou a Torre | Tudo acima, mais a taxa proposta, o total e a versão da política |
| Membro removido, outra empresa ou sem login | Recusado |

## Não faz (fica para as próximas etapas)
- **E5-2:** lançamentos financeiros e estados de cobrança e repasse.
- **E5-3:** checkout de teste.
- **E5-4:** liberação pela Torre.
- **Fora desta etapa:** tributos e retenções (contador, C1). Quem paga a tarifa do Mercado Pago (CM10). Ativar a taxa ou a promoção (CM3, CD1, CD2).

## Testes
- `tests/unit/financeiro-servicos.test.tsx`:
  - cópia app × servidor em cerca de 200 combinações;
  - a tabela da E5-0 centavo por centavo;
  - arredondamento, valores inválidos;
  - telas (o profissional sem taxa).
- `tests/integracao/financeiro-servicos.test.ts`:
  - política gravada;
  - papéis e permissões;
  - aditivo pendente e aceito;
  - vaga antiga;
  - dias registrados;
  - só leitura.
- `tests/integracao/vagas-motorista.test.ts`: diária opcional e faixa de R$ 1 a R$ 10.000.
- Homologação pelas telas: etapas 2, 7 e 8. Capturas em `docs/evidencias/e5-1/`.

## E5-3a: repasse manual por diária (02/01/2027)

O cálculo desta página (diária, taxa em pontos-base, política versionada) é o mesmo usado por cada dia a pagar: valor do dia = diária do contrato assinado; taxa do dia = `taxaEmCentavos(diária, taxa da política da vaga)`, guardada à parte e nunca descontada do profissional. Fluxo, travas e telas: `E5-3-4-arquitetura-financeira-comercial.md`. A política `servicos-v1` continua `proposta`, sem cobrança ativa.
