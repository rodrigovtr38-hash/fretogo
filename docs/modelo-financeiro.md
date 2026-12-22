# FRETOGO: modelo financeiro e simulações

Legenda: CONFIRMADO · PROPOSTA · NÃO CONFIRMADO. Simulações sem custo do meio de pagamento: as tarifas reais do Mercado Pago da conta não são conhecidas (MP5, conferir no painel) e **não estão incluídas**.

## 1. Simulação por percentual (taxa = valor × %)

| Frete | 3% | 5% | 8% | 10% | 12% | 15% | 20% |
|---|---|---|---|---|---|---|---|
| R$ 300,00 | R$ 9,00 | R$ 15,00 | R$ 24,00 | R$ 30,00 | R$ 36,00 | R$ 45,00 | R$ 60,00 |
| R$ 500,00 | R$ 15,00 | R$ 25,00 | R$ 40,00 | R$ 50,00 | R$ 60,00 | R$ 75,00 | R$ 100,00 |
| R$ 1.000,00 | R$ 30,00 | R$ 50,00 | R$ 80,00 | R$ 100,00 | R$ 120,00 | R$ 150,00 | R$ 200,00 |
| R$ 2.000,00 | R$ 60,00 | R$ 100,00 | R$ 160,00 | R$ 200,00 | R$ 240,00 | R$ 300,00 | R$ 400,00 |
| R$ 5.000,00 | R$ 150,00 | R$ 250,00 | R$ 400,00 | R$ 500,00 | R$ 600,00 | R$ 750,00 | R$ 1.000,00 |
| R$ 10.000,00 | R$ 300,00 | R$ 500,00 | R$ 800,00 | R$ 1.000,00 | R$ 1.200,00 | R$ 1.500,00 | R$ 2.000,00 |
| R$ 20.000,00 | R$ 600,00 | R$ 1.000,00 | R$ 1.600,00 | R$ 2.000,00 | R$ 2.400,00 | R$ 3.000,00 | R$ 4.000,00 |
| R$ 30.000,00 | R$ 900,00 | R$ 1.500,00 | R$ 2.400,00 | R$ 3.000,00 | R$ 3.600,00 | R$ 4.500,00 | R$ 6.000,00 |

## 2. Modelo atual de Fretes (CONFIRMADO no código), sem pedágio

Taxa descontada do motorista; a empresa paga o valor cheio.

| Frete (sem pedágio) | Categoria | Taxa | FRETOGO fica com | Motorista recebe | Empresa paga |
|---|---|---|---|---|---|
| R$ 300,00 | leve | 20% | R$ 60,00 | R$ 240,00 | R$ 300,00 |
| R$ 300,00 | pesada | 15% | R$ 45,00 | R$ 255,00 | R$ 300,00 |
| R$ 500,00 | leve | 20% | R$ 100,00 | R$ 400,00 | R$ 500,00 |
| R$ 500,00 | pesada | 15% | R$ 75,00 | R$ 425,00 | R$ 500,00 |
| R$ 1.000,00 | leve | 20% | R$ 200,00 | R$ 800,00 | R$ 1.000,00 |
| R$ 1.000,00 | pesada | 15% | R$ 150,00 | R$ 850,00 | R$ 1.000,00 |
| R$ 2.000,00 | leve | 20% | R$ 400,00 | R$ 1.600,00 | R$ 2.000,00 |
| R$ 2.000,00 | pesada | 15% | R$ 300,00 | R$ 1.700,00 | R$ 2.000,00 |
| R$ 5.000,00 | leve | 20% | R$ 1.000,00 | R$ 4.000,00 | R$ 5.000,00 |
| R$ 5.000,00 | pesada | 15% | R$ 750,00 | R$ 4.250,00 | R$ 5.000,00 |
| R$ 10.000,00 | leve | 20% | R$ 2.000,00 | R$ 8.000,00 | R$ 10.000,00 |
| R$ 10.000,00 | pesada | 15% | R$ 1.500,00 | R$ 8.500,00 | R$ 10.000,00 |
| R$ 20.000,00 | leve | 20% | R$ 4.000,00 | R$ 16.000,00 | R$ 20.000,00 |
| R$ 20.000,00 | pesada | 15% | R$ 3.000,00 | R$ 17.000,00 | R$ 20.000,00 |
| R$ 30.000,00 | leve | 20% | R$ 6.000,00 | R$ 24.000,00 | R$ 30.000,00 |
| R$ 30.000,00 | pesada | 15% | R$ 4.500,00 | R$ 25.500,00 | R$ 30.000,00 |

Leitura: num frete de carreta de R$ 20.000, o motorista deixa R$ 3.000 na plataforma. Para comparar: o exemplo de piso da ANTT (carreta 5 eixos, 1.000 km) é R$ 7.485,96 (NÃO CONFIRMADO, `classificacao-antt.md`); 15% disso já é R$ 1.122.

## 3. Proposta regressiva para Fretes, taxa por fora (PROPOSTA)

