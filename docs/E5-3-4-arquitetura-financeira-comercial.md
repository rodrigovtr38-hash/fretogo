# E5-3 / E5-4: arquitetura financeira e comercial

Modelo: **FRETOGO Pré-pago com Repasse Manual**. Decisão de direção do responsável em 01/01/2027. Nada aqui movimenta dinheiro real: o app calcula, controla e registra; o Pix é feito pela Torre no banco da empresa FRETOGO.

## 1. Princípios

1. **Sem carteira genérica.** Cada contrato tem a sua cobrança. O que o app mostra como "a receber" ou "reservado" é controle contábil ligado ao contrato, não saldo bancário nem custódia.
2. **Um pagamento por dia trabalhado.** Contrato de 5 dias = 5 pagamentos independentes.
3. **Nada some.** Registro pago nunca é apagado; erro vira nova tentativa ou lançamento reverso, com histórico.
4. **Chave Pix privada.** A empresa nunca vê. A Torre lê só com motivo, e a leitura é auditada sem copiar a chave.
5. **Produção fechada.** Sem cobrança ativa (`cobrancaAtiva: false`) e sem simulação, nenhuma obrigação de repasse é criada em produção.

## 2. Etapas

| Etapa | O que entrega | Situação |
|---|---|---|
| **E5-3a** | Repasse manual por diária (Serviços), chave Pix, fila da Torre, comprovante, conferência | **Implementada** (PR desta etapa), homologada no servidor real |
| E5-3b | Cobrança Pix por contrato no Mercado Pago (sandbox), webhook assinado, consulta no servidor, idempotência, reembolso | Próxima |
| E5-4a | Fretes: obrigação de repasse do transportador reaproveitando `liquidarViagemMotorista`; taxa progressiva versionada com chave desligada | Depois da E5-3b |
| E5-4b | FRETOGO Conecta (taxa fixa antes de liberar o contato) | Depois da E5-4a |
| ANTT | Piso mínimo versionado (`PISO = DISTÂNCIA × CCD + CC`, mais pedágio) | Módulo próprio |

## 3. Serviços: como a empresa paga (alvo da E5-3b)

1. A empresa seleciona o profissional e os dois assinam o contrato (já existe, CONT-1).
2. O servidor calcula: diárias × dias do contrato assinado + taxa da política da vaga (`servicos-v1`: 15% padrão, 10% promocional, **não ativadas**).
3. Cobrança Pix do contrato. O servidor confirma no Mercado Pago e grava `candidaturas/{id}.pagamentoEmpresa` com `status: 'confirmado'`.
4. O livro de Serviços passa a cobrança para `recebida`.

Hoje (E5-3a) o passo 3 só existe como **simulação da homologação** (`simularPagamentoEmpresa`, só a Torre, só com `FRETOGO_AMBIENTE=homologacao`, variável que apenas o deploy de homologação grava).

## 4. Serviços: como o profissional recebe (E5-3a)

1. Cadastra a chave Pix em `/conta` → "Dados para receber (Pix)": tipo, chave, nome e CPF/CNPJ do titular. Chave CPF/CNPJ precisa ser do mesmo titular.
2. Registra entrada (foto, GPS, PIN) e saída do dia (CONT-2).
3. A saída cria `repasses/{candidaturaId}_{dia}` (gatilho `espelharRepassesServicos`), com valor do dia, taxa separada e uma **fotografia do beneficiário** (versão da chave).
4. A empresa tem **24 horas** para aprovar ou contestar. Sem resposta, o dia entra na fila sozinho (`liberarRepassesVencidos`, a cada 15 min).
5. Em "Meu contrato" ele vê cada dia: "Aguardando confirmação da empresa", "O valor foi encaminhado à Torre para o Pix", "Pago e conferido". **Nunca** aparece "pago" antes da conferência.

## 5. Torre: repasse manual

Aba **Repasses** no painel da Torre. Cartões: pendentes, valor a repassar, pagos, em contestação. Filtros por situação.

Para cada dia pronto:
1. "Registrar pagamento manual" → "Ver chave Pix" (pede motivo e fica registrado).
2. A Torre faz o Pix no app do banco da empresa FRETOGO.
3. Volta e registra valor (precisa ser **igual ao devido**), data e hora, identificação do Pix, banco ou provedor e comprovante (PDF, JPG ou PNG, até 5 MB).
4. Fica "Em conferência". A Torre confere e marca **pago**, ou marca **falha** com motivo e pode registrar de novo.

