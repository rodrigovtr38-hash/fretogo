# FRETOGO: modelo comercial (oferta única)

Legenda: CONFIRMADO · PROPOSTA · NÃO CONFIRMADO · DEPENDE DE NEGOCIAÇÃO · DEPENDE DE VALIDAÇÃO JURÍDICA.
**Nada deste documento foi aplicado no código.** As taxas atuais de Fretes continuam as mesmas até aprovação específica.

## 1. O que os concorrentes fazem (fontes públicas)

### PX (Ajudante PX e Motorista PX): termos de uso públicos e página para empresas, lidos em 22/12/2026
CONFIRMADO:
- A PX é agenciadora: a empresa contrata o prestador diretamente; a PX não é parte do contrato de serviço.
- **Taxa de agenciamento percentual, "previamente ajustada entre as partes", aplicada sobre o valor do serviço e somada a ele.** O prestador recebe o valor anunciado; a empresa paga valor + taxa. O percentual **não é público** (DEPENDE DE NEGOCIAÇÃO com cada empresa).
- **Créditos pré-pagos**: a empresa deposita antes de lançar a oferta; cada contrato abate do crédito. Créditos valem **90 dias**. Crédito antecipado (faturado) só por contrato específico e aprovação financeira.
- Faturamento consolidado por contrato, com nota fiscal; a PX emite nota da taxa e pode emitir do valor integral; o prestador emite nota contra a PX.
- **Pagamento ao prestador depois da avaliação da empresa**; se a empresa não avaliar em **48 h**, vale nota máxima e o pagamento é liberado. Transferência em até 48 h úteis.
- Adiantamento: a PX pode antecipar parte; a página da PX informa que, desde 31/08/2026, metade de cada diária finalizada pode ser adiantada sem custo.
- Remuneração por **diária** ou **por viagem**; na "por viagem", adicional de espera após 4 h além do previsto.
- Diárias adicionais aprovadas pela empresa; multa de 50% da diária não aprovada no prazo.
- Cancelamento pelo prestador: até 24 h úteis sem penalidade.
- Proibição de contratar por fora por 1 ano depois do último serviço.
- Contrato com ID e PDF; candidatura + seleção valem como assinatura.
- Motorista: CNH B, C, D ou E **com EAR**, cursos válidos, **CNPJ (MEI ou outro)**.
- Página da empresa: "até 30% de economia em relação ao CLT" (afirmação da própria PX, sem metodologia publicada).

Reconferido em 26/12/2026: os termos publicados não mudaram. A página para empresas da Ajudante PX acrescenta "contratação em até 72 horas" e os 5 passos (créditos, publicar, escolher, executar, avaliar e autorizar o pagamento).

### Fretebras (registrado em `consolidacao-mercados.md`)
CONFIRMADO (observado): assinatura da empresa; preços **não públicos**; um banner "Encontre caminhoneiros por apenas R$ 10 ao dia"; plano pago opcional para o motorista; destaque patrocinado. O motorista não paga para ver fretes.

## 2. A oferta única do FRETOGO (PROPOSTA)

Uma só regra, igual para todas as modalidades:

> **A empresa define quanto o profissional recebe. O FRETOGO mostra a taxa em linha separada. A empresa vê o total antes de confirmar. O profissional vê exatamente o valor anunciado, sem desconto.**

```
Valor do profissional (ou do transportador)   R$ X
Taxa FRETOGO                                  R$ T   (regra da modalidade)
Total para a empresa                          R$ X + T
```
- **Sem mensalidade obrigatória.** Paga-se por contratação concluída (comissão por sucesso).
- Plano mensal **opcional**, só depois (volume alto, destaque, cota maior no mural). DEPENDE DE NEGOCIAÇÃO.
- Cadastrar frota, veículos, motoristas e equipe é **gratuito**.
- Profissional e transportador **não pagam** para ver nem para se candidatar.

Por que a taxa "por fora" (e não descontada, como hoje): é o que o mercado de diárias já pratica (PX), deixa o valor do profissional claro e evita que um frete grande perca 15–20% no bolso do motorista. **Risco**: hoje o Fretes faz o contrário (seção 3); mudar exige aprovação e transição.

### Taxa por modalidade (PROPOSTA, valores para decisão)

