# FRETOGO: plano de lançamento em produção

Situação em 29/12/2026 (revisto na COM-7). Só planejamento: nada foi publicado, mesclado ou alterado em painel. Complementa `docs/integracao.md`, que traz o histórico dos merges já feitos e os testes de cada grupo.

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
- [ ] `VITE_GEMINI_API_KEY`: **não criar**. Desde a LEGACY-2 nenhum arquivo do navegador lê essa variável (`grep -rn GEMINI src` vazio); o assistente usa só a função `askFTI`, com o segredo `GEMINI_API_KEY` no servidor. Se ela existir na Vercel, pode ser apagada depois do merge do #48.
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

### SEO e páginas públicas (COM-7, PR próprio, antes do Grupo 4 chegar ao domínio)
- [x] `index.html`: título e descrição apresentam os três mercados, sem "em breve, contrate ajudantes" (COM-7).
- [x] `theme-color` e cor da barra do app instalado no marinho da marca (`#08294F`); o `id` do manifesto não muda (COM-7).
- [x] Imagem de compartilhamento própria `public/og-fretogo.png` (1200×630, a partir da logo, sem foto de terceiros) e tags Open Graph e Twitter (COM-7). Robôs de redes sociais leem só o `index.html`; as páginas trocam título, descrição e endereço para quem executa JavaScript.
- [x] `/servicos` e `/servicos/prestadores`: os três mercados e o selo de cada etapa vindo da matriz da seção 3A (nada aparece "Disponível" sem estar homologado em produção) (COM-7).
- [x] `robots.txt`: bloqueia também `/vagas` e `/conta` (COM-7).
- [ ] `sitemap.xml`: 8 páginas públicas (conferido por `tests/unit/seo.test.ts`); enviar no Google Search Console do domínio (acesso do responsável, seção 3C).
- [ ] Ao fim de cada grupo:
  - subir o `nivel` das funcionalidades integradas para `main`;
  - só depois de publicar as regras (`REGRAS_OFICIAIS`) e homologar no ambiente oficial, subir para `producao`, com o campo `homologacao` preenchido.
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

## 3A. Matriz de disponibilidade

Fonte única: `src/publico/disponibilidade.ts`. As páginas públicas tiram o selo dela, e `tests/unit/com7.test.tsx` exige que esta tabela traga todas as funcionalidades da matriz. Níveis:
- **Planejado**: ainda não desenvolvido.
- **Em branch**: desenvolvido, com PR aberto.
- **Na `main`**: integrado e publicado na Vercel, sem regras publicadas ou sem homologação.
- **Em produção**: homologado em produção.

Selo público:
- só "Em produção", com regras publicadas e homologação registrada, mostra **Disponível**;
- "Em branch" e "Na `main`" mostram **Em homologação**;
- "Planejado" mostra **Em breve**.

