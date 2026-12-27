# FRETOGO: diagnóstico e plano único (26/12/2026)

Ponto de entrada para retomar o projeto. Junta num lugar só o estado real, a arquitetura, o modelo comercial, as três modalidades, o que falta e o caminho até o domínio oficial. Os detalhes continuam nos documentos citados.

Legenda: **CONFIRMADO** (visto no código, no GitHub, no domínio ou em página pública nesta data) · **PROPOSTA** (ainda não aprovado) · **DEPENDE DE DECISÃO** (sua, do jurídico ou do contador).

Nada foi mesclado, publicado ou alterado em painel para produzir este documento.

## 1. Estado atual (CONFIRMADO em 26/12/2026)

| Item | Situação |
|---|---|
| `main` | `2fb04e7` (12/10/2026). Sem mudança desde o diagnóstico de 23/12 |
| Produção (Vercel) | Último deploy `Production`: `2fb04e7`. O domínio entrega esse build (título "Plataforma Inteligente de Fretes", pacote `index-Db3XmX6l.js`, só as 12 rotas antigas) |
| Domínio | `fretogo.com.br` redireciona (307) para `www.fretogo.com.br`; os dois na Vercel |
| Projeto Vercel | `fretogo`, Root Directory `fretemax-projeto-final`, produção = `main` (os 100 deploys `Production` registrados são todos commits da `main`) |
| Aplicações no repositório | Uma só: `fretemax-projeto-final/` (app, `api/` da Vercel e `functions/`) |
| PRs | 34 abertos, 0 mesclados, 0 fechados. Cadeia linear: cada branch contém a anterior; o #1 parte da `main` |
| CI | Verde nos 34 PRs |
| Vercel Preview | Pronto em 33 PRs. O #20 (renomear pasta, rascunho) falha de propósito |
| Versão mais nova | `70ddf4d` (PR #34): 39 commits e cerca de 220 arquivos à frente da `main` |
| Cloud Functions | Produção: 32. Versão nova: 64, com as 32 de produção entre elas (nenhuma é apagada pelo `--force` do `deploy.yml`) |
| Regras do Firestore | As de produção são as da `main`. As novas só valem depois de publicadas à mão (o CI nunca publica regras) |

**Por que o domínio mostra a versão antiga**
- O processo é: código → commit → branch → PR (CI e Preview) → **merge na `main`** → deploy de produção da Vercel e `deploy.yml` das Functions → publicação manual das regras.
- Todo o trabalho parou no merge, que depende da sua autorização. Não é erro de configuração da Vercel nem do DNS.

## 1.1 Auditoria da Vercel pela API (26/12/2026, só leitura)
- **Acesso**: token salvo no ambiente desta sessão, limitado ao time `rodrigovtr38-9391s-projects`. Lê o projeto, os domínios e os deploys; a conta e a lista de times respondem "não encontrado" ou "recusado" (token de time).
- **Projeto `fretogo`**: framework Vite, Root Directory `fretemax-projeto-final`, Node 24, build `CI=false vite build`, ligado a `rodrigovtr38-hash/fretogo` com **branch de produção `main`**.
- **Domínios**:
  - `www.fretogo.com.br` (principal);
  - `fretogo.com.br` (redireciona para `www`);
  - `fretemax-snowy.vercel.app`.
  - Os três estão verificados e no mesmo projeto.
- **Último deploy de produção**: 12/10/2026, `main`, `2fb04e7`, READY. Nenhum depois disso.
- **Previews**: 34 branches com Preview; 33 READY e 1 ERROR (o #20, esperado). O mais novo é o `6d2ceb2` (PR #34).
- **Variáveis** (só nomes):
  - Firebase (`VITE_FB_*`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_VAPID_KEY`, `FIREBASE_ADMIN_CREDENTIAL`);
  - Mercado Pago (`MERCADO_PAGO_ACCESS_TOKEN`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`);
  - `VITE_GEMINI_API_KEY`;
  - `VITE_GOOGLE_MAPS_KEY`.
- **Achados**:
  - **V1, Previews ligados à produção**: as variáveis do Firebase e do Mercado Pago valem para Production **e** Preview. Todo Preview grava no Firestore real e usa o token real do Mercado Pago. Nos Previews: só contas de teste e nenhum pagamento. Para a homologação (E7), criar variáveis de Preview apontando para um projeto de teste (exige sua aprovação).
  - **V2, segredo do webhook com outro nome**: o código do PR #11 lê `MERCADO_PAGO_WEBHOOK_SECRET`; na Vercel existe `MP_WEBHOOK_SECRET`. Depois do merge do #11, a conferência da assinatura fica desligada, como é hoje (nada quebra). Para ligar, criar `MERCADO_PAGO_WEBHOOK_SECRET` com o mesmo valor (ação sua, no painel).
  - **V3, Maps sem chave nos Previews**: `VITE_GOOGLE_MAPS_KEY` só existe em Production. Nos Previews o mapa e a busca de cidade (perfil do prestador, vagas de ajudante) não funcionam; em produção, sim.
  - **V4, VAPID presente**: `VITE_FIREBASE_VAPID_KEY` já existe nos dois ambientes (pendência do Grupo 2 resolvida).
- **Firebase**: esta sessão não tem login do Google (`gcloud` e `firebase` sem conta). O login oficial do `gcloud` aqui exigiria colar no chat um código de autorização, o que não é seguro. As duas consultas do Grupo 1 continuam para rodar no seu computador (`integracao.md`) ou numa sessão do Claude Code aberta nele.
- **F-REGRAS, sinal a conferir no painel**: uma leitura sem login de uma coleção inexistente do Firestore de produção respondeu 200, e não "permissão negada". O `firestore.rules` da `main` nega tudo o que não está listado. **Isso sugere que as regras publicadas no painel são diferentes das do repositório.** Não fiz nenhuma outra chamada. Conferir em Console do Firebase → Firestore → Regras, antes de publicar as regras do Grupo 1.

## 1.2 Verificações do Grupo 1 (feitas pelo responsável em 26/12/2026)

| Verificação | Resultado | Conclusão |
|---|---|---|
| Categorias dos motoristas (`auditar-categorias-motoristas.mjs`) | 17 cadastros: 16 aprovados, 1 rejeitado; nenhum aprovado impedido de aceitar depois do PR #3 | ✅ Libera o #3 |
| Permissão da Torre (`permissoes-admin.mjs consultar`) | A conta consultada não tem `admin` nem `isQA` | ✅ Não bloqueia: o PR #4 continua aceitando o identificador antigo da Torre (o mesmo que a `main` usa hoje). Conceder o `admin` fica para antes de retirar o acesso antigo, com sua aprovação |
| Regras publicadas | Console mostra regras que bloqueiam leitura e gravação | ⚠ Falta conferir o texto completo contra o `firestore.rules` da `main` **antes de publicar as regras do Grupo 1** (o sinal F-REGRAS da §1.1 segue sem explicação) |
| Índice do watchdog | Os dois índices de `fretes` estão ativos; o principal tem `status`, `dispatchStatus` e `ofertaExpiraEm` | ✅ Libera o #3 |

**Grupo 1 tecnicamente liberado para os merges.** Eles não publicam regras. A publicação das regras continua condicionada à conferência do texto publicado e à sua autorização.

## 1.3 Visão por perfil (CONFIRMADO no código da branch do PR #34)

**Base comum a todos**
- Uma conta Google.
- `/entrar` faz o login e chama `registrarUsuario`, que cria ou atualiza `usuarios/{uid}`.
- `/inicio` mostra as atividades da pessoa.
- Um PWA só; push por aparelho (`dispositivos`).
- Documentos privados: o envio passa por `enviarDocumentoVerificacao` e grava em `verificacoes/{uid}/`. Só a Torre lê, por `lerDocumentoVerificacao`, que fica auditado.

| | Empresa | Transportador com veículo próprio (M1) | Motorista sem veículo (M2) | Ajudante |
|---|---|---|---|---|
| **Conta e cadastro** | `/empresa/nova` em 4 passos (dados, CNPJ ou CPF com dígito conferido, endereço, capacidades); `organizacoes/{id}` + `membros` | `/motorista` com login próprio e cadastro antigo `DriverCadastro.tsx` → `motoristas_cadastros/{uid}` (preservado) | `/perfil/motorista-sem-veiculo` → `motoristas_sem_veiculo/{uid}` (CNH, validade, EAR, experiência, região, dias) | `/perfil/prestador` → `prestadores/{uid}` (atividades, região, raio, dias e horários, transporte, alimentação, autônomo ou por empresa) |
| **Documentos** | Cartão CNPJ, contrato social, comprovante (sugeridos) | Foto da CNH, CRLV, selfie (URLs antigas, não migradas) | Foto da CNH, obrigatória para valer | Documento com foto, comprovante, certificados (sugeridos) |
| **Quem aprova** | Torre (`decidirVerificacao`) | Torre (`decidirCadastroMotorista`) | Torre aprova a CNH | Torre aprova o cadastro |
| **Permissões** | Dono: tudo. Gestor: editar e publicar. Operador: publicar. Financeiro: só consulta | Aprovado + categoria compatível | CNH conferida e válida; categoria e EAR que o veículo exige | Aprovado + atividade + raio + turno |
| **Painel ou feed** | `/empresa/:id`: Publicar oportunidade, Minhas oportunidades, Minha frota, Meus motoristas, Fretes para minha frota, Vagas de motorista, Ajudantes, Equipe, Dados, Configurações | `/motorista`: feed por categoria, aceite, PIN, GPS, chat, entrega | `/vagas/motorista` | `/vagas/ajudante` |
| **Fluxo** | Publica, recebe e decide, acompanha | Aceita o frete → coleta (PIN) → viagem (GPS) → entrega (PIN) → liquidação pela Torre | Candidata-se → selecionado → confirma → vê o endereço | Candidata-se → selecionado → confirma → vê o endereço |
| **Modelo comercial** | Paga o frete antes (A); nas vagas, nada ainda (B, E5) | **A: por viagem.** Taxa 20%/15% descontada (hoje) | **B: por período.** Sem valor nem taxa (E5) | **B: por período.** Diária informativa, sem taxa (E5) |
| **Falta** | Contrato, presença, conclusão, avaliação, financeiro por mercado | Feed sem dados pessoais do cliente (F2.1), filtros (F2.2), mural com propostas, RNTRC (jurídico) | Contrato, check-in e check-out, conclusão, avaliação, pagamento | O mesmo do M2 + equipe da empresa prestadora |

A frota da empresa (M3) usa as telas de Minha frota, Meus motoristas e Fretes para minha frota, sempre no motor A. O motorista da frota executa o frete no `/motorista` e ainda precisa do cadastro de transportador (I1).

**Torre (`/admin`)**: abas antigas (mapa, fretes, PIN, exceções, liquidação). A aba "Frota" mostra a fila única de cadastros: motoristas, prestadores, empresas, veículos e CNH do motorista sem veículo, com aprovação, recusa com motivo e histórico.

**Páginas públicas** (Grupo 4): `/`, `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, `/ajuda` e `/cookies`, com `sitemap.xml` e `robots.txt`.

## 1.4 Plano até o lançamento, com critério de validação de cada etapa

| # | Etapa | Entrega | Validação (pronto quando) |
|---|---|---|---|
| 1 | Grupo 1 (#1→#4) | Base, segurança das regras (no código), Functions corrigidas, Torre por permissão | CI verde na `main`; deploy das Functions sem exclusão; Torre entra no `/admin`; motorista aprovado aceita frete compatível; frete de teste do QA com PIN na coleta e na entrega |
| 1b | Regras do Grupo 1 | Publicar o `firestore.rules` da `main` | Texto publicado conferido antes; depois, `/cliente`, `/motorista` e `/admin` funcionam e uma leitura sem login é negada |
| 2 | Grupo 2 (#5→#11) | Cadastro único, `/entrar`, `/inicio`, PWA, empresa, prestador, frete da empresa, pagamentos A1–A5 | Login Google no domínio; `/inicio` com atividades; criar empresa; publicar frete como empresa; pagamento de teste aprovado e recusado com nova tentativa; webhook 200; push em Android e iPhone; regras publicadas |
| 3 | Grupos 3 e 4 (#12→#23) | Nova Home e páginas públicas no domínio | Título novo em `www.fretogo.com.br`; cookies; páginas com título próprio; AdSense só com consentimento; sitemap com 8 páginas |
| 4 | Grupos 6 e 7 (#24→#34) | Capacidades, frota, vagas de motorista e de ajudante, Publicar oportunidade | Empresa de teste publica nas três modalidades; cada conta de teste vê só o seu feed; Torre aprova veículo e CNH; regras publicadas |
| 5 | Pasta (substitui o #20) | Nome `fretogo-app` e Root Directory | Build de produção verde no mesmo minuto da troca |
| 6 | E4 (branches) | `/profissional`; contrato sobre a candidatura confirmada; check-in e check-out com local e foto; conclusão; avaliação; F2.1; F2.2; T6b (I1) | Emulador: ciclo vaga → contrato → presença → conclusão → avaliação para M2 e ajudante; o motorista não lê o telefone do cliente antes do aceite (teste de regras) |
| 7 | E5 (depende de CM1–CM9) ⚠ | Valor e taxa por fora nas vagas, cobrança da empresa, liberação, cancelamento, estorno, extrato por mercado, piso ANTT, repasse da frota | Mercado Pago de teste: valor do profissional e taxa em lançamentos separados; fretes antigos intactos; nenhum valor real movimentado |
| 8 | E6 | Telas antigas no tema novo, notificações, suporte configurável com atendimento humano, desempenho | Nenhuma tela no tema escuro antigo; Lighthouse ≥ 90 em desempenho e acessibilidade nas páginas públicas; telefone de suporte fora do código |
| 9 | E7 homologação | Projeto Firebase de teste com variáveis de Preview próprias (V1); contas simuladas dos 4 perfis + Torre; os 23 cenários do `FRETOGO_TEST_PLAN.md`; aparelhos reais | Os 23 cenários aprovados no celular e no computador; nenhum problema crítico ou alto aberto; relatório de segurança |
| 10 | Lançamento | Últimos merges, regras, variáveis de produção e comunicação | Critério final do `FRETOGO_MASTER_PLAN.md` §5 |

As etapas 6 a 8 podem andar nas branches enquanto os merges 1 a 5 acontecem.


## 1.5 Auditoria das regras do Firestore (27/12/2026, depois do Grupo 1)

**Publicado hoje em produção:** `allow read, write: if false` para tudo (informado pelo responsável). O app em produção (`/cliente`, `/motorista`, `/admin`) não lê nem grava o Firestore pelo navegador; só as Cloud Functions (Admin SDK) funcionam.

**Na `main` (`47855b4`, 193 linhas, testes 52/52):**

| Coleção | Quem lê | Quem grava pelo app | Perfil |
|---|---|---|---|
| `motoristas_cadastros/{uid}` | o próprio motorista, Torre, QA | criar só como `pendente`, sem campos de privilégio; editar sem mudar status/score | Transportador (M1) |
| `motoristas_online/{uid}` | o próprio motorista, Torre, QA | o próprio motorista e a Torre | Transportador |
| `fretes/{id}` | cliente dono, motorista do frete, motorista **aprovado** no feed (pago e disponível), Torre, QA | ninguém cria; o motorista só grava GPS/heartbeat; Torre e QA sem campos de liquidação | Empresa/cliente, transportador, Torre |
| `fretes/{id}/secrets` | cliente dono, Torre, QA | ninguém | PINs |
| `fretes/{id}/chat` | participantes do frete | participantes, com regras de autor | Cliente e motorista |
| `ofertas/{id}` | o motorista da oferta | o motorista da oferta (resposta) | Transportador |
| `analytics_demand` | Torre, QA | ninguém | Torre |
| todo o resto | ninguém | ninguém | — |

- **O que a `main` cobre:** tudo o que o app atual usa, menos `clientes/{uid}` (conflito conhecido, falha silenciosa já existente) e `analytics_ia_logs` (serviço antigo de matching, sem uso comprovado na 0.4).
- **Recomendação R0:** publicar o `firestore.rules` da `main`. Isso devolve o funcionamento do app atual com as proteções F1, F4 e F5. Depende de aprovação específica.
- **Coleções que ainda não estão na `main`:** `usuarios`, `organizacoes` (+ `membros`, `veiculos`, `motoristas`), `organizacoes_documentos`, `prestadores`, `verificacoes`, `auditoria_cadastro`, `dispositivos`, `frota_placas`, `motoristas_sem_veiculo`, `vagas` (+ `privado`), `candidaturas`. Estão no fim da cadeia (#34, 345 linhas). Cada grupo que entrar na `main` traz as suas regras e pede nova publicação, sempre depois dos testes do grupo.
- **Por perfil, no fim da cadeia:**
  - **Empresa:** lê a própria organização e a equipe; dados privados de outra organização, nunca.
  - **Transportador:** feed só de fretes pagos e compatíveis, se aprovado.
  - **Motorista sem veículo:** só o próprio cadastro e vagas abertas da atividade `motoristaSemVeiculo`.
  - **Ajudante:** só vagas abertas da atividade `prestador`, endereço exato só depois de selecionado.
  - **Torre:** lê as filas e documentos por função auditada.
  - **QA:** não lê as coleções do cadastro único.

## 1.6 Telas do app da PX (conta do responsável, 27/12) × FRETOGO

Fonte: capturas da conta de ajudante do responsável. Dados pessoais das capturas não são reproduzidos. Padrões funcionais apenas; marca, textos e visual não são copiados.

| Tela ou recurso da PX (observado) | FRETOGO no fim da cadeia (#34) | Situação |
|---|---|---|
| Menu inferior: Contratos, Meu contrato, Loja, Cursos | `/vagas/ajudante` e `/perfil/prestador`, sem menu inferior próprio | PARCIAL: menu inferior por atividade na E4 (sem loja) |
| Feed com filtros: dias da semana, início do turno, duração, hoje ou amanhã, com bônus, região, atividade, segmento, esforço; ordenar e buscar | Feed de vagas elegíveis (atividade, raio, disponibilidade) sem filtros na tela | PARCIAL: filtros, ordenação e busca na E4 |
| Cartão: diária, total, datas, "dorme em casa", cidade e horário, função, segmento, atividade | Cartão com diária, total, datas, turno e cidade | PARCIAL: faltam segmento, esforço e pernoite |
| Detalhe do contrato: valores (base e final "definido pela empresa"), início e fim, calendário, local aproximado com círculo e aviso "exato após seleção", nota e diferenciais da empresa, atividades, esforço físico, itens de segurança, "Me candidatar" fixo | Detalhe com diária, total, dias, turno, atividades, EPIs, alimentação, transporte; endereço só em `privado/local` | PARCIAL: faltam mapa aproximado, diferenciais e nota da empresa, esforço, botão fixo |
| "Alta chance de ser selecionado" | — | AUSENTE: avaliar depois de haver histórico (não inventar o critério) |
| Preferências: locomoção (6 opções, várias), refeição (3), disponibilidade semanal (dias, diurno/noturno, tanto faz), distância (0 a 3.000 km), duração (1–7, 8–15, 16–25, 26–45 dias, tanto faz) | Perfil do prestador: funções, região e raio, dias, transporte (3), alimentação (3) | PARCIAL: ampliar transporte, incluir duração e turno preferido |
| Minha conta: foto, telefone, contato de emergência, e-mail, endereço, chave Pix (mascarada), **excluir minha conta** | Nome, e-mail e telefone; sem Pix, emergência ou exclusão | PARCIAL: exclusão de conta é obrigação LGPD (E4); Pix só na E5 |
| "Destaque seu perfil (6/7)": lista do que falta (comprovante, notificações, Pix, foto, curso, preferências, telefone secundário) | — | AUSENTE: lista de completude na E4 (sem curso) |
| Nota (estrelas), nível e pontos, conquistas | — | Nota: E4 (depois da conclusão). Nível e pontos: fora do escopo do lançamento |
| Documentos, certificados | Envio de documentos para a Torre (1.4); certificado como tipo de documento | EXISTENTE (cadastro), PARCIAL (certificados) |
| Assistente de suporte com "resolvido / não resolvido" e avaliação | Ajuda pública com busca; WhatsApp configurável pendente (UX-6) | PARCIAL: assistente com base de respostas e avaliação na E6 |
| Academia (cursos NR-06, NR-20, DSS) | — | Fora do escopo do lançamento |
| Loja | — | Não será feito (decisão do responsável) |
| Valor base + bônus (total maior que a diária) | Remuneração só informativa, sem bônus | PROPOSTA: bônus como campo opcional da vaga, com a taxa da E5 |

## 1.7 Sequência de execução até o lançamento (atualizada em 27/12)

| Passo | Conteúdo | Depende de | Aprovação | Vercel / domínio |
|---|---|---|---|---|
| R0 | Publicar as regras da `main` | auditoria 1.5 | **sua, específica** | O app atual volta a funcionar no domínio |
| G2 | PRs #5 a #11: cadastro único, `/entrar` e `/inicio`, PWA único, área da empresa, prestador e Torre, empresa nos fretes, correções A1–A5 | R0 recomendado | um merge por vez | Domínio passa a ter `/inicio`, `/empresa`, `/perfil/prestador`; A1–A3 corrigidos. Exige publicar as regras do G2 |
| G3 | #12 a #19, #21 a #23 (UX, cookies, Home nova, páginas comerciais); #20 fica de fora | G2 | um merge por vez | **Home nova no domínio oficial** |
| G4 | #24 a #34: capacidades, cadastros em passos, frota, motorista sem veículo, fretes para a frota, ajudantes e "Publicar oportunidade" | G3 | um merge por vez | Três modalidades no domínio; regras do G4 publicadas |
| E4 | Experiência profissional no nível da PX: menu inferior por atividade, filtros e cartões do feed, detalhe da vaga com mapa aproximado, preferências ampliadas, completude do perfil, exclusão de conta, "Meu contrato" (confirmação, check-in e check-out com foto e localização, conclusão), avaliação nas duas direções | G4 (pode começar em branch antes) | técnica: autonomia | Previews por PR |
| E5 | Financeiro das contratações por período (valor do profissional + taxa FRETOGO + total), cobrança pelo Mercado Pago, repasse, nota fiscal | decisões CM1 a CM9, jurídico e contador | **sua, por decisão** | Só sandbox até a aprovação |
| E6 | Notificações por evento, assistente de suporte com base de respostas, atendimento humano configurável pela Torre | E4 | técnica | Previews |
| E7 | Homologação completa (aparelhos, ponta a ponta das três modalidades, segurança) e lançamento | E4 a E6 | **sua** | Domínio oficial |

Critério de cada passo: CI verde, Functions publicadas sem exclusão, Vercel READY, regras do passo publicadas e testadas, smoke test das rotas antigas (`/cliente`, `/motorista`, `/admin`) e roteiro do passo executado por você no celular.


## 1.8 Auditoria visual dos perfis (27/12/2026, ambiente de demonstração)

Feita com `npm run demo` + `scripts/demo-tour.mjs` no fim da cadeia (#34 + E4-0): 20 telas em 5 perfis, todas abrindo com dados reais gerados pelas funções.

**Funciona de ponta a ponta (com dados):**
- `/inicio` por atividade;
- área da empresa (painel, publicar oportunidade, vagas de motorista, ajudantes, frota, motoristas da frota, oportunidades, equipe);
- `/cliente` com "Publicar como" a empresa;
- perfil e feed do motorista sem veículo (candidatura enviada);
- perfil e feed do ajudante (candidatura enviada, distância calculada);
- painel do transportador;
- Torre.

**Problemas encontrados (prioridade):**

| # | Problema | Evidência | Correção |
|---|---|---|---|
| X1 | Três estilos visuais nas áreas logadas: escuro com ciano (novas telas), claro "Painel Embarcador" (`/cliente`) e o design system marinho e amarelo só nas páginas públicas | capturas `empresa-*`, `empresa-11-cliente` | **Corrigido na UX-3** para as áreas novas (empresa, perfis, feeds, `/inicio`, `/entrar`): tema claro marinho e amarelo. `/cliente`, `/motorista` e `/admin` mantêm o visual antigo de propósito (pagamento, viagem e Torre ficam para quando forem tocados) |
| X2 | O botão flutuante "FTI Online" cobre botões e textos em todas as telas | todas as capturas | **Corrigido na UX-3**: o FTI aparece só em `/cliente`, `/motorista` e `/admin` (`mostrarSeloFTI`), onde ele já existia; o assistente de verdade é da E6 |
| X3 | `/inicio` do profissional mostra "Contratar frete" e "Cadastrar minha empresa" no mesmo peso da atividade dele | `ajudante-01`, `motorista-sem-veiculo-01` | **Corrigido na UX-3**: atividades e empresas primeiro; "Contratar frete" e "Trabalhar com o FRETOGO" em "Outras opções", recolhido (`separarGruposDoInicio`) |
| X4 | Sem menu inferior por atividade (a PX usa Contratos / Meu contrato / Perfil) | todas | **Corrigido na UX-3**: menu inferior por área (`menuDaArea`): ajudante, motorista sem veículo, frotas da pessoa e empresa |
| X5 | `/motorista` ficava em "Iniciando cockpit de voo..." para sempre se a leitura do cadastro falhasse (hoje acontece em produção, com o bloqueio total) | `Motorista.tsx`, `onSnapshot` sem tratamento de erro | **Corrigido no E4-0**: tela "Não conseguimos carregar seu cadastro" com "Tentar de novo" |
| X6 | Previews da Vercel não mostram os fluxos novos (Firebase de produção) | §1.1 V1, regras publicadas | Projeto Firebase de homologação para Preview (decisão do responsável) |

## 1.9 Caminho revisado (27/12/2026)

1. **E4-0 (este PR):** ambiente de demonstração, tour visual e correção do X5. Sem efeito em produção.
2. **Integração na `main`:** continua um PR por vez, com a sua autorização (cada merge publica na Vercel e nas Functions). O Grupo 2 segue em #6 a #11. Em cada merge, o tour visual mostra o que muda.
3. **UX-3 (feito em 27/12/2026, PR próprio sobre o E4-0):** X1 a X4 corrigidos. Começa pelo profissional (ajudante e motorista sem veículo: menu inferior, cartões e detalhe da vaga no nível da PX, preferências ampliadas, completude do perfil) e pela área da empresa.
4. **E4 operacional:** "Meu contrato" (confirmação, check-in e check-out com foto e localização, conclusão), avaliação e exclusão de conta (LGPD).
5. **E5 financeiro** (só depois das decisões CM1 a CM9), **E6 suporte e notificações**, **E7 homologação e lançamento**.

## 2. O que existe, onde está e como foi testado

| Área | Onde está | Situação |
|---|---|---|
| Frete rápido: publicar, pagar antecipado no Mercado Pago, despacho, aceite, PIN, GPS, chat, entrega, liquidação manual pela Torre | `main`, no ar | Funciona em produção (fluxo antigo) |
| Cadastro de motorista transportador (`motoristas_cadastros`) | `main`, no ar | Funciona; aprovação pela Torre |
| Segurança das regras e Functions (F1, F4, F5; PIN, askFTI, watchdog, aceite por categoria) | PRs #2 e #3 | Pronto; testado no emulador |
| Torre por permissão (claim `admin`) e auditoria | PR #4 | Pronto; testado no emulador. Antes do merge, conferir o claim da conta da Torre |
| Correções financeiras A1–A5 (recusa, link antigo, reembolso × aceite, assinatura do webhook, frete inexistente) | PR #11 | Pronto; testado sem Mercado Pago real. Falta teste no sandbox |
| Cadastro único, conta com várias atividades, `/entrar`, `/inicio` | PRs #5 e #6 | Pronto; testado no emulador |
| PWA único (manifesto, service worker, push) | PR #7 | Pronto; testado no Chromium. Falta aparelho real |
| Empresa, equipe e papéis; frete publicado pela empresa; push por aparelho | PRs #8 e #10 | Pronto; emulador |
| Perfil do prestador (ajudante), documentos privados, fila da Torre | PR #9 | Pronto; emulador |
| Design system, cookies, Home e 7 páginas públicas | PRs #15 a #23 | Pronto; Preview verde |
| Capacidades da empresa e cadastro em passos | PRs #27 a #29 | Pronto; emulador |
| Frota, veículos e motoristas vinculados (Torre aprova veículo) | PR #31 | Pronto; emulador |
| Motorista sem veículo: cadastro, CNH conferida pela Torre, vagas, feed, candidatura, seleção | PR #32 | Pronto; emulador |
| Fretes para a frota da empresa | PR #33 | Pronto; emulador |
| Ajudantes: vagas, feed, candidatura, seleção; "Publicar oportunidade" com as três modalidades | PR #34 | Pronto; emulador |
| Contrato, check-in e check-out, evidências, conclusão, avaliação | — | **Não existe** (E4) |
| Valor e taxa das vagas, créditos, liberação, extrato por mercado | — | **Não existe** (E5). As vagas de ajudante mostram a diária só como informação; as de motorista ainda não têm valor |
| Mural de fretes com propostas e negociação | — | **Não existe** (fase 2 de Fretes) |
| Piso mínimo da ANTT | — | **Não existe** (I4, CM9) |
| Central de notificações, suporte com atendimento humano configurável, telas antigas no tema novo | — | **Não existe** (E6) |

"Pronto" quer dizer código, testes automáticos e Preview verdes. **Nada das branches foi testado com o Firebase, o Mercado Pago e o Google Maps reais**, nem em celular de verdade. Isso é a homologação (E7).

## 3. Arquitetura (resumo; detalhes em `arquitetura-mercados.md` e `FRETOGO_DATA_ARCHITECTURE.md`)
- **Um app, uma conta**: um PWA e uma conta por pessoa (`usuarios/{uid}.atividades`). A pessoa pode ser transportador, motorista sem veículo e ajudante, cada atividade com cadastro, documentos e feed próprios.
- **Uma empresa** (`organizacoes`) com capacidades: `contrataFrete`, `contrataMotorista`, `contrataAjudante`, `prestaFrete`, `prestaServico`, várias ao mesmo tempo. Papéis: dono, gestor, operador e financeiro.
- **Dois motores de negócio que não se misturam**:
  - **Frete** (por viagem): coleção `fretes`, fluxo atual, PIN, GPS. Atende o transportador com veículo próprio (M1) e a frota da empresa (M3).
  - **Contratação por período**: `vagas` e `candidaturas`. Atende o motorista sem veículo (M2) e os ajudantes. Cada `tipo` tem as suas Functions e o seu feed.
- **Infraestrutura comum**: autenticação, organizações, documentos privados (`verificacoes`, caminho interno, sem URL pública), Torre, push por aparelho e design system.
- **Regra de ouro**: só o servidor grava. O navegador nunca define preço, organização, permissões nem aprovação.

## 4. As três modalidades (CONFIRMADO no código das branches)

| | Transportador com veículo (M1) | Motorista sem veículo (M2) | Ajudante |
|---|---|---|---|
| Cadastro | `motoristas_cadastros` (antigo, preservado) | `motoristas_sem_veiculo/{uid}` + CNH aprovada pela Torre | `prestadores/{uid}` (perfil de prestador) |
| Empresa publica em | `/cliente?org=` (frete) | `/empresa/:id/vagas` | `/empresa/:id/ajudantes` |
| Feed | `/motorista` (fretes da categoria do veículo) | `/vagas/motorista` | `/vagas/ajudante` |
| Quem pode | Aprovado, categoria compatível | CNH conferida, válida, categoria e EAR exigidos pelo veículo | Aprovado, atividade, raio, livre no turno |
| Contratação | Aceite do frete (quem aceita primeiro) | Candidatura → seleção → confirmação | Candidatura → seleção → confirmação |
| Endereço exato | Depois do aceite | Só depois da seleção | Só depois da seleção |

A empresa com frota (M3) atende fretes pelos seus veículos e motoristas vinculados (`/empresa/:id/fretes-frota`), no mesmo motor de Fretes.

## 5. Modelo comercial dos dois mercados

**Hoje (CONFIRMADO no código)**
- **Fretes**: taxa de 20% (leves) ou 15% (pesados) sobre `bruto − pedágio`, descontada do motorista. A cliente paga antes pelo Mercado Pago (Checkout Pro). O repasse ao motorista é manual pela Torre (Pix).
- **Serviços**: não há cobrança nenhuma.

**Referências (CONFIRMADO em página pública, 26/12/2026)**
- **PX**: os termos de uso publicados em `ajudantepx.com.br/legal` e `motoristapx.com.br/legal` não mudaram desde 22/12.
  - A PX atua como agenciadora: a empresa paga o valor do serviço **mais** uma taxa percentual "previamente ajustada entre as partes". **O percentual não é público.**
  - Depósito prévio em créditos, que valem 90 dias.
  - Avaliação em até 48 h, senão vale a nota máxima; o pagamento é liberado depois da avaliação e o repasse ao prestador sai em até 48 h úteis.
  - Diária adicional não aprovada a tempo gera multa de 50%. O prestador emite nota contra a PX.
  - A página para empresas da Ajudante PX tem 5 passos: cadastrar e adicionar créditos, publicar, escolher, serviço realizado, avaliar e autorizar o pagamento. Promete "até 30% de economia em relação ao CLT", "contratação em até 72 horas" e "ajudantes avaliados" (afirmações da própria PX, sem metodologia publicada).
  - A página da Motorista PX diz "você paga apenas pelo período de uso".
- **Fretebras**: em 26/12 o site recusou o acesso automatizado ("Access Denied" do servidor deles) em todas as páginas. Vale o que foi observado na UX-1C (`consolidacao-mercados.md`):
  - assinatura da empresa, com preços não públicos;
  - motorista não paga para ver fretes;
  - plano opcional para o motorista e destaque patrocinado.
  - Atualizar exige navegar com um navegador comum.
- **Conta da PX**: não há sessão autorizada nesta máquina. A análise da conta usa as capturas que você enviou (registradas em `FRETOGO_PRODUCT_MAP.md`, sem dados pessoais).

**Proposta (DEPENDE DE DECISÃO: CM1 a CM9 em `modelo-comercial-fretogo.md`)**
- **Princípio**: a empresa vê o valor do profissional, a taxa do FRETOGO separada e o total, antes de confirmar. O profissional vê o que recebe, sem desconto oculto.
- **Serviços (M2 e ajudantes)**: taxa por fora de 15% (10% promocional), cobrada da empresa (CM3). Pagamento por operação no início; créditos depois do jurídico (CM4). Conclusão tácita em 48 h (CM5).
- **Fretes**: passar a taxa para "por fora" com tabela regressiva só nos fretes novos (CM1, CM2). Piso da ANTT como aviso (CM9). Repasse do frete da frota para a empresa (CM8). Mural gratuito com cota limitada no início.
- Nada disso está implementado. Implementar só depois da sua aprovação, na E5.

## 6. Etapas

**Concluídas** (todas em PR aberto): 0.1 a 0.5, 1.1 a 1.5, PWA-1, UX-1, UX-1B, UX-1C, UX-2, COM-1 a COM-6, E0 e E1, E2 (T2, CAD-1, CAD-2) e E3 (T3, T4, T5, T6, T9).

**Pendentes**

| Fase | Entrega | Depende de |
|---|---|---|
| Publicação | Merges e regras na ordem da seção 8 | Sua autorização, por grupo |
| E4 | `/profissional`; contrato sobre a candidatura confirmada; check-in e check-out com local e foto; conclusão; avaliação; motorista da frota executa sem o cadastro de transportador (I1, T6b); feed do motorista sem o telefone do cliente (F2.1) | Aprovação para iniciar |
| E5 ⚠ | Valor e taxa das vagas, cobrança da empresa, liberação, cancelamento, estorno, extrato por mercado; piso da ANTT; repasse da frota | CM1 a CM9; credenciais de teste do Mercado Pago |
| E6 | Telas antigas no tema novo, central de notificações, suporte configurável com atendimento humano, desempenho | — |
| E7 | Homologação: projeto Firebase de teste, contas simuladas, 23 cenários, celulares reais, publicação final | Projeto de homologação; aparelhos |

## 7. Problemas identificados

| # | Problema | Gravidade | Onde se resolve |
|---|---|---|---|
| P1 | Nada do trabalho novo está no ar (0 de 34 PRs mesclados) | Alta (produto) | Seção 8 |
| P2 | Em produção, o motorista aprovado vê dados pessoais do cliente no feed (F2.1) | Alta (privacidade) | E4; depende de os PRs de segurança estarem no ar |
| P3 | Em produção estão abertas as falhas F1, F4 e F5 das regras e os problemas do PIN, do watchdog e do aceite | Alta | Grupo 1 + publicação das regras |
| P4 | Em produção estão os problemas financeiros A1 a A5 | Alta (financeiro) | Grupo 2 (PR #11) + teste no sandbox |
| P5 | Cada merge na `main` dispara um deploy das Functions com `--force`, sem `concurrency` e sem filtro de pastas | Média | Proposta: ajustar o `deploy.yml` (precisa de aprovação, mexe na publicação) |
| P6 | Os índices do Firestore ficam só no painel (não há `firestore.indexes.json`); o watchdog novo precisa de um índice composto | Média | Criar pelo link do log depois do Grupo 1 |
| P7 | O login nos Previews depende de cada endereço `*.vercel.app` estar nos domínios autorizados do Firebase | Média (homologação) | Painel do Firebase Authentication |
| P8 | `VITE_GEMINI_API_KEY` vai para o navegador | Média | Revisar com a decisão de IA |
| P9 | Taxa de Fretes descontada do motorista; sem piso da ANTT | Comercial | CM1, CM2, CM9 |
| P10 | O motorista da frota precisa do cadastro de transportador para executar (I1) | Média | E4 (T6b) |
| P11 | Nada foi testado com os serviços reais nem em celular real | Alta (lançamento) | E7 |
| P12 | A Fretebras bloqueia leitura automatizada | Baixa | Pesquisa manual pelo navegador, se precisar |

## 8. Ordem dos PRs e publicação no domínio (detalhe e testes em `integracao.md`, seções 0, 3, 5 e 6)

Para cada PR: trocar a base para `main` ("Edit"), mesclar com **"Create a merge commit"** e **esperar** o deploy das Functions (aba Actions) e o deploy de produção da Vercel antes do próximo.

| Grupo | PRs | O que entra | Antes | Depois |
|---|---|---|---|---|
| 1 | #1 → #2 → #3 → #4 | Base, segurança, Functions, Torre | Scripts só de leitura (`permissoes-admin.mjs consultar`, `auditar-categorias-motoristas.mjs`) | Publicar as regras; índice do watchdog; testes do Grupo 1 |
| 2 | #5 → #11 | Cadastro único, `/entrar`, `/inicio`, PWA, empresa, prestador, frete da empresa, pagamentos A1–A5 | Domínios autorizados no Firebase; `VITE_FIREBASE_VAPID_KEY` na Vercel; testar o Preview do #11 no celular | Publicar as regras; pagamento no sandbox; push em aparelho |
| 3 | #12 → #14 | Documentação | — | — |
| 4 | #15 → #19, #21 → #23 | **Nova Home e páginas públicas aparecem no domínio** | Preview no celular e no computador | Critérios da `integracao.md` §6 (título novo, cookies, sitemap, AdSense só com consentimento) |
| 6 | #24 → #26 | Documentação | — | — |
| 7 | #27 → #34 | Capacidades, cadastro em passos, frota, vagas de motorista e de ajudante, "Publicar oportunidade" | Grupos 1 a 4 testados | Publicar as regras; testes do Grupo 7 |
| 5 | PR novo no lugar do #20 | Nome da pasta | Trocar o Root Directory na mesma hora | Build verde |

Alternativa (não recomendada): trocar a base do #34 para `main` e mesclar tudo de uma vez. É um deploy só, mas sem ponto de verificação entre segurança, pagamentos e interface, e mais difícil de desfazer em parte.

**Como desfazer**
- Vercel: "Promote to Production" no deploy anterior (sem tocar no DNS nem no código).
- Functions: PR de "revert" na `main`.
- Nenhum dos dois apaga dados.

## 9. Validação na Vercel (antes de cada grupo que muda a interface)
1. Abrir o Preview do último PR do grupo no celular (Android e iPhone) e no computador.
2. Home e páginas públicas: textos, links (nenhum leva a página inexistente) e aviso de cookies.
3. `/entrar` com Google, se o endereço do Preview estiver autorizado no Firebase. `/inicio` mostra as atividades.
4. `/cliente`, `/cliente?order=<id de teste>`, `/motorista` e `/admin` abrem.
5. Depois do Grupo 7: empresa de teste publica as três modalidades, e cada conta de teste vê só o seu feed.
6. Conferir que as variáveis `VITE_*` de Production e de Preview têm os mesmos nomes (lista em `FRETOGO_INTEGRATIONS.md`).

Não consigo ver no painel se o Preview usa o Firebase e o Mercado Pago de produção. Pelo código, usa as variáveis da Vercel do ambiente Preview; se forem as mesmas de produção, os Previews gravam no banco real. Até conferir, use nos Previews só contas de teste e nenhum pagamento real.

## 10. Plano seguro de publicação
1. Você autoriza o Grupo 1. Eu acompanho o deploy de cada PR, confiro o log das Functions (nenhuma exclusão) e o deploy da Vercel. As regras você publica (ou me autoriza a preparar o comando).
2. Testes do Grupo 1 em produção com a conta da Torre e um frete de teste do QA.
3. Repetir por grupo, na ordem da seção 8, sempre com os testes da `integracao.md` §6 antes de seguir.
4. A nova Home aparece no domínio no fim do Grupo 4. A área de empresa, frota e vagas, no fim do Grupo 7.
5. Em paralelo, sem esperar os merges: iniciar a E4 nas branches, empilhada sobre o #34, e preparar a homologação (E7) com um projeto Firebase de teste.

**O que não muda em nenhum passo**: dados existentes, `motoristas_cadastros`, as 32 Functions atuais, o retorno do Mercado Pago (`/cliente?order=`), `/motorista` dos PWAs instalados, Google Maps, tarifas e comissões.
