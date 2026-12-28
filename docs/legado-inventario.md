# LEGACY-1: inventário do código original

LEGACY-1 foi só documentação. A limpeza aprovada (LEGACY-2) removeu os 40 arquivos listados na seção 8, com a regressão antes e depois registrada lá. A tabela da seção 6 continua como o retrato da LEGACY-1.

## 1. Método

- **Versão original**: `main` em `2fb04e7` (antes de qualquer PR desta reforma), com **130 arquivos** de código, configuração e recursos (`git ls-tree`). Comparada com a cadeia atual (branch `claude/cont-3-agenda`).
- **Para cada arquivo**: estado (igual, alterado, removido), linhas mudadas (`git diff --numstat`), quem importa, rota que depende dele, integrações e testes que o protegem.
- **Uso real, não "aparece num import"**:
  1. **Alcançabilidade**: a partir dos pontos de entrada (`src/main.tsx`, `src/pwa/sw.js`, `functions/index.js`, cada arquivo de `api/`), seguindo `import`, `import()` dinâmico (as rotas são carregadas sob demanda), `export ... from` e `require`.
  2. **Conferência independente pelo build**: `vite build --sourcemap` e leitura das fontes que entraram no pacote. Os dois métodos concordam. Nenhum arquivo considerado morto entra no pacote. Os 3 arquivos alcançados que não aparecem no pacote são só tipos e reexportação, apagados na compilação.
  3. **Referências fora do código**: nome do arquivo procurado em testes, scripts, `index.html`, `vite.config.ts`, `vercel.json` e configurações. Só um teste lê um arquivo morto: `pwa.test.tsx` lê `AvailableFreights.tsx` para conferir que não há som externo.
  4. **Funções do servidor**: as 32 Cloud Functions originais continuam exportadas com o mesmo nome (nenhuma sumiu). `api/` é chamado de fora (Mercado Pago, `/cliente`), então nunca entra como "sem uso".
- Classificação: uma por arquivo, a principal. "Legado necessário" = arquivo antigo do qual `/cliente`, `/motorista`, `/admin`, a viagem ativa, o despacho, o PIN ou o rastreamento ainda dependem.

## 2. Totais

| Classificação | Arquivos |
|---|---|
| Reaproveitado sem alteração | 10 |
| Reaproveitado e modernizado | 14 |
| Dividido em novos módulos | 4 |
| Legado necessário | 38 |
| Substituído | 7 |
| Duplicado | 2 |
| Sem uso comprovado | 22 |
| Candidato à remoção | 33 |
| **Total avaliado** | **130** |

- **Em uso hoje**: 66 arquivos (10 + 14 + 4 + 38).
- **Fora do pacote publicado**: 62 arquivos de `src`, com 4.571 linhas: 33 candidatos, 22 sem uso comprovado, 2 duplicados e 5 substituídos que ficaram no repositório (Home antiga e banner de cookies antigo).
- **Já removidos**: os outros 2 substituídos, o manifesto e o service worker manuais (PWA-1).
- **Erros antigos de TypeScript**: 13 dos 16 da linha de base (`tsc-baseline.txt`) estão em arquivos mortos. A limpeza os elimina sem esconder nada. Os outros 3 estão em arquivos vivos: `FTIWidget.tsx`, `useFTI.ts` e `useDriverRealtime.ts`.

## 3. Achados

1. **Matching e despacho no navegador estão mortos**: `driverMatchingService`, `matchingEngine`, `dispatchQueueService` e `orchestrator`, já apontados na `docs/auditoria-0.4.md`. A eles se somam `realtimeOrchestrator`, `stateSynchronizationService`, `tripStateService`, `tripRealtimeListener`, `driverRealtimeListener`, `realtimeDriverService` e `motoristaFlow`. O despacho real é das Cloud Functions (`iniciarDespachoAutomatico`, `avancarDispatchParaProximoMotorista`, `watchdogOfertasExpiradas`).
2. **Duplicata exata**: `src/components/OfertaModal.tsx` e `src/components/motorista/OfertaModal.tsx` (mesmo conteúdo, nenhum importado).
3. **Home antiga**: `src/components/home/*` (4 arquivos) e `src/layouts/AppLayout.tsx` (banner de cookies antigo) foram substituídos pelas páginas públicas e pelo consentimento (COM-1 a COM-6) e ficaram no repositório.
4. **FTI antiga**: dos 36 arquivos de `src/core/ai`, só 9 estão em uso (botão FTI, chat do frete e métricas da Torre, sempre pela callable `askFTI`).
   - As 16 bases de texto (`knowledge/*`), `prompts`, 4 tipos e o README não são lidos por nenhum código: o prompt real está no servidor.
   - Ficam como "sem uso comprovado", a revisar na etapa FTI/Gemini. Lá se decide o que do texto vale levar para o servidor. Não é exclusão automática.
5. **Contextos antigos**: `ClientContext` e `DriverContext` não têm consumidor (ninguém chama `useClientContext` ou `useDriverContext`), mas os providers continuam montados em `/cliente` e `/motorista`.
   - **`ClientContext`**: ao montar, só lê a própria chave do `localStorage`. A função que limparia `fretogo_current_order` (chave do retorno do Mercado Pago) existe, mas **nunca é chamada**. Efeito real hoje: nenhum.
   - **`DriverContext`**: tem ouvintes ativos (`FRETOGO_TRIP_FINISHED` e `online`) que gravam no `localStorage` durante a viagem.
   - Ficam como **legado necessário, a investigar**. A remoção dos dois pede um teste do retorno do pagamento e da viagem ativa, fora da LEGACY-2.