Travas:
- a mesma identificação de Pix não vale para dois dias (`repasses_transacoes/{sha256}` criado na transação);
- dia em conferência ou pago não aceita outro registro;
- contestação segura só aquele dia; a Torre libera ou cancela (com motivo; cancelar marca `reembolso: 'pendente'`);
- trocar a chave de um dia já criado só pela Torre, com motivo (`atualizar_beneficiario`).

## 6. Exemplo: 5 dias de R$ 200 com taxa promocional de 10%

| | Valor |
|---|---|
| Empresa paga | R$ 1.100,00 (R$ 1.000 das diárias + R$ 100 de taxa) |
| Profissional recebe por dia | R$ 200,00 |
| Taxa FRETOGO | R$ 100,00 |

| Dia | Situação |
|---|---|
| 1 | Pago e conferido |
| 2 | Pago e conferido |
| 3 | Contestado pela empresa (só ele fica segurado) |
| 4 | Aguardando o dia de trabalho |
| 5 | Aguardando o dia de trabalho |

Total já pago ao profissional: R$ 400,00.

## 7. Fretes (E5-4, ainda não implementado)

- **Frete Rápido:** a empresa paga antes (já existe, Mercado Pago). A obrigação do transportador só nasce depois de pagamento confirmado, aceite, PIN de coleta, PIN de entrega e conclusão validada. Reaproveitar `liquidarViagemMotorista`; registro manual com comprovante, igual ao de Serviços. Taxa progressiva proposta (12% / 8% / 5% / 3% por faixa, mínimo R$ 20, sobre o valor do transportador sem pedágio, paga pela empresa) entra versionada, fotografada no frete e **desligada em produção**. Fretes antigos mantêm a regra atual (20% / 15% descontados do motorista).
- **Frete Conecta direto:** taxa fixa (hipótese R$ 19,90 leves / R$ 39,90 pesados) cobrada depois do aceite das condições e antes de liberar os contatos. **Sem** obrigação de repasse pela FRETOGO.
- Livros de Fretes e Serviços nunca se somam.

## 8. Mercado Pago: o que falta confirmar

| Opção | Serve para | Observação |
|---|---|---|
| Pix por contrato (Checkout / Payments) | Cobrança da empresa | Usado na E5-3b em sandbox |
| Split 1:1 | Dividir um pagamento com um vendedor | Exige conta do recebedor no MP |
| Split 1:N com custódia | Vários recebedores, liberação por data | Acesso comercial; libera por data, não por botão |
| Payouts Pix | Pagar a partir do saldo da conta | Não é custódia; fica preparado, não ativado |

Antes de dinheiro real: confirmar com o Mercado Pago se o modelo (receber da empresa e pagar o profissional depois) é permitido na conta atual, e validar com o jurídico e o contador (intermediação, custódia, nota fiscal da taxa).

## 9. Dados e funções (E5-3a)

| Coleção | Quem lê pelo app |
|---|---|
| `dados_pagamento/{uid}` | Ninguém (só funções). Apagado na exclusão de conta |
| `repasses/{id}` e `repasses/{id}/privado/beneficiario` | Ninguém (só funções) |
| `repasses_transacoes/{hash}` | Ninguém |
| `avisos_torre/{id}` | Ninguém (aviso de fila para a Torre) |

Funções (10, exports 98 → 108): `espelharRepassesServicos`, `salvarDadosPagamento`, `lerDadosPagamento`, `decidirDiaRepasse`, `registrarRepasseManual`, `conferirRepasseManual`, `lerComprovanteRepasse`, `listarRepasses`, `liberarRepassesVencidos`, `simularPagamentoEmpresa`. Índice: `repasses (estado, liberaEmMs)`.

Regras puras: `functions/lib/repasses.js`; cópia do app: `src/lib/repasses.ts` (comparada em `tests/unit/repasses.test.tsx`).

## 10. Pendências

- **Mercado Pago:** permissão do modelo; credenciais de sandbox para a E5-3b.
- **Jurídico:** prazo de 24 h no contrato; custódia/intermediação; chave Pix de terceiro.
- **Contador:** nota da taxa; retenções.
- **Comercial:** ativação de 10% / 15% (CM3) e da taxa progressiva de Fretes (CM1, CM2).
