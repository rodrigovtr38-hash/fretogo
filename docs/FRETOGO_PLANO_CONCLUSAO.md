# FRETOGO: plano definitivo de conclusão (29/12/2026)

Este documento é o **ponto de controle** da fase de conclusão: o que existe de verdade, onde está, como foi testado e o que falta até a publicação oficial. Ele não substitui os desenhos de cada etapa; aponta para eles. Atualizar a cada entrega.

## 1. Onde estamos de verdade (conferido no GitHub em 29/12/2026)

| Item | Situação |
|---|---|
| `main` (o que a Vercel publica em `www.fretogo.com.br`) | `8e691db`, merge do PR #7 (PWA-1). Rotas: `/`, `/cliente`, `/motorista`, `/admin`, `/entrar`, `/inicio` |
| Cloud Functions em produção | as 40 da `main` (32 originais + 8 do cadastro único), publicadas pelo `deploy.yml` |
| Regras do Firestore em produção | **bloqueio total** (conferido pelo responsável). Por isso o navegador não lê nem grava nada em produção; só as Cloud Functions funcionam |
| PRs abertos | **48**, do #8 ao #56 (o #56 é a ADMIN-2), encadeados (cada um tem como base o anterior). O #20 (renomear a pasta) fica fora da cadeia |
| Ambiente de teste completo | só o **demo local** (emuladores com dados fictícios). Não existe ainda projeto Firebase de homologação; os previews da Vercel usam o Firebase de produção, com as regras bloqueadas |

**Por que parece que o projeto não sai do lugar:** quase tudo foi construído e testado nas branches, mas nada depois do #7 chegou à `main`. Além disso, mesmo o que está na `main` não funciona em produção para o navegador, por causa do bloqueio total das regras. O próximo grande passo não é mais uma funcionalidade: é **integrar e publicar**, com segurança (seção 4).

## 2. Como cada item é classificado

1. **Produção**: na `main`, regras publicadas e conferido em `www.fretogo.com.br`.
2. **Branch**: implementado em branch, com CI aprovado.
3. **Emulador**: testado com emuladores (integração e/ou demo pelas telas).
4. **Homologado (teste)**: testado num projeto Firebase de homologação, com contas de teste. Hoje **nenhum** item está aqui, porque o projeto de homologação ainda não existe.
5. **Incompleto**: falta parte do fluxo.
6. **Bloqueado**: depende de configuração ou decisão externa.

Teste verde **não é** homologação: os itens 2 e 3 ainda precisam passar pelo 4 e pelo 1.

## 3. Matriz única

> **Desde 31/12/2026 a matriz viva está em `FRETOGO_ESPECIFICACAO_MESTRE.md`** (seis estados: implementado, só em branch, emulador, infraestrutura real, a desenvolver, aguardando decisão). A tabela abaixo fica como histórico de 29/12 e não é mais atualizada. O projeto de homologação `fretogo-homologacao` já existe; nada foi publicado nele.

Legenda das colunas: **Telas/rotas**; **Servidor** (Cloud Functions e módulo); **Dados** (coleções); **Testes** (unitários `u`, regras `r`, integração `i`, demo `d`); **Situação** (seção 2); **Depende de**.

### 3.1 Conta, cadastro e entrada