| Id | Mercado | Funcionalidade | Nível hoje | Selo hoje | Abre ao público em |
|---|---|---|---|---|---|
| `frete-publicar` | Fretes | Publicar frete com preço na hora e pagamento pelo Mercado Pago | Na `main` | Em homologação | Grupo 2 + regras P1 + homologação em produção |
| `frete-motorista` | Fretes | Transportador com veículo recebe fretes da sua categoria | Na `main` | Em homologação | Grupo 2 + regras P1 + homologação em produção |
| `frete-acompanhar` | Fretes | Coleta e entrega com PIN, foto e mapa | Na `main` | Em homologação | Grupo 2 + regras P1 + homologação em produção |
| `frete-empresa` | Fretes | Publicar frete em nome da empresa, com a equipe | Em branch (PR aberto) | Em homologação | Grupo 2 + regras P1 |
| `frete-frota` | Fretes | Transportadora com frota: veículos, motoristas vinculados e fretes para a frota | Em branch (PR aberto) | Em homologação | Grupo 7 + regras P2 |
| `frete-mural` | Fretes | Mural de cargas com propostas e negociação (FRETOGO Conecta) | Planejado | Em breve | UX-4 |
| `servico-cadastro-empresa` | Serviços | Cadastro da empresa contratante ou prestadora, com equipe e papéis | Em branch (PR aberto) | Em homologação | Grupo 2 + regras P1 |
| `servico-perfil-ajudante` | Serviços | Perfil do ajudante com funções, região, distância e dias, analisado pela Torre | Em branch (PR aberto) | Em homologação | Grupo 2 + regras P1 |
| `servico-perfil-motorista` | Serviços | Perfil do motorista sem veículo com CNH analisada pela Torre | Em branch (PR aberto) | Em homologação | Grupo 7 + regras P2 |
| `servico-publicar` | Serviços | Empresa publica vaga de ajudante ou de motorista sem veículo | Em branch (PR aberto) | Em homologação | Grupo 7 + regras P2 |
| `servico-candidatura` | Serviços | Feed de vagas compatíveis e candidatura | Em branch (PR aberto) | Em homologação | Grupo 7 + regras P2 |
| `servico-contrato` | Serviços | Seleção e contrato digital assinado pelas duas partes | Em branch (PR aberto) | Em homologação | Grupo 9 + regras P4 |
| `servico-presenca` | Serviços | Registro de chegada e saída com foto, GPS e PIN | Em branch (PR aberto) | Em homologação | Grupo 9 + regras P4 |
| `servico-agenda` | Serviços | Agenda sem choque de horário e lembretes | Em branch (PR aberto) | Em homologação | Grupo 9 + regras P4 |
| `servico-avaliacao` | Serviços | Conclusão e avaliação das duas partes | Em branch (PR aberto) | Em homologação | Grupo 8 + regras P3 |
| `servico-fiscal` | Serviços | Envio e conferência do documento fiscal | Em branch (PR aberto) | Em homologação | CONT-4 + homologação em produção |
| `servico-pagamento` | Serviços | Pagamento da empresa e repasse ao profissional | Planejado | Em breve | E5 |
| `comum-conta` | Comum | Conta única com várias atividades | Na `main` | Em homologação | Regras P1 |
| `comum-app` | Comum | App instalável no Android e no iPhone | Na `main` | Em homologação | Homologação em aparelho real |
| `comum-suporte` | Comum | Assistente automático com passagem para atendimento humano | Planejado | Em breve | FTI e E6 |

**Hoje nenhuma funcionalidade está "Disponível".** As regras publicadas no Firestore oficial bloqueiam o app inteiro (seção 1). O fluxo original de Fretes está na `main`, mas não responde até P1, então também aparece "Em homologação". Para uma entrada passar a "Em produção" são necessários três passos:
1. código na `main`;
2. regras correspondentes publicadas (`REGRAS_OFICIAIS` em `src/publico/disponibilidade.ts` atualizado junto com a linha da seção 1);
3. homologação no ambiente oficial registrada no campo `homologacao` (data, regras e evidência).

`tests/unit/com7.test.tsx` recusa qualquer outra combinação.

## 3B. Etapas que ainda não estão implementadas

O lançamento **completo** só acontece depois que as três modalidades passarem pelo ciclo inteiro: transportador (frete por viagem), motorista sem veículo e ajudante (contratação por período). Até lá, o domínio pode receber a nova plataforma em fases, com cada recurso marcado pela matriz da seção 3A.

