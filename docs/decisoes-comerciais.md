# FRETOGO — Decisões comerciais iniciais

> **Correção (31/12/2026):** CD1 a CD4 são **propostas para parametrizar**, não decisões ativadas (instrução do responsável: "parametrizar, sem implementar ainda"). A política de Serviços mora em `POLITICAS_SERVICOS` (`functions/lib/financeiro-servicos.js`, `servicos-v1`, `status: 'proposta'`, cobrança e promoção desligadas); os caminhos `config/policies/*` abaixo nunca foram criados. Estado atual: `FRETOGO_ESPECIFICACAO_MESTRE.md`, seção 5.
>
> Status original: registradas para parametrização futura.
> Origem: aprovação do responsável pelo produto (19/12/2026), após a definição da arquitetura.
> Os valores devem morar em configuração versionada (`config/policies/*`, `config/plans`),
> editável pelo Admin, nunca fixos no código.

| # | Módulo | Decisão | Parâmetro previsto | Etapa em que será implementada |
|---|---|---|---|---|
| CD1 | Serviços | Taxa de agenciamento padrão de **15%**, cobrada da empresa contratante, **separada** do valor do prestador (exibida em linha própria) | `config/policies/servicos.taxaPadrao = 0.15` | Fase 2 (ledger) + Fase 4 (vagas) |
| CD2 | Serviços | Possibilidade de **taxa promocional de lançamento de 10%**, configurável (por período e/ou por empresa) | `config/policies/servicos.taxaPromocional = { valor: 0.10, inicio, fim, orgIds? }` | Fase 4 |
| CD3 | Fretes (F-Rápido) | **Preservar as comissões atuais** até revisão: 15% (pesados) e 20% (leves), hoje calculadas em `functions/index.js` | Migrar depois para `config/policies/fretes`, mantendo os mesmos valores | Fase 3.1 (sem mudança de valor) |
| CD4 | Fretes (F-Mural) | Considerar **publicação gratuita com cota limitada** no lançamento | `config/plans.gratuito = { publicacoesMes: N }` (N a definir) | Fase 3.4 / 3.5 |

## Regras de cálculo previstas (Serviços)

```
valorPrestador = Σ(valorPorPessoa × pessoas × diárias) + extras aprovados + adicional de espera
taxa           = valorPrestador × taxaVigente          // 15% padrão ou 10% promocional
totalEmpresa   = valorPrestador + taxa
```

- A taxa vigente é gravada na vaga no momento da publicação (versão da política), para que
  mudanças futuras não alterem contratos já firmados.
- O ledger separa `a_repassar:{prestador}` de `receita:servicos`.

## Pendências que afetam estas decisões

- Jurídico/contábil: modelo fiscal da taxa (NFS-e, ISS), guarda de valores, vínculo trabalhista.
- Mercado Pago: tarifas reais da conta (o custo do meio de pagamento não está incluído nos 15%).
- Comercial: valor de N (cota gratuita do F-Mural) e duração da taxa promocional.