| Funcionalidade | Telas/rotas | Servidor | Dados | Testes | Situação | Depende de |
|---|---|---|---|---|---|---|
| Login Google, conta única | `/entrar`, `/inicio` | `registrarUsuario` (cadastro.js) | `usuarios` | u, r, i, d | 1 (código na main), mas o navegador não lê em produção | P1 (regras) |
| Empresa: cadastro em passos, equipe, papéis | `/empresa/*` | cadastro.js | `organizacoes`, `membros` | u, r, i, d | 2, 3 | Grupo G2 |
| Capacidades da empresa (3 contratações + frota) | `/empresa/nova` | cadastro.js, `capacidades.js` | `organizacoes.capacidades` | u, i | 2, 3 | G2 |
| Perfil do ajudante (funções, região, dias, preferências) | `/perfil/prestador` | `salvarPerfilPrestador` | `prestadores` | u, i, d | 2, 3 | G2 |
| Motorista sem veículo (CNH pela Torre) | `/perfil/motorista-sem-veiculo` | vagas.js | `motoristas_sem_veiculo` | u, i, d | 2, 3 | G3 |
| Transportador com veículo (cadastro antigo) | `/motorista` | originais | `motoristas_cadastros` | i, d | 1 (código), mas o navegador não lê em produção | P1 |
| Documentos privados e fila da Torre | `EnvioDocumentos`, `/admin` aba Frota | `enviarDocumentoVerificacao`, `decidir*` | `verificacoes` + Storage privado | u, r, i, d | 2, 3 | G2 |
| Entrada automática por atividade | `/inicio` | — | `usuarios.atividades` | u, d | **5**: a prioridade existe (`separarGruposDoInicio`), mas o login ainda não leva direto ao feed quando há uma só atividade | Fase Meio (UX-4) |
| Exclusão de conta (LGPD) | `/conta`, Torre | conta.js | `solicitacoes_exclusao` | u, r, i, d | 2, 3 | G4 |

### 3.2 Serviços (ajudante e motorista sem veículo)

| Funcionalidade | Telas/rotas | Servidor | Dados | Testes | Situação | Depende de |
|---|---|---|---|---|---|---|
| Publicar vaga (ajudante, motorista) | `/empresa/:id/publicar`, `/ajudantes`, `/vagas` | vagas-ajudante.js, vagas.js | `vagas`, `privado/local` | u, r, i, d | 2, 3 | G3 |
| Feeds separados, filtros, "Combina com você", nota | `/vagas/ajudante`, `/vagas/motorista` | `resumoReputacao` | `vagas`, `reputacao` | u, r, i, d | 2, 3 | G3 |
| Candidatura e seleção | feed e painel da empresa | vagas*.js | `candidaturas` | u, r, i, d | 2, 3 | G3 |
| Contrato digital PDF e assinaturas | "Meu contrato", empresa | contrato-digital.js | `contrato_versoes` + Storage | u, i, d | 2, 3; validade jurídica **não** declarada | J (jurídico) |
| Agenda, conflito, limite de 10 | feeds, histórico | contrato-digital.js, `agenda` | `candidaturas` | u, i, d | 2, 3 | — |
| Presença (a caminho, GPS, foto, PIN) | "Meu contrato", empresa | contratos.js, presença | `presencas`, `presenca_pins` | u, r, i, d | 2, 3; GPS e câmera reais **não** testados em aparelho | aparelho real |
| Lembretes e preferências de aviso | `/conta` | lembretes.js | `lembretes_enviados` | u, i | 2, 3; push real não testado | FCM em aparelho |
| Conclusão, avaliação e histórico | histórico, empresa | contratos.js | `reputacao` | u, i, d | 2, 3 | — |
| Documento fiscal (envio e conferência) | "Meu contrato", empresa | fiscal.js | `documentos_fiscais` | u, i, d | 2, 3; não emite nota | C1 (contador) |
| Valores e simulação (taxa proposta) | publicação, contrato | `lerExtratoContrato` | `politicaServicos` | u, i, d | 2, 3; **cobrança desligada** | CM3 (decisão comercial) |
| Livro financeiro | `/empresa/:id/financeiro`, Torre | livro-financeiro.js | `financeiro_servicos` | u, r, i, d | 2, 3 | — |
| Cobrança e repasse de Serviços | — | — | — | — | **5** | E5-3, E5-4, CM3, J4 |

### 3.3 Fretes (transportadores e frotas)