6. **Integração**: a cadeia de PRs não contém a `main` atual (PRs #35, #2 a #7). O `functions/package.json` da cadeia ainda diz Node 20. A simulação de merge (`git merge-tree origin/main HEAD`) sai **sem conflito** e mantém o **Node 22**. Ao integrar cada PR, atualizar a branch com a `main`, como foi feito no #6 e no #7.

## 4. Preservação obrigatória

Nenhum dos candidatos está no caminho de `/cliente`, `/motorista`, `/admin`, Mercado Pago (`api/*`, `paymentService`), Firebase (`src/firebase.ts`), Cloud Functions (as 32 originais), fretes, despacho, PIN (`tripLifecycleService`, `DriverActiveTrip`) ou rastreamento (`locationRealtimeService`, `MapaCliente`). Todos esses estão classificados como reaproveitados ou como legado necessário.

## 5. Proposta para a LEGACY-2 (limpeza, só com aprovação)

1. **Remover os 33 candidatos e as 2 duplicatas.** Junto:
   - trocar a asserção de `pwa.test.tsx` sobre `AvailableFreights.tsx` pela mesma checagem sobre `src/lib/sons.ts`;
   - tirar as 13 linhas correspondentes de `tsc-baseline.txt`.
2. **Remover os 5 substituídos que ficaram no repositório** (`components/home/*` e `layouts/AppLayout.tsx`).
3. **Fora da limpeza**: as 22 peças sem uso comprovado da FTI ficam para a etapa FTI/Gemini. `ClientContext` e `DriverContext` ficam para uma etapa com teste do retorno do Mercado Pago e da viagem ativa.
4. **Regressão antes e depois**:
   - type-check (a linha de base cai de 16 para 3);
   - build, unitários, regras, funções, integração e PWA;
   - homologação pelas telas;
   - conferência de que o pacote publicado não muda: mesmas fontes no mapa do build.
5. **Execução**: um PR só, com a lista exata de arquivos e a evidência de cada um (esta tabela).

## 6. Inventário completo

Colunas:
- **Atual**: onde o arquivo está hoje e quanto mudou.
- **Classificação** e **função original**.
- **Função atual**.
- **Importado por**: arquivos vivos que importam o arquivo.
- **Rota que depende**.
- **Integrações**.
- **Testes que protegem**.
- **Recomendação**.

| Arquivo original | Atual | Classificação | Função original | Função atual | Importado por | Rota que depende | Integrações | Testes que protegem | Recomendação |
|---|---|---|---|---|---|---|---|---|---|
| `.github/workflows/deploy.yml` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Deploy das Functions a cada push na main (--force) | Igual | — | — | — | functions-exports.test.ts | Manter; --force exige a lista de exports conferida (functions-exports.test.ts) |
| `api/pagamento.js` | mesmo lugar (+40/−20) | Reaproveitado e modernizado | Checkout Pro do Mercado Pago (Vercel) | Igual, com A1/A2 (link por valor, recusa não encerra) e autorização central | — | /api (Vercel) | — | pagamentos.test.ts, assinatura-mercado-pago.test.ts | Manter; tarifas intocadas |
| `api/reembolso.js` | mesmo lugar (+34/−8) | Reaproveitado e modernizado | Reembolso pelo Mercado Pago | Igual, com A3 (manual_review) e autorização central | — | /api (Vercel) | — | pagamentos.test.ts | Manter |
| `api/webhook.js` | mesmo lugar (+83/−4) | Reaproveitado e modernizado | Webhook do Mercado Pago | Igual, com A4 (x-signature) e A5 (frete inexistente) | — | /api (Vercel) | — | pagamentos.test.ts, assinatura-mercado-pago.test.ts | Manter |
| `firebase.json` | mesmo lugar (+14/−0) | Reaproveitado e modernizado | Firestore e Functions | Mais índices e emuladores; sem storage (decisão) | — | — | — | todas as suítes de emulador | Manter |
| `firestore.rules` | mesmo lugar (+267/−18) | Reaproveitado e modernizado | Regras originais (com lacunas F1–F5) | Regras corrigidas + coleções novas; publicação manual pendente de autorização | — | — | — | firestore.rules.test.ts (82) | Manter; publicar só com autorização |
| `functions/index.js` | mesmo lugar (+313/−132) | Dividido em novos módulos | 32 Cloud Functions num arquivo só | As 32 continuam aqui (nenhuma removida) + registro dos módulos novos (functions/modulos/*, regras em functions/lib/*); 83 exports | — | Cloud Functions | — | operacao.test.ts, empresa-fretes.test.ts, functions-exports.test.ts | Manter; extrair Fretes para módulo só com testes (E7) |
| `functions/package.json` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Dependências das Functions | Igual nesta cadeia; a main já tem Node 22 (#35) e o merge simulado preserva | — | — | — | CI | Manter; ao integrar, conferir node 22 |
| `index.html` | mesmo lugar (+21/−14) | Reaproveitado e modernizado | Página base, AdSense e manifesto | Sem AdSense nem manifesto (COM-1/PWA-1); zoom liberado | — | — | — | pwa.test.ts, consentimento.test.tsx | Manter |
| `package.json` | mesmo lugar (+23/−6) | Reaproveitado e modernizado | Scripts e dependências do app | Scripts de teste, demo e PWA | — | — | — | CI | Manter |
| `public/icon-192.png` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Ícone | Igual (manifesto gerado) | — | — | — | pwa.test.ts | Manter |
| `public/icon-512.png` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Logo oficial | Igual (fonte das cores da marca) | — | — | — | pwa.test.ts, ui.test.tsx | Manter |
| `public/manifest.webmanifest` | (removido) (removido) | Substituído | Manifesto manual (duplicado) | Removido na PWA-1; substituído por src/pwa/manifesto.ts (id fretogo-app-v2 preservado) | — | — | — | pwa.test.ts | Não recriar |
| `public/sw.js` | (removido) (removido) | Substituído | Service worker manual (duplicado) | Removido na PWA-1; substituído por src/pwa/sw.js (injectManifest, FCM no mesmo SW) | — | — | — | pwa.test.ts | Não recriar |
| `src/App.tsx` | mesmo lugar (+18/−64) | Dividido em novos módulos | Rotas, providers e bootstrap | Só o bootstrap; rotas em src/routes/AppRoutes.tsx | main.tsx | bootstrap | — | navegacao.test.tsx | Manter |
| `src/components/ChatFrete.tsx` | mesmo lugar (+3/−1) | Legado necessário | Chat do frete (cliente × motorista) | Igual, com selo da Torre (0.2) | Cliente.tsx, Motorista.tsx | /cliente, /motorista | Firestore | firestore.rules.test.ts (chat) | Manter até a UX das telas antigas |
| `src/components/DriverApp.tsx` | mesmo lugar (sem mudança) | Legado necessário | Casca do painel do motorista | Igual | Motorista.tsx | /motorista | — | nenhum teste automatizado de tela (tela antiga) | Manter (usado por /motorista) |
| `src/components/ErrorBoundary.tsx` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Captura de erro de tela | Igual | App.tsx | bootstrap | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/MapaCliente.tsx` | mesmo lugar (sem mudança) | Legado necessário | Mapa Google do frete | Igual (cliente, motorista, Torre) | Admin.tsx, Cliente.tsx, Motorista.tsx | /cliente, /motorista, /admin | Maps | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/OfertaModal.tsx` | mesmo lugar (sem mudança) | Duplicado | Modal de oferta | Cópia idêntica de components/motorista/OfertaModal.tsx; ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/components/client/ClientCancelModal.tsx` | mesmo lugar (sem mudança) | Legado necessário | Cancelar frete (cliente) | Igual | Cliente.tsx | /cliente | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/client/ClientDriverCard.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Cartão do motorista para o cliente | Ninguém importa (o /cliente usa ClientStatusCard) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/components/client/ClientStatusCard.tsx` | mesmo lugar (sem mudança) | Legado necessário | Situação do frete para o cliente | Igual | Cliente.tsx | /cliente | Firestore | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/client/ClientToast.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Aviso flutuante do cliente | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/components/driver/dashboard/AvailableFreights.tsx` | mesmo lugar (+2/−1) | Candidato à remoção | Lista de fretes do motorista (versão antiga) | Ninguém importa; o /motorista usa DriverRadar e FreightRequestModal | ninguém (fora do pacote) | — | — | pwa.test.tsx lê o arquivo (só confere que não há som externo) | Remover (LEGACY-2); ajustar a asserção de som em pwa.test.tsx |
| `src/components/driver/dashboard/DriverDashboardLayout.tsx` | mesmo lugar (sem mudança) | Legado necessário | Layout do painel do motorista | Igual | DriverApp.tsx, FreightRequestModal.tsx, Motorista.tsx | /motorista | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/driver/dashboard/DriverStats.tsx` | mesmo lugar (sem mudança) | Legado necessário | Números do motorista | Igual | DriverDashboardLayout.tsx | /motorista | Firestore | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/driver/dashboard/FreightRequestModal.tsx` | mesmo lugar (sem mudança) | Legado necessário | Oferta de frete recebida | Igual | DriverDashboardLayout.tsx | /motorista | — | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/components/driver/dashboard/OnlinePulse.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Animação "online" | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/components/driver/dashboard/RadarStatus.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Animação do radar | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/components/home/BenefitsSection.tsx` | mesmo lugar (sem mudança) | Substituído | Seção da Home antiga | Substituída por src/publico/* (COM-2 a COM-6); ninguém importa | ninguém (fora do pacote) | — | — | home.test.tsx (Home nova) | Remover (LEGACY-2) |
| `src/components/home/HeroSection.tsx` | mesmo lugar (sem mudança) | Substituído | Topo da Home antiga | Substituída por src/publico/*; ninguém importa | ninguém (fora do pacote) | — | — | home.test.tsx | Remover (LEGACY-2) |
| `src/components/home/Navbar.tsx` | mesmo lugar (sem mudança) | Substituído | Menu da Home antiga | Substituído por EstruturaPublica.tsx; ninguém importa | ninguém (fora do pacote) | — | — | home.test.tsx | Remover (LEGACY-2) |
| `src/components/home/RadarBackground.tsx` | mesmo lugar (sem mudança) | Substituído | Fundo animado da Home antiga | Substituído por Ilustracoes.tsx; ninguém importa | ninguém (fora do pacote) | — | — | visual-com6.test.tsx | Remover (LEGACY-2) |
| `src/components/motorista/DriverAuth.tsx` | mesmo lugar (sem mudança) | Legado necessário | Login próprio do /motorista | Igual (o /motorista ainda usa login próprio) | Motorista.tsx | /motorista | Auth | navegacao.test.tsx (rota existe; a tela é marcador); pwa.test.ts (rota abre no build) | Manter até a conta única cobrir o /motorista |
| `src/components/motorista/DriverCadastro.tsx` | mesmo lugar (sem mudança) | Legado necessário | Cadastro do transportador (motoristas_cadastros) | Igual; fonte da aprovação do transportador | Motorista.tsx | /motorista | Firestore, Auth, Storage | nenhum teste automatizado de tela (tela antiga); regras em firestore.rules.test.ts | Manter; não migrar |
| `src/components/motorista/DriverDashboard.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Painel antigo do motorista | Ninguém importa (substituído por DriverApp + DriverDashboardLayout) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/components/motorista/DriverHeader.tsx` | mesmo lugar (+3/−0) | Legado necessário | Cabeçalho do /motorista | Igual + desvincular aparelho ao sair (1.5) | Motorista.tsx | /motorista | Auth | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/components/motorista/DriverRadar.tsx` | mesmo lugar (sem mudança) | Legado necessário | Radar online/offline do motorista | Igual | Motorista.tsx | /motorista | — | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/components/motorista/OfertaModal.tsx` | mesmo lugar (sem mudança) | Duplicado | Modal de oferta | Idêntico a components/OfertaModal.tsx; ninguém importa nenhum dos dois | ninguém (fora do pacote) | — | — | nenhum | Remover os dois (LEGACY-2) |
| `src/config/platformLinks.ts` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Links da plataforma (WhatsApp de suporte) | Igual; usado pelas páginas públicas novas e pela viagem ativa | DriverActiveTrip.tsx, EstruturaPublica.tsx, Ajuda.tsx | /motorista, / (Home), viagem ativa (DriverActiveTrip) | — | paginas-empresas-ajuda.test.tsx | Manter; telefone sai do código na UX-6 |
| `src/context/ClientContext.tsx` | mesmo lugar (sem mudança) | Legado necessário | Estado do cliente (contexto) | Ninguém usa useClientContext; o provider em /cliente só lê a própria chave ao montar; a limpeza de fretogo_current_order existe mas nunca é chamada | AppRoutes.tsx | bootstrap | — | navegacao.test.tsx (rota /cliente?order=); demo | Remover numa etapa com teste do retorno do Mercado Pago (/cliente?order=) |
| `src/context/DriverContext.tsx` | mesmo lugar (sem mudança) | Legado necessário | Estado do motorista (contexto) | Ninguém usa useDriverContext; o provider ouve FRETOGO_TRIP_FINISHED e online e grava no localStorage | AppRoutes.tsx | bootstrap | — | nenhum teste automatizado de tela (tela antiga) | Investigar antes de remover (efeitos na viagem ativa) |
| `src/core/ai/README.md` | mesmo lugar (sem mudança) | Sem uso comprovado | Notas da FTI antiga | Só texto | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini |
| `src/core/ai/analytics/ia.metrics.ts` | mesmo lugar (sem mudança) | Legado necessário | Métricas da FTI | Usado pela Torre (Admin.tsx) | Admin.tsx | /admin | Firestore | nenhum teste automatizado de tela (tela antiga) | Manter até a etapa FTI |
| `src/core/ai/components/FTIChat.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Chat da FTI (versão antiga) | Ninguém importa; erro antigo de TypeScript (baseline) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) ou reescrever na etapa FTI |
| `src/core/ai/components/FTIWidget.tsx` | mesmo lugar (sem mudança) | Legado necessário | Botão FTI Online | Só em /cliente, /motorista e /admin (mostrarSeloFTI); erro antigo de TypeScript | App.tsx | bootstrap | — | navegacao-conta.test.ts (mostrarSeloFTI) | Manter até a etapa FTI |
| `src/core/ai/config/ia.config.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Configuração da FTI | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover ou reaproveitar na etapa FTI |
| `src/core/ai/engine/ia.parser.ts` | mesmo lugar (sem mudança) | Legado necessário | Lê a resposta da IA | Usado por ia.gemini.ts | ia.gemini.ts | /cliente, /motorista | — | nenhum teste automatizado de tela (tela antiga) | Manter até a etapa FTI |
| `src/core/ai/engine/ia.router.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Roteador de intenções | Ninguém importa; erro antigo de TypeScript | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/core/ai/events/ia.events.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Eventos da FTI | Ninguém importa; erro antigo de TypeScript | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/core/ai/hooks/useFTI.ts` | mesmo lugar (sem mudança) | Legado necessário | Hook da FTI (chama askFTI) | Usado pelo chat e pelo botão FTI; askFTI conferido no servidor (0.3) | ChatFrete.tsx, FTIWidget.tsx | /cliente, /motorista | Gemini | operacao.test.ts (askFTI) | Manter até a etapa FTI |
| `src/core/ai/knowledge/ia.admin.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (admin) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.company.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (company) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.crisis.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (crisis) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.driver.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (driver) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.escrow.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (escrow) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.ethics.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (ethics) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.gamification.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (gamification) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.identity.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (identity) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.language.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (language) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.marketing.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (marketing) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.matching.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (matching) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.negotiation.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (negotiation) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.personality.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (personality) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.rules.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (rules) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.support.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (support) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/knowledge/ia.system.prompt.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Texto de orientação da FTI (system.prompt) | Base de texto da FTI antiga; nenhum código a lê hoje; o prompt real está no servidor (askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI/Gemini: reaproveitar o texto útil no servidor e remover o arquivo |
| `src/core/ai/memory/ia.memory.ts` | mesmo lugar (sem mudança) | Legado necessário | Memória da conversa da FTI | Usado por useFTI | useFTI.ts | /cliente, /motorista | — | nenhum teste automatizado de tela (tela antiga) | Manter até a etapa FTI |
| `src/core/ai/prompts/ia.prompts.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Monta o prompt com as bases de texto | Ninguém importa (o prompt real fica no servidor, askFTI) | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI |
| `src/core/ai/services/ia.gemini.ts` | mesmo lugar (sem mudança) | Legado necessário | Chamada da FTI (callable askFTI) | Igual; a chave fica no servidor | useFTI.ts | /cliente, /motorista | Functions, Gemini | operacao.test.ts (askFTI) | Manter até a etapa FTI |
| `src/core/ai/types/ia.company.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Tipos da FTI | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI |
| `src/core/ai/types/ia.context.ts` | mesmo lugar (sem mudança) | Legado necessário | Tipos do contexto da FTI | Usado por useFTI e FTIWidget (só tipo) | FTIWidget.tsx, useFTI.ts | /cliente, /motorista | Gemini | nenhum teste automatizado de tela (tela antiga) | Manter até a etapa FTI |
| `src/core/ai/types/ia.driver.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Tipos da FTI | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI |
| `src/core/ai/types/ia.events.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Tipos de eventos da FTI | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI |
| `src/core/ai/types/ia.responses.ts` | mesmo lugar (sem mudança) | Legado necessário | Tipos da resposta da FTI | Usado por ia.parser e ia.gemini (só tipo) | ia.parser.ts, ia.gemini.ts | /cliente, /motorista | — | nenhum teste automatizado de tela (tela antiga) | Manter até a etapa FTI |
| `src/core/ai/types/ia.user.ts` | mesmo lugar (sem mudança) | Sem uso comprovado | Tipos da FTI | Só importado por tipos mortos | ninguém (fora do pacote) | — | — | nenhum | Revisar na etapa FTI |
| `src/core/ai/utils/ia.format.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Formata moeda e peso | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/core/ai/utils/ia.validator.ts` | mesmo lugar (sem mudança) | Legado necessário | Valida a pergunta da FTI | Usado por useFTI | useFTI.ts | /cliente, /motorista | Gemini | nenhum teste automatizado de tela (tela antiga) | Manter até a etapa FTI |
| `src/firebase.ts` | mesmo lugar (+18/−3) | Reaproveitado e modernizado | Inicializa o Firebase | Igual + emuladores do demo (só com VITE_USE_EMULATORS e localhost) | ChatFrete.tsx, EntradaDemo.tsx, ClientStatusCard.tsx, DriverStats.tsx, DriverAuth.tsx, DriverCadastro.tsx, DriverHeader.tsx, ContaProvider.tsx, ia.metrics.ts, Admin.tsx, Cliente.tsx, DriverActiveTrip.tsx, Motorista.tsx, ajudantesService.ts, cadastroService.ts, clientFreightService.ts, contratosService.ts, dispatchRealtimeService.ts, driverStateService.ts, empresaService.ts, firebaseRealtimeService.ts, frotaService.ts, notificationService.ts, paymentService.ts, privacidadeService.ts, publicacaoFreteService.ts, torreService.ts, tripLifecycleService.ts, vagasService.ts | /cliente, /motorista, /admin, viagem ativa (DriverActiveTrip) | Firestore, Auth, Functions, Storage | ambiente-demo.test.ts; todas as telas novas | Manter |
| `src/hooks/useClientFreight.ts` | mesmo lugar (sem mudança) | Legado necessário | Frete atual do cliente | Igual | Cliente.tsx | /cliente | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/hooks/useClientMap.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Mapa do cliente (hook) | Ninguém importa; erro antigo de TypeScript | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/hooks/useClientPayment.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Pagamento do cliente (hook) | Ninguém importa (o /cliente usa paymentService); erro antigo de TypeScript | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/hooks/useClientRealtime.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Tempo real do cliente (hook) | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/hooks/useDriverRealtime.ts` | mesmo lugar (sem mudança) | Legado necessário | Tempo real do motorista | Igual; erro antigo de TypeScript (NodeJS) | Motorista.tsx | /motorista | — | tsc-baseline.txt | Manter; corrigir o tipo quando tocar |
| `src/hooks/useFreightSecurity.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Checagem de segurança do frete (hook) | Ninguém importa (PIN validado no servidor) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/hooks/useRealtimeSystem.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Liga o orquestrador antigo | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/hooks/useTripRealtime.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Tempo real da viagem (hook) | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/index.css` | mesmo lugar (+45/−3) | Reaproveitado e modernizado | Estilos globais | Tema da marca (@theme), regra de links em @layer base, animações com reduzir movimento | main.tsx | — | — | ui.test.tsx | Manter |
| `src/layouts/AppLayout.tsx` | mesmo lugar (sem mudança) | Substituído | Layout com banner de cookies antigo | Substituído pelo LayoutPublico + ConsentimentoProvider (COM-1); ninguém importa | ninguém (fora do pacote) | — | — | consentimento.test.tsx | Remover (LEGACY-2) |
| `src/layouts/AppShell.tsx` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Casca geral do app | Igual (usado pelo App.tsx) | App.tsx | bootstrap | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/layouts/PageContainer.tsx` | mesmo lugar (sem mudança) | Candidato à remoção | Contêiner de página | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/lib/firestore-errors.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Tratamento de erro do Firestore | Ninguém importa (telas novas usam mensagemDeErro) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/lib/utils.ts` | mesmo lugar (sem mudança) | Candidato à remoção | cn() de classes | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/main.tsx` | mesmo lugar (+5/−49) | Dividido em novos módulos | Entrada do app + registro manual do SW | Entrada do app; registro do SW em src/pwa/registro.ts | entrada | — | — | pwa.test.ts | Manter |
| `src/pages/Admin.tsx` | mesmo lugar (+37/−5) | Legado necessário | Torre de controle | Igual + filas novas (cadastros, exclusões) e Torre por claim (0.4) | AppRoutes.tsx | /admin | Firestore, Auth, Functions | permissoes-admin.test.ts; homologação (Torre) | Manter; modernizar na UX das telas antigas |
| `src/pages/Cliente.tsx` | mesmo lugar (+33/−3) | Legado necessário | Publicar e pagar frete (cliente) | Igual + "Publicar como" empresa (1.5); retorno do Mercado Pago (?order=) intacto | AppRoutes.tsx | /cliente | Firestore, Auth, Realtime DB, Functions, Maps, Mercado Pago | navegacao.test.tsx, pagamentos.test.ts, publicacao-frete.test.tsx, demo | Manter; rota não pode mudar |
| `src/pages/DriverActiveTrip.tsx` | mesmo lugar (sem mudança) | Legado necessário | Viagem ativa (GPS, PIN, entrega) | Igual | Motorista.tsx | /motorista, viagem ativa (DriverActiveTrip) | Firestore, Auth, Functions, Storage | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/pages/Home.tsx` | mesmo lugar (+187/−1110) | Dividido em novos módulos | Home pública (1.300 linhas) | Home nova de 223 linhas; conteúdo em src/publico/* | AppRoutes.tsx | / (Home) | — | home.test.tsx, seo.test.ts, visual-com6.test.tsx | Manter |
| `src/pages/Motorista.tsx` | mesmo lugar (+45/−27) | Legado necessário | Painel do transportador | Igual + push por aparelho (1.5) e correção do carregamento infinito (E4-0) | AppRoutes.tsx | /motorista | Firestore, Auth | navegacao.test.tsx, pwa.test.ts, demo | Manter; rota não pode mudar (start_url antigo) |
| `src/services/clientFreightService.ts` | mesmo lugar (sem mudança) | Legado necessário | Gravações do frete do cliente | Igual | useClientFreight.ts, Cliente.tsx | /cliente | Firestore, Functions | empresa-fretes.test.ts | Manter |
| `src/services/dispatchQueueService.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Fila de despacho no navegador | Ninguém importa; 5 erros antigos de TypeScript; o despacho real é do servidor | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2); já apontado em docs/auditoria-0.4.md |
| `src/services/dispatchRealtimeService.ts` | mesmo lugar (sem mudança) | Legado necessário | Escuta de despacho do motorista | Igual | DriverActiveTrip.tsx, Motorista.tsx | /motorista, viagem ativa (DriverActiveTrip) | Auth | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/services/driverMatchingService.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Matching no navegador | Ninguém importa; lê motoristas_online, negado pelas regras desde a 0.2 | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2); já apontado na 0.4 |
| `src/services/driverRealtimeListener.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Escuta do motorista (versão antiga) | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/services/driverStateService.ts` | mesmo lugar (sem mudança) | Legado necessário | Estado online/offline do motorista | Igual | DriverRadar.tsx | /motorista | Firestore, Auth | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/services/eventBusService.ts` | mesmo lugar (sem mudança) | Legado necessário | Barramento de eventos do app antigo | Igual | firebaseRealtimeService.ts, paymentService.ts | /cliente, /motorista, /admin, viagem ativa (DriverActiveTrip) | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/services/firebaseRealtimeService.ts` | mesmo lugar (sem mudança) | Legado necessário | Escutas do Firestore do app antigo | Igual | dispatchRealtimeService.ts, locationRealtimeService.ts | /motorista, viagem ativa (DriverActiveTrip) | Firestore | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/services/locationRealtimeService.ts` | mesmo lugar (sem mudança) | Legado necessário | GPS em tempo real do motorista | Igual | useDriverRealtime.ts, DriverActiveTrip.tsx, Motorista.tsx, dispatchRealtimeService.ts | /motorista, viagem ativa (DriverActiveTrip) | — | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/services/locationService.ts` | mesmo lugar (sem mudança) | Legado necessário | Posição e distância | Igual | Cliente.tsx, DriverActiveTrip.tsx | /cliente, /motorista, viagem ativa (DriverActiveTrip) | — | nenhum teste automatizado de tela (tela antiga) | Manter |
| `src/services/mapsLoader.ts` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Carrega o Google Maps | Igual; também usado pelos serviços novos (cidade, ponto de chegada) | Cliente.tsx, cadastroService.ts, contratosService.ts | /cliente | Maps | contrato.test.tsx (via serviço simulado) | Manter |
| `src/services/matchingEngine.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Matching no navegador | Só importado pelo dispatchQueueService (morto) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2); já apontado na 0.4 |
| `src/services/motoristaFlow.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Fluxo do motorista (versão antiga) | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/services/notificationService.ts` | mesmo lugar (+57/−11) | Reaproveitado e modernizado | Push do navegador | Registro por aparelho (dispositivos), SW único, desvincular ao sair | DriverHeader.tsx, ContaProvider.tsx, Cliente.tsx, Motorista.tsx | /cliente, /motorista | Firestore, Functions, FCM | dispositivos.test.ts, pwa.test.ts | Manter |
| `src/services/orchestrator.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Orquestrador de despacho | Ninguém importa; só funções que avisam "obsoleto" | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2); já apontado na 0.4 |
| `src/services/paymentService.ts` | mesmo lugar (+3/−2) | Reaproveitado e modernizado | Pagamento (chama /api) | Igual + autorização central | Admin.tsx, Cliente.tsx | /cliente, /admin | Firestore, Auth, Mercado Pago | pagamentos.test.ts | Manter |
| `src/services/realtimeDriverService.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Serviço de motorista em tempo real | Ninguém importa; erro antigo de TypeScript | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/services/realtimeOrchestrator.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Orquestrador em tempo real | Só importado por useRealtimeSystem (morto) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/services/stateSynchronizationService.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Sincronização de estados | Só importado por realtimeOrchestrator (morto) | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/services/tripLifecycleService.ts` | mesmo lugar (+8/−1) | Reaproveitado e modernizado | Ciclo da viagem (callables) | Igual + validação do PIN por etapa (0.3) | DriverActiveTrip.tsx, dispatchRealtimeService.ts | /motorista, viagem ativa (DriverActiveTrip) | Functions | operacao.test.ts | Manter |
| `src/services/tripRealtimeListener.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Escuta da viagem (versão antiga) | Ninguém importa | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/services/tripStateService.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Estado da viagem (versão antiga) | Ninguém importa; 2 erros antigos de TypeScript | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `src/state/driverStateMachine.ts` | mesmo lugar (sem mudança) | Legado necessário | Máquina de estados do motorista | Igual | dispatchRealtimeService.ts, driverStateService.ts, firebaseRealtimeService.ts, tripLifecycleService.ts | /motorista, viagem ativa (DriverActiveTrip) | — | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/state/tripStateMachine.ts` | mesmo lugar (sem mudança) | Legado necessário | Máquina de estados da viagem | Igual | Admin.tsx, DriverActiveTrip.tsx, dispatchRealtimeService.ts, tripLifecycleService.ts | /motorista, /admin, viagem ativa (DriverActiveTrip) | — | tests/functions/operacao.test.ts, empresa-fretes.test.ts; demo (/motorista, /cliente?order=) | Manter |
| `src/types/driver.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Tipos do motorista (versão antiga) | Só importado por realtimeDriverService (morto) | ninguém (fora do pacote) | — | — | nenhum | Remover junto (LEGACY-2) |
| `src/types/index.ts` | mesmo lugar (sem mudança) | Candidato à remoção | Tipos gerais antigos (OrderStatus, VehicleType…) | Ninguém importa; categorias reais em functions/lib/regras-operacionais.js e src/lib/categoriasVeiculo.ts | ninguém (fora do pacote) | — | — | nenhum | Remover (LEGACY-2) |
| `tsconfig.json` | mesmo lugar (+2/−1) | Reaproveitado e modernizado | Configuração do TypeScript | Ajuste de inclusão | — | — | — | type-check | Manter |
| `tsconfig.node.json` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | TypeScript do Vite | Igual | — | — | — | type-check | Manter |
| `vercel.json` | mesmo lugar (sem mudança) | Reaproveitado sem alteração | Rotas da Vercel | Igual | — | — | — | pwa.test.ts (rotas) | Manter |
| `vite.config.ts` | mesmo lugar (+15/−35) | Reaproveitado e modernizado | Build do Vite (com PWA duplicado) | PWA único (injectManifest), manifesto gerado | — | — | — | pwa.test.ts | Manter |

## 7. Como reproduzir

Os scripts usados ficam fora do repositório, porque são de análise e não de produto. Comandos:
- `git ls-tree -r --name-only 2fb04e7` lista os arquivos originais.
- `git diff -M --name-status 2fb04e7 HEAD` e `git diff -M --numstat 2fb04e7 HEAD` mostram o estado e as linhas mudadas.
- A alcançabilidade é a leitura dos `import`/`import()`/`require` a partir das entradas.
- O build com mapa é `npx vite build --sourcemap --outDir <pasta temporária>`, comparando o campo `sources` dos `.map`.

## 8. LEGACY-2: limpeza executada

Aprovada pelo responsável. Branch `claude/legacy-2-limpeza` (base: LEGACY-1).

### Conferência individual antes de excluir
- Busca de `import`, `import()`, `export from` e `require` de cada um dos 40 arquivos na `main` atual (`8e691db`) e na ponta de **cada um dos 39 PRs abertos** (#8 a #47, inclusive o #20, que não está na cadeia linear). Nenhuma referência fora dos próprios 40.
- Controle positivo da mesma busca: `tripStateMachine` (10 arquivos), `ClientContext` (1) e `mapsLoader` (2 a 4) são encontrados em todas as versões.
- Nenhum dos 40 está fora da lista aprovada. Ficaram de fora, como combinado:
  - os 22 arquivos da FTI antiga sem uso comprovado;
  - `ClientContext` e `DriverContext`;
  - rotas antigas, Mercado Pago (`api/*`, `paymentService`), Firebase, as 32 Cloud Functions originais;
  - fretes, despacho, PIN e rastreamento;
  - `vercel.json` e as configurações.
- Único teste que lia um dos arquivos: `tests/unit/pwa.test.tsx` lia `AvailableFreights.tsx` para conferir que não havia som externo. A checagem passou a varrer **todo** o `src`, o que é mais forte. Controle negativo: um arquivo com `https://x.com/a.mp3` faz o teste falhar.

### Arquivos excluídos (40)
- `src/components/OfertaModal.tsx`
- `src/components/client/ClientDriverCard.tsx`
- `src/components/client/ClientToast.tsx`
- `src/components/driver/dashboard/AvailableFreights.tsx`
- `src/components/driver/dashboard/OnlinePulse.tsx`
- `src/components/driver/dashboard/RadarStatus.tsx`
- `src/components/home/BenefitsSection.tsx`
- `src/components/home/HeroSection.tsx`
- `src/components/home/Navbar.tsx`
- `src/components/home/RadarBackground.tsx`
- `src/components/motorista/DriverDashboard.tsx`
- `src/components/motorista/OfertaModal.tsx`
- `src/core/ai/components/FTIChat.tsx`
- `src/core/ai/config/ia.config.ts`
- `src/core/ai/engine/ia.router.ts`
- `src/core/ai/events/ia.events.ts`
- `src/core/ai/utils/ia.format.ts`
- `src/hooks/useClientMap.ts`
- `src/hooks/useClientPayment.ts`
- `src/hooks/useClientRealtime.ts`
- `src/hooks/useFreightSecurity.ts`
- `src/hooks/useRealtimeSystem.ts`
- `src/hooks/useTripRealtime.ts`
- `src/layouts/AppLayout.tsx`
- `src/layouts/PageContainer.tsx`
- `src/lib/firestore-errors.ts`
- `src/lib/utils.ts`
- `src/services/dispatchQueueService.ts`
- `src/services/driverMatchingService.ts`
- `src/services/driverRealtimeListener.ts`
- `src/services/matchingEngine.ts`
- `src/services/motoristaFlow.ts`
- `src/services/orchestrator.ts`
- `src/services/realtimeDriverService.ts`
- `src/services/realtimeOrchestrator.ts`
- `src/services/stateSynchronizationService.ts`
- `src/services/tripRealtimeListener.ts`
- `src/services/tripStateService.ts`
- `src/types/driver.ts`
- `src/types/index.ts`

### Antes e depois (mesmas verificações)

| Verificação | Antes | Depois |
|---|---|---|
| Erros de TypeScript (`tsc --noEmit`) | 16 | **3** (nenhum novo; os 13 que sumiram eram dos arquivos removidos) |
| `npm run type-check` | ok | ok |
| `tsc-baseline.txt` | 16 linhas | 3 linhas (só remoções, nenhuma linha acrescentada) |
| Build | ok | ok |
| Fontes no mapa do pacote | 581 | 581, **lista idêntica** |
| Arquivos do pacote | 89 (+ mapas) | 89, mesmos nomes |
| JavaScript do pacote | — | igual, exceto o nome com hash dos arquivos e o `sw.js` |
| `sw.js` | — | só muda a `revision` do `index.html` na lista de cache (efeito do nome novo da folha de estilos) |
| Folha de estilos | — | 171 regras a menos, todas de classes escritas só nos arquivos removidos (nenhuma aparece como classe no código que ficou) |
| Exports do servidor | 83 | 83, lista idêntica |
| Rotas (`AppRoutes.tsx`) | 47 | 47, lista idêntica |
| Unitários | 482 | 482 |
| Regras do Firestore | 82 | 82 |
| Funções | 59 | 59 |
| Integração | 142 | 142 |
| PWA (Chromium) | 11 | 11 |
| Homologação pelas telas (5 perfis) | 31/31 | 31/31, mesmas etapas |

Conclusão: nenhum fluxo, export do servidor, rota ou comportamento do aplicativo mudou. O código-fonte perdeu 40 arquivos sem uso. Regras, integrações, domínio, DNS, configuração de produção e pagamentos não foram tocados.

### O que continua para depois
- FTI antiga (22 arquivos): etapa FTI/Gemini.
- `ClientContext` e `DriverContext`: etapa com teste do retorno do Mercado Pago e da viagem ativa.
- Os 3 erros antigos de TypeScript restantes (`FTIWidget.tsx`, `useFTI.ts`, `useDriverRealtime.ts`): corrigir ao tocar nesses arquivos.
