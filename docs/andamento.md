# FRETOGO: andamento geral

Registro único do estado do projeto. Atualizado a cada etapa. Última atualização: modalidades de transporte (tarefa T1), só documentação (22/12/2026).

O objetivo final são **os dois marketplaces funcionando** (Fretes e Serviços). Páginas públicas são a entrada, não o produto pronto.

## 1. Situação da produção (verificado em 21/12/2026)

- **Produção** = `main`, commit `2fb04e7` (12/10/2026). O último deploy de produção da Vercel e o último deploy das Cloud Functions são desse commit, ambos com sucesso. As Functions em produção são as 32 da `main`.
- www.fretogo.com.br responde 200 com o título antigo ("Plataforma Inteligente de Fretes"); `fretogo.com.br` redireciona para o `www`; `/sitemap.xml` devolve a página do app (a `main` não tem sitemap).
- **Nenhum PR foi mesclado.** Os 23 PRs estão abertos; #1 a #19 e #21 a #23 formam uma cadeia linear a partir da `main`, todos com CI e Vercel verdes e sem conflito. O #20 é rascunho.
- **Preview ≠ produção**: cada PR gera um Preview da Vercel, protegido por login da Vercel. Nada de Preview aparece no domínio oficial.
- Merge e deploy só com autorização do responsável pelo produto.

### Acessos desta sessão

| Conta | Acesso | Observação |
|---|---|---|
| GitHub (`rodrigovtr38-hash/fretogo`) | Leitura e escrita nas branches `claude/*` e nos PRs | Merge não é feito por regra do projeto |
| Vercel | Só o status dos deploys, pelo GitHub | Painel e API não acessíveis; não é necessário para o plano |
| Firebase e Google Cloud | Nenhum (sem credencial) | Scripts de auditoria rodam na máquina do responsável |
| Mercado Pago | Nenhum | Conferências pelo painel, pelo responsável |
| Site oficial | Leitura pública | — |

## 2. PRs, na ordem de merge

| # | Etapa | Conteúdo | Situação |
|---|---|---|---|
| 1 | 0.1 | Lockfiles, testes, CI | Pronto para revisão |
| 2 | 0.2 | Regras do Firestore (F1, F4, F5) | Pronto para revisão |
| 3 | 0.3 | Correções nas Cloud Functions | Pronto para revisão |
| 4 | 0.4 | Torre por custom claim, auditoria financeira | Pronto para revisão |
| 5 | 1.1 | Cadastro único (dados e regras) | Pronto para revisão |
| 6 | 1.2 | `/entrar`, `/inicio`, rotas protegidas | Pronto para revisão |
| 7 | PWA-1 | Manifesto, service worker, push | Pronto para revisão |
| 8 | 1.3 | Área da empresa | Pronto para revisão |
| 9 | 1.4 | Perfil do prestador, documentos, Torre | Pronto para revisão |
| 10 | 1.5 | Frete ligado à empresa, aparelhos de push | Pronto para revisão |
| 11 | 0.5 | Correções de pagamento A1 a A5 | Pronto para revisão |
| 12 | UX-1 | Arquitetura de experiência (docs) | Pronto para revisão |
| 13 | UX-1B | Descoberta comercial (docs) | Pronto para revisão |
| 14 | UX-1C | Fretebras × PX (docs) | Pronto para revisão |
| 15 | UX-2 | Design system | Pronto para revisão |
| 16 | COM-1 | Aviso de cookies | Pronto para revisão |
| 17 | COM-2 | Home nova | Pronto para revisão |
| 18 | — | Mensagens de erro do login, robots, sitemap | Pronto para revisão |
| 19 | COM-3 | `/fretes` e `/fretes/motoristas` | Pronto para revisão |
| 21 | COM-4 | `/servicos` e `/servicos/prestadores` | Pronto para revisão |
| 22 | COM-5 | `/empresas` e `/ajuda` | Pronto para revisão |
| 23 | COM-6 | Ilustrações próprias, demonstrações e animações leves | Pronto para revisão |
| 20 | — | Pasta `fretemax-projeto-final` → `fretogo-app` (rascunho) | **Não mesclar como está** (12 conflitos com COM-4 a COM-6); refazer no fim, junto com a troca do Root Directory |

