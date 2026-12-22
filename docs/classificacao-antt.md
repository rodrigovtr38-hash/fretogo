# FRETOGO: classificação ANTT e piso mínimo

Legenda: CONFIRMADO · NÃO CONFIRMADO · DEPENDE DE VALIDAÇÃO JURÍDICA. Nada aqui foi aplicado no código.

## 1. O que diz a regra (Política Nacional de Pisos Mínimos do Transporte Rodoviário de Cargas)

- Base: Lei 13.703/2018 e Resolução ANTT 5.867/2020, com coeficientes reajustados periodicamente. CONFIRMADO em fontes públicas: os coeficientes vigentes em 2026 foram atualizados por ato da ANTT de 2026; **as fontes consultadas divergem sobre o número do ato** (Portaria SUROC 22/2026 ou Resolução 6.084/2026). NÃO CONFIRMADO: conferir no Diário Oficial ou na calculadora oficial da ANTT antes de usar qualquer número.
- Fórmula do piso por viagem: **PISO = (CCD × distância em km) + CC**, onde CCD é o coeficiente de deslocamento (R$/km) e CC o coeficiente de carga e descarga (R$), por tipo de carga e número de eixos. O pedágio é cobrado à parte (vale-pedágio).
- Quatro tabelas (resumo; NÃO CONFIRMADO na redação exata):
  - **A**: contratação do veículo com o implemento (lotação).
  - **B**: contratação só do veículo automotor de cargas (o cavalo).
  - **C**: como a A, em operação de alto desempenho.
  - **D**: como a B, em alto desempenho.
- Tipos de carga das tabelas: carga geral, granel sólido, granel líquido, frigorificada, conteinerizada, neogranel, perigosas (geral, granel sólido, granel líquido, frigorificada, conteinerizada) e granel pressurizada.
- Exemplo publicado em fontes não oficiais (NÃO CONFIRMADO): Tabela A, carga geral, 5 eixos: CCD R$ 6,83/km e CC R$ 657,56; 1.000 km dariam piso de R$ 7.485,96 sem pedágio.

## 2. Onde isso toca o FRETOGO

| Modalidade | Piso da ANTT se aplica? |
|---|---|
| M1 e M3 (frete com veículo do transportador) | **Sim**, para transporte rodoviário remunerado de cargas por conta de terceiros. DEPENDE DE VALIDAÇÃO JURÍDICA para moto, carro e utilitários (as tabelas começam em 2 eixos de caminhão). |
| M2 (motorista dirige o caminhão da empresa) | **Não é frete**: o veículo é da contratante; é prestação de serviço de condução. Não usar a tabela da ANTT; validar enquadramento (DEPENDE DE VALIDAÇÃO JURÍDICA, J3). |
| Serviços | Não se aplica. |

## 3. Risco encontrado no código atual (CONFIRMADO)

- O preço de referência do FRETOGO (`calcularReferenciaFretoGo`) é uma **tabela própria** (valor base + R$/km por categoria), e o servidor aceita ofertas a partir de **85%** dessa referência.
- **Não há comparação com o piso da ANTT.** Para caminhões (toco a bitrem), um frete aceito pelo app pode ficar abaixo do piso legal. Exemplo de ordem de grandeza: carreta, 1.000 km: referência do app ≈ (1.200 + 985 × 10,50) / 0,85 ≈ R$ 13.580 antes do pedágio, acima do exemplo acima; mas trechos curtos e categorias com poucos eixos precisam ser conferidos.
- PROPOSTA (etapa 7, com aprovação): tabela de coeficientes vigentes em `config/` (versão e data), cálculo do piso no servidor, bloqueio ou aviso quando a oferta ficar abaixo, e o piso gravado no frete como evidência. Não usar número sem fonte oficial.

## 4. Campos necessários no frete para calcular o piso (PROPOSTA)

`tipoCargaAntt`, `eixos` (da composição exigida), `tabelaAntt` (A/B/C/D), `distanciaKm` (já existe), `pisoAntt` (calculado), `versaoCoeficientes`.
