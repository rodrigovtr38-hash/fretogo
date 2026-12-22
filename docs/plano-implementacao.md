# FRETOGO: plano de implementação das modalidades

Cada etapa é um PR empilhado, com testes e critério de aceite. Etapas marcadas com ⚠ mudam dinheiro ou dados e **só começam com aprovação específica**.

| # | Etapa | Arquivos principais | Riscos | Testes | Pronto quando |
|---|---|---|---|---|---|
| E1 | Documentação e diagnóstico (este PR) | `docs/*.md` | Nenhum (sem código) | — | Decisões CM1 a CM7 e J/C listadas |
| E2 | Capacidades da empresa | `functions/lib/cadastro-regras.js`, `functions/modulos/cadastro.js`, `src/lib/empresa.ts`, `src/lib/permissoesOrganizacao.ts`, telas de `src/pages/empresa/`, `firestore.rules` | Empresas antigas sem o campo | Unitários (cópia servidor × app), regras, integração | Empresa antiga continua igual; nova escolhe capacidades; painel mostra só o ativado |
| E3 | Estrutura de dados: `veiculos`, vínculo de motoristas, `vagas`/`candidaturas` (só modelo e regras) | `functions/lib/`, `functions/modulos/`, `firestore.rules`, `docs/modelo-dados-1.1.md` | Regras abertas demais | Regras (acesso permitido e negado, isolamento entre empresas) | Nada lê dado de outra empresa; só servidor grava |
| E4 | Cadastro de veículos e CNH | `functions/lib/habilitacao.js` (novo), telas de frota e do motorista | Motorista antigo sem veículo | Unitários da regra de CNH; integração; motorista antigo continua aceitando | Veículo aprovado pela Torre; CNH exigida calculada |
| E5 | Vaga de motorista sem veículo (publicar, feed, candidatura, seleção) | motor de contratação, telas novas | Confundir com frete | Feed só mostra compatíveis; seleção concorrente | Ciclo até a seleção no emulador, sem pagamento real |
| E6 | Frota buscando fretes (M3) | feed do motorista/empresa, `propostas_frete` | Aceite concorrente entre frota e autônomo | Concorrência; isolamento | Transportadora escolhe veículo e motorista na resposta |
| E7 | ⚠ Ajustes do frete: feed sem dados pessoais (F2.1), filtros, piso ANTT | `functions/index.js`, `firestore.rules`, feed do motorista | Bloquear fretes legítimos | Regras e Functions; controle negativo | Motorista não vê telefone do cliente; piso conferido |
| E8 | ⚠ Taxas, oferta única e créditos | 4 cálculos de `functions/index.js` reunidos em `functions/lib/taxas.js`, `api/pagamento.js`, telas | Mudar valor de frete existente | Fretes antigos mantêm `taxaFreto` gravada; testes de valor | Só fretes novos usam a regra aprovada |
| E9 | Serviços operacionais (ajudantes) no motor de contratação | reaproveita E5 | — | Igual à E5 | Ciclo completo em homologação |
| E10 | Testes integrados, segurança, aparelhos reais | `docs/homologacao-pwa.md` | — | Ponta a ponta dos dois motores | Roteiro preenchido |

Ordem recomendada: E2 → E3 → E4 → E5 → E6, que não mexem em dinheiro; E7 e E8 só depois das decisões. Antes de tudo isso, o Grupo 1 de merges (`docs/integracao.md`) continua sendo o passo do responsável.