| Funcionalidade | Telas/rotas | Servidor | Dados | Testes | Situação | Depende de |
|---|---|---|---|---|---|---|
| Publicar frete e pagar antes (Mercado Pago) | `/cliente` | `criarFreteB2B`, `api/pagamento.js` | `fretes` | i, d | 1 (código), mas o navegador não lê em produção | P1 |
| Frete em nome da empresa | `/cliente?org=` | `fretes-organizacao.js` | `fretes.organizacaoId` | u, r, i | 2, 3 | G2 |
| Despacho, aceite, PIN, GPS, entrega | `/motorista` | originais (corrigidos em #3) | `fretes`, `secrets` | i, d | 1 (código) | P1 |
| Webhook com assinatura, reembolso seguro | `api/webhook.js`, `api/reembolso.js` | — | `auditoria_pagamentos` | i | 2 (#11) | G2 + variável na Vercel |
| Frota da empresa e motoristas vinculados | `/empresa/:id/frota`, `/motoristas` | frota.js | `veiculos`, `frota_placas` | u, r, i, d | 2, 3 | G3 |
| Fretes para a frota | painel da empresa | fretes-frota.js | `fretes.frota` | u, i | 2, 3; repasse da frota **a definir** | CM8 |
| Feed nacional do transportador (estilo mural) | — | — | — | — | **5**: o `/motorista` atual é despacho por oferta, não mural | Fase Meio |
| Livro de Fretes (leitura) | empresa e Torre | livro-financeiro.js | campos do frete | u, i, d | 2, 3 | — |
| Tarifa do Mercado Pago e registro gravado | — | — | `financeiro_fretes` | — | **5** | E5-3 + credencial de teste |
| Botão de repasse da Torre | `/admin` | `liquidarRepasseAdmin` **não existe** | — | — | **5** (já era assim antes) | E5-4 |

### 3.4 Torre de Controle

| Funcionalidade | Telas/rotas | Servidor | Dados | Testes | Situação | Depende de |
|---|---|---|---|---|---|---|
| Acesso só por claim `admin` | `/admin` | `autorizacao.js` | claims | u, r, i, d | 1 (código); **nenhuma conta tem o claim em produção** | autorização do responsável |
| Fila de cadastros e documentos | aba Frota | cadastro.js | `verificacoes` | u, i, d | 2, 3 | G2 |
| Limpeza segura dos fretes de teste | aba Dashboard | `limparFretesQA` | `auditoria_torre` | u, r, i, d | 2, 3 | P1 (regra sem `delete`) |
| **Painel calculado no servidor (ADMIN-2)** | aba Dashboard | `painelTorre` | agregações + `painel_torre_cache` | u, r, i, d | 2, 3; índices compostos de produção a conferir; **escala para milhões não declarada** (seção 4C) | P1 + índices |
| **Resumos diários da Torre (ADMIN-2b)** | aba Dashboard, "Desde o início" | `resumirTorreDiario`, `resumosTorre` | `torre_resumos`, `torre_resumos_controle` | u, r, i, medição | 2, 3; medido só no emulador | P1 + índices; medir na homologação |
| **Perfil pessoal (UX-4c)** | `/conta`, `/perfil/prestador`, cartão do candidato | `salvarFotoPerfil`, `lerFotoPerfil`, `salvarContatoEmergencia`, `lerContatoEmergencia` | `perfis/{uid}/`, `contatos_emergencia`, `usuarios.foto` | u, r, i, demo | 2, 3 | P1 + Storage no projeto de homologação; decisão: empresa vê o contato? |
| **Financeiro por mercado na Torre (ADMIN-2)** | aba Dashboard | `listarFinanceiro` | livro | u, i, d | 2, 3 | — |
| Operação ao vivo (mapa) | aba Operação | originais | `fretes`, `motoristas_online` | d | 1 (código); ainda lê com `onSnapshot` em coleções inteiras | ADMIN-3 |
| Papéis internos e auditoria visível | — | — | — | — | **5** | ADMIN-3 a ADMIN-6 |

### 3.5 Páginas públicas, PWA e domínio

| Funcionalidade | Telas/rotas | Situação | Depende de |
|---|---|---|---|
| Home, `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, `/ajuda` | `src/publico/*` | 2 (#17 a #23, #50) | G1-público |
| Cookies com consentimento | `LayoutPublico` | 2 | G1-público |
| SEO, Open Graph, `robots.txt`, `sitemap.xml` | `seo.ts`, `index.html` | 2 (#50) | G1-público |
| Páginas no padrão PX: `/servicos/ajudantes`, `/servicos/motoristas`, `/fretes/motoristas` no mesmo formato, `/sobre`, menu por público, cartões de entrada com ilustração própria (UX-4a) | `conteudoProfissionais.ts`, `PaginaProfissional.tsx`, `CartaoPerfil.tsx` | 2 (UX-4a) | G1-público depois de G5 |
| `robots.txt` deixava de fora a página pública `/empresas` (bloqueio `/empresa` pegava as duas); corrigido com `/empresa$` e `/empresa/` (UX-4a) | `public/robots.txt`, `seo.ts` | 2 (UX-4a) | — |
| Entrada automática depois do login (uma atividade vai direto; várias escolhem; só na primeira abertura da sessão) | `/inicio`, `entradaAutomatica` | 2, 3 (UX-4b) | G1-público depois de G5 |
| PWA única (manifesto `fretogo-app-v2`, `sw.js`) | `src/pwa` | 1 (#7 na main) | aparelho real |
| Domínio único com rotas por público | — | decidido: **sem subdomínios** (um login, um PWA, um endereço no Google) | — |

## 4. Integração: como levar as branches para a `main`

Princípios (os mesmos do Grupo 1, que deu certo):
- Um PR por vez, merge commit, troca da base do seguinte para `main`, CI verde antes e deploy conferido depois.
- O merge na `main` publica as Functions automaticamente (`deploy.yml` com `--force`). A lista de exports só cresce nesta cadeia (40 → 92), então **nenhuma função existente some**.
- As regras **não** são publicadas pelo merge. A P1 é publicada à parte, só com a autorização do responsável, depois da revisão.

Grupos propostos (cada um termina com o roteiro de testes da seção 6 do `integracao.md` e o demo):

| Grupo | PRs | O que entra | Risco | Teste depois |
|---|---|---|---|---|
| G2 | #8 a #11 | área da empresa, prestador e Torre, empresa nos fretes, correções de pagamento | médio: mexe em `criarFreteB2B` e nos webhooks | criar frete pelo fluxo antigo e pelo da empresa no demo; webhook com e sem assinatura |
| G1-público | #12 a #23, #50 | documentação de UX, design system, cookies, Home e páginas públicas, SEO | baixo: só interface | Home e páginas no preview da `main` (celular e computador) |
| G3 | #24 a #34 | capacidades, cadastro em passos, frota, vagas de motorista e ajudante | médio: funções novas | demo: publicar, candidatar e selecionar |
| G4 | #36 a #49 | demo, áreas logadas, contrato, presença, agenda, fiscal, limpeza do legado | médio: muitas telas | homologação pelas telas completa |
| G5 | #51 a #56 | E5-0, valores, ADMIN-1, livro financeiro, ADMIN-2 | baixo: só leitura e cálculo | homologação + painel da Torre |
| P1 | — | publicar as regras do código (substituem o bloqueio total) | **alto**: abre a leitura do navegador | checklist `plano-lancamento-producao.md` |

Antes de cada grupo: atualizar a branch com a `main`, conferir o diff e o CI. Depois de cada merge: CI, Vercel e deploy das Functions sem exclusão.

### 4A. Divergência entre a cadeia e a `main` (conferida em 29/12/2026, sem alterar nada)
- A `main` (`8e691db`) tem 11 commits que a cadeia não tem, e **todos são commits de merge** (os merges dos PRs #2 a #7 e as atualizações das branches com a `main`).
- O **conteúdo** da base do PR #8 (`claude/pwa-1-instalacao-notificacoes`) é **idêntico** ao da `main` (`git diff` vazio).
- Teste de merge sem gravar (`git merge-tree`): juntar a `main` ao #8 e à ponta da cadeia (#56) **não dá conflito**.
- Procedimento para o #8, quando autorizado: trocar a base para `main`, juntar a `main` à branch (sem conflito), esperar o CI e o preview, conferir o diff contra a `main` e só então fazer o merge. Repetir PR a PR.
- Deploy automático: o merge publica as Functions com `--force`. Como a lista de exports só cresce na cadeia (40 → 92, `functions-exports.test.ts`), nenhuma função existente é apagada. Cada merge publica as funções novas daquele PR, que ficam sem uso enquanto as regras P1 não forem publicadas e as telas não estiverem na `main`.

### 4B. Homologação real: o que o código já permite e o que depende de painel
| Item | Situação no código | Depende do responsável |
|---|---|---|
| App apontar para outro projeto Firebase | **pronto**: `src/firebase.ts` lê `VITE_FB_*`; basta trocar as variáveis no ambiente **Preview** da Vercel | criar o projeto e cadastrar as variáveis do Preview na Vercel |
| Regras e índices na homologação | regras prontas (`firestore.rules`). Índices: até a UX-4c ficavam só no painel; agora `firestore.indexes.json` traz os dois que o código exige (watchdog e fretes agendados). O `firebase.json` **não** declara o arquivo, então produção não muda; o fluxo de homologação o declara numa cópia temporária. Outros índices compostos aparecem no log, com o link para criar | rodar o fluxo de homologação |
| Functions na homologação | **pronto (UX-4c)**: `.github/workflows/deploy-homologacao.yml`, só por botão, pede `HOMOLOGACAO`, recusa o projeto de produção; publica Functions, regras e índices. O `deploy.yml` de produção não mudou | criar a conta de serviço da homologação, o segredo `FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO` e a variável `FIREBASE_PROJETO_HOMOLOGACAO` |
| Login Google no preview | depende dos domínios autorizados do Firebase Authentication do projeto de homologação | incluir o domínio dos previews |
| Mercado Pago de teste | `api/` lê as credenciais do ambiente | credencial **de teste** no Preview da Vercel |
| Dados | só contas de teste, nunca cópia de produção | — |
| Avisos (push) | `VITE_FIREBASE_VAPID_KEY` lido pelo app; desde a UX-4c, ajudante, motorista sem veículo e empresa ativam em `/conta` | chave VAPID do projeto de homologação no Preview |

Lista completa (variáveis por nome, matriz dos cinco perfis, PWA, notificações e WhatsApp): `docs/preparacao-homologacao.md`.

### 4C. Escala da Torre: o que a ADMIN-2 resolve e o que falta medir
- **Resolvido:** o painel não soma mais 500 fretes no navegador; cada número é uma agregação do Firestore (`count`/`sum`) sobre a coleção inteira, com cache de 5 minutos.
- **Custo (regra do Firestore):** cada agregação é cobrada como 1 leitura a cada 1.000 entradas de índice lidas. O painel faz cerca de 40 agregações (Fretes em dobro, para descontar os de teste). Com 1 milhão de fretes, uma atualização completa custa da ordem de **dezenas de milhares de leituras**. O cache limita isso a, no máximo, uma atualização a cada 5 minutos por período.
- **Tempo:** a agregação fica mais lenta quanto mais registros conta, e o Firestore encerra a consulta que passa de 60 segundos. Isso **não foi medido** com volume real.
- **Conclusão da ADMIN-2:** não declaramos escala para milhões.
- **ADMIN-2b (feita, PR próprio):** resumo por dia para os dias com mais de 35 dias, janela recente ao vivo, conferência semanal e reconstrução pela Torre (desenho em `docs/torre-admin.md`). Os números são idênticos aos da agregação completa, com teste. No emulador, com 15 mil registros, "Desde o início" caiu de 1,8 s para 0,37 s, e as leituras estimadas de 465 para 63 por atualização. O custo agora depende da janela, não do histórico.
- **Ainda falta:** repetir a medição no projeto de homologação com volume gerado. Até lá, escala para milhões continua não declarada.

## 5. Fases: começo, meio e fim

| Fase | Etapas | Critério objetivo para declarar concluída |
|---|---|---|
| **Começo** | ADMIN-2 (este PR) e este plano | painel com números do servidor testado com mais de 500 fretes; financeiro por mercado na Torre; demo aprovado; matriz publicada |
| **Meio 1: integrar** | G2, G1-público, G3, G4, G5 (com autorização a cada merge) | `main` com tudo; Functions publicadas sem exclusão; preview da `main` aprovado nos cinco perfis |
| **Meio 2: homologar** | projeto Firebase de homologação + previews apontando para ele; P1 publicada **na homologação** | os ciclos da seção 6 rodando em homologação com contas de teste |
| **Meio 3: completar** | UX-4 (páginas no padrão PX, três profissionais, Sobre, entrada automática), E5-3 (checkout de teste), E5-4 (repasse pela Torre), feed nacional do transportador, ADMIN-3 | cada etapa com PR, CI, preview, demo e capturas |
| **Continuação** | E6 (suporte com atendimento humano, notificações), desempenho e custos | custos estimados; páginas leves; suporte atendendo |
| **Fim** | E7: homologação final em Android, iPhone e computador; P1 em produção; domínio oficial com a versão nova | checklist da seção 6 marcado em produção, com evidência |

## 6. Ciclos que precisam passar antes do lançamento

Cadastro e aprovação dos profissionais; cadastro e publicação da empresa; feed correto por perfil; candidatura e seleção; contrato e assinatura; agenda e limite; GPS, foto, PIN e presença; conclusão e avaliação; documento fiscal; pagamento e repasse **em ambiente de teste**; Torre; notificações; rotas antigas e PWA; Android, iPhone e computador.

No demo local (43 etapas automáticas pelas telas desde a UX-4c; matriz por perfil em `docs/preparacao-homologacao.md`) já passam: cadastro e aprovação, publicação da empresa, feeds separados, candidatura e seleção, contrato e assinatura, agenda, presença com GPS simulado, foto e PIN, conclusão e avaliação, documento fiscal, Torre (filas, exclusão, limpeza, painel) e rotas antigas. Faltam: pagamento e repasse de teste (E5-3, E5-4), notificações e GPS/câmera em aparelho real, e repetir tudo no ambiente de homologação.

## 7. Quando é a hora da infraestrutura real

A infraestrutura real (Firebase de homologação, regras publicadas, domínio oficial com a versão nova) entra **antes do primeiro cliente**, nesta ordem, e o aviso é dado em cada entrega:
1. Projeto Firebase de homologação e variáveis do Preview (seção 4B). **Este é o próximo passo que depende do responsável.**
2. Integração G2 a G5 na `main`, um PR por vez.
3. Regras P1 publicadas primeiro na homologação, depois em produção, e a conta da Torre com o claim `admin`.
4. Ciclos da seção 6 repetidos na homologação e em aparelho real.
5. Só então a versão nova responde pelo domínio oficial para clientes.

## 8. O que depende do responsável

| Decisão ou acesso | Para quê |
|---|---|
| Autorizar cada merge dos grupos G2 a G5 | levar o código para a `main` |
| Criar o projeto Firebase de homologação (ou autorizar a criação) e as variáveis do preview na Vercel | homologar sem tocar em produção |
| Credencial de **teste** do Mercado Pago | E5-3 |
| Autorizar a publicação da P1 (primeiro na homologação, depois em produção) | o navegador voltar a funcionar |
| Dar o claim `admin` à conta da Torre em produção | usar a Torre |
| Decisões comerciais CM1–CM4, CM10, CM11, CD4 (taxas de Serviços, modelo de Fretes) | ligar cobrança |
| Validação jurídica (contrato, documentos) e contábil (C1, fiscal) | declarar validade e exigir documento |
