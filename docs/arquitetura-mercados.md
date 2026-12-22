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
