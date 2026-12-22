# FRETOGO: plano de implementação das modalidades

Cada etapa é um PR empilhado, com testes e critério de aceite. Tarefas T1 a T10 (as fases oficiais E0 a E7 estão em `FRETOGO_MASTER_PLAN.md`). Tarefas marcadas com ⚠ mudam dinheiro ou dados e **só começam com aprovação específica**.

| # | Etapa | Arquivos principais | Riscos | Testes | Pronto quando |
|---|---|---|---|---|---|
| T1 | Documentação e diagnóstico (este PR) | `docs/*.md` | Nenhum (sem código) | — | Decisões CM1 a CM7 e J/C listadas |
| T2 | Capacidades da empresa | `functions/lib/cadastro-regras.js`, `functions/modulos/cadastro.js`, `src/lib/empresa.ts`, `src/lib/permissoesOrganizacao.ts`, telas de `src/pages/empresa/`, `firestore.rules` | Empresas antigas sem o campo | Unitários (cópia servidor × app), regras, integração | Empresa antiga continua igual; nova escolhe capacidades; painel mostra só o ativado |
| T3 | Estrutura de dados: `veiculos`, vínculo de motoristas, `vagas`/`candidaturas` (só modelo e regras) | `functions/lib/`, `functions/modulos/`, `firestore.rules`, `docs/modelo-dados-1.1.md` | Regras abertas demais | Regras (acesso permitido e negado, isolamento entre empresas) | Nada lê dado de outra empresa; só servidor grava |
| T4 | Cadastro de veículos e CNH | `functions/lib/habilitacao.js` (novo), telas de frota e do motorista | Motorista antigo sem veículo | Unitários da regra de CNH; integração; motorista antigo continua aceitando | Veículo aprovado pela Torre; CNH exigida calculada |
| T5 | Vaga de motorista sem veículo (publicar, feed, candidatura, seleção) | motor de contratação, telas novas | Confundir com frete | Feed só mostra compatíveis; seleção concorrente | Ciclo até a seleção no emulador, sem pagamento real |
| T6 | Frota buscando fretes (M3) | feed do motorista/empresa, `propostas_frete` | Aceite concorrente entre frota e autônomo | Concorrência; isolamento | Transportadora escolhe veículo e motorista na resposta |
| T7 | ⚠ Ajustes do frete: feed sem dados pessoais (F2.1), filtros, piso ANTT | `functions/index.js`, `firestore.rules`, feed do motorista | Bloquear fretes legítimos | Regras e Functions; controle negativo | Motorista não vê telefone do cliente; piso conferido |
| T8 | ⚠ Taxas, oferta única e créditos | 4 cálculos de `functions/index.js` reunidos em `functions/lib/taxas.js`, `api/pagamento.js`, telas | Mudar valor de frete existente | Fretes antigos mantêm `taxaFreto` gravada; testes de valor | Só fretes novos usam a regra aprovada |
| T9 | Serviços operacionais (ajudantes) no motor de contratação | reaproveita T5 | — | Igual à T5 | Ciclo completo em homologação |
| T10 | Testes integrados, segurança, aparelhos reais | `docs/homologacao-pwa.md` | — | Ponta a ponta dos dois motores | Roteiro preenchido |

Ordem recomendada: T2 → T3 → T4 → T5 → T6, que não mexem em dinheiro; T7 e T8 só depois das decisões. Antes de tudo isso, o Grupo 1 de merges (`docs/integracao.md`) continua sendo o passo do responsável.