Plano detalhado de integração, grupos e testes: `docs/integracao.md`.

Regras de merge: "Create a merge commit"; antes de cada merge, trocar a base do PR seguinte para `main`. Cada merge na `main` publica as Cloud Functions (`deploy.yml`, com `--force`; nenhuma função é removida, passam de 32 para 46).

## 3. O que depende de ação nos painéis

| Painel | Ação | Quando |
|---|---|---|
| Firebase Authentication | Domínios autorizados: `www.fretogo.com.br`, `fretogo.com.br` e, para testar, o endereço do Preview | Agora (o login no Preview depende disso) |
| Firebase | Confirmar que a conta da Torre tem a permissão `admin` (`scripts/permissoes-admin.mjs consultar`, só leitura) | Antes do PR #3 |
| Firebase | Contar motoristas aprovados com categoria fora das 7 (`scripts/auditar-categorias-motoristas.mjs`, só leitura) e corrigir os que aparecerem | Antes do PR #3 |
| Firebase Firestore | Índice composto do watchdog (`docs/integracao.md`, seção 7): criar pelo link do log se faltar | Logo depois do PR #3 |
| Firebase Firestore | Publicar `firestore.rules` | Depois dos merges |
| Vercel | `VITE_FIREBASE_VAPID_KEY` (push); `MERCADO_PAGO_WEBHOOK_SECRET` (opcional) | Antes de publicar |
| Vercel | Root Directory: `fretogo-app` | No mesmo momento do merge do #20 |
| Google Cloud | Chave do Maps aceitando os dois domínios | Antes de publicar |
| Search Console | Enviar `sitemap.xml` | Depois de publicar |

## 4. Roteiro

