# FRETOGO: plano de lançamento em produção

Situação em 28/12/2026. Só planejamento: nada foi publicado, mesclado ou alterado em painel. Complementa `docs/integracao.md`, que traz o histórico dos merges já feitos e os testes de cada grupo.

## 1. Onde estamos

| Item | Situação | Evidência |
|---|---|---|
| `main` | `8e691db` (merge do PR #7, PWA-1) | `git rev-parse origin/main` |
| Já na `main` | #1, #35, #2, #3, #4, #5, #6, #7 | `docs/integracao.md`, "Andamento dos merges" |
| Domínio | `www.fretogo.com.br` mostra o build da `main`: Home antiga com o PWA novo; `fretogo.com.br` redireciona (307) para o `www` | diagnóstico de 23/12 e conferência depois do #7 |
| Vercel | projeto `fretogo`, Root Directory `fretemax-projeto-final`, produção = `main`, preview para cada branch | bot da Vercel nos PRs |
| Cloud Functions em produção | 40 (as 32 originais + 8 do cadastro único) | log do `deploy.yml` depois do #5 |
| Cloud Functions na ponta da cadeia | 83 (as 40 de produção continuam todas) | `tests/unit/functions-exports.test.ts` |
| Regras do Firestore publicadas | **bloqueio total** (leitura e gravação negadas ao app) | conferido pelo responsável no console |
| Regras do Firestore no código | versão da ponta da cadeia, **não publicada** | `firestore.rules` |
| PWA | manifesto único (`id` `fretogo-app-v2`, `start_url` `/inicio`) e service worker único já em produção desde o #7 | conferência no domínio depois do #7 |

**O que isso significa**: a interface nova só chega ao domínio com os merges da seção 2. Mesmo depois deles, as telas novas só funcionam quando as regras do Firestore forem publicadas, porque o bloqueio total impede o app de ler qualquer coleção. **A publicação das regras é a chave do lançamento** e depende de autorização específica.

## 2. PRs pendentes e ordem segura

A cadeia é linear: cada PR tem como base a branch do anterior (conferido em 28/12: as pontas dos 39 PRs abertos estão todas contidas na ponta da cadeia, exceto o #20). Nenhum PR da cadeia contém a `main` atual, mas a simulação do merge (`git merge-tree origin/main <ponta>`) dá **zero conflito** e mantém o Node 22 das Functions.

Regra para cada PR:
1. Atualizar a branch com a `main`.
2. Trocar a base para `main`.
3. Conferir o CI.
4. Mesclar com "Create a merge commit".
5. **Esperar** o deploy das Functions e o deploy de produção da Vercel antes do próximo.

Nunca dois merges seguidos sem esperar: o `deploy.yml` não tem `concurrency`.

| Grupo | PRs | Muda Functions | Muda regras | Depois do grupo |
|---|---|---|---|---|
| 2 (resto) | #8 → #9 → #10 → #11 | sim (empresa, Torre, fretes da empresa, pagamentos A1–A5) | sim | **publicar regras (P1)**; testes do Grupo 2 de `integracao.md`; #11 com revisão de pagamentos no sandbox |
| 3 | #12 → #13 → #14 | não | não | só documentação |
| 4 | #15 → #16 → #17 → #18 → #19 → #21 → #22 → #23 | não | não | Home nova no domínio (critérios da seção 6 de `integracao.md`) |
| 6 | #24 → #25 → #26 | não | não | só documentação |
| 7 | #27 → … → #34 | sim (capacidades, frota, vagas, fretes da frota) | sim | **publicar regras (P2)**; testes do Grupo 7 |
| 8 | #36 → #37 → #38 → #39 | sim (contrato, histórico, exclusão de conta) | sim | publicar regras (P3) |
| 9 | #40 → #41 → #42 → #43 → #44 → #45 → #46 | sim (reputação, contrato digital, presença, limpeza do trajeto, lembretes) | sim | publicar regras (P4); duas funções agendadas novas começam a rodar |
| 10 | #47 → #48 → PR deste plano | não | não | sem efeito no app (LEGACY-2 conferida: mesmo pacote) |
| 11 | PR novo da troca de nome da pasta (substitui o #20) | não | não | trocar o Root Directory da Vercel **no mesmo momento** |

Alternativa mais curta, a decidir: como os Grupos 3 a 10 já passaram juntos por CI, homologação pelas telas (31/31) e regressão, é possível mesclar só a ponta de cada grupo, que já contém os anteriores. O GitHub marca os PRs intermediários como mesclados. Isso reduz o número de deploys de cerca de 40 para cerca de 8, sem mudar o código que chega à `main`. O risco é o mesmo, só concentrado em menos passos.

## 3. Checklist por área

### Vercel
- [ ] Root Directory `fretemax-projeto-final` até o Grupo 11; trocar para `fretogo-app` no mesmo minuto do merge da troca de nome.
- [ ] Variáveis de **Production** iguais às de Preview, por nome:
  - `VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`, `VITE_FB_APP_ID`, `VITE_FB_MESSAGING_SENDER_ID`, `VITE_FB_STORAGE_BUCKET`;
  - `VITE_FIREBASE_VAPID_KEY`, `VITE_GOOGLE_MAPS_KEY`;
  - na API (`api/`): `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`, `MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA`, `APP_BASE_URL`, `PUBLIC_APP_URL`, `FIREBASE_ADMIN_CREDENTIAL`, `WHATSAPP_API_URL`, `WHATSAPP_TOKEN`.
- [ ] **`VITE_USE_EMULATORS` nunca definida** em nenhum ambiente da Vercel.
- [ ] `VITE_GEMINI_API_KEY`: decidir na etapa FTI (hoje a chave iria para o navegador). Sem ela, o botão FTI continua chamando o servidor.
- [ ] `MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA=true` só depois de confirmar no painel do Mercado Pago que as notificações chegam assinadas.

### Domínio
- [ ] `fretogo.com.br` e `www.fretogo.com.br` no projeto `fretogo` (Settings → Domains). Nenhuma mudança de DNS é necessária.
- [ ] Os dois domínios nos **domínios autorizados** do Firebase Authentication (já usados hoje) e, para testes, os endereços de preview.

### Firebase de homologação (separado da produção)
- [ ] O responsável cria o projeto (proposta: `fretogo-homolog`), plano Blaze por causa das Functions agendadas.
- [ ] Ligar o ambiente **Preview** da Vercel às variáveis `VITE_FB_*` desse projeto (Production continua em `fretemax-4b257`).
- [ ] Publicar nele as Functions e as regras da ponta da cadeia. Ele é o ensaio de P1 a P4.
- [ ] Credencial de **teste** do Mercado Pago só nesse projeto e no Preview.
- [ ] Domínios de preview nos domínios autorizados do Authentication desse projeto.

### Regras do Firestore e do Storage
- [ ] P1 a P4: publicar à mão (Console ou `firebase deploy --only firestore:rules --project fretemax-4b257`), sempre a versão do **último PR já mesclado**, nunca antes do código correspondente estar no ar.
- [ ] Coleções que entram nas regras ao longo da cadeia: `vagas` (+ `privado`), `candidaturas` (+ `presencas`), `organizacoes/{id}/veiculos` e `/motoristas`, `frota_placas`, `motoristas_sem_veiculo`, `dispositivos`, `reputacao`, `solicitacoes_exclusao`.
- [ ] Antes de cada publicação, guardar o texto das regras em vigor (o console guarda o histórico; copiar também para fora). Esse texto é o retorno.
- [ ] Storage: o app não usa o Storage do navegador para os documentos novos. Todos passam pelas Functions com o Admin SDK (`verificacoes/`, `contratos/`), que não dependem das regras do painel. **Não** publicar `storage.rules` a partir do repositório.
- [ ] Índices compostos: o emulador não os exige, a produção sim. Depois de cada grupo, olhar o log das Functions e o console do navegador. Um erro `FAILED_PRECONDITION` traz o link que cria o índice, e o índice é criado por ele, no painel. Já conferidos: os dois de `fretes` (watchdog).

### Cloud Functions
- [ ] A cada merge, o log do `deploy.yml` **sem nenhuma linha de exclusão**. O `--force` apaga função que suma do código; a lista é fixa por teste (83).
- [ ] Funções agendadas novas: `limparDeslocamentosVencidos` e `lembretesContratos`, a cada 15 min. Sem contrato confirmado, não fazem nada.
- [ ] Segredos das Functions conferidos por nome: `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `WHATSAPP_API_URL`, `WHATSAPP_TOKEN`, `APP_SECRET`.
- [ ] Proposta já registrada, a aprovar: limitar o `deploy.yml` a mudanças em `functions/`, fixar a versão do `firebase-tools` e ligar `concurrency`.

### Mercado Pago
- [ ] O #11 (A1–A5) passa por pagamento de teste no Firebase de homologação: aprovado, recusado com nova tentativa, valor editado (link antigo invalidado), reembolso e webhook com e sem assinatura.
- [ ] Em produção, depois do #11: só conferir que `/api/pagamento` e `/api/reembolso` respondem 401 sem login (sem cobrança real).
- [ ] Tarifas e comissões não mudam em nenhum PR da cadeia. A cobrança de Serviços é da E5 e não está na cadeia.

### Google Maps e notificações
- [ ] Restrição da chave do Maps com os dois domínios e os de preview. Distância por rota depende do painel do Google, que fica para depois.
- [ ] `VITE_FIREBASE_VAPID_KEY` em Production. Push testado num Android e num iPhone com o app instalado (`docs/homologacao-pwa.md`).

### Manifesto, service worker e instalações existentes
- [ ] O `id` `fretogo-app-v2` não muda. As instalações antigas continuam sendo o mesmo app.
- [ ] Cada deploy gera um service worker novo. O aviso "Nova versão disponível" não aparece em `/motorista`, `/cliente` e `/admin`: ali a versão nova entra quando o app é fechado e reaberto, sem interromper viagem.
- [ ] Depois do Grupo 4, abrir o app instalado num aparelho real e confirmar que a Home nova aparece depois de reabrir.

### SEO e páginas públicas (correções antes do Grupo 4 chegar ao domínio, num PR próprio, COM-7)
- [ ] `index.html`: a descrição ainda diz "em breve, contrate ajudantes e equipes"; precisa dizer o que já existe.
- [ ] `index.html`: `theme-color` ainda é o escuro antigo (`#0f172a`); trocar para o marinho da marca (`#08294F`).
- [ ] Imagem de compartilhamento própria (1200×630, a partir da logo) e as tags Open Graph e Twitter, que hoje não existem.
- [ ] `/servicos` e `/servicos/prestadores`: publicar vaga, receber candidatos, escolher e confirmar e o registro de chegada e saída aparecem como "Em breve" (`src/publico/conteudoServicos.ts`), mas existem na cadeia. Marcar como disponíveis; nota fiscal e pagamento continuam "Em breve".
- [ ] `robots.txt`: falta bloquear as áreas logadas `/vagas` e `/conta`.
- [ ] `sitemap.xml`: 8 páginas públicas (conferido por `tests/unit/seo.test.ts`); enviar no Google Search Console do domínio (acesso do responsável).
- [ ] Rotas que não mudam: `/cliente` (com `?order=`), `/motorista`, `/admin` e os 7 redirecionamentos antigos (`tests/unit/navegacao.test.tsx`).

### Testes dos cinco perfis (antes da publicação final)
- [ ] No Firebase de homologação, com o build do preview: o roteiro `scripts/demo-homologacao.mjs` (31 etapas) adaptado para contas de teste reais.
- [ ] À mão, num Android e num iPhone:
  - empresa: criar, publicar as três modalidades, selecionar, assinar contrato, PIN do dia, concluir;
  - transportador: cadastro, Torre aprova, aceitar frete compatível, coleta e entrega com PIN;
  - motorista sem veículo: CNH, Torre aprova, candidatar, assinar, entrada com foto, GPS e PIN, saída;
  - ajudante: perfil, feed com conflito de agenda, contrato, presença;
  - Torre: filas de cadastro e de exclusão de conta.
- [ ] Mercado Pago de teste no `/cliente` e retorno `?order=`.

## 4. Procedimento de publicação (quando autorizado)

1. Firebase de homologação pronto, com P1 a P4 ensaiados e os testes da seção 3 aprovados.
2. Grupo 2 → publicar P1 → testes.
3. Grupos 3 e 4 → COM-7 (SEO e textos) → Home nova no domínio → testes.
4. Grupos 6 e 7 → publicar P2 → testes.
5. Grupos 8 e 9 → publicar P3 e P4 → testes dos cinco perfis em produção, com contas de teste.
6. Grupo 10 → Grupo 11 (nome da pasta e Root Directory).
7. Anúncio do lançamento só depois do passo 5 aprovado.

## 5. Retorno à versão anterior

| O que quebrou | Como voltar | Efeito nos dados |
|---|---|---|
| Interface | Vercel → Deployments → deploy anterior → "Promote to Production" | nenhum |
| Functions | PR de "revert" do merge na `main` (o `deploy.yml` republica a versão anterior). Função criada pelo PR revertido é apagada pelo `--force`: aceitar só se ela não tiver dado em uso | nenhum: as coleções ficam |
| Regras | publicar de novo o texto guardado antes (histórico do console) | nenhum |
| App instalado | o próximo deploy gera outro service worker; o `id` do manifesto não muda | nenhum |

Nenhum PR migra ou apaga dados antigos. Fretes, motoristas e pagamentos existentes continuam como estão. Por isso o retorno nunca precisa de restauração de banco.

## 6. Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| Publicar regras antes do código ou o código sem publicar as regras | telas novas sem dados ou com erro de permissão | ordem fixa da seção 4; ensaio no Firebase de homologação |
| Índice composto que só a produção exige | lista vazia ou erro numa tela | olhar os logs depois de cada grupo e criar pelo link |
| Muitos deploys seguidos das Functions | deploy sobreposto | esperar cada um; aprovar o `concurrency` |
| Textos públicos desatualizados | promessa errada ("Em breve" do que já existe, ou o contrário) | COM-7 antes do Grupo 4 |
| Validade jurídica do contrato digital e da presença | contestação | jurídico antes de anunciar Serviços (`docs/contrato-digital.md`) |
| Parâmetros provisórios de presença (raio, precisão, PIN) | recusas indevidas em campo | medir no Firebase de homologação (`docs/presenca.md`) |

## 7. Critérios de aprovação do lançamento

- Os PRs pendentes (#8 a #48, menos o #20, mais o deste plano) mesclados na ordem, cada um com CI verde, deploy das Functions sem exclusão e Vercel "Ready".
- Regras P1 a P4 publicadas, com o texto anterior guardado.
- Cinco perfis aprovados à mão em Android e iPhone, com contas de teste, no domínio oficial.
- Mercado Pago de teste aprovado no Firebase de homologação; em produção, nenhuma cobrança feita pelos testes.
- SEO da COM-7 no ar (título, descrição, imagem de compartilhamento, `robots.txt`, `sitemap.xml`).
- Nenhum erro de permissão ou de índice nos logs nas primeiras 24 h.

## 8. Decisões do responsável

1. Autorizar cada merge (um por vez ou pela ponta do grupo, seção 2).
2. Criar o Firebase de homologação e a credencial de teste do Mercado Pago.
3. Autorizar cada publicação de regras (P1 a P4).
4. Aprovar a COM-7 (textos e SEO) e a mudança no `deploy.yml`.
5. Jurídico: contrato digital e presença.
