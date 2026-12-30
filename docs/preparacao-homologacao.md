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
`.github/workflows/deploy-homologacao.yml`: só roda por botão, pede a palavra `HOMOLOGACAO` e recusa o projeto `fretemax-4b257`. Usa os segredos `FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO` e `APP_SECRET_HOMOLOGACAO` (as Functions assinam a cotação do frete com ele; diferente do de produção) e a variável `FIREBASE_PROJETO_HOMOLOGACAO`. O `deploy.yml` de produção não foi alterado.

O GitHub só mostra o botão de um fluxo que esteja na `main`. Por isso o arquivo vai sozinho para a `main` num PR mínimo (ele não roda em push e não toca em produção). Ao rodar, escolhe-se a **branch** a publicar (por exemplo, a da última etapa): o código publicado é o dessa branch.

### Ordem para ligar a homologação
1. Criar o projeto e o bucket; ligar o login Google; incluir os domínios dos previews.
2. Cadastrar o segredo e a variável no GitHub; rodar "Deploy homologação" com `functions,firestore`.
3. Cadastrar as variáveis do Preview na Vercel; abrir um preview novo.
4. Criar as contas de teste e o claim `admin` da Torre de teste.
5. Repetir a matriz da seção 1 no preview e em um Android e um iPhone.
