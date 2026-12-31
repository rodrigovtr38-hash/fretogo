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

## 3. Ambiente de homologação: o que conferir

| Item | Onde | Situação |
|---|---|---|
| Projeto Firebase separado | Console do Firebase | **criar** (responsável) |
| Variáveis do app no **Preview** da Vercel | `VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`, `VITE_FB_STORAGE_BUCKET`, `VITE_FB_MESSAGING_SENDER_ID`, `VITE_FB_APP_ID`, `VITE_FIREBASE_VAPID_KEY`, `VITE_GOOGLE_MAPS_API_KEY` | código pronto; **cadastrar** com os valores do projeto de homologação, só no ambiente Preview |
| `api/` (Vercel) no Preview | `FIREBASE_ADMIN_CREDENTIAL` (da homologação), `MERCADO_PAGO_ACCESS_TOKEN` (**de teste**), `MERCADO_PAGO_WEBHOOK_SECRET`, `PUBLIC_APP_URL`/`APP_BASE_URL` | **cadastrar** |
| Authentication | provedor Google ligado; domínios autorizados com o domínio dos previews da Vercel | **configurar** |
| Firestore | regras do repositório e `firestore.indexes.json` (os dois índices compostos conhecidos; em produção os índices continuam só no painel) | publicar pelo fluxo `deploy-homologacao.yml`; índice que faltar aparece no log com o link para criar |
| Storage | o app não usa o Storage pelo navegador para documentos e fotos (tudo pelo Admin SDK); regra padrão negando tudo basta | criar o bucket |
| Cloud Functions | 98 exports; `APP_SECRET` e, se for usar, `GEMINI_API_KEY` e `GOOGLE_MAPS_API_KEY` no ambiente das Functions da homologação | publicar pelo fluxo `deploy-homologacao.yml` |
| Mercado Pago | credencial e usuários **de teste**; webhook apontando para o preview | **criar** (responsável) |
| Contas fictícias | as cinco do demo (`*-demo@exemplo.test`) recriadas na homologação; claim `admin` só na conta da Torre de teste | depois do deploy |
| Dados | nunca copiar dados de produção | regra |

### Fluxo de publicação na homologação
`.github/workflows/deploy-homologacao.yml`, com as travas em `.github/scripts/homologacao.mjs` (testes em `tests/unit/workflow-homologacao.test.ts`). O `deploy.yml` de produção não foi alterado.

| Trava | Como funciona |
|---|---|
| Só por botão | `workflow_dispatch`; nunca em push, PR ou agenda. Pede a palavra `HOMOLOGACAO`. |
| Projeto | vem só da variável `FIREBASE_PROJETO_HOMOLOGACAO`; formato de id do Google conferido; `fretemax-4b257` recusado, inclusive dentro de outro nome. |
| Credencial | o JSON (com várias linhas) entra só como variável de ambiente; a trava confere `type`, chave privada, `project_id` igual ao projeto e o e-mail da conta; grava em arquivo temporário só para o dono (0600) e mascara nos logs os ids da chave. Nenhum valor é impresso. |
| `APP_SECRET_HOMOLOGACAO` | 32+ caracteres, numa linha; vai só para `functions/.env.<projeto>` no runner (as Functions assinam a cotação do frete com ele; diferente do de produção). |
| Entradas e segredos | nenhum `${{ }}` dentro de comando de terminal: tudo por variável de ambiente. |
| Travas da `main` | o fluxo usa sempre a cópia das travas da branch principal (checkout separado): a branch escolhida no botão não consegue afrouxá-las. |
| Regras e índices | com Firestore no alvo, a branch precisa ter `firestore.rules` e `firestore.indexes.json` válidos. O `firebase.json` do repositório não muda; os índices entram numa cópia temporária. |
| Sem `--force` | antes de publicar, a trava compara as Functions publicadas com as do código e recusa se alguma seria apagada; o próprio `firebase-tools`, sem `--force`, também recusa apagar. Apagar de propósito só com `permitir_exclusao = sim` (a lista sai no log). |
| Política de limpeza | sem `--force`, o `firebase-tools` encerra com erro **depois** de publicar se o projeto não tiver política de limpeza das imagens de build (caso do projeto novo). O fluxo define a política (`functions:artifacts:setpolicy --days 1`) antes e, no primeiro deploy, depois; só essa falha é tolerada, e nunca se o log tiver erro de alguma Function. |
| Conferência final | lista as Functions publicadas e falha se faltar alguma do código. |
| Limpeza | passo final com `if: always()` apaga credencial, `.env`, listas, log e configuração temporária, mesmo se algo falhar. |
| Outros | actions fixadas por commit (SHA); token do GitHub só de leitura; checkouts sem guardar credencial; um deploy por vez; `firebase-tools` na mesma versão dos testes (15.40.0). |

