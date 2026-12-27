# FRETOGO: plano de integração e publicação (CONSOLIDAÇÃO-1)

## Andamento dos merges
Próximo da fila: **#7** (PWA-1), já atualizado com a `main` (cabeça `4c2ae71`), base trocada para `main`, sem conflito e com todos os testes locais verdes (unitários 94, regras 62, funções 26, integração 45, PWA 10). Não muda Functions; troca o service worker e o manifesto dos apps instalados. Espera autorização.

| PR | Merge | Vercel | Functions |
|---|---|---|---|
| #1 | 26/12, `c3477a2` | READY | ❌ "Node.js 20 decommissioned"; nada enviado. Corrigir com o #35 antes do #3 |
| #35 | 27/12, `9aa6171` | READY | ✅ 32 funções atualizadas no Node 22 (`Successful update` ×32), nenhuma criada ou apagada |
| #2 | 27/12, `8116b25` | READY | ✅ "Skipping the deploy of unchanged functions" (nenhuma função mudou). Regras **não** publicadas; Firestore sem login responde 403 em `fretes`, `motoristas_cadastros` e coleção inexistente |
| #3 | 27/12, `c8e850a` | READY | ✅ 32 funções atualizadas (`Successful update` ×32), nenhuma criada ou apagada. Testes de funções no emulador: 24/24 (PIN, exceção, askFTI, watchdog, categoria e peso) |
| #4 | 27/12, `47855b4` | READY | ✅ 32 funções atualizadas, nenhuma criada ou apagada. `/api/pagamento` e `/api/reembolso`: 405 com GET, 401 sem login e 401 com token falso (nenhuma chamada ao Mercado Pago) |
| #5 | 27/12, `fe63d59` | READY | ✅ 8 funções criadas (cadastro único) e 32 atualizadas, nenhuma apagada; total 40. Regras novas só acrescentam coleções, **não publicadas** |
| #6 | 27/12, `1ef8f2a` | READY | ✅ "Skipped (No changes detected)" nas 40 funções, nenhuma apagada. Domínio: `/`, `/entrar`, `/inicio` (leva ao login), `/cliente?order=` (guarda o pedido e abre o painel), `/motorista`, `/admin`, `/motoristas` → `/motorista`; nenhum erro de página |
| #7 | 27/12, `8e691db` | READY | ✅ "Skipped (No changes detected)" nas 40 funções, nenhuma apagada. Domínio: `/manifest.webmanifest` com `id` `fretogo-app-v2` e `start_url` `/inicio`; `/sw.js` registrado (com o Firebase Messaging); `/cliente?order=` guarda o pedido e **não** mostra "Nova versão disponível"; `/`, `/entrar`, `/inicio`, `/motorista`, `/admin`, `/motoristas` sem erro de página. Atualização em aparelho instalado: depende de homologação em aparelho real |

Avisos do deploy de 27/12 (não impedem nada; já existiam antes):
- `firebase-functions` desatualizado: atualizar é mudança com quebra de compatibilidade e fica para uma etapa própria, com testes.
- `functions.config()` descontinuado em março de 2027: o código não usa essa chamada (busca sem resultado no `functions/`), então o aviso não afeta o FRETOGO.
- 4 funções com gatilho em `southamerica-east1` e função em `us-central1` (`workerNotificacoes`, `iniciarDespachoAutomatico`, `notificarEntregaConcluida`, `recalcularAutoBid`): configuração antiga, sem mudança.

## 0. Diagnóstico de 23/12/2026: por que www.fretogo.com.br mostra a versão antiga

Feito antes da E4. Só leitura: nada foi mesclado, publicado ou alterado em painel, DNS, Firebase, Mercado Pago ou Google Maps.

**Conclusão**
- O domínio está ligado ao projeto certo e funcionando. Ele mostra a interface antiga porque **nenhum dos 34 PRs foi mesclado na `main`**.
- A Vercel só publica em produção o que entra na `main`.
- Tudo o que foi feito desde a etapa 0.1 existe só nas branches e nos Previews.

**Evidências**