| Etapa | O que entrega | Depende de | Fica acessível quando |
|---|---|---|---|
| CONT-4 | Envio, guarda privada e conferência manual do documento fiscal por contrato, separado por modalidade; nada é emitido em nome do profissional | CONT-3; validação contábil das regras por tipo de prestador (CPF, MEI, CNPJ, RPA, NFS-e) | grupo próprio depois do Grupo 9; **sem mudança nas regras do Firestore** (desenvolvida em `claude/cont-4-fiscal`, desenho em `docs/fiscal.md`) |
| E5 | Valor bruto, remuneração do profissional, taxa da FRETOGO, tributos e retenções, valor líquido, situação do pagamento, conciliação e auditoria; Mercado Pago só em teste | CONT-4; decisões CM1 a CM7 (`docs/modelo-comercial-fretogo.md`); credencial de teste | só com aprovação financeira específica; dinheiro real nunca na homologação |
| UX-4 | Experiência do transportador: feed de cargas, filtros, detalhe, propostas e reputação (FRETOGO Conecta) separada da operação acompanhada atual (despacho, PIN, fotos, GPS) | decisão comercial do Conecta | só quando ciclo, responsabilidade e cobrança estiverem prontos; até lá "Em breve" |
| FTI | Assistente pela função `askFTI` (segredo `GEMINI_API_KEY` no servidor), respostas pelas regras atuais e passagem para atendimento humano | segredo conferido no painel; revisão dos 22 arquivos antigos de `src/core/ai` | junto com a E6 |
| E6 | Central de notificações, preferências já criadas na CONT-3 e suporte humano configurável pela Torre | FTI | grupo próprio |
| E7 | Homologação integral: cinco perfis em Android e iPhone, no Firebase de homologação e depois em produção com contas de teste | todos os anteriores | critério final do lançamento (seção 7) |

## 3C. O que depende do responsável (passo a passo)

Nada abaixo foi feito ainda. Cada item é feito por você no painel; eu confiro depois por leitura.

1. **Criar o Firebase de homologação**
   - Em console.firebase.google.com, clique em **Adicionar projeto**.
   - Nome: `fretogo-homolog`. O Google Analytics não é necessário.
   - Em **Configurações do projeto → Uso e faturamento**, mude para o plano **Blaze**. As Functions agendadas exigem esse plano.
   - Em **Build**, ative:
     - **Authentication**, com o provedor Google;
     - **Firestore**, na mesma região da produção (veja a região na produção em **Firestore → Configurações** antes de criar; ela não pode ser trocada depois). As Functions do código não fixam região, então usam a padrão do Firebase;
     - **Storage**.
   - Em **Configurações do projeto → Seus apps**, clique em **Adicionar app → Web**.
   - Copie os seis valores do `firebaseConfig`. Eles não são segredo, mas cole-os direto na Vercel (passo 2), não no chat.
2. **Ligar o Preview da Vercel ao projeto de homologação**
   - Abra vercel.com → projeto `fretogo` → **Settings → Environment Variables**.
   - Para cada `VITE_FB_*`, edite a variável e deixe o valor atual marcado só em **Production**.
   - Crie a mesma variável com o valor do `fretogo-homolog` e marque só **Preview**.
   - Não crie `VITE_USE_EMULATORS`.
3. **Domínios de preview no login**
   - No `fretogo-homolog`, abra **Authentication → Settings → Authorized domains → Add domain**.
   - Adicione os endereços `fretogo-git-...vercel.app` de cada branch que for testar. Sem isso, o login com Google responde `auth/unauthorized-domain`.
4. **Credencial de teste do Mercado Pago**
   - Em mercadopago.com.br/developers, abra **Suas integrações**, escolha a aplicação e clique em **Credenciais de teste**.
   - Copie o *Access Token* de teste.
   - Na Vercel, crie `MERCADO_PAGO_ACCESS_TOKEN` com esse valor, marcando só **Preview**. O de Production não muda.
5. **Google Maps e Routes API**
   - Em console.cloud.google.com, no projeto do `fretogo-homolog`, abra **APIs e serviços → Biblioteca**.
   - Ative *Maps JavaScript API*, *Geocoding API* e *Routes API*.
   - Em **Credenciais**, crie uma chave e restrinja-a por **Referenciadores HTTP** aos domínios de preview.
   - Coloque a chave em `VITE_GOOGLE_MAPS_KEY`, marcando só **Preview**.
   - Para as Functions, salve-a no segredo `GOOGLE_MAPS_API_KEY` do projeto de homologação.
6. **Autorizar cada publicação de regras (P1 a P5)**
   - Eu preparo o texto e você responde "autorizo P1" (e assim por diante).
   - Antes, copie as regras em vigor em **Firestore → Regras → histórico**.