| Ordem | Etapa | Situação |
|---|---|---|
| 1 | COM-4: Serviços e Prestadores | **Entregue (PR #21)** |
| 2 | COM-5: `/empresas` e `/ajuda` | **Entregue (PR #22)** |
| 2b | COM-6: evolução visual das páginas públicas (ilustrações próprias, demonstrações, animações leves) | **Entregue (PR #23)** |
| 3 | CAD-1 a CAD-3: cadastros em passos | **Próxima** |
| 4 | Marketplace de Fretes (feed sem dados pessoais, filtros, interesse, propostas) | Pendente |
| 5 | Marketplace de Serviços (vagas, candidaturas, seleção, contrato, presença, nota, pagamento) | Pendente; depende de decisões financeiras e jurídicas |
| 6 | Validação ponta a ponta, aparelhos reais e publicação | Pendente |

## 4b. Modalidades de transporte (tarefa T1, só documentação)

Três modalidades de transporte e o mercado de Serviços, em dois motores (Frete; Contratação por período): `docs/modalidades-transporte.md`, `cadastro-veiculos-e-cnh.md`, `classificacao-antt.md`, `modelo-comercial-fretogo.md`, `modelo-financeiro.md`, `arquitetura-mercados.md`, `plano-implementacao.md`. Nada foi aplicado no código; decisões CM1 a CM7 pendentes.

## 5. Decisões em aberto

- Comerciais: cobrança do mural (D-M1), feed público de fretes (D-M2), garantia de pagamento em Serviços (D-M4), valores de Serviços.
- Jurídicas e contábeis: documentos por perfil, termos e privacidade, contrato de Serviços, notas fiscais.
- Conteúdo: razão social, CNPJ e endereço no rodapé; fotografias próprias com autorização de imagem (até lá, as páginas usam ilustrações próprias em SVG).

## 6. Matriz de funcionalidades

Legenda:
- **Testado**: implementado e coberto por testes automáticos (emulador, jsdom ou Chromium), mas **nada foi validado em produção** enquanto os PRs não forem mesclados.
- **Em produção**: já está na `main` e no site (código anterior às etapas).
- **Parcial**: existe uma parte; o ciclo não fecha.
- **Ausente**: não existe no código.
- **Bloqueado**: depende de painel, de decisão ou de aparelho real.

| Área | Situação | Evidência / o que falta |
|---|---|---|
| Login com Google | Em produção; mensagens por código **testadas** (PR #18) | Preview depende dos domínios autorizados no Firebase (**bloqueado**: painel) |
| Login por e-mail/senha, SMS | Ausente | Decisão D-C1: só Google no lançamento |
| Conta única (`/entrar`, `/inicio`) | Testado (PR #6) | Depende das regras e funções da 1.1 publicadas |
| Cadastro da empresa e equipe | Testado (PRs #5, #8) | Sem convite por e-mail; CNPJ conferido pela Torre, sem consulta automática |
| Perfil do prestador | Testado (PR #9) | Sem cadastro em passos (CAD-1 a CAD-3) |
| Cadastro do motorista | Em produção (`motoristas_cadastros`) | Motorista recusado não reenvia pelo app |
| Documentos privados e fila da Torre | Testado (PR #9) | Exigências legais por perfil **bloqueadas** (jurídico) |
| Publicar frete (modo rápido) | Em produção; empresa ligada ao frete **testada** (PR #10) | — |
| Feed de fretes do motorista | Em produção, por categoria (PR #3 restringe à categoria exata) | Motorista aprovado ainda vê dados pessoais do cliente: **F2.1 é a próxima correção funcional** |
| Filtros do feed (origem, destino, raio) | Ausente | Fase 2 |
| Mural, interesse e propostas | Ausente | Fase 2; cobrança do mural depende de D-M1 |
| Viagem: aceite, PIN, GPS, chat, comprovante | Em produção; correções de PIN e aceite **testadas** (PR #3) | Teste em aparelho real pendente |
| Mapas (Google Maps) | Em produção | Restrição da chave por domínio: **bloqueado** (painel do Google Cloud) |
| Pagamento do frete (Mercado Pago) | Em produção; correções A1 a A5 **testadas** (PR #11) | Assinatura do webhook depende de `MERCADO_PAGO_WEBHOOK_SECRET` (**bloqueado**: Vercel) |
| Repasse ao motorista | Em produção (liquidação manual pela Torre) | Não confere reembolso; regra financeira, sem mudança aprovada |
| Mercado de Serviços: vagas, candidaturas, seleção | Ausente | Fase 3 |
| Contratos e aceite eletrônico | Ausente | Fase 3; validade jurídica **bloqueada** (J7) |
| Check-in, check-out, evidências | Ausente para Serviços (o GPS e o comprovante de Fretes podem ser reaproveitados) | Fase 3 |
| Nota fiscal | Ausente | **Bloqueado**: quem emite (C1) |
| Pagamento e repasse de Serviços | Ausente | **Bloqueado**: garantia (D-M4) e taxa (15% proposta, 10% promocional) sem implementação aprovada |
| Notificações push | Testado no Chromium (PWA-1, PR #10) | `VITE_FIREBASE_VAPID_KEY` na Vercel e aparelho real: **bloqueado** |
| PWA instalável | Testado no Chromium (PR #7) | Android e iPhone reais: **bloqueado** (aparelho) |
| Torre de Controle | Em produção; permissão por custom claim **testada** (PR #4) | Conta da Torre precisa do claim antes do merge do #3 |
| Suporte | Parcial: central de ajuda com busca (PR #22) e WhatsApp | Suporte guiado e telefone configurável pela Torre (UX-6) |
| Avaliações e reputação | Ausente | Fase 2 (Fretes) e Fase 3 (Serviços) |
| Páginas públicas, cookies, SEO | Testado (PRs #15 a #23) | Termos e privacidade **bloqueados** (jurídico) |

## 7. Plano de execução (único)

Cada tarefa só começa quando a anterior estiver entregue e validada. "Responsável" = ação nos painéis ou merge; "Claude" = código, testes e PR.

| # | Tarefa | Quem | Arquivos / onde | Depende de | Pronto quando |
|---|---|---|---|---|---|
| P1 | Auditorias de leitura do Grupo 1 | Responsável | `scripts/auditar-categorias-motoristas.mjs`, `scripts/permissoes-admin.mjs consultar` | — | 0 motoristas bloqueados (ou corrigidos) e Torre com `admin` |
| P2 | Merge do Grupo 1 (#1 → #4) e publicação das regras | Responsável | GitHub, Firebase | P1 | Testes do Grupo 1 (`docs/integracao.md`, seção 6) |
| P3 | Domínios autorizados no Firebase Auth e `VITE_FIREBASE_VAPID_KEY` na Vercel | Responsável | Painéis | — | Login Google funciona no domínio oficial |
| P4 | Merge do Grupo 2 (#5 → #11) e publicação das regras | Responsável | GitHub, Firebase | P2, P3 | Testes do Grupo 2, com pagamento no sandbox |
| P5 | Merge dos Grupos 3 e 4 (#12 → #23) | Responsável | GitHub | P4 | Nova Home no domínio (critérios da seção 6 de `integracao.md`) |
| C1 | CAD-1: cadastro da empresa em passos | Claude | `src/pages/empresa/`, `src/ui/`, `functions/modulos/cadastro.js` (só leitura) | pode começar já, em PR empilhado | Empresa criada em passos, progresso salvo, testes jsdom e de integração |
| C2 | CAD-2 e CAD-3: motorista e prestador em passos | Claude | `DriverCadastro.tsx` (preservado), `src/pages/perfil/` | C1 | Motorista antigo entra sem refazer cadastro; prestador completa perfil |
| F1 | F2.1: feed do motorista sem dados pessoais do cliente | Claude | `functions/index.js` (projeção pública), `firestore.rules`, telas do motorista | P2 | Teste de regras prova que o motorista não lê telefone/documento do cliente antes do aceite |
| F2 | F2.2: filtros por origem, destino, categoria e raio | Claude | feed do motorista, `src/ui/` | F1 | Filtros cobertos por testes; feed vazio e erro tratados |
| F3 | F2.3/F2.4: "Tenho interesse", propostas e contrapropostas (modo mural) | Claude | coleção nova de propostas, Functions, regras | F2 e decisão D-M1 | Ciclo proposta → aceite → pagamento atual, sem mudar tarifas |
| S1 | Fase 3: vagas, feed do prestador, candidatura, seleção | Claude | coleções próprias de Serviços | F1; decisões D-M4 e jurídicas | Ciclo até a seleção testado no emulador |
| S2 | Contrato, check-in/out, evidências, nota, pagamento de Serviços | Claude | idem | S1; J7, C1, D-M4 | Ciclo completo em homologação |
| V1 | Validação ponta a ponta e aparelhos reais | Responsável e Claude | `docs/homologacao-pwa.md` | P5, F3, S2 | Roteiro de aparelhos preenchido |

**Primeiro módulo a concluir: Fretes** (F1 → F3). É o mercado que já tem pagamento, despacho, GPS e PIN em produção; falta tirar dados pessoais do feed e abrir o modo mural. Serviços vem depois porque depende de decisões financeiras e jurídicas ainda abertas.

**Validação de cada módulo antes de avançar:** CI verde (type-check, build, unitários, regras, Functions, integração, PWA); testes novos que falham no código anterior (controle negativo); Preview revisado pelo responsável; depois do merge, roteiro manual no domínio oficial e em um aparelho real.