| Item | Resultado | Como foi verificado |
|---|---|---|
| Branch de produção | `main` (padrão do repositório) | Os 100 deploys `Production` registrados pela Vercel no GitHub (19/09 a 12/10/2026) são todos commits da `main`; nenhum de outra branch |
| Commit em produção | `2fb04e7` ("Delete fretemax-projeto-final/functions/.env", 12/10/2026) | Último deploy `Production` da Vercel (sucesso) e último `deploy.yml` das Functions (sucesso) |
| O que o domínio entrega | O build da `main` | O HTML de `www.fretogo.com.br` é o `index.html` da `main` (AdSense no `<head>`, zoom bloqueado, título "Plataforma Inteligente de Fretes"); o pacote JS tem as 12 rotas da `main` (`/cargas`, `/radar`, `/simular`...) e nenhuma rota nova (`/inicio`, `/entrar`, `/empresa`, `/fretes`, `/servicos`, `/vagas`); o manifesto tem `start_url: /motorista` |
| `fretogo.com.br` × `www` | Mesmo destino: `fretogo.com.br` responde 307 para `https://www.fretogo.com.br/` | Cabeçalhos HTTP (`server: Vercel` nos dois) |
| Projeto Vercel | `fretogo` (equipe `rodrigovtr38-9391s-projects`) | Endereço do deploy de produção (`fretogo-…-rodrigovtr38-9391s-projects.vercel.app`) e bot da Vercel nos PRs. A tela de domínios do painel não é visível desta sessão: confirmar lá (Project → Settings → Domains) |
| Root Directory | `fretemax-projeto-final` | Bot da Vercel nos PRs (`rootDirectory`) |
| Aplicações no repositório | Uma só (`fretemax-projeto-final/`, com `functions/` dentro) | Busca de `package.json`, `vite.config`, `vercel.json` |
| `v0-frete-max-national-expansion` | Sem código neste repositório; não serve o domínio | Nenhum deploy dele no GitHub do repositório; o HTML do domínio é o da `main` |
| Versão nova | `28201b2` (T9, PR #34), Preview "Ready" | Bot da Vercel no PR #34 (o Preview não abre desta sessão: a rede só permite os domínios oficiais) |
| PRs mesclados | 0 de 34 | API do GitHub |
| Diferença `main` → T9 | 38 commits, 222 arquivos | `git diff --shortstat` |
| Functions | As 32 da produção continuam entre as 64 da T9 (nenhuma é apagada pelo `--force`) | Carregando o `index.js` da T9 e comparando com os `exports.` da `main` |

**O caminho e onde ele para**
1. Código.
2. Commit.
3. Branch `claude/...`.
4. Pull Request (CI e Preview da Vercel): ✅ chega até aqui.
5. Merge na `main`: ⛔ **para aqui** (falta a sua autorização, por PR, na ordem da seção 5).
6. Depois do merge, sozinhos: o build e o deploy `Production` da Vercel (o domínio passa a mostrar o commit novo) e o `deploy.yml` (Functions).
7. Publicação manual das regras do Firestore (seção 3).

**Páginas: hoje no domínio × versão nova**
- **No ar (antigas)**:
  - `/` (Home antiga com AdSense sem consentimento);
  - `/cliente`, `/motorista` e `/admin` com login próprio;
  - os 7 endereços antigos `/cargas`, `/radar`, `/simular`, `/contratar`, `/frete`, `/motoristas` e `/parceiros`.
  - Qualquer outro endereço (`/fretes`, `/entrar`...) cai na Home antiga, porque o `vercel.json` manda tudo para o `index.html`.
- **Só nas branches (novas)**:
  - páginas públicas `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, `/ajuda` e `/cookies`;
  - conta única `/entrar` e `/inicio`;
  - empresa: `/empresa`, `/empresa/nova` e `/empresa/:id`, com equipe, dados, configurações, fretes, frota, motoristas, vagas, fretes da frota, ajudantes e publicar;
  - perfis: `/perfil/prestador`, `/perfil/frotas` e `/perfil/motorista-sem-veiculo`;
  - feeds: `/vagas/motorista` e `/vagas/ajudante`;
  - também PWA único, cookies, `robots.txt` e `sitemap.xml`.
- **Preservadas na versão nova**: `/cliente` (retorno `?order=` do Mercado Pago), `/motorista`, `/admin` e os 7 redirecionamentos antigos. Coberto por `tests/unit/navegacao.test.tsx`.

## 0.1 Fatos de 21/12/2026

- **`main`** está em `2fb04e7` (12/10/2026). É o último deploy de produção na Vercel (environment `Production`) e o último deploy das Functions (`deploy.yml`, sucesso).
- **Os PRs #1 a #23 formam uma cadeia linear**: cada branch contém a anterior, e a #1 parte exatamente da `main`. Todos sem conflito (`clean`), com CI e Vercel verdes, exceto o #20 (rascunho).
- **Vercel**: projeto `fretogo`, Root Directory `fretemax-projeto-final` (informado pelo próprio bot da Vercel nos PRs), produção = `main`. Build `vite build`, Node 24, sem mudança de comando nos PRs. Os domínios oficiais não são visíveis desta sessão.
- **Functions**: a `main` exporta 32 funções (21 callable, 7 agendadas, 4 por evento). Cada etapa exporta todas essas 32 (conferido carregando o `index.js` de cada etapa): 0.1 a 0.4 = 32, 1.1 = 40, 1.3 = 41, 1.4 = 44, 1.5 em diante = 46. Nenhuma das 32 muda de tipo de gatilho, região, memória, tempo limite ou segredos. **Nenhum merge da cadeia apaga função**.
- **`deploy.yml`** (só na `main`; nenhum PR o altera):
  - roda em **todo** push na `main`, inclusive merge só de documentação;
  - instala `firebase-tools` sem versão fixa e usa `npm install` (com o lockfile da etapa 0.1, as versões ficam fixas);
  - usa `--force`: apaga em produção qualquer função que não esteja no código (por isso a lista de exports é fixada por teste);
  - não espera o CI e não tem `concurrency`: dois merges seguidos podem gerar dois deploys ao mesmo tempo;
  - publica só Functions (`--only functions`); **as regras do Firestore nunca são publicadas pelo CI**.
- **Variável removida**: o commit `2fb04e7` apagou `functions/.env`, que tinha `GOOGLE_MAPS_API_KEY`. O deploy seguinte rodou sem esse arquivo, então produção já funciona (ou não) sem ele hoje; os merges não pioram isso.

## 2. Tabela dos PRs

Risco de publicação: o que acontece em produção quando o PR entra na `main`.

| PR | Etapa | Finalidade | Base atual | Functions | Regras | `/api` | Testes | Risco |
|---|---|---|---|---|---|---|---|---|
| #1 | 0.1 | Lockfiles, CI, emulador, teste de exports | `main` | Sem mudança de código; deploy passa a usar lockfile | Só teste | — | CI verde | **Baixo** |
| #2 | 0.2 | Regras: F1, F4, F5 | #1 | — | Muda (inativa até publicar) | — | CI verde | **Baixo** (nada muda até publicar as regras) |
| #3 | 0.3 | PIN, exceção sem PIN, askFTI, watchdog, aceite por categoria | #2 | Muda comportamento | — | — | CI verde | **Médio**: exceção sem PIN passa a exigir a Torre; motorista com categoria fora das 7 não aceita; feed só da categoria exata; watchdog pode pedir índice |
| #4 | 0.4 | Torre por claim, auditoria, admin | #3 | Muda autorização | Muda | Muda | CI verde | **Médio**: UID e e-mails antigos seguem aceitos na transição; conferir o claim da Torre antes |
| #5 | 1.1 | Cadastro único (dados e regras) | #4 | +8 funções | Muda | — | CI verde | Baixo (o app só chama na 1.2) |
| #6 | 1.2 | `/entrar`, `/inicio`, rotas protegidas | #5 | — | — | — | CI verde | Médio: sem regras novas, `/inicio` fica "indisponível" e mostra atalhos antigos |
| #7 | PWA-1 | Manifesto e service worker únicos | #6 | — | — | — | CI verde | **Médio**: troca o service worker dos apps instalados; aparelho real não testado |
| #8 | 1.3 | Área da empresa | #7 | +1 | — | — | CI verde | Baixo |
| #9 | 1.4 | Prestador, documentos, Torre | #8 | +3 | Muda | — | CI verde | Médio: Functions precisam de acesso ao bucket padrão |
| #10 | 1.5 | Frete da empresa, aparelhos de push | #9 | +2, muda `criarFreteB2B` e push | Muda | — | CI verde | Médio: mexe na criação do frete (preço e pagamento iguais) |
| #11 | 0.5 | Pagamentos A1 a A5 | #10 | Muda | Muda | Muda | CI verde | **Alto (financeiro)**: aprovado por você; testar no sandbox depois |
| #12–#14 | UX-1, 1B, 1C | Documentação | #11.. | — | — | — | CI verde | Nenhum (mas dispara deploy) |
| #15 | UX-2 | Design system | #14 | — | — | — | CI verde | Baixo |
| #16 | COM-1 | Cookies; AdSense só com consentimento | #15 | — | — | — | CI verde | Baixo |
| #17 | COM-2 | Home nova | #16 | — | — | — | CI verde | Baixo |
| #18 | — | Mensagens do login, robots, sitemap | #17 | — | — | — | CI verde | Baixo |
| #19 | COM-3 | `/fretes`, `/fretes/motoristas` | #18 | — | — | — | CI verde | Baixo |
| #21 | COM-4 | `/servicos`, `/servicos/prestadores` | #19 | — | — | — | CI verde | Baixo |
| #22 | COM-5 | `/empresas`, `/ajuda` | #21 | — | — | — | CI verde | Baixo |
| #23 | COM-6 | Ilustrações e demonstrações | #22 | — | — | — | CI verde | Baixo |
| #24–#26 | Consolidação, modalidades, mapa | Documentação | #23.. | — | — | — | CI verde | Nenhum (mas dispara deploy) |
| #27 | E2/T2 | Capacidades da empresa | #26 | Muda cadastro | — | — | CI verde | Baixo (empresas antigas lidas por `papeis × modulos`) |
| #28–#29 | CAD-1, CAD-2 | Cadastro em passos, três atividades | #27.. | — | — | — | CI verde | Baixo |
| #30 | E3/T3 | Modelo de vagas e candidaturas | #29 | +2 | Muda | — | CI verde | Baixo |
| #31 | E3/T4 | Frota e motoristas vinculados | #30 | +5 | Muda | — | CI verde | Baixo (coleções novas) |
| #32 | E3/T5 | Motorista sem veículo e vagas | #31 | +6 | Muda | — | CI verde | Baixo (coleções novas) |
| #33 | E3/T6 | Fretes para a frota | #32 | +2 (aceite pela frota) | Muda | — | CI verde | Médio: grava o aceite do frete pela frota (mesmos campos do aceite atual) |
| #34 | E3/T9 | Vagas de ajudante e "Publicar oportunidade" | #33 | +5 | — | — | CI verde | Baixo |
| #20 | — | Renomear pasta (rascunho) | #19 | — | — | — | Vercel falha (esperado) | **Não mesclar**: ver seção 4 |

## 3. Regras do Firestore

O `firestore.rules` muda em #2, #4, #5, #9, #10 e #11. A versão a publicar é sempre a da **última etapa já mesclada**, publicada à mão (Console do Firebase ou `firebase deploy --only firestore:rules`), nunca antes do código correspondente estar na `main`:

1. Depois do Grupo 1 (#1–#4): publicar as regras da `main` (correções F1, F4, F5 e Torre por claim).
2. Depois do Grupo 2 (#5–#11): publicar de novo (coleções do cadastro único, decisão da Torre, fretes da empresa, pagamentos).
3. Os Grupos 3, 4 e 6 não mudam regras.
4. Depois do Grupo 7 (#27–#34): publicar de novo (frota, vagas, candidaturas, motorista sem veículo, fretes da frota).

## 4. PR #20 (renomear a pasta)

- Parte da COM-3. Simulando o merge sobre a COM-6, dá **12 conflitos**: os arquivos criados depois (COM-4 a COM-6) ficariam na pasta antiga.
- Não mesclar como está. Depois de todos os outros, refazer a troca de nome sobre a `main` atualizada, num PR novo, e trocar o Root Directory da Vercel para `fretogo-app` no mesmo momento. O #20 atual pode ser fechado nessa hora.

## 5. Sequência de integração

Regra para cada PR: na página do PR seguinte, "Edit" → base `main`; mesclar com **"Create a merge commit"**; **esperar terminar** o deploy das Functions (aba Actions) e o deploy de produção da Vercel antes do próximo merge.

| Grupo | PRs | Antes | Depois |
|---|---|---|---|
| 1. Base e segurança | #1 → #2 → #3 → #4 | Confirmar que a conta da Torre tem o claim `admin` (`scripts/permissoes-admin.mjs consultar`, só leitura); conferir motoristas aprovados com categoria fora das 7 (`scripts/auditar-categorias-motoristas.mjs`, só leitura); conferir no painel o índice do watchdog (seção 7) | Publicar as regras (passo 3.1); testes do Grupo 1 |
| 2. Cadastro, PWA, empresa, pagamentos | #5 → #6 → #7 → #8 → #9 → #10 → #11 | Domínios autorizados no Firebase Auth; `VITE_FIREBASE_VAPID_KEY` na Vercel | Publicar as regras (passo 3.2); testes do Grupo 2 |
| 3. Documentação | #12 → #13 → #14 | — | Deploy das Functions sem mudança |
| 4. Site público | #15 → #16 → #17 → #18 → #19 → #21 → #22 → #23 | — | Critérios da seção 7 |
| 6. Documentação | #24 → #25 → #26 | — | Deploy das Functions sem mudança |
| 7. Contas, frota e vagas (E2 e E3) | #27 → #28 → #29 → #30 → #31 → #32 → #33 → #34 | Grupos 1 a 4 no ar e testados | Publicar as regras (passo 3.3); testes do Grupo 7 |
| 5. Nome da pasta | PR novo (substitui o #20), por último | Trocar o Root Directory na mesma hora | Build da Vercel verde |

## 6. Testes obrigatórios depois de cada grupo

**Sempre**
- CI verde no commit da `main`.
- Deploy das Functions com sucesso; no log, nenhuma linha de exclusão de função.
- Deploy de produção da Vercel "Ready" para o commit da `main`.
- `/cliente`, `/motorista` e `/admin` abrem; `/cliente?order=<id>` continua mostrando o frete.

**Grupo 1**
- Torre entra no `/admin` e vê as abas.
- Motorista aprovado fica on-line e vê fretes da sua categoria; aceitar frete compatível funciona.
- Frete de teste do QA: coleta e entrega com PIN.

**Grupo 2**
- `/entrar` com Google e `/inicio` mostrando as atividades (depende das regras publicadas).
- Criar empresa, ver "Minha equipe", publicar frete "como empresa".
- Pagamento no **sandbox/QA**: aprovado, recusado e nova tentativa; webhook responde 200.
- Notificação push num aparelho real (Android e iPhone instalado).
- Torre: fila de cadastros, aprovar e recusar com motivo.

**Grupo 4: nova Home no domínio oficial**
- `https://www.fretogo.com.br/` mostra o título "Fretes e equipes para a sua operação, em um só lugar." e o aviso de cookies.
- `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas` e `/ajuda` abrem com título próprio.
- `/sitemap.xml` lista as 8 páginas públicas; `/robots.txt` bloqueia as áreas logadas.
- O código da página traz `<link rel="canonical" href="https://www.fretogo.com.br/">`.
- Sem aceitar cookies, nenhuma requisição ao AdSense (DevTools → Rede).
- Em janela anônima e no celular (o service worker antigo pode mostrar a versão anterior uma vez; recarregar).

**Grupo 7**
- Empresa: criar com as atividades, "Publicar oportunidade" com as três opções.
- Frota: cadastrar veículo, Torre aprovar, vincular motorista; "Fretes para minha frota" com um frete de teste do QA.
- Vagas de motorista e de ajudante: publicar, candidatar com conta de teste, selecionar, confirmar; cada feed mostra só a sua modalidade.

**Antes de cada merge que publica a interface (Grupos 2 e 4)**
- Abrir o Preview do PR no celular e no computador: Home, `/entrar` com Google (o endereço do Preview precisa estar nos domínios autorizados do Firebase), `/cliente`, `/motorista`.
- Conferir no painel da Vercel que as variáveis `VITE_*` de **Production** são as mesmas usadas pelo Preview (nomes em `docs/FRETOGO_INTEGRATIONS.md`).

**Como desfazer, se algo quebrar no domínio**
- Vercel: Deployments → deploy anterior de produção → "Promote to Production" (volta a interface sem mexer no código nem no DNS).
- Functions: reverter o merge na `main` com um PR de "revert" (o `deploy.yml` republica a versão anterior). Os dados não são apagados por nenhum dos dois.

## 7. Riscos que continuam

- Cada merge dispara um deploy das Functions; 22 merges = 22 deploys. Proposta (precisa de aprovação): limitar o `deploy.yml` a mudanças em `functions/`, fixar a versão do `firebase-tools` e adicionar `concurrency`.
- `VITE_GEMINI_API_KEY` vai para o navegador (comportamento anterior): a chave fica visível no código do site. Revisar com a decisão D5 (IA).
- O login nos Previews depende de cada endereço `*.vercel.app` estar nos domínios autorizados do Firebase.
- O repositório não tem `firestore.indexes.json`: os índices compostos ficam só no painel. Depois do #3, o `watchdogOfertasExpiradas` consulta `fretes` por `status` + `dispatchStatus` (igualdade) e `ofertaExpiraEm` (intervalo), o que exige um índice composto nessa ordem. Na `main`, essa consulta era inválida e falhava a cada minuto. Se o índice não existir, o log da função mostra o erro com o link que cria o índice: criar por esse link, no painel. O `despertadorAgendamentos` (já na `main`) usa `status` + `dataAgendada` e também depende de índice no painel.