| Modalidade | Base | Regra proposta | Por quê |
|---|---|---|---|
| M1/M3 Frete | Valor do transportador (sem pedágio) | **Regressiva por faixa**: 12% até R$ 1.000; 8% de R$ 1.000 a R$ 5.000; 5% de R$ 5.000 a R$ 20.000; 3% acima. Mínimo R$ 20. | 15% sobre R$ 20.000 (R$ 3.000) não é competitivo; a regressiva dá ~5,9% |
| M2 Motorista sem veículo | Soma das diárias/viagens | 15% padrão; 10% promocional de lançamento | Alinhado à decisão CD1/CD2 de Serviços (`decisoes-comerciais.md`) |
| Serviços (ajudantes) | Soma das diárias | 15% padrão; 10% promocional (proposta CD1/CD2; cobrança desligada no código) | — |
| M3 cadastro de frota | — | **Sem taxa** | Não há contratação |

Simulações completas em `modelo-financeiro.md`.

## 3. Taxas existentes hoje (CONFIRMADO no código)

- Onde: `functions/index.js`, em `criarFreteB2B`, `atualizarFreteB2B`, `reprecificarFreteB2B` e `recalcularAutoBid` (4 cópias da mesma regra).
- Regra: `taxa = 15%` para toco, truck, carreta, carreta_ls, bitrem, bi_trem_cegonha; `20%` para moto, carro, utilitários.
- Base: **valor bruto menos pedágio validado** (`baseComissao = bruto − pedágio`).
- Quem paga: **descontada do motorista**. A empresa paga o valor bruto; o motorista recebe `bruto − taxa` (`valorLiquidoMotorista`); a plataforma fica com `valorComissao` (`lucroPlataforma`).
- Quando: o valor inteiro é cobrado da empresa no pagamento antecipado (Mercado Pago, `api/pagamento.js`); o motorista é pago depois, pela liquidação manual da Torre (`liquidarViagemMotorista`).
- Cancelamento: estorno pelo `api/reembolso.js` (valor integral; a etapa 0.5 protegeu o caso de viagem já aceita).
- O preço de referência já embute a margem: `valorBaseCliente = subtotal / 0,85` (pesados) ou `/ 0,80` (leves).
- Onde aparece na tela: `Cliente.tsx`, `Motorista.tsx`, `DriverActiveTrip.tsx`, `Admin.tsx`, componentes do painel do motorista e `clientFreightService.ts` (leem `taxaFreto`, `valorComissao`, `valorLiquidoMotorista`).

## 4. Decisões que só você pode tomar

| # | Decisão | Recomendação |
|---|---|---|
| CM1 | Fretes passa de "taxa descontada do motorista" para "taxa por fora"? | Sim, para fretes novos; fretes antigos ficam como estão |
| CM2 | Tabela regressiva de Fretes (faixas, mínimo, teto) | A da seção 2, revisada com o contador |
| CM3 | Taxa da M2 (motorista sem veículo) | 15% / 10% promocional, igual a Serviços |
| CM4 | Créditos pré-pagos ou pagamento por operação | Por operação no início (já existe); créditos depois do jurídico (J4) |
| CM5 | Prazo de confirmação tácita da conclusão | **24 h por dia trabalhado** (direção do responsável em 01/01/2027, implementada na E5-3a em `functions/lib/repasses.js`, `PRAZO_CONTESTACAO_MS`). Substitui os 48 h antigos; não existe outra regra. Precisa constar no contrato antes do uso real |
| CM6 | Plano mensal opcional | Só depois de ter volume |
| CM7 | Exigir CNPJ/MEI do motorista sem veículo, como a PX | DEPENDE DE VALIDAÇÃO JURÍDICA (C2, J3) |
| CM8 | Frete atendido pela frota de uma empresa (T6): o repasse vai para a empresa (conta da organização) ou para o motorista designado? | Para a empresa, com chave de recebimento cadastrada no perfil da organização; até a decisão, a Torre confere `frota.repasse = 'a_definir'` antes de pagar |
| CM9 | Piso mínimo da ANTT: só aviso ou bloqueio da publicação abaixo do piso? | Direção de 01/01/2027: **bloquear** a publicação abaixo do piso quando a operação estiver sujeita à PNPM-TRC e houver dados para calcular; sem dados, não declarar conformidade. Enquadramento de moto, carro e utilitário depende do jurídico (`classificacao-antt.md`). Implementação na etapa ANTT, depois da E5-3b |
