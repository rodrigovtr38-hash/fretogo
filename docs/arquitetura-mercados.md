# FRETOGO: arquitetura dos mercados

Legenda: CONFIRMADO · PROPOSTA. Base: o código dos PRs #1 a #24 (cadastro único, organizações, prestador, Torre, frete ligado à empresa).

## 1. Conta empresarial única com capacidades

CONFIRMADO hoje: `organizacoes/{id}.papeis = {contratante, prestadora}` e `.modulos = {fretes, servicos}` (`functions/lib/cadastro-regras.js`).

PROPOSTA: manter esses campos (já testados) e acrescentar `capacidades`, validado só no servidor, para ligar e desligar cada uso sem criar outra conta:

| Capacidade | Equivale a | Mostra no painel |
|---|---|---|
| `contrataFrete` | contratante + fretes | Publicar frete, Propostas recebidas |
| `contrataMotorista` | contratante + fretes | Contratar motorista, Candidaturas |
| `prestaFrete` | prestadora + fretes | Minha frota, Meus motoristas, Fretes disponíveis |
| `contrataAjudante` | contratante + servicos | Solicitar ajudantes, Candidaturas |
| `prestaServico` | prestadora + servicos | Vagas de serviço, Minha equipe |

Empresas antigas: `capacidades` ausente é lido a partir de `papeis × modulos` (sem migração). No cadastro, a empresa marca o que quer usar agora; pode ligar o resto depois em Configurações.

## 2. Painel da empresa (PROPOSTA de organização)

Só aparece o que a empresa ativou. Itens comuns sempre visíveis.

```
Visão geral
CONTRATAR            (se contrata*)
  Publicar frete · Contratar motorista · Solicitar ajudantes
  Propostas e candidaturas · Contratos e operações
PRESTAR              (se presta*)
  Fretes disponíveis · Minha frota · Meus motoristas · Vagas de serviço
EMPRESA
  Financeiro (extratos separados: Fretes | Contratações) · Documentos · Equipe · Relatórios · Suporte · Configurações
```
"Créditos" só aparece quando existir (CM4). O que não existe aparece "Em breve", sem link (regra do projeto).

## 3. Dois motores de negócio, infraestrutura compartilhada

| | Motor Frete (M1, M3) | Motor Contratação por período (M2, Serviços) |
|---|---|---|
| Coleções | `fretes` (existe), `propostas_frete` (nova, Fase 2) | `vagas`, `candidaturas`, `contratos`, `presencas` (novas) |
| Estados | os atuais do frete (não mudam) + `mural_aberto`/proposta | `aberta → selecionando → contratada → em_execucao → concluida → paga` (+ `cancelada`) |
| Preço | valor do transportador + piso ANTT | diária/turno/viagem × dias × pessoas |
| Execução | PIN, GPS, comprovante (existe) | check-in/out com local e hora, fotos |
| Taxa | regra de Fretes (`config/policies/fretes`) | regra de Contratações (`config/policies/servicos` e `.../motorista`) |
| Financeiro | lançamentos de Fretes | lançamentos de Contratações |

Compartilhado: identidade (`usuarios`), organizações e membros, `veiculos` (novo), documentos e verificação (`verificacoes`), Torre, notificações (`dispositivos`), suporte, avaliações (nova, por modalidade), componentes em `src/ui`.

`vagas.tipo = 'motorista' | 'servico'` separa os dois feeds dentro do mesmo motor. Uma vaga de motorista guarda `veiculoDisponibilizado` e `cnhExigida`; uma de serviço guarda `funcoes` e `quantidade`.

## 4. Compatibilidade com o que já existe

- Fretes, despacho, PIN, GPS, chat, pagamento e liquidação: **não mudam** nas etapas de estrutura.
- `motoristas_cadastros` continua fonte da aprovação; `veiculos` só acrescenta.
- Nenhum campo renomeado; nada apagado; nenhuma migração automática.
- Cada coleção nova nasce com regras "só servidor grava" e testes de regras, como as da etapa 1.1.

## 5. Conferência da visão completa (T6, 23/12/2026)

