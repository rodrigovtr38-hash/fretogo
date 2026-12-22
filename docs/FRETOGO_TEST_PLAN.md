# FRETOGO: plano de testes e homologação

## 1. Ambientes

| Ambiente | Para quê | Custo | Situação |
|---|---|---|---|
| Emuladores (projeto `demo-fretogo`) | Testes automáticos de regras, Functions e integração; contas simuladas | Zero | EXISTE (`npm run test:rules`, `test:functions`, `test:integracao`) |
| Preview da Vercel | Ver telas a cada PR | Zero | EXISTE (usa o Firebase de produção para login: só navegar, nunca publicar ou pagar) |
| Projeto Firebase de homologação (PROPOSTA: `fretogo-homolog`) | Testes ponta a ponta em celular real, com Functions e Mercado Pago de teste | Plano Blaze (Functions); uso de teste costuma ficar dentro da cota gratuita: confirmar no painel | **Depende do responsável** criar o projeto e a credencial de teste do Mercado Pago |

Regras: contas de teste com e-mails controlados e dados fictícios; credenciais de teste do Mercado Pago nunca reais; nenhum teste em produção.

## 2. Contas simuladas (seed do emulador, PROPOSTA T10: `scripts/semear-homologacao.mjs`, só aceita `demo-*`)

| Conta | Atividades |
|---|---|
| empresa.a@teste | Dono da Empresa A (contrata frete, motorista e ajudantes) |
| operador.a@teste, financeiro.a@teste | Membros da Empresa A |
| transportadora.b@teste | Dono da Empresa B (presta frete com frota: 2 veículos, 1 motorista vinculado) |
| transportador@teste | Autônomo com 1 veículo (truck) |
| motorista@teste | Sem veículo, CNH E com EAR |
| ajudante@teste | Ajudante com preferências |
| multi@teste | Ajudante **e** motorista **e** operador da Empresa A |
| torre@teste | Claim `admin` |

## 3. Cenários (o que cada um prova)

| # | Cenário | Tipo | Etapa |
|---|---|---|---|
| 1–2 | Cadastro e login da empresa | integração + aparelho | EXISTE / T2 |
| 3 | Publicar frete com a empresa | integração (EXISTE no 1.5) | — |
| 4–5 | Cadastro de transportador e veículo | regras + integração | T4 |
| 6–7 | Proposta e seleção de transportador | Functions (concorrência) | T6 |
| 8 | Cadastro de motorista sem veículo | integração | T4 |
| 9–10 | Publicar vaga de motorista e candidatura | integração; feed só com CNH compatível | T5 |
| 11–13 | Ajudante: cadastro, vaga, candidatura | integração | T9 |
| 14–16 | Seleção, acompanhamento (check-in/out), finalização | Functions | T5 |
| 17 | Avaliação dos dois lados | regras | T5 |
| 18 | Pagamento de teste | Mercado Pago de teste no projeto de homologação | T8 |
| 19 | Cancelamento antes e depois da seleção | Functions | T5/T8 |
| 20 | Recuperação de conta (Google) | aparelho | — |
| 21 | Notificações (push) | aparelho | EXISTE / T5 |
| 22 | Permissões por papel | regras | T2 |
| 23 | Acesso não autorizado: empresa A × B, candidato × candidato, endereço antes da seleção | regras (negado) | T2–T6 |

Cada cenário vira teste automático quando possível; os de aparelho entram em `homologacao-pwa.md` com o resultado real (nunca marcado como aprovado sem o aparelho).

## 4. Critério por etapa
CI verde (type-check sem erro novo, build, unitários, regras, Functions, integração, PWA); testes novos que falham no código antigo (controle negativo); Preview revisado; documentação atualizada.
