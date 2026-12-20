# FRETOGO: guia para agentes

Plataforma única com dois mercados na mesma conta:
- **Fretes**: evolução do sistema atual (referência funcional: Fretebras).
- **Serviços operacionais**: ajudantes e equipes (referência funcional: PX).

Uma empresa usa os dois módulos com um só cadastro. A RR Operações é uma prestadora como as outras, sem exclusividade. Evoluir o código existente; não reconstruir.

## Estrutura
- App: `fretemax-projeto-final/` (React 18 + Vite 5 + Tailwind 4 + TypeScript, PWA única para todos os perfis).
- Cloud Functions v1: `fretemax-projeto-final/functions/index.js` (fretes, despacho, Torre) e `functions/modulos/*.js` (módulos novos, registrados no fim do `index.js` com `Object.assign(exports, ...)`).
- Regras puras e testáveis: `functions/lib/*.js`.
- API na Vercel (Mercado Pago): `fretemax-projeto-final/api/`.
- Documentação de decisões: `docs/` (`decisoes-comerciais.md`, `auditoria-0.4.md`, `modelo-dados-1.1.md`, `homologacao-pwa.md`, `proposta-home-publica.md`).

## Rotas e conta única (etapa 1.2)
- Mapa de rotas: `src/routes/AppRoutes.tsx` (o `App.tsx` só faz o bootstrap). Cada área é carregada sob demanda (`React.lazy`); a Home fica no pacote principal.
- **Rotas que não podem mudar**: `/cliente` (retorno do Mercado Pago em `/cliente?order=<freteId>`, ver `api/pagamento.js`), `/motorista` (`start_url` dos PWAs instalados), `/admin` e os 7 redirecionamentos antigos (`REDIRECIONAMENTOS_LEGADOS`). Coberto por `tests/unit/navegacao.test.tsx`.
- Conta única: `/entrar` e `/inicio` ficam dentro do `ContaLayout` (`ContaProvider`). `/cliente`, `/motorista` e `/admin` ainda usam o login próprio e não dependem do provedor.
- Regras da conta (opções do `/inicio`, `decidirAcesso`, `destinoSeguro`) em `src/lib/conta.ts`, sem Firebase. Telas usam `useConta()` de `src/context/contaContexto.ts`; nos testes, injeta-se uma conta simulada por esse contexto.
- Se `usuarios/{uid}` não puder ser lido (regras ou funções da 1.1 não publicadas), a conta fica `indisponivel` e o `/inicio` mostra só os atalhos antigos.
- A matriz de papéis do app (`src/lib/permissoesOrganizacao.ts`) é cópia da do servidor; `tests/unit/conta.test.ts` falha se divergirem.
- AdSense: só na página pública (injetado pela Home). O `index.html` guarda apenas a meta de identificação da conta.

## Área da empresa (etapa 1.3)
- Rotas `/empresa`, `/empresa/nova`, `/empresa/:orgId`, `/empresa/:orgId/equipe`, `/empresa/:orgId/dados` e `/empresa/:orgId/configuracoes`, dentro do `ContaLayout`, com `RotaProtegida requisito="registro"`.
- Telas em `src/pages/empresa/`; regras puras em `src/lib/empresa.ts` (`cartoesDoPainel`, `acoesSobreMembro`, `oQuePodeFazer`). Operações pelo contexto `src/context/empresaContexto.ts`; a implementação real é `src/services/empresaService.ts`, entregue pelo `ContaLayout`. Nos testes, injetam-se serviços simulados pelo mesmo contexto.
- Gravações sempre pelas Cloud Functions do cadastro. A lista da equipe usa `listarMembrosOrganizacao`, porque as regras não deixam o app ler `usuarios/{uid}` de outra pessoa; ela devolve só uid, nome, e-mail, papel e status.
- `podeGerirMembroOrganizacao` (`src/lib/permissoesOrganizacao.ts`) é cópia da regra do servidor; `tests/unit/empresa.test.tsx` compara todas as combinações.
- Adicionar membro exige que a pessoa já tenha conta e cadastro concluído; ainda não há convite por e-mail.
- "Publicar frete" leva ao fluxo atual `/cliente`, que ainda não grava `organizacaoId` (etapa 1.5). O que não existe aparece como "Em breve", sem link.
- Proposta da Home pública: `docs/proposta-home-publica.md` (a Home não foi alterada).

## PWA (etapa PWA-1)
- Um só manifesto: `src/pwa/manifesto.ts`, gerado pelo build como `/manifest.webmanifest`. **O `id` `fretogo-app-v2` não pode mudar** (identifica as instalações existentes). `start_url` é `/inicio`. Não recriar `public/manifest.webmanifest` nem link de manifesto no `index.html`.
- Um só service worker: `src/pwa/sw.js` (injectManifest), publicado como `/sw.js`. Ele também é o do Firebase Messaging (`getToken` recebe o registro de `obterRegistroServiceWorker()`); não criar `firebase-messaging-sw.js`. Registro único em `src/pwa/registro.ts`, chamado pelo `main.tsx` só em produção.
- Cache: só os arquivos do build. Nunca cachear `/api`, Firestore, Storage, documentos ou tokens. Sem internet, o `AvisosPWA` avisa que os dados podem estar desatualizados.
- Atualização: modo `prompt`, nunca recarrega sozinho. O aviso "Nova versão disponível" não aparece em `/motorista`, `/cliente` e `/admin` (`src/pwa/politicaAtualizacao.ts`); ali a versão nova entra quando o app é fechado e reaberto.
- Sons locais em `public/sons/` (`src/lib/sons.ts`); não usar áudio de sites externos.
- Zoom liberado no `index.html`. Itens que dependem de aparelho: `docs/homologacao-pwa.md`.