Visão confirmada pelo responsável: uma conta de empresa ativa ao mesmo tempo (1) transportador com veículo próprio ou a própria frota, (2) motorista sem veículo e (3) ajudantes. Três profissionais com cadastro, documentos, menu e feed próprios. Dois modelos comerciais: **A, Fretes** (preço do frete, respeitando a ANTT; aceite, despacho, PIN e GPS preservados) e **B, Contratos por período** (motorista sem veículo e ajudantes: diária, datas, turnos, quantidade; a taxa do FRETOGO vai **por fora**, separada do valor do profissional).

O que o código atual já sustenta (CONFIRMADO, com testes):
- Conta única com as cinco capacidades ao mesmo tempo (`capacidades.js`, T2) e painel que mostra só o que foi ativado.
- Feeds separados: fretes (`motoristas_cadastros`, despacho atual), vagas de motorista (`atividadeExigida = motoristaSemVeiculo`, T5) e, na T9, vagas de ajudante (`atividadeExigida = prestador`). As regras recusam a consulta de outra atividade.
- Frota (T4) e, desde a T6, fretes para a frota: a empresa vê fretes pagos compatíveis com os veículos aprovados e aceita com veículo e motorista vinculado, pelo **mesmo** aceite do autônomo (transação; quem chega primeiro leva; preço e comissão iguais).
- Endereço exato só para o selecionado (vagas) e PINs só para cliente e motorista (fretes).

Incompatibilidades encontradas e correção proposta (nenhuma quebra o que existe):

| # | O que não encaixa hoje | Efeito | Correção proposta | Quando |
|---|---|---|---|---|
| I1 | A execução do frete (PIN, GPS, evidências, liquidação) exige `frete.motoristaId == uid` **e** cadastro aprovado em `motoristas_cadastros` | O motorista da frota precisa também do cadastro de transportador para dirigir pelo app | Aceitar como executor o motorista da frota com CNH **conferida pela Torre** (o mesmo fluxo da T5), sem exigir o cadastro de transportador; muda a origem dos dados do motorista nas Functions de execução e em `isApprovedDriver` | E4 (tarefa T6b) |
| I2 | `liquidarViagemMotorista` grava a chave Pix que **o motorista** informa | Num frete da frota, o repasse deveria ir para a empresa, não para o motorista | Decisão **CM8**. Até lá o frete leva `frota.repasse = 'a_definir'` e a Torre confere antes de pagar | E5 (depende de CM8) |
| I3 | A empresa não lê o feed de fretes pelas regras | — | Resolvido na T6: o servidor filtra e devolve só o resumo (`listarFretesParaFrota`), sem contato, documento ou PIN | Feito |
| I4 | Não há piso mínimo da ANTT; o preço é a tabela própria (`VEHICLE_FINANCE_CONFIG`) | A visão pede respeitar a ANTT | Calcular o piso (tabelas A a D, `classificacao-antt.md`) e mostrar aviso na publicação; bloquear abaixo do piso só com aprovação (**CM9**) | E5 |
| I5 | Vagas não têm valor (diária, total) nem taxa | O modelo B ainda não existe | `vagas.remuneracao` (diária × dias × pessoas) e taxa por fora em lançamento separado do valor do profissional (**CM3**) | E5 (T7/T8) |
| I6 | A publicação começa por três cartões separados no painel | A visão pede uma escolha clara entre as três modalidades | Tela "Publicar oportunidade" com as três opções levando às rotas existentes (`/cliente?org=`, `/empresa/:id/vagas`, `/empresa/:id/ajudantes`) | **Resolvida na T9 (PR #34)**: `/empresa/:orgId/publicar` |
| I7 | Candidatura termina na confirmação | Falta contrato, execução, conclusão e avaliação (experiência tipo PX) | Contrato sobre a candidatura confirmada: check-in/check-out com local, evidências, conclusão e avaliação, comuns a M2 e ajudantes | E4 (F2.1, F2.2) |

Decisão técnica registrada: a T6 **não** criou proposta nem negociação (mural, fase 2) e não mexe no despacho: o frete continua sendo oferecido aos autônomos online; a frota disputa o mesmo primeiro aceite.
