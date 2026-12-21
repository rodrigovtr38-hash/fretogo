# FRETOGO: plano de integração e publicação (CONSOLIDAÇÃO-1)

Levantamento de 21/12/2026. Nada foi mesclado, publicado ou alterado em painel.

## 1. Fatos verificados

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
| #20 | — | Renomear pasta (rascunho) | #19 | — | — | — | Vercel falha (esperado) | **Não mesclar**: ver seção 4 |

## 3. Regras do Firestore

O `firestore.rules` muda em #2, #4, #5, #9, #10 e #11. A versão a publicar é sempre a da **última etapa já mesclada**, publicada à mão (Console do Firebase ou `firebase deploy --only firestore:rules`), nunca antes do código correspondente estar na `main`:

1. Depois do Grupo 1 (#1–#4): publicar as regras da `main` (correções F1, F4, F5 e Torre por claim).
2. Depois do Grupo 2 (#5–#11): publicar de novo (coleções do cadastro único, decisão da Torre, fretes da empresa, pagamentos).
3. Os Grupos 3 e 4 não mudam regras.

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
| 5. Nome da pasta | PR novo (substitui o #20) | Trocar o Root Directory na mesma hora | Build da Vercel verde |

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

## 7. Riscos que continuam

- Cada merge dispara um deploy das Functions; 22 merges = 22 deploys. Proposta (precisa de aprovação): limitar o `deploy.yml` a mudanças em `functions/`, fixar a versão do `firebase-tools` e adicionar `concurrency`.
- `VITE_GEMINI_API_KEY` vai para o navegador (comportamento anterior): a chave fica visível no código do site. Revisar com a decisão D5 (IA).
- O login nos Previews depende de cada endereço `*.vercel.app` estar nos domínios autorizados do Firebase.
- O repositório não tem `firestore.indexes.json`: os índices compostos ficam só no painel. Depois do #3, o `watchdogOfertasExpiradas` consulta `fretes` por `status` + `dispatchStatus` (igualdade) e `ofertaExpiraEm` (intervalo), o que exige um índice composto nessa ordem. Na `main`, essa consulta era inválida e falhava a cada minuto. Se o índice não existir, o log da função mostra o erro com o link que cria o índice: criar por esse link, no painel. O `despertadorAgendamentos` (já na `main`) usa `status` + `dataAgendada` e também depende de índice no painel.