7. **Search Console**
   - Em search.google.com/search-console, adicione a propriedade `www.fretogo.com.br` e confirme o domínio.
   - Em **Sitemaps**, envie `https://www.fretogo.com.br/sitemap.xml`. Faça isso só depois que a Home nova estiver no domínio.
8. **Jurídico e contábil**
   - Jurídico: contrato digital (`docs/contrato-digital.md`) e presença com foto e localização (`docs/presenca.md`).
   - Contábil: documento fiscal por tipo de prestador, para a CONT-4.
9. **Deploy automático das Functions**
   - Aprovar ou recusar a proposta da seção 3D.

## 3D. Proposta para o deploy automático das Functions (não aplicada)

Hoje o push na `main` publica todas as Functions com `--force`: uma função que suma do código é apagada em produção. Dois merges seguidos podem rodar ao mesmo tempo.

Proposta:
- rodar só quando o merge muda `functions/`;
- fixar a versão do `firebase-tools`;
- `concurrency: deploy-functions` (um deploy por vez, o segundo espera);
- manter o `--force`, porque a lista de 83 exports é fixa por teste.

**Impacto:** menos deploys (os merges só de páginas não publicam Functions) e nenhuma sobreposição. **Risco:** um merge que mude só `firebase.json` ou `.firebaserc` deixaria de publicar. Por isso esses dois arquivos entram no filtro.

Não alterado até a sua aprovação.

## 4. Procedimento de publicação (quando autorizado)

1. Firebase de homologação pronto, com P1 a P4 ensaiados e os testes da seção 3 aprovados.
2. Grupo 2 → publicar P1 → testes.
3. Grupos 3 e 4 → COM-7 (SEO, textos e matriz) → Home nova no domínio → testes.
4. Grupos 6 e 7 → publicar P2 → testes.
5. Grupos 8 e 9 → publicar P3 e P4 → testes dos cinco perfis em produção, com contas de teste.
6. Grupo 10 → Grupo 11 (nome da pasta e Root Directory).
7. CONT-4, E5, UX-4, FTI e E6, cada um com o seu grupo e a sua publicação de regras (seção 3B).
8. E7 (homologação integral) e só então o anúncio do lançamento completo.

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
| Textos públicos desatualizados | promessa errada ("Disponível" do que não está em produção, ou o contrário) | selos vindos da matriz (seção 3A); subir o nível só depois da homologação |
| Validade jurídica do contrato digital e da presença | contestação | jurídico antes de anunciar Serviços (`docs/contrato-digital.md`) |
| Parâmetros provisórios de presença (raio, precisão, PIN) | recusas indevidas em campo | medir no Firebase de homologação (`docs/presenca.md`) |

## 7. Critérios de aprovação do lançamento

- Os PRs pendentes (#8 a #48, menos o #20, mais o deste plano) mesclados na ordem, cada um com CI verde, deploy das Functions sem exclusão e Vercel "Ready".
- Regras P1 a P4 publicadas, com o texto anterior guardado.
- Cinco perfis aprovados à mão em Android e iPhone, com contas de teste, no domínio oficial.
- Mercado Pago de teste aprovado no Firebase de homologação; em produção, nenhuma cobrança feita pelos testes.
- SEO da COM-7 no ar (título, descrição, imagem de compartilhamento, `robots.txt`, `sitemap.xml`).
- As três modalidades com o ciclo completo homologado (seção 3B), inclusive documento fiscal e pagamento em teste; matriz da seção 3A com tudo o que é anunciado em "Em produção".
- Nenhum erro de permissão ou de índice nos logs nas primeiras 24 h.

## 8. Decisões do responsável

1. Autorizar cada merge (um por vez ou pela ponta do grupo, seção 2).
2. Criar o Firebase de homologação e a credencial de teste do Mercado Pago.
3. Autorizar cada publicação de regras (P1 a P4).
4. Aprovar a COM-7 (textos, SEO e matriz) e a proposta do `deploy.yml` (seção 3D).
5. Jurídico: contrato digital e presença. Contábil: documento fiscal (CONT-4).
6. Ações de painel da seção 3C.
