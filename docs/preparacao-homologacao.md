# Preparação da homologação completa

Atualizado em 30/12/2026 (UX-4c, PR #60). Este documento junta três coisas: a matriz de testes dos cinco perfis, a auditoria do PWA e das notificações, e a lista do ambiente de homologação.

Legenda das colunas de situação:
- **Auto**: coberto por teste automático (`u` = unitário, `r` = regras, `i` = integração com emuladores, `d` = demo pelas telas, `scripts/demo-homologacao.mjs`).
- **Real**: repetido no projeto Firebase de homologação, ou em aparelho, quando indicado. **Hoje nenhuma linha foi testada em infraestrutura real**, porque o projeto de homologação ainda não existe.

---

## 1. Matriz de testes: começo, meio e fim por perfil

### Empresa
| Fase | Passo | Auto | Real |
|---|---|---|---|
| Começo | Página pública `/empresas` e links válidos | u (`paginas-empresas-ajuda`, `ux-4a`) | não |
| Começo | Login Google, cadastro básico, termos | u, i (`cadastro`) | não (depende dos domínios autorizados) |
| Começo | Criar empresa em 4 passos, capacidades | u (`empresa`, `capacidades`), i | não |
| Começo | Documentos da empresa → fila da Torre → aprovação ou recusa | u (`prestador`, `empresa`), i (`cadastro`) | não |
| Meio | Equipe: papéis, adicionar e remover, permissões | u, i | não |
| Meio | Publicar frete (fluxo `/cliente`, com `organizacaoId`) | i (`tests/functions/empresa-fretes`) | não |
| Meio | Publicar vaga de motorista sem veículo e de ajudante | i, d (etapas 3, 21) | não |
| Meio | Ver candidatos (com foto), selecionar e assinar o contrato | i, d (6, 7, 21) | não |
| Meio | Marcar o ponto de chegada, gerar o PIN, acompanhar a presença | i (`presenca`), d (13, 24, 31) | não |
| Fim | Concluir, avaliar, conferir ou recusar o documento fiscal | i, d (15, 18, 20, 31) | não |
| Fim | Financeiro por mercado (nada cobrado) | i (`livro-financeiro`), d (32) | não |

### Ajudante
| Fase | Passo | Auto | Real |
|---|---|---|---|
| Começo | Página `/servicos/ajudantes` | u | não |
| Começo | Perfil: atividades, região, raio, dias, locomoção (várias), alimentação, turno, duração | u (`prestador`, `ux-4c`), i | não |
| Começo | Foto de perfil e contato de emergência com consentimento | u, i (`perfil-pessoal`), d (5) | não |
| Começo | Documento → aprovação da Torre | i | não |
| Meio | Feed exclusivo, filtros, aviso de conflito de agenda | u (`feed-oportunidades`, `agenda`), d (4, 11) | não |
| Meio | Candidatura, seleção, contrato em PDF, assinatura | i, d (4, 8) | não |
| Meio | "Estou a caminho", entrada com foto, GPS e PIN, saída | i (`presenca`), d (14) | **aparelho real pendente** (GPS e câmera) |
| Fim | Conclusão, avaliação, histórico | i, d (16) | não |
| Fim | Documento fiscal: enviar, ver a recusa, reenviar | i (`fiscal`), d (17, 19) | não |
| Fim | Avisos (seleção, contrato, lembretes) | i (`agenda-lembretes`, envio simulado) | **pendente**: VAPID e aparelho real |

### Motorista sem veículo
Mesmo ciclo do ajudante, com as regras próprias: CNH aprovada pela Torre, categoria exigida calculada pelo servidor e feed só de vagas de motorista (i `vagas-motorista`, d 21 a 30, com as recusas de GPS fora do raio, sem precisão, bloqueado, PIN errado, PIN reutilizado e entrada duplicada).

### Transportador com veículo
| Fase | Passo | Auto | Real |
|---|---|---|---|
| Começo | Página `/fretes/motoristas`, cadastro em `/motorista` | u | não |
| Começo | Documentos e aprovação (`decidirCadastroMotorista`) | i (`cadastro`) | não |
| Meio | Feed de fretes compatíveis por categoria e peso | i (`tests/functions/operacao`) | não |
| Meio | Aceite, PIN de coleta, rota, entrega, PIN de entrega | i (`tests/functions/operacao`: PIN, categoria, watchdog) | **pendente**: GPS real e Maps |
| Meio | Pagamento antecipado (Mercado Pago) | i (`pagamentos`, webhook simulado) | **pendente**: credencial de teste |
| Fim | Repasse | — | **não existe ainda** (E5-3, E5-4) |
| — | **Feed nacional de transportadores (modelo Fretebras)** | — | **não desenvolvido**: não considerar concluído |

### Torre
| Fase | Passo | Auto | Real |
|---|---|---|---|
| Começo | Acesso só com o claim `admin` | u, r, i (`permissoes-admin`), d (42) | **pendente**: claim em produção |
| Meio | Filas: cadastros, veículos, CNH, exclusão de conta | i (`cadastro`, `exclusao-conta`), d (33) | não |
| Meio | Contato de emergência só com motivo (auditado) | i (`perfil-pessoal`) | não |
| Meio | Limpar fretes de teste (só `isQA`) | i (`limpeza-qa`), d (34) | não |
| Fim | Painel do servidor e resumos diários | i (`painel-torre`), d (35, 36), medição no emulador | **pendente**: medir custo na homologação |

### Permissões (cada pessoa só vê o que é dela)
Cobertas por `tests/rules/firestore.rules.test.ts` (87) e pela integração. Na demo, as etapas 39 a 42 conferem: empresa de outra pessoa, feeds separados entre ajudante e motorista e `/admin` sem claim. A foto do candidato só sai para o membro **ativo** da empresa da vaga (ex-membro recusado, teste em `perfil-pessoal`).

---

## 2. PWA e notificações (auditoria)

### Instalação
| Onde | Antes da UX-4c | Agora |
|---|---|---|
| `/motorista` e `/cliente` | botão "Instalar" (só quando o navegador dispara `beforeinstallprompt`) | sem mudança |
| Áreas novas (ajudante, motorista sem veículo, empresa) | **nenhuma oferta de instalação** | `/conta` → "App e avisos neste aparelho" |
| iPhone | **nenhuma orientação** | passo a passo: Safari → Compartilhar → "Adicionar à Tela de Início" |

Regras: a instalação é **opcional** e nunca bloqueia cadastro, login ou uso pelo navegador. O evento do navegador é guardado no início (`src/pwa/instalacao.ts`, chamado pelo `main.tsx`), porque ele dispara uma vez só, antes de a pessoa chegar à `/conta`. O identificador `fretogo-app-v2` e o `start_url` `/inicio` não mudaram.

### Notificações: o que foi encontrado
- **Falha corrigida:** os avisos de Serviços (seleção, contrato, cancelamento, lembretes) saem com o tipo `prestador`, que o servidor entrega aos aparelhos registrados com o perfil `cliente`. Só que **apenas `/cliente` e `/motorista` pediam a permissão e registravam o aparelho**. O ajudante ou o motorista sem veículo que nunca abria essas telas não recebia push nenhum. Agora a `/conta` tem "Ativar avisos neste aparelho", que pede a permissão e chama `registrarDispositivo` (perfil `cliente`, sem mudança no servidor).
- Permissões necessárias: a de notificação do navegador e um service worker ativo (o único, `/sw.js`). No iPhone, só com o app instalado e iOS 16.4 ou mais novo.
- **Depende de configuração:** `VITE_FIREBASE_VAPID_KEY` precisa existir no ambiente da Vercel. Sem ela, o app não obtém o token, e a tela diz que não conseguiu ativar.
- Envio real só pode ser testado em aparelho, com o projeto de homologação.

### WhatsApp: existe integração real?
**Não existe integração oficial.** O que existe no código:
- `despertadorAgendamentos` (a cada 5 min) marca fretes **agendados e pagos** com `pendenteEnvioWhatsApp` em D-1 e 1 h antes.
- `workerNotificacoes` envia um POST genérico para `WHATSAPP_API_URL` com `Authorization: Bearer WHATSAPP_TOKEN`, no corpo `{ phone, message }`. Não é a API oficial do WhatsApp (Cloud API da Meta), não usa modelo aprovado nem confere a entrega, e **só envia se a variável existir**. Não foi possível confirmar, daqui, se ela está configurada nas Functions de produção.
- O resto são links `wa.me` para o suporte humano (`PLATFORM_LINKS.SUPPORT_WHATSAPP`) e os contatos já existentes no frete.
- Serviços (ajudante e motorista sem veículo) **não usam WhatsApp**.

**O que uma integração de verdade exigiria** (só documentado; nada simulado):
1. Conta WhatsApp Business verificada e número dedicado (Meta Business).
2. API oficial (Cloud API) ou um provedor oficial (BSP), com **modelos de mensagem aprovados** para cada aviso (seleção, contrato para assinar, lembrete do turno, frete agendado).
3. Consentimento explícito da pessoa para receber por WhatsApp (opt-in, com registro de quando e como), e opção de sair.
4. Módulo novo no servidor (`functions/modulos/whatsapp.js`) chamado pelos mesmos pontos de `enviarPush`, respeitando as preferências de aviso (CONT-3) e o silêncio.
5. Webhook de status de entrega, e auditoria sem guardar o texto completo.
6. Custo por conversa, cobrado pela Meta: é decisão comercial antes de ligar.

---

## 3. Ambiente de homologação: o que falta cadastrar

Projeto Firebase **criado** pelo responsável: `fretogo-homologacao` (número `1019790136177`, nome "FRETOGO Homologacao"). Nada foi publicado nele ainda. Os valores secretos nunca passam pelo chat nem pelo repositório.

### Firebase (console, responsável)
Esta sessão não tem acesso ao Google Cloud (nenhuma credencial; o token do ambiente é recusado). Os itens abaixo vêm do que o responsável informou em 31/12/2026; os marcados "conferir" não foram vistos por mim.

| Item | Situação |
|---|---|
| Plano Blaze | **feito** |
| Alerta de orçamento | **conferir** (Faturamento, Orçamentos e alertas) |
| Firestore | **feito**, região `southamerica-east1` |
| Storage | **feito**; **conferir** a região do bucket (o bucket padrão costuma seguir a região do Firestore) |
| App da web "FRETOGO Homologacao Web" | **feito**; faltam me passar `apiKey` e `appId` (identificadores públicos, do bloco `firebaseConfig`) |
| Login Google e domínio do preview autorizado | **feito** |
| Cloud Messaging HTTP v1 e chave VAPID | **feito**; falta me passar a chave **pública** |
| Conta de serviço de **publicação** (GitHub) | **falta**. `deploy-homologacao` (nunca a `firebase-adminsdk`, recusada pelas travas). Papéis no projeto: Administrador do Firebase, Administrador do Artifact Registry, Administrador do Cloud Scheduler, Consumidor do Service Usage; "Usuário da conta de serviço" **só** nas contas que executam as Functions v1 e o build (`fretogo-homologacao@appspot` e `1019790136177-compute@developer`). **Sem chave JSON**: o GitHub entra por federação (abaixo). Criada pelo script do Cloud Shell. |
| Conta de serviço de **execução da `api/`** (Vercel) | **falta** (criada pelo script do Cloud Shell; a chave JSON, só para colar na Vercel, é gerada à parte, pelo comando que o script mostra). A `api/` (pagamento, reembolso, webhook) só lê e grava no Firestore e confere o login (`verifyIdToken`, que não exige papel). Basta uma conta nova (por exemplo `vercel-api-homologacao`) com **um papel: Usuário do Cloud Datastore** (`roles/datastore.user`). Não usar a chave de publicação nem a `firebase-adminsdk`, que podem muito mais. As Cloud Functions não usam essa variável (rodam com a conta padrão). |
| Regras, índices e Functions | depois do #61, pelo fluxo "Deploy homologação" |
| Contas de teste | login do app fora do demo é só Google: uma conta Google para cada perfil; claim `admin` só na Torre de teste |
| Dados | nunca copiar dados de produção |

Observação: as Functions usam a região padrão (`us-central1`) e o Firestore está em `southamerica-east1`. Funciona; cada leitura atravessa regiões (um pouco mais de latência). Se a produção estiver igual, a homologação reproduz a produção fielmente; mudar a região das Functions é decisão à parte.

### Acesso sem chave guardada (Workload Identity Federation)
O fluxo "Deploy homologação" aceita dois jeitos de entrar no Google Cloud; as travas escolhem:
- **Federação (preferido):** com as variáveis `FIREBASE_WIF_PROVIDER` e `FIREBASE_CONTA_DEPLOY_HOMOLOGACAO`, o GitHub troca um token de curta duração (OIDC) por acesso temporário à conta de publicação. Nenhuma chave fica guardada no GitHub. Action oficial `google-github-actions/auth` v2.1.13, fixada por SHA; o job ganha só `id-token: write`.
- **Chave JSON (alternativa):** o segredo `FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO`, como antes. Só se a federação não puder ser usada.
- Só uma das duas variáveis configurada é erro. Conta `firebase-adminsdk`, conta de outro projeto ou de produção, provedor malformado e arquivo federado de outro provedor ou com chave privada são recusados (testes em `tests/unit/workflow-homologacao.test.ts`, 49).
- O provedor só aceita: o dono `277123832` e o repositório `rodrigovtr38-hash/fretogo`, o ambiente `homologacao` e o fluxo `.github/workflows/deploy-homologacao.yml`. Nenhum outro fluxo, branch de fork ou repositório consegue usar a conta.
- Limite conhecido: não encontrei documentação oficial que confirme `firebase deploy` com credencial federada; a primeira execução confirma. Se falhar na autenticação, o caminho é a chave JSON, já suportado.

**Roteiro no Cloud Shell** (console do Google Cloud, botão `>_` no alto à direita; já entra logado, sem senha):
```
curl -sO https://raw.githubusercontent.com/rodrigovtr38-hash/fretogo/claude/homologacao/fretemax-projeto-final/scripts/homologacao-gcloud.sh
bash homologacao-gcloud.sh            # só confere e lista o que falta
bash homologacao-gcloud.sh --aplicar  # cria o que falta (não apaga nada)
```
O script confere o número do projeto (`1019790136177`) e recusa qualquer outro; mostra faturamento, região do Storage e quantos alertas de orçamento existem; liga as APIs da publicação; cria a conta de publicação, a federação e a conta da `api/`; não cria chave da conta de publicação; no fim imprime os 3 valores das variáveis do GitHub. Se a conta `fretogo-homologacao@appspot.gserviceaccount.com` não existir, ele avisa e mostra `gcloud app create --region=southamerica-east1` (cria o App Engine sem instância e sem custo, só para nascer a conta que executa as Functions v1); não roda sozinho. Testado com um `gcloud` simulado (`tests/unit/homologacao-gcloud.test.ts`, 6): a simulação não altera nada e `--aplicar` nunca apaga, troca política ou cria chave.

### Primeira publicação (31/12/2026)
| Execução | Alvo | Resultado |
|---|---|---|
| 53041853696 | `firestore` | regras e índices publicados em `fretogo-homologacao`, pela federação |
| 53042009310 | `functions,firestore` | parou antes de publicar: o `firebase-admin` 12 recusa a credencial federada na listagem do código |
| 53042246501 | `functions,firestore` | 98 de 98 Functions criadas, nenhuma apagada, conferência final ok |

### Auditoria dos bloqueios (01/01/2027, sem exibir valores)
| Item | Situação | Evidência |
|---|---|---|
| `APP_SECRET_HOMOLOGACAO` (GitHub) | ok | chega mascarado (`***`) nas execuções 53147640547 e 53153662732 |
| `GOOGLE_MAPS_API_KEY_HOMOLOGACAO` (GitHub) | **falta** | `MAPS_H` vazio nas duas execuções; o fluxo roda no ambiente `homologacao` e vê os segredos do repositório e desse ambiente |
| Publicação `functions,firestore` (53153662732) | ok | 98 de 98 Functions, nenhuma apagada; regras e índices republicados; `MAPS_ROTAS=routes` gravado |
| Site da branch `claude/homologacao` (Vercel) | ok | `VITE_FB_PROJECT_ID`, `VITE_FIREBASE_PROJECT_ID`, domínio de login e bucket = `fretogo-homologacao` |
| `VITE_GOOGLE_MAPS_KEY` e `VITE_MAPS_NOVO` na branch | **falta** | a única `VITE_GOOGLE_MAPS_KEY` é a de Production (intocada) |
| `FIREBASE_ADMIN_CREDENTIAL` na branch | **falta** | ainda é o valor de bloqueio (não é a `vercel-api-homologacao`) |
| `MERCADO_PAGO_ACCESS_TOKEN`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `VITE_GEMINI_API_KEY` na branch | bloqueio (correto) | não herdam produção; o pagamento simulado da QA não usa o token |
| Preview `claude/homologacao` | READY | deployment do commit 1483261 |
| Link de compartilhamento | **falta** | o endereço do link não foi enviado |
| `isQA` nas contas fictícias | **falta** | `--qa-teste --aplicar` ainda não rodado |
| Entrada nas telas com as contas fictícias | só Google na interface | o login por e-mail existe só no demo local; proposta sem mudar o app: o teste entra pela API do Firebase e grava a sessão no navegador do teste |

### Google Maps na homologação (revisto em 31/12/2026)
**Servidor: migrado** (`functions/lib/rotas.js`):
- A cotação (`calcularRotaB2B`) e a distância (`getDistance`) aceitam dois caminhos com a mesma saída:
  - **legado**: Directions e Distance Matrix, o que a produção usa hoje e continua usando, sem nenhuma mudança;
  - **Routes API**: `computeRoutes` e `computeRouteMatrix`, ligado só com `MAPS_ROTAS=routes`.
- A homologação grava `MAPS_ROTAS=routes` no `.env` temporário. Um teste garante que o `deploy.yml` de produção nunca liga a variável.
- **Preço sem mudança:** o preço sai só da distância em km (`calcularReferenciaFretoGo`).
  - Os testes `tests/unit/rotas-maps.test.ts` mostram a **mesma cotação assinada** pelos dois caminhos: uma entrega, três entregas com paradas otimizadas, recusa sem rota e chave recusada.
  - Controle negativo: com a soma das pernas estragada, 4 dos 11 testes falham.
- `getCoords` continua no Geocoding, que é uma API atual.

**Chaves pedidas pelo `--chaves-maps`** (só APIs atuais, nenhuma legada):

| Chave | Nome | APIs permitidas | Restrição de uso | Destino |
|---|---|---|---|---|
| Servidor | `FRETOGO homologação - servidor` | `routes.googleapis.com`, `geocoding-backend.googleapis.com` | nenhuma por endereço (as Functions não têm IP fixo); só essas duas APIs | segredo do GitHub `GOOGLE_MAPS_API_KEY_HOMOLOGACAO` |
| Navegador | `FRETOGO homologação - navegador` | `maps-backend.googleapis.com` (Maps JavaScript), `geocoding-backend.googleapis.com`, `places.googleapis.com` (Places New) | só `https://fretogo-git-claude-homologacao-rodrigovtr38-9391s-projects.vercel.app/*` | `VITE_GOOGLE_MAPS_KEY` no Preview da branch `claude/homologacao` (`vercel-homologacao.mjs --so-maps`, que também grava `VITE_MAPS_NOVO=true`) |

**Navegador: migrado no PR #63, só com `VITE_MAPS_NOVO=true`.** Antes, o `/cliente` usava duas peças legadas:
- o autocompletar de endereço (`places.Autocomplete`, em `Cliente.tsx`);
- o desenho da rota (`DirectionsService`, em `MapaCliente.tsx`).

Em projeto novo as duas ficam indisponíveis.
- Agora o autocompletar usa o Places (New), e o lugar chega no formato antigo.
- O mapa não chama o `DirectionsService`: usa a linha entre os pontos e a estimativa local.
- A chave do navegador recebe `places.googleapis.com`.
- Falta o desenho pela estrada (Routes API no navegador), a testar no preview.

**Ciclo de Fretes:** além do Maps, depende da `api/pagamento` da Vercel. O frete nasce "aguardando pagamento" e só vai para os motoristas depois da confirmação.
- **Caminho escolhido: pagamento simulado da QA** (`isQAToken`, sem dinheiro). O frete fica `isQA: true`, isolado do feed e do financeiro reais.
  - `bash homologacao-gcloud.sh --qa-teste` simula;
  - `bash homologacao-gcloud.sh --qa-teste --aplicar` soma `isQA` só em `empresa-hml` e `transportador-hml`, mantendo as permissões que já existem.
- **Mercado Pago em modo teste: não fecha o ciclo hoje.** O aviso de pagamento que o Mercado Pago manda (webhook) bate na proteção do preview. Só com a homologação num endereço sem essa proteção, a decidir.
- **A `api/pagamento` precisa, no Preview da branch:** `FIREBASE_ADMIN_CREDENTIAL` da `vercel-api-homologacao` (hoje é o bloqueio). Para o caminho da QA, `MERCADO_PAGO_ACCESS_TOKEN` não é usado.
- Em 01/01/2027 a publicação (run 53147640547) registrou "sem chave do Maps": `MAPS_H` chegou vazio, enquanto o `APP_SECRET_H` do mesmo passo chegou mascarado. O segredo `GOOGLE_MAPS_API_KEY_HOMOLOGACAO` não está visível para o fluxo, que roda no ambiente `homologacao`. Conferir o nome exato e se foi salvo como segredo, não como variável.

Produção: o `deploy.yml` não entrega `GOOGLE_MAPS_API_KEY`, `APP_SECRET` nem `GEMINI_API_KEY` às Functions, e não há `.env` no repositório. De onde a produção tira esses valores **não foi conferido** (sem acesso ao projeto).

### Credencial da `api/` na Vercel
- Sem chave seria possível pela federação da Vercel (OIDC) com o Google, mas exige mudar a inicialização do `firebase-admin` na `api/`, que atende o Mercado Pago em produção. Fica como proposta.
- Para a homologação: chave JSON **só** da `vercel-api-homologacao` (papel `roles/datastore.user`), cadastrada só no Preview da branch `claude/homologacao`.
- Em 31/12/2026 a variável da branch **ainda é o bloqueio** (conferido sem exibir o valor).

### O merge do #61 e a Vercel (medido)
- O merge recompila a produção na Vercel. Para medir o efeito, compilei a `main` e a `main` + #61 com as mesmas variáveis: a saída é **idêntica byte a byte** (29 arquivos, inclusive `sw.js` e manifesto).
- O site e os aplicativos instalados recebem os mesmos arquivos, sem aviso de versão nova.
- Ponto de retorno: o deploy de produção atual (`dpl_HcgwEBdG43WeucBrfv4HsKGSiKK1`, commit 8e691db), por "Promote" ou "Instant Rollback" no painel.
- Evitar até a recompilação exigiria mudar uma configuração do projeto de produção ("Ignored Build Step"). Não foi feito.

### Passo a passo no Cloud Shell, com o resultado esperado
Estado em 31/12/2026: o script **ainda não foi executado** (nenhuma conta, federação ou API criada por ele). Esta sessão não tem acesso ao Google Cloud nem às variáveis do GitHub: cada resultado abaixo é conferido pelo que o responsável vê na tela.

| Passo | Onde e o quê | Resultado esperado |
|---|---|---|
| 1 | console.cloud.google.com → seletor de projeto no alto → **FRETOGO Homologacao** (id `fretogo-homologacao`). Conferir o id, não só o nome. | o nome do projeto aparece no alto |
| 2 | botão **Ativar o Cloud Shell** (`>_`, no alto à direita). Na primeira vez, aceitar os termos. | terminal abre embaixo, já logado |
| 3 | `curl -sO https://raw.githubusercontent.com/rodrigovtr38-hash/fretogo/claude/homologacao/fretemax-projeto-final/scripts/homologacao-gcloud.sh` | nenhuma mensagem (arquivo baixado) |
| 4 | `bash homologacao-gcloud.sh` (**simulação**) | primeira linha `== Projeto fretogo-homologacao (1019790136177)`; depois faturamento `True`, região do Storage, alertas de orçamento, e linhas `[ok]` / `[falta]`; última linha `Simulação: nada foi alterado.` |
| 5 | conferir o destino | o número na primeira linha é **1019790136177**. Qualquer outro projeto faz o script parar com `Recusado: o número do projeto não confere.` sem mudar nada. Nenhuma linha cita `fretemax` |
| 6 | `bash homologacao-gcloud.sh --aplicar` (**criação**) | cada `[falta]` seguido de `feito.`; o Google também escreve "Created service account", "Updated IAM policy" e "Operation finished" |
| 7 | se aparecer `[falta] fretogo-homologacao@appspot... não existe`: `gcloud app create --region=southamerica-east1` | "Success! The app is now created." (sem instância e sem custo). A região do App Engine não muda depois: é a mesma do Firestore |
| 8 | rodar `bash homologacao-gcloud.sh --aplicar` **de novo** | tudo `[ok]`. Recomendado porque contas recém-criadas podem levar alguns segundos para valer, e a segunda execução completa o que faltou. Ela nunca duplica nem apaga |
| 9 | copiar o bloco final `== Cadastrar no GitHub` | 3 linhas: `FIREBASE_WIF_PROVIDER`, `FIREBASE_CONTA_DEPLOY_HOMOLOGACAO`, `FIREBASE_PROJETO_HOMOLOGACAO` |

O que o script **nunca** faz: apagar, desligar ou trocar a política de qualquer recurso; criar chave da conta de publicação; tocar outro projeto. Todos os comandos que mudam algo citam o projeto `fretogo-homologacao` ou uma conta `@fretogo-homologacao.iam.gserviceaccount.com`, e o projeto padrão do terminal é trocado para a homologação logo no começo.

Se um passo falhar: copiar só a mensagem de erro (sem chaves) para o chat. Rodar de novo é seguro.

### GitHub (Settings, Secrets and variables, Actions; responsável)
| Nome | Tipo | Valor | Situação |
|---|---|---|---|
| `FIREBASE_WIF_PROVIDER` | variável | `projects/1019790136177/locations/global/workloadIdentityPools/github/providers/fretogo` (o script imprime) | falta |
| `FIREBASE_CONTA_DEPLOY_HOMOLOGACAO` | variável | `deploy-homologacao@fretogo-homologacao.iam.gserviceaccount.com` | falta |
| `FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO` | segredo | só se não usar a federação: JSON da conta de **publicação** | dispensado com a federação |
| `APP_SECRET_HOMOLOGACAO` | segredo | texto aleatório de 32+ caracteres, diferente do de produção (por exemplo, `openssl rand -base64 48` no seu computador) | falta |
| `FIREBASE_PROJETO_HOMOLOGACAO` | variável | `fretogo-homologacao` | falta |
| `APP_SECRET_HOMOLOGACAO` (aba Secrets) | já listado acima | gerar no Cloud Shell: `openssl rand -base64 48`, copiar e colar direto no GitHub (nunca no chat) | falta |
| Ambiente `homologacao` | Settings → Environments | criar com esse nome (o GitHub cria sozinho na primeira execução); recomendado: revisor obrigatório | recomendado |

O proxy desta sessão não acessa segredos, variáveis, ambientes nem o disparo de fluxos do GitHub (403, reconferido em 31/12/2026). A conferência das variáveis acontece na primeira execução do fluxo: o passo "Escolher o acesso ao Google Cloud" mostra "Acesso por federação (sem chave guardada)" ou para com a mensagem fixa do que falta (variável ausente, só uma das duas, formato inválido, conta de outro projeto). Recomendação: na primeira vez, publicar só `firestore` (regras e índices, mais rápido) para validar o acesso; depois `functions,firestore`.

### Vercel (projeto `fretogo`)
Estado lido em 31/12/2026: 14 variáveis; 13 valem para Preview e Production juntas (todas do tipo **sensível**: o valor não pode ser lido de volta) e `VITE_GOOGLE_MAPS_KEY` só em Production. Nenhuma variável presa a branch. Previews protegidos (`all_except_custom_domains`); sem "bypass para automação".

**Decisão técnica: não mexer em nenhuma variável existente.** A Vercel não garante que tirar o Preview de uma variável sensível preserve o valor de Production, e esse valor não pode ser conferido. Em vez disso, `scripts/vercel-homologacao.mjs` cria variáveis de Preview **presas à branch `claude/homologacao`**, que a Vercel usa no lugar das gerais de mesmo nome naquela branch:

| Grupo | Variáveis | Valor |
|---|---|---|
| Configuração web | `VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FB_STORAGE_BUCKET`, `VITE_FB_MESSAGING_SENDER_ID`, `VITE_FB_APP_ID`, `VITE_FIREBASE_VAPID_KEY` | da homologação (4 fixos, 4 do console) |
| Bloqueio | `FIREBASE_ADMIN_CREDENTIAL`, `MERCADO_PAGO_ACCESS_TOKEN`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `VITE_GEMINI_API_KEY` | `BLOQUEADO-ATE-CADASTRO-DA-HOMOLOGACAO`: a branch não herda segredo de produção; a `api/` falha fechada (credencial inválida, token recusado pelo Mercado Pago) |

Depois, no painel (Settings, Environment Variables, Preview, branch `claude/homologacao`), o responsável troca o bloqueio de `FIREBASE_ADMIN_CREDENTIAL` (chave da conta de execução da `api/`) e de `MERCADO_PAGO_ACCESS_TOKEN` (token **de teste**). `MERCADO_PAGO_WEBHOOK_SECRET` (de teste) entra quando o webhook de teste existir.

**Aplicado em 31/12/2026 (modo `--so-bloqueio`):** as 5 variáveis de bloqueio foram criadas só no Preview da branch `claude/homologacao` (tipo criptografado). Conferência independente, comparando com uma fotografia de antes (ids, ambientes e datas, sem valores): as 14 existentes ficaram intactas e Production continua com as mesmas 14. **Configuração web aplicada em 31/12/2026:** as 8 variáveis de configuração foram criadas só no Preview da `claude/homologacao`, com os valores do app "FRETOGO Homologacao Web" informados pelo responsável. Conferência: as 19 variáveis anteriores intactas, Production com as mesmas 14, a branch com 13 (todas só Preview).

Testes diretos nos serviços do Google com a chave pública (sem credencial):
| Serviço | Resultado | O que prova |
|---|---|---|
| Auth (`getProjectConfig`) | projeto `1019790136177`; domínios autorizados: `localhost`, `fretogo-homologacao.firebaseapp.com`, `fretogo-homologacao.web.app` e o domínio do preview | a chave é da homologação e o login Google pode abrir no preview |
| Firestore | 403 "Missing or insufficient permissions" (controle com banco inexistente: 404) | o banco existe; as regras padrão negam tudo até a publicação |
| Storage | 403 (controle com bucket inexistente: 404) | o bucket existe e nega acesso |
| Firebase Installations | 200, token recebido | `apiKey` e `appId` formam um par válido (o navegador usa isso antes de pedir o token de push) |
| Push (token FCM com a VAPID) | não testável sem navegador com permissão | fica para o aparelho real |

Preview conferido (31/12/2026): deploy `dpl_8PcmM9qGLNjyHqceb29LTpyZvnuS` (commit `937f927`), preview da branch `claude/homologacao`, estado READY, criado depois das 13 variáveis da branch.
- A Vercel não entrega pela API os arquivos de deploy vindo do GitHub, e o preview pede login da Vercel (esta sessão também não alcança o endereço). Por isso o pacote foi conferido reproduzindo o build com as mesmas 8 variáveis: `fretogo-homologacao` e o `appId` da homologação em 3 arquivos; `fretemax-4b257` em **nenhum**.
- O código não tem configuração de produção fixa: `src/firebase.ts` lê só as variáveis `VITE_FB_*`; a única menção a `fretemax-4b257` em `src/` é um comentário.
- Confirmação final na tela: abrir o preview logado na Vercel; em Entrar, o login Google deve abrir com o domínio `fretogo-homologacao.firebaseapp.com`. Ao trocar o bloqueio de `FIREBASE_ADMIN_CREDENTIAL` e `MERCADO_PAGO_ACCESS_TOKEN` no painel, marcar como sensível. O script confere no fim que nada existente mudou (id, ambientes, data) e que toda variável geral de Preview tem a sua versão na branch.

Limites conhecidos:
- os **outros previews** (das branches das etapas) continuam com a configuração de produção, como hoje. Para eles, a separação geral fica para o painel, pelo responsável, refazendo cada variável com o valor que só ele tem;
- o preview da homologação fica **sem mapa** (a chave do Maps só existe em Production). Uma chave própria, restrita ao domínio do preview, pode ser criada depois.

### Testes automáticos no preview protegido
Sem desligar a proteção: usar o "Protection Bypass for Automation" da Vercel (Settings, Deployment Protection). Ele gera um segredo que só os testes enviam no cabeçalho `x-vercel-protection-bypass` (com `x-vercel-set-bypass-cookie: true`). Guardar como segredo do GitHub (`VERCEL_AUTOMATION_BYPASS_SECRET`), nunca no código. Pessoas continuam precisando do login da Vercel.

Pendência de decisão: o login do app fora do demo é só Google, e o Google bloqueia login automatizado. Para os roteiros automáticos na homologação, a proposta é ligar e-mail e senha **só nos builds de homologação** (contas `*@exemplo.test`), mantendo Google para as pessoas. Precisa de aprovação.

### Fluxo de publicação na homologação
`.github/workflows/deploy-homologacao.yml`, com as travas em `.github/scripts/homologacao.mjs` (testes em `tests/unit/workflow-homologacao.test.ts`, 49).

| Trava | Como funciona |
|---|---|
| Só por botão | `workflow_dispatch`; nunca em push, PR ou agenda. Pede a palavra `HOMOLOGACAO`. |
| Projeto | vem só da variável `FIREBASE_PROJETO_HOMOLOGACAO`; formato de id do Google conferido; `fretemax-4b257` recusado, inclusive dentro de outro nome. |
| Acesso | federação (sem chave) quando as duas variáveis existem; senão a chave JSON; a credencial em uso vai para `GOOGLE_APPLICATION_CREDENTIALS` só depois da trava conferir e é apagada na limpeza. |
| Credencial (alternativa) | o JSON (com várias linhas) entra só como variável de ambiente; a trava confere `type`, chave privada, `project_id` igual ao projeto e o e-mail da conta; grava em arquivo temporário só para o dono (0600) e mascara nos logs os ids da chave. Nenhum valor é impresso. |
| `APP_SECRET_HOMOLOGACAO` | 32+ caracteres, numa linha; vai só para `functions/.env.<projeto>` no runner (as Functions assinam a cotação do frete com ele). |
| Entradas e segredos | nenhum `${{ }}` dentro de comando de terminal: tudo por variável de ambiente. |
| Travas da `main` | o fluxo usa sempre a cópia das travas da branch principal (checkout separado): a branch escolhida no botão não consegue afrouxá-las. |
| Node | recusa Functions com Node abaixo de 22 (o 20 foi desativado em 30/10/2026; o 22 será em 31/10/2027, pelo calendário do Google). |
| Regras e índices | com Firestore no alvo, a branch precisa ter `firestore.rules` e `firestore.indexes.json` válidos. O `firebase.json` do repositório não muda; os índices entram numa cópia temporária. |
| Sem `--force` | antes de publicar, a trava compara as Functions publicadas com as do código e recusa se alguma seria apagada; o próprio `firebase-tools`, sem `--force`, também recusa apagar. Apagar de propósito só com `permitir_exclusao = sim` (a lista sai no log). |
| Política de limpeza | sem `--force`, o `firebase-tools` encerra com erro **depois** de publicar se o projeto não tiver política de limpeza das imagens de build (caso do projeto novo). O fluxo define a política (`functions:artifacts:setpolicy --days 1`) antes e, no primeiro deploy, depois; só essa falha é tolerada, e nunca se o log tiver erro de alguma Function. |
| Conferência final | lista as Functions publicadas e falha se faltar alguma do código (98). |
| Limpeza | passo final com `if: always()` apaga credencial, `.env`, listas, log e configuração temporária, mesmo se algo falhar. |
| Versões | `firebase-tools` fixo em **16.0.1** (a produção instala a mais nova, 16.x desde 16/12/2026; as mensagens de que o fluxo depende foram conferidas no código da 16.0.1); actions fixadas por commit (SHA); token do GitHub só de leitura; checkouts sem guardar credencial; um deploy por vez. |

O CI tem o job "Fluxos do GitHub (actionlint)" (sintaxe, expressões e shellcheck de todos os fluxos; binário em versão fixa conferido pelo sha256).

### O merge do #61 não publica em produção
O `deploy.yml` de produção passou a ter um filtro de caminhos: só publica quando o push na `main` muda `fretemax-projeto-final/functions/**` ou `fretemax-projeto-final/firebase.json`. O GitHub usa a versão do fluxo que está no commit enviado e compara os arquivos mudados no push. O #61 muda só `.github/`, um teste e `firestore.indexes.json`, então **não dispara o deploy de produção**. Os testes travam o filtro.

Ressalva: a documentação do GitHub não fala, com todas as letras, do caso do push que altera o próprio arquivo do fluxo. Depois do merge, confere-se que nenhuma execução de "Deploy Cloud Functions" começou.

A Vercel refaz o build de produção da `main` a cada push. O #61 não muda nada do app, então o site publicado é o mesmo.

### Ordem para ligar a homologação
1. ~~Firebase: Blaze, Firestore, Storage, login Google, app web, VAPID~~ e ~~configuração web no Preview da `claude/homologacao`~~ (feitos em 31/12/2026).
2. Cloud Shell: `bash homologacao-gcloud.sh` (confere) e `--aplicar` (cria). Se ele pedir, `gcloud app create --region=southamerica-east1`.
3. GitHub: as variáveis `FIREBASE_WIF_PROVIDER`, `FIREBASE_CONTA_DEPLOY_HOMOLOGACAO` e `FIREBASE_PROJETO_HOMOLOGACAO`, e o segredo `APP_SECRET_HOMOLOGACAO`. Sem chave JSON.
4. Autorizar o merge do #61 (as travas da federação só valem depois que estiverem na `main`); conferir que o deploy de produção não rodou.
5. Rodar "Deploy homologação" na branch **`claude/homologacao`**, `functions,firestore`, `permitir_exclusao = nao`; conferir as 98 Functions, regras e índices no log.
6. Vercel: gerar a chave da conta da `api/` (comando no fim do script) e trocar o bloqueio de `FIREBASE_ADMIN_CREDENTIAL` da branch; `MERCADO_PAGO_ACCESS_TOKEN` com token **de teste**.
7. Contas Google de teste (uma por perfil) e o claim `admin` só na Torre de teste.
8. Repetir a matriz da seção 1 no preview e em um Android e um iPhone.

---

## 4. Conferência (31/12/2026)

### Branch a publicar
**`claude/homologacao`** = última etapa (`claude/ux-4c-perfil-pessoal`) + `main` mesclada. A cadeia não tinha o #35 (Functions em Node 22): a última etapa sozinha pediria Node 20, já desativado, e a trava recusa. A mesclagem só trouxe essa mudança. Testes: type-check sem erro novo, build, 666 unitários, 87 regras, 59 Functions, 194 integração.

### Auditoria do `deploy.yml` de produção
| Ponto | Hoje | Risco | Proposta (não aplicada, exceto o filtro) |
|---|---|---|---|
| Gatilho | todo push na `main` | qualquer merge republica as 98 Functions | **aplicado no #61**: filtro por `functions/**` e `firebase.json` |
| `--force` | sempre | apaga em produção a Function que sumir do código e aceita sozinho outras confirmações. Hoje o teste dos 98 exports protege. | tirar `--force` e usar a mesma conferência de exclusões da homologação. Risco: num projeto sem política de limpeza o deploy termina com erro; em produção ela já deve existir, porque o `--force` a cria. |
| Credencial | `echo '${{ secrets.FIREBASE_SERVICE_ACCOUNT }}' > /tmp/gcp_key.json` | segredo escrito dentro do comando; arquivo não é apagado (o runner é descartável; o GitHub mascara o valor nos logs) | ler por variável de ambiente, gravar com `umask 077` e apagar com `if: always()` |
| Versões | `npm install -g firebase-tools` (a mais nova) e `npm install` nas Functions | a versão muda sem aviso (a 16 entrou em 16/12/2026 sem ninguém escolher) | fixar o `firebase-tools` (16.0.1) e usar `npm ci` |
| Actions | `actions/checkout@v4`, `setup-node@v4` | etiqueta móvel | fixar por SHA |
| Permissões e concorrência | sem `permissions` nem `concurrency` | token com o padrão do repositório; dois merges seguidos publicam ao mesmo tempo | `contents: read`; um deploy por vez |
| Diagnóstico | imprime `package.json` e listas de pacotes | só ruído (sem segredo) | remover |

Essas mudanças alteram o deploy de produção. Vão num PR próprio, só depois de aprovação, e são conferidas no primeiro merge que mexer nas Functions.

### Achados da Vercel (registrados; nada foi alterado em produção)
1. **Os previews usam a credencial de administrador do Firebase de produção e o token do Mercado Pago de produção.** Qualquer preview pode gravar no banco de produção e criar cobrança real. O script fecha isso para a branch de homologação; nos outros previews o risco continua até a separação geral no painel.
2. **O segredo do webhook do Mercado Pago está como `MP_WEBHOOK_SECRET`, mas o código lê `MERCADO_PAGO_WEBHOOK_SECRET`.** A conferência de assinatura da etapa 0.5 não está ligada em produção. A correção é cadastrar o nome certo em Production; precisa de autorização.
3. `MP_ACCESS_TOKEN`, `VITE_FIREBASE_PROJECT_ID` e `VITE_GEMINI_API_KEY` não são lidos pelo código.
4. Os previews pedem login da Vercel (`all_except_custom_domains`).

### Separação do Preview
Substituída pela criação de variáveis presas à branch (seção 3, Vercel): nenhuma variável existente é alterada.

### Custo
O projeto novo nasce no plano gratuito (Spark). **Cloud Functions e o bucket padrão do Storage exigem o Blaze** (pago por uso). Com tráfego de teste, o uso costuma ficar na cota gratuita do Blaze; mesmo assim, crie o alerta de orçamento. As imagens de build têm um pequeno custo de armazenamento, que a política de limpeza de 1 dia reduz.