Faixas marginais (como o imposto de renda): 12% até R$ 1.000; 8% de R$ 1.000 a R$ 5.000; 5% de R$ 5.000 a R$ 20.000; 3% acima; mínimo R$ 20.

| Valor do transportador | Taxa regressiva | Taxa efetiva | Empresa paga | Transportador recebe |
|---|---|---|---|---|
| R$ 300,00 | R$ 36,00 | 12,0% | R$ 336,00 | R$ 300,00 |
| R$ 500,00 | R$ 60,00 | 12,0% | R$ 560,00 | R$ 500,00 |
| R$ 1.000,00 | R$ 120,00 | 12,0% | R$ 1.120,00 | R$ 1.000,00 |
| R$ 2.000,00 | R$ 200,00 | 10,0% | R$ 2.200,00 | R$ 2.000,00 |
| R$ 5.000,00 | R$ 440,00 | 8,8% | R$ 5.440,00 | R$ 5.000,00 |
| R$ 10.000,00 | R$ 690,00 | 6,9% | R$ 10.690,00 | R$ 10.000,00 |
| R$ 20.000,00 | R$ 1.190,00 | 5,9% | R$ 21.190,00 | R$ 20.000,00 |
| R$ 30.000,00 | R$ 1.490,00 | 5,0% | R$ 31.490,00 | R$ 30.000,00 |

Comparação com o atual: a plataforma recebe menos por frete pesado (R$ 1.190 contra R$ 3.000 em R$ 20.000), mas o preço total da empresa fica competitivo e o transportador recebe o valor cheio. Atenção à comparação: se a empresa anunciar ao transportador o mesmo valor bruto que paga hoje, o total sobe 12% nos fretes pequenos. Se o valor anunciado for o líquido que o motorista recebe hoje (80% ou 85%), o total da empresa cai (ex.: leve de R$ 1.000 hoje: motorista R$ 800; por fora: R$ 800 + R$ 96 = R$ 896).

## 4. Motorista sem veículo e ajudantes (PROPOSTA; Serviços já decidido como proposta CD1/CD2)

Diárias ilustrativas, não são preços sugeridos.

| Diária do profissional | Dias | Pessoas | Valor do profissional | Taxa 15% | Taxa 10% (promo) | Empresa paga (15%) |
|---|---|---|---|---|---|---|
| R$ 180,00 | 1 | 1 | R$ 180,00 | R$ 27,00 | R$ 18,00 | R$ 207,00 |
| R$ 180,00 | 5 | 1 | R$ 900,00 | R$ 135,00 | R$ 90,00 | R$ 1.035,00 |
| R$ 180,00 | 1 | 4 | R$ 720,00 | R$ 108,00 | R$ 72,00 | R$ 828,00 |
| R$ 350,00 | 1 | 1 | R$ 350,00 | R$ 52,50 | R$ 35,00 | R$ 402,50 |
| R$ 350,00 | 5 | 1 | R$ 1.750,00 | R$ 262,50 | R$ 175,00 | R$ 2.012,50 |
| R$ 350,00 | 22 | 2 | R$ 15.400,00 | R$ 2.310,00 | R$ 1.540,00 | R$ 17.710,00 |

## 5. Fluxo do dinheiro (PROPOSTA, igual nas modalidades)

1. **Reserva**: a empresa paga o total (valor do profissional + taxa) antes de a oportunidade abrir. Hoje: checkout do Mercado Pago por operação (já existe em Fretes).
2. **Contratação**: seleção do profissional ou aceite do frete. A taxa passa a ser receita "a reconhecer".
3. **Execução**: PIN/GPS (frete) ou check-in/check-out (contratação por período).
4. **Conclusão**: a empresa confirma ou o prazo de 48 h vence (CM5).
5. **Liberação**: repasse ao profissional ou à organização prestadora. Hoje: manual pela Torre (`liquidarViagemMotorista`). Não há split nem custódia automática no Mercado Pago desta conta (NÃO CONFIRMADO: MP1/MP2, conferir no painel).
6. **Cancelamento antes da contratação**: estorno integral (existe para Fretes).
7. **Cancelamento depois da contratação**: tabela de cancelamento (decisão D4, pendente).
8. **Contestação**: a empresa pede retenção antes do prazo; a Torre decide (o caminho `revisaoTorre` da etapa 0.5 serve de base).
9. **Fiscal**: quem emite cada nota (C1) DEPENDE DE VALIDAÇÃO CONTÁBIL.

Registros separados por mercado (já é regra do projeto): lançamentos de Fretes e de Contratações nunca na mesma coleção nem com o mesmo cálculo. Remuneração do profissional e receita do FRETOGO em campos e lançamentos distintos.

## 6. Créditos pré-pagos (PROPOSTA para depois)

Como na PX: saldo da empresa, abatido a cada contratação, com extrato. **Risco**: guardar dinheiro de terceiros pode exigir enquadramento regulatório (J4, DEPENDE DE VALIDAÇÃO JURÍDICA). Por isso o primeiro passo é pagamento por operação (já existe), e créditos só depois do parecer.