O CI ganhou o job "Fluxos do GitHub (actionlint)", que confere sintaxe, expressões e os comandos (shellcheck) de todos os fluxos; o binário é baixado numa versão fixa e conferido pelo sha256.

O GitHub só mostra o botão de um fluxo que esteja na `main`. Por isso o fluxo, as travas, o teste, o arquivo de índices e o job novo do CI vão para a `main` num PR mínimo ([#61](https://github.com/rodrigovtr38-hash/fretogo/pull/61)). Ao rodar, escolhe-se a **branch** a publicar (por exemplo, a da última etapa): o código publicado é o dessa branch. Para exigir que uma pessoa aprove cada execução, configure revisores no ambiente `homologacao` (Settings, Environments).

### Ordem para ligar a homologação
1. Criar o projeto e o bucket; ligar o login Google; incluir os domínios dos previews.
2. Cadastrar os dois segredos e a variável no GitHub; rodar "Deploy homologação" com `functions,firestore`, na branch da última etapa.
3. Cadastrar as variáveis do Preview na Vercel; abrir um preview novo.
4. Criar as contas de teste e o claim `admin` da Torre de teste.
5. Repetir a matriz da seção 1 no preview e em um Android e um iPhone.

---

## 4. Estado da configuração (31/12/2026)

Projeto criado pelo responsável: **`fretogo-homologacao`** (número `1019790136177`, nome "FRETOGO Homologacao").

### O que foi conferido
| Item | Situação |
|---|---|
| Branch a publicar | **`claude/homologacao`** = última etapa (`claude/ux-4c-perfil-pessoal`) + `main` mesclada. A cadeia não tinha o #35 (Functions em Node 22): publicar a última etapa pediria **Node 20, desativado no Cloud Functions em 30/10/2026**. A trava do fluxo agora recusa Node abaixo de 22. A mesclagem só trouxe essa mudança, e os testes passam (659 unitários, 87 regras, 59 Functions, 194 integração). |
| Fluxo no GitHub | o botão só existe depois do merge do #61; o proxy desta sessão não acessa segredos, variáveis, ambientes nem o disparo de fluxos (o responsável cadastra e clica). |
| Produção no fluxo | `fretemax-4b257` recusado no projeto, na credencial e no e-mail da conta de serviço. |
| Vercel | projeto `fretogo`, raiz `fretemax-projeto-final`, produção na `main`. **Todas as 13 variáveis compartilhadas valem para Preview e Production ao mesmo tempo**, com valores de produção. O mapa está no script `scripts/vercel-homologacao.mjs` (simulação por padrão). |
| Login no app | fora do demo, só Google. Cada perfil de teste precisa de uma conta Google própria. |
| Previews | protegidos pela Vercel (login da Vercel exigido; `all_except_custom_domains`). Os testes automáticos só entram com acesso liberado. |

### Achados que afetam produção (registrados; nada foi alterado em produção)
1. **Os previews usam a credencial de administrador do Firebase de produção e o token do Mercado Pago de produção.** Qualquer preview pode gravar no banco de produção e criar cobrança real. A separação do item seguinte fecha isso.
2. **O segredo do webhook do Mercado Pago está como `MP_WEBHOOK_SECRET` na Vercel, mas o código lê `MERCADO_PAGO_WEBHOOK_SECRET`.** A conferência de assinatura da etapa 0.5 não está ligada em produção. A correção é cadastrar o nome certo em Production; precisa de autorização.
3. `MP_ACCESS_TOKEN`, `VITE_FIREBASE_PROJECT_ID` e `VITE_GEMINI_API_KEY` não são lidos pelo código.
4. O `deploy.yml` de produção imprime o segredo dentro do comando (veja o #61).

### Separação do Preview (`scripts/vercel-homologacao.mjs`)
1. Tira o ambiente "preview" das 13 variáveis compartilhadas. Elas continuam em Production com o mesmo valor, e o script confere isso no fim.
2. Cria só em Preview os 8 valores da configuração web da homologação. Três são fixos (projeto, `authDomain` e remetente = número do projeto); quatro vêm do console (`apiKey`, `appId`, bucket e chave VAPID pública). São identificadores públicos, que vão no build do navegador.
3. Segredos de servidor entram pelo painel, só em Preview: `FIREBASE_ADMIN_CREDENTIAL` (da homologação) e `MERCADO_PAGO_ACCESS_TOKEN` (de **teste**).

Rodar: `NODE_USE_ENV_PROXY=1 node scripts/vercel-homologacao.mjs` (simulação) e, com os `HML_*`, `--aplicar`.

### Custo
O projeto novo nasce no plano gratuito (Spark). **Cloud Functions e o bucket padrão do Storage exigem o plano Blaze** (pago por uso). Com tráfego de teste, o uso costuma ficar dentro da cota gratuita do Blaze. Mesmo assim, criar um alerta de orçamento antes. Há um pequeno custo de armazenamento das imagens de build, que a política de limpeza de 1 dia do fluxo reduz.