## Testes (rodar dentro de `fretemax-projeto-final/`)
```
npm run type-check      # falha só com erro NOVO; 16 erros antigos estão em tsc-baseline.txt
npm run build
npm run test:unit
npm run test:rules      # emulador do Firestore
npm run test:functions  # emulador do Firestore
npm run test:integracao # emuladores do Firestore e do Auth
npm run test:pwa        # dois builds com Firebase falso + Chromium (Playwright)
```
Exige Java 21 e firebase-tools 15 (a 16 pede Java 25). O `test:pwa` usa o Chromium do Playwright no modo sem tela novo (`channel: 'chromium'`); no CI ele é instalado com `npx playwright install --with-deps chromium`. Projeto de teste: `demo-fretogo` (nunca um projeto real).
Testes de telas e rotas: arquivos `tests/unit/*.test.tsx` com `// @vitest-environment jsdom` e `@testing-library/react`; as páginas antigas entram como marcadores (`vi.mock`), sem Firebase.
`tests/unit/functions-exports.test.ts` fixa a lista exata de exports (hoje 41). Mudar essa lista é decisão consciente: o `deploy.yml` usa `--force` e apaga em produção a função que sumir do código.
Testes `it.fails` documentam falhas conhecidas (A1–A3 de pagamentos): não converter em `skip` para obter CI verde.

## Fluxo de trabalho
- Uma branch e um PR por etapa, empilhados: cada PR tem como base a branch da etapa anterior.
- Ordem de merge: na sequência das etapas, sempre com "Create a merge commit" e trocando antes a base do PR seguinte para `main`.
- Nunca commitar em `main`, mesclar, fazer deploy, alterar produção, segredos ou dados reais sem autorização explícita.
- Push na `main` dispara `deploy.yml` (só Functions). Regras do Firestore são publicadas à parte, manualmente.
- Nenhuma mudança em tarifas, comissões, repasses ou no comportamento do Mercado Pago sem aprovação específica.

## Decisões de arquitetura que valem para as próximas etapas
- **Administração**: Torre = custom claim `admin: true`; QA = `isQA: true`. Um único módulo por camada (`functions/lib/autorizacao.js`, `api/_lib/autorizacao.js`, `src/lib/autorizacao.ts`, `isAdmin()`/`isQATester()` em `firestore.rules`). UID e e-mails legados são aceitos só durante a transição. Atribuição de claims: `scripts/permissoes-admin.mjs` (simulação por padrão).
- **Privacidade**: não repetir em chat, commits ou PRs o UID e os e-mails legados que estão no código; mascarar em saídas de terminal.
- **Cadastro único (etapa 1.1)**: `usuarios`, `organizacoes` (+ `membros`), `organizacoes_documentos`, `prestadores`, `verificacoes`, `auditoria_cadastro`. Só o servidor grava; as regras permitem apenas leitura por dono do dado, membro ativo ou Torre. QA não lê essas coleções. Modelo completo em `docs/modelo-dados-1.1.md`.
- **Atividades, não classes**: uma conta pode ser motorista, prestador e membro de organizações ao mesmo tempo (`usuarios/{uid}.atividades`). Uma organização pode ser contratante e prestadora, com Fretes, Serviços ou ambos.
- **Motoristas**: `motoristas_cadastros` continua sendo a fonte da aprovação. O cadastro novo só aponta para ele; não copiar status nem migrar registros.
- **Papéis na organização**: dono, gestor, operador, financeiro (matriz em `functions/lib/cadastro-regras.js`). Motorista e prestador autônomos atuam sem organização. CNPJ não é exigido do prestador.
- **Documentos privados**: guardar caminho interno do Storage (`verificacoes/{uid}/...`), nunca URL de download. As regras do Storage não estão no repositório: não adicionar `storage.rules` ao `firebase.json` sem conhecer as regras do painel.
- **Módulos de negócio separados**: estados, contratos, cálculos, taxas e lançamentos financeiros de Fretes e de Serviços nunca se misturam; a infraestrutura (identidade, organizações, notificações, suporte, Torre) é compartilhada.

## Conflitos conhecidos (não resolvidos)
- `clientes/{uid}` é usado pelo app e pelas Functions (token de push), mas não tem regra: não funciona pelo navegador. Tratamento previsto na etapa 1.4.
- Dados da empresa copiados em cada frete (`empresaNome`, `empresaDocumento`, `clienteZap`): mantidos até a etapa 1.4, quando o frete passa a referenciar `organizacaoId`.
- Pagamentos A1–A5 (`docs/auditoria-0.4.md`): aguardam aprovação para correção.
