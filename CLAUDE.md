# FRETOGO: guia para agentes

## Retomar o trabalho (ler primeiro)
1. Ler `docs/FRETOGO_PLANO_CONCLUSAO.md` (estado real, matriz única, grupos de integração e fases até o lançamento), `docs/FRETOGO_PLANO_UNICO.md` (estado real, modalidades, modelo comercial, ordem dos PRs e publicação) e `docs/FRETOGO_CURRENT_STATUS.md` (último passo concluído, pendências do responsável e o **próximo passo exato**).
1b. **Estado de cada funcionalidade e o que é proposta ou decisão:** `docs/FRETOGO_ESPECIFICACAO_MESTRE.md` (fonte única; substitui a matriz do plano de conclusão). Atualizar ao mudar o estado de um item.
2. Ler `docs/FRETOGO_MASTER_PLAN.md` (fases E0 a E7, pontos de aprovação) e, conforme a tarefa, `FRETOGO_PRODUCT_MAP.md`, `FRETOGO_SCREEN_MAP.md`, `FRETOGO_DATA_ARCHITECTURE.md`, `FRETOGO_INTEGRATIONS.md`, `FRETOGO_COMMERCIAL_MODEL.md`, `FRETOGO_TEST_PLAN.md`.
3. Conferir no GitHub os PRs abertos, a base de cada um e o CI (`gh api repos/rodrigovtr38-hash/fretogo/pulls?state=open`). Nunca depender só do histórico da conversa.
4. Ao terminar cada etapa: atualizar `FRETOGO_CURRENT_STATUS.md` (feito, arquivos, testes, decisões, pendências, próximo passo) e `FRETOGO_CHANGELOG.md`.

Plataforma única com dois mercados na mesma conta:
- **Fretes**: evolução do sistema atual (referência funcional: Fretebras).
- **Serviços operacionais**: ajudantes e equipes (referência funcional: PX).

Uma empresa usa os dois módulos com um só cadastro. A RR Operações é uma prestadora como as outras, sem exclusividade. Evoluir o código existente; não reconstruir.

## Estrutura
- App: `fretemax-projeto-final/` (React 18 + Vite 5 + Tailwind 4 + TypeScript, PWA única para todos os perfis).
- Cloud Functions v1: `fretemax-projeto-final/functions/index.js` (fretes, despacho, Torre) e `functions/modulos/*.js` (módulos novos, registrados no fim do `index.js` com `Object.assign(exports, ...)`).
- Regras puras e testáveis: `functions/lib/*.js`.
- API na Vercel (Mercado Pago): `fretemax-projeto-final/api/`.
- Documentação de decisões: `docs/` (`decisoes-comerciais.md`, `auditoria-0.4.md`, `modelo-dados-1.1.md`, `homologacao-pwa.md`, `proposta-home-publica.md`, `documentos-por-perfil.md`, `ux-arquitetura.md`, `descoberta-comercial.md`, `consolidacao-mercados.md`, `andamento.md`, `integracao.md`, e os da etapa de modalidades: `modalidades-transporte.md`, `cadastro-veiculos-e-cnh.md`, `classificacao-antt.md`, `modelo-comercial-fretogo.md`, `modelo-financeiro.md`, `arquitetura-mercados.md`, `plano-implementacao.md`; e o conjunto `FRETOGO_*.md`, ponto de entrada).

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
- "Publicar frete" leva ao fluxo atual `/cliente?org=<id>` (etapa 1.5). O que não existe aparece como "Em breve", sem link.
- Proposta da Home pública: `docs/proposta-home-publica.md` (a Home não foi alterada).

## Perfil do prestador, documentos e Torre (etapa 1.4)
- `/perfil/prestador` (`src/pages/perfil/PerfilPrestador.tsx`, `RotaProtegida requisito="registro"`): funções, região, distância, dias, transporte, alimentação, autônomo ou por empresa prestadora, CPF opcional. Grava só por `salvarPerfilPrestador`. Regras puras e cópia das listas do servidor em `src/lib/prestador.ts` (`tests/unit/prestador.test.tsx` compara).
- Documentos: o arquivo vai em base64 para `enviarDocumentoVerificacao`, que grava com o Admin SDK em `verificacoes/{uid}/` (sem token de download) e devolve só o caminho. `solicitarVerificacao` confere se o arquivo existe. Só a Torre lê, por `lerDocumentoVerificacao` (auditado). O app **não** usa o Storage do navegador para esses documentos, então não depende das regras do painel. Componente único: `src/components/EnvioDocumentos.tsx` (prestador e empresa).
- Torre: a aba "Frota" do `Admin.tsx` mostra `src/pages/torre/FilaCadastros.tsx` (serviços em `src/context/torreContexto.ts` / `src/services/torreService.ts`). Motorista é decidido por `decidirCadastroMotorista` (status `aprovado` ou `rejeitado`, nunca outro valor); só `status`, `motivoDecisao`, `decididoPor`, `decididoEm` e `historicoDecisoes` mudam. Os documentos antigos do motorista continuam como URLs em `motoristas_cadastros` e não são migrados.
- `auditoria_cadastro` continua fechada para o app, inclusive para a Torre; o histórico da tela vem de `verificacoes` e `motoristas_cadastros`.
- Testes de integração usam `firebase.testes.json` (Firestore, Auth e Storage, com `tests/storage.testes.rules`, que nega tudo). **Não** colocar `storage` no `firebase.json`.
- Matriz de documentos por perfil: `docs/documentos-por-perfil.md`. Nenhum documento é exigência legal enquanto o jurídico não validar.

## Empresa nos fretes e aparelhos de push (etapa 1.5)
- Frete da empresa: o app manda só `organizacaoId` no payload de `criarFreteB2B`. O servidor confere, dentro da transação, vínculo ativo, papel com `operacoes.publicar` (dono, gestor, operador; financeiro não), `modulos.fretes` e empresa não suspensa (`functions/lib/fretes-organizacao.js`), e grava `organizacaoId`, `publicadoPor`, `organizacaoFotografia` e os campos antigos (`empresaNome`, `empresaDocumento`, `clienteNome`, `clienteDocumento`, `clienteZap`) com os dados oficiais, por cima do que o navegador mandou. Sem `organizacaoId`, o fluxo antigo segue igual.
- `atualizarFreteB2B`: a empresa de um frete nunca muda nem é adicionada depois; frete da empresa reaplica os dados oficiais e reconfere o vínculo. Preço, comissão, cotação, pagamento e despacho não mudaram.
- `/cliente`: "Publicar como" (`src/components/client/EmpresaDaPublicacao.tsx`, `src/hooks/useEmpresaDaPublicacao.ts`, regras em `src/lib/publicacaoFrete.ts`, cópia da regra do servidor comparada em `tests/unit/publicacao-frete.test.tsx`). Uma empresa: escolhida sozinha; várias: a pessoa escolhe; link `?org=<id>`; sem empresa ou cadastro indisponível: fluxo antigo. O retorno do Mercado Pago (`?order=`) não mudou.
- Regras: membro ativo lê fretes com `organizacaoId` da empresa (os PINs em `secrets` continuam só do `clienteId`, Torre e QA). Lista em `/empresa/:orgId/fretes` ("Minhas oportunidades"), só leitura, sem índice composto.
- Push: `registrarDispositivo` e `removerDispositivo` (`functions/modulos/dispositivos.js`) guardam o token em `dispositivos/{sha256(token)}` (regras: tudo negado ao app). `sendPushInternal` envia para os aparelhos do perfil e para o token antigo (`clientes/{uid}` e `motoristas_cadastros/{uid}`), sem repetir, e apaga só registros novos que o FCM recusou. O motorista continua gravando `fcmToken` no próprio cadastro; o cliente não grava mais em `clientes/{uid}`. Ao sair da conta, o app tenta desvincular o aparelho (até 3 s).
- Fretes antigos não são migrados. `scripts/auditar-fretes-organizacao.mjs` é só leitura (não existe modo de aplicar).

## PWA (etapa PWA-1)
- Um só manifesto: `src/pwa/manifesto.ts`, gerado pelo build como `/manifest.webmanifest`. **O `id` `fretogo-app-v2` não pode mudar** (identifica as instalações existentes). `start_url` é `/inicio`. Não recriar `public/manifest.webmanifest` nem link de manifesto no `index.html`.
- Um só service worker: `src/pwa/sw.js` (injectManifest), publicado como `/sw.js`. Ele também é o do Firebase Messaging (`getToken` recebe o registro de `obterRegistroServiceWorker()`); não criar `firebase-messaging-sw.js`. Registro único em `src/pwa/registro.ts`, chamado pelo `main.tsx` só em produção.
- Cache: só os arquivos do build. Nunca cachear `/api`, Firestore, Storage, documentos ou tokens. Sem internet, o `AvisosPWA` avisa que os dados podem estar desatualizados.
- Atualização: modo `prompt`, nunca recarrega sozinho. O aviso "Nova versão disponível" não aparece em `/motorista`, `/cliente` e `/admin` (`src/pwa/politicaAtualizacao.ts`); ali a versão nova entra quando o app é fechado e reaberto.
- Sons locais em `public/sons/` (`src/lib/sons.ts`); não usar áudio de sites externos.
- Zoom liberado no `index.html`. Itens que dependem de aparelho: `docs/homologacao-pwa.md`.

## Pagamentos (etapa 0.5)
- Correções A1–A5 descritas em `docs/auditoria-0.4.md`. Tarifas, comissões, split, repasse e QA não mudaram.
- Recusa de cartão não encerra o frete (`pagamentoStatus: 'recusado'`, frete continua em `aguardando_pagamento`, o link continua válido).
- O link de pagamento guarda `checkoutValor` e só é reaproveitado com o mesmo valor; editar ou reprecificar o frete apaga o link.
- O aceite recusa frete em reembolso; estorno concluído com viagem aceita vai para `statusReembolso: 'manual_review'` + `revisaoTorre`, sem cancelar.
- Webhook: `x-signature` conferido com `MERCADO_PAGO_WEBHOOK_SECRET` (Vercel); sem a variável, comportamento anterior. `MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA=true` recusa notificação sem assinatura (ligar só depois de confirmar no painel). Frete inexistente responde 200 e grava em `auditoria_pagamentos` (fechada ao app).

## Experiência e visual (etapa UX-1, só documentação)
- Referência única: `docs/ux-arquitetura.md` (mapa de telas, jornadas, matriz de botões, design system, plano UX-2 a UX-7). Protótipo navegável fora do repositório (link no documento), com dados de exemplo.
- Cores da logo oficial (`public/icon-512.png`): azul-marinho `#08294F` e amarelo `#FECE02`. A troca do tema escuro com ciano depende da decisão UX-D1.
- Páginas públicas e cadastro em passos (etapa UX-1B, só documentação): `docs/descoberta-comercial.md` (Home, `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, cookies, plano COM-1 a COM-5 e CAD-1 a CAD-3). Fato registrado na UX-1B (corrigido na COM-1): a Home carregava o AdSense sem consentimento.
- Fretebras × PX e modelo consolidado (etapa UX-1C, só documentação): `docs/consolidacao-mercados.md`. Fretes terá dois modos: rápido (fluxo atual, preservado) e mural (propostas, Fase 2). Serviços com coleções próprias (Fase 3). Primeira entrega: UX-2, COM-1 e COM-2.
- **Design system (etapa UX-2)**: `src/ui/` (tema claro com as cores da logo, sem Firebase). Cores em `src/ui/tema.ts` e no `@theme` de `src/index.css` (classes `bg-marinho`, `text-amarelo`, `bg-nevoa`, `font-titulo`); `tests/unit/ui.test.tsx` confere o contraste AA dos pares usados. Amarelo nunca é texto sobre branco. Animações respeitam `prefers-reduced-motion` (`.fg-surgir`, `.fg-sem-movimento-reduzido`). Fontes: as do sistema (nenhuma fonte externa é baixada). `src/pages/empresa/ui.tsx` (tema escuro) continua nas telas antigas até a UX-3.
- **Cookies (etapa COM-1)**: páginas públicas (`/`, `/cookies` e as comerciais futuras) ficam dentro de `src/publico/LayoutPublico.tsx`, que monta o `ConsentimentoProvider` (aviso com "Recusar opcionais", "Aceitar essenciais", "Aceitar todos" e "Preferências"; painel por categoria). Regras puras em `src/lib/consentimento.ts` (chave `fretogo_consentimento`, versão, categorias `analise` e `publicidade`). Script opcional só por `useScriptOpcional` e só se estiver em `SCRIPTS_OPCIONAIS`; o AdSense é `publicidade`. Nunca colocar script de terceiros no `index.html`. Áreas logadas ficam fora do aviso (só armazenamento essencial). O banner antigo de `src/layouts/AppLayout.tsx` continua sem uso.
- **Home pública (etapa COM-2)**: `src/pages/Home.tsx` usa `src/ui`; textos, destinos e categorias em `src/publico/conteudoHome.ts` (só o que o app faz hoje; o que não existe aparece "Em breve", sem link). Banner em `src/publico/componentes/BannerRotativo.tsx` (6 s, pausa, sem troca com "reduzir movimento", sem imagem externa). As categorias e pesos são cópia de `VEHICLE_WEIGHT_LIMITS` (`functions/index.js`), conferida em `tests/unit/home.test.tsx`, que também exige que todo link leve a rota existente. Os links de destino com login usam `/entrar?voltar=...`.
- `index.css`: a regra global de `a` fica em `@layer base`; fora de camada ela anulava as cores por classe do Tailwind 4 em links.
- **Publicação e busca**: `public/robots.txt` (bloqueia as áreas logadas) e `public/sitemap.xml` listam só as páginas de `PAGINAS_PUBLICAS` (`src/publico/seo.ts`); `tests/unit/seo.test.ts` compara. Cada página pública chama `usePaginaPublica` (título, descrição e canônico em `https://www.fretogo.com.br`). Página pública nova: incluir nos dois.
- **Login com Google**: `src/pages/Entrar.tsx` mostra uma mensagem por código do Firebase e o próprio código (`Código: auth/...`), além de registrar no console. Endereço de preview da Vercel só faz login se estiver nos domínios autorizados do Firebase Authentication (`auth/unauthorized-domain`).
- **Páginas de Fretes (etapa COM-3)**: `/fretes` (`src/publico/paginas/FretesEmpresas.tsx`) e `/fretes/motoristas` (`FretesMotoristas.tsx`), textos em `src/publico/conteudoFretes.ts`. Cabeçalho, menu, rodapé e botão de WhatsApp de todas as páginas públicas ficam em `src/publico/componentes/EstruturaPublica.tsx` (a Home também usa). O mural de cargas aparece "Em breve", sem link; nenhum número ou cliente inventado. `tests/unit/paginas-fretes.test.tsx` exige links para rotas existentes e nenhum para redirecionamento antigo.
- **Páginas de Serviços (etapa COM-4)**: `/servicos` (`src/publico/paginas/ServicosEmpresas.tsx`) e `/servicos/prestadores` (`ServicosPrestadores.tsx`), textos em `src/publico/conteudoServicos.ts`. O mercado de Serviços não existe ainda: só o cadastro aparece "Disponível"; publicação, candidatura, seleção, presença, nota e pagamento aparecem "Em breve", sem link, e sem nenhum valor ou taxa. Empresa prestadora usa o cadastro único (`/entrar?voltar=/empresa/nova`). `tests/unit/paginas-servicos.test.tsx` cobre isso.
- **Páginas de empresa e ajuda (etapa COM-5)**: `/empresas` (`src/publico/paginas/Empresas.tsx`: conta única, contratante e prestadora, papéis vindos de `oQuePodeFazer`) e `/ajuda` (`Ajuda.tsx`, busca sem acento, assuntos em `src/publico/conteudoAjuda.ts`, que reaproveita as perguntas das outras páginas por referência). O suporte humano usa só `PLATFORM_LINKS.SUPPORT_WHATSAPP`. No menu, "Perguntas" deu lugar a Empresas e Ajuda. `tests/unit/paginas-empresas-ajuda.test.tsx` cobre isso.
- **Visual das páginas públicas (etapa COM-6)**: ilustrações próprias em SVG (`src/publico/componentes/Ilustracoes.tsx`: cenas com `role="img"` e texto alternativo, ícones das 7 categorias) e demonstrações de tela (`Demonstracoes.tsx`: etapas reais do frete e perfil do prestador com as listas de `src/lib/prestador.ts`, rotuladas como ilustração). Nenhuma imagem de terceiros nem banco de fotos; fotografia própria, quando houver, entra no lugar de `IlustracaoHero`. Animações: `.fg-surgir` e `.fg-elevar`, desligadas com "reduzir movimento". `tests/unit/visual-com6.test.tsx` cobre isso.
- **Disponibilidade pública (COM-7)**: o selo de cada recurso nas páginas públicas vem só de `src/publico/disponibilidade.ts` (`SeloDisponibilidade`, `TresMercados` em `src/publico/componentes/Disponibilidade.tsx`). "Disponível" = `producao` (código na `main` + regras publicadas + homologação no ambiente oficial, com o campo `homologacao` preenchido); "Em homologação" = `branch` ou `main`; "Em breve" = planejado. Enquanto `REGRAS_OFICIAIS` for `bloqueio_total` (igual à seção 1 do plano), nada pode estar em `producao`, nem o fluxo original de Fretes, e a legenda só mostra os selos em uso. Nunca escrever `<Selo tom="ok|embreve|homologacao">` à mão numa página pública. Subir o nível só depois da homologação em produção. A matriz do plano de lançamento (seção 3A) lista os mesmos ids (`tests/unit/com7.test.tsx`). Compartilhamento: Open Graph e Twitter no `index.html`, imagem `public/og-fretogo.png` (fora do precache), e `usePaginaPublica` troca as tags por página. `robots.txt` = `AREAS_LOGADAS` (`src/publico/seo.ts`).
- **Lançamento**: `docs/plano-lancamento-producao.md` (ordem dos PRs, publicação das regras P1–P4, checklist e retorno). **Andamento geral**: `docs/andamento.md` (PRs, ordem de merge, o que depende de painel, matriz de funcionalidades e sequência dos módulos). Atualizar a cada etapa.
- **`/motoristas` é redirecionamento antigo** (`REDIRECIONAMENTOS_LEGADOS`) e não pode virar página: as páginas comerciais são `/fretes/motoristas` e `/servicos/prestadores`.
- **Páginas dos profissionais (UX-4a)**: `/servicos/ajudantes`, `/servicos/motoristas` (motorista sem veículo) e `/fretes/motoristas` (transportador) usam o modelo único `src/publico/componentes/PaginaProfissional.tsx` (formato da PX: apresentação, como você ganha, 4 vantagens, 3 passos, o que precisa, o que já funciona, outros perfis, perguntas, chamada); textos em `src/publico/conteudoProfissionais.ts`. Cartão de entrada com ilustração própria: `CartaoPerfil.tsx` (Home, Sobre, outros perfis). Página `/sobre` sem fundadores, números ou prêmios. Menu por público (`MENU_PUBLICO`). Endereço público nunca começa com um prefixo do `robots.txt` (por isso não existe `/motoristas-sem-veiculo`); `tests/unit/ux-4a.test.tsx` confere. O `robots.txt` bloqueia `/empresa$` e `/empresa/` (o antigo `/empresa` escondia a página `/empresas`).
- Nenhum botão sem destino: o que não existe aparece como "Em breve", sem link. Telefone de suporte nunca no código (hoje ainda está em 4 arquivos; a etapa UX-6 corrige).

## Testes (rodar dentro de `fretemax-projeto-final/`)
```
npm run type-check      # falha só com erro NOVO; 3 erros antigos estão em tsc-baseline.txt
npm run build
npm run test:unit
npm run test:rules      # emulador do Firestore
npm run test:functions  # emulador do Firestore
npm run test:integracao # emuladores do Firestore, Auth e Storage (firebase.testes.json)
npm run test:pwa        # dois builds com Firebase falso + Chromium (Playwright)
```
Exige Java 21 e firebase-tools 15 (a 16 pede Java 25). O `test:pwa` usa o Chromium do Playwright no modo sem tela novo (`channel: 'chromium'`); no CI ele é instalado com `npx playwright install --with-deps chromium`. Projeto de teste: `demo-fretogo` (nunca um projeto real).
Testes de telas e rotas: arquivos `tests/unit/*.test.tsx` com `// @vitest-environment jsdom` e `@testing-library/react`; as páginas antigas entram como marcadores (`vi.mock`), sem Firebase.
`tests/unit/functions-exports.test.ts` fixa a lista exata de exports (hoje 108). Mudar essa lista é decisão consciente: o `deploy.yml` usa `--force` e apaga em produção a função que sumir do código.
Testes de falha conhecida (`it.fails`) não podem virar `skip` para obter CI verde; os de A1–A3 viraram testes obrigatórios na etapa 0.5.

## Fluxo de trabalho
- Uma branch e um PR por etapa, empilhados: cada PR tem como base a branch da etapa anterior.
- Ordem de merge: na sequência das etapas, sempre com "Create a merge commit" e trocando antes a base do PR seguinte para `main`.
- Nunca commitar em `main`, mesclar, fazer deploy, alterar produção, segredos ou dados reais sem autorização explícita.
- Push na `main` dispara `deploy.yml` (só Functions). Regras do Firestore são publicadas à parte, manualmente.
- Nenhuma mudança em tarifas, comissões, repasses ou no comportamento do Mercado Pago sem aprovação específica.

## Decisões de arquitetura que valem para as próximas etapas
- **Administração**: Torre = custom claim `admin: true`; QA = `isQA: true`. Um único módulo por camada (`functions/lib/autorizacao.js`, `api/_lib/autorizacao.js`, `src/lib/autorizacao.ts`, `isAdmin()`/`isQATester()` em `firestore.rules`). UID e e-mails legados são aceitos só durante a transição. Atribuição de claims: `scripts/permissoes-admin.mjs` (simulação por padrão). Antes do merge do PR #3: `scripts/auditar-categorias-motoristas.mjs` (só leitura; usa a tabela de `functions/lib/regras-operacionais.js`).
- **Privacidade**: não repetir em chat, commits ou PRs o UID e os e-mails legados que estão no código; mascarar em saídas de terminal.
- **Cadastro único (etapa 1.1)**: `usuarios`, `organizacoes` (+ `membros`), `organizacoes_documentos`, `prestadores`, `verificacoes`, `auditoria_cadastro`. Só o servidor grava; as regras permitem apenas leitura por dono do dado, membro ativo ou Torre. QA não lê essas coleções. Modelo completo em `docs/modelo-dados-1.1.md`.
- **Atividades, não classes**: uma conta pode ser motorista, prestador e membro de organizações ao mesmo tempo (`usuarios/{uid}.atividades`). Uma organização pode ser contratante e prestadora, com Fretes, Serviços ou ambos.
- **Motoristas**: `motoristas_cadastros` continua sendo a fonte da aprovação. O cadastro novo só aponta para ele; não copiar status nem migrar registros.
- **Papéis na organização**: dono, gestor, operador, financeiro (matriz em `functions/lib/cadastro-regras.js`). Motorista e prestador autônomos atuam sem organização. CNPJ não é exigido do prestador.
- **Documentos privados**: guardar caminho interno do Storage (`verificacoes/{uid}/...`), nunca URL de download. As regras do Storage não estão no repositório: não adicionar `storage.rules` ao `firebase.json` sem conhecer as regras do painel.
- **Módulos de negócio separados**: estados, contratos, cálculos, taxas e lançamentos financeiros de Fretes e de Serviços nunca se misturam; a infraestrutura (identidade, organizações, notificações, suporte, Torre) é compartilhada.

## Capacidades da empresa (fase E2, tarefa T2)
- `organizacoes.capacidades`: `contrataFrete`, `contrataMotorista`, `contrataAjudante`, `prestaFrete`, `prestaServico`, várias ao mesmo tempo. Regra em `functions/lib/capacidades.js`, cópia em `src/lib/capacidades.ts` (`tests/unit/capacidades.test.ts` compara).
- Ler sempre por `capacidadesDaOrganizacao(org)`, nunca `org.papeis`/`org.modulos` direto: empresa sem o campo é lida de `papeis × modulos` (publicar frete = `modulos.fretes`; prestadora = `papeis.prestadora`). Não migrar.
- O servidor aceita `capacidades` (e deriva `papeis`/`modulos`) ou, do app antigo, `papeis`/`modulos` (e grava as capacidades equivalentes, mantendo `contrataMotorista` e `prestaFrete`). Nunca os dois juntos.
- `criarFreteB2B` exige `contrataFrete`. Atalhos que ainda não existem (motorista, ajudantes, frota) aparecem "Em breve", sem link.
- Cadastro da empresa em passos (CAD-1): `FormularioEmpresa.tsx` com `criacao` mostra 4 passos; a edição continua numa tela só. Rascunho só na memória (nunca em `localStorage`). `/empresa/nova?atividade=<capacidade,...>` marca opções; use `linkCadastroEmpresa(...)` para montar o link pelo login.

## Frota, vagas e candidaturas (fase E3, tarefa T3)
- Modelo em `functions/lib/contratacoes.js` (tipos de vaga, estados, id `{vagaId}_{uid}`); sem valores nem taxas até a E5.
- Só o servidor grava `vagas`, `candidaturas`, `organizacoes/{id}/veiculos` e `/motoristas`. As regras liberam leitura: feed só de vagas abertas da atividade da pessoa (`atividadeExigida`), endereço exato em `vagas/{id}/privado/local` só para a empresa e o selecionado, candidatura só para o candidato e a empresa.
- Consulta do feed precisa filtrar `status == 'aberta'` e `atividadeExigida == <atividade>`, senão as regras recusam.

## Frota e motoristas vinculados (fase E3, tarefa T4)
- CNH exigida só pelo servidor: `functions/lib/habilitacao.js` (cópia em `src/lib/frota.ts`, comparada em `tests/unit/frota.test.tsx`). Validação do veículo em `functions/lib/frota.js`.
- Functions em `functions/modulos/frota.js`; exigem `prestaFrete` e, para gravar, `org.editar` (dono e gestor). Operador e financeiro só consultam.
- Veículo passa pela Torre pela fila de `verificacoes` (`alvo.tipo = 'veiculo'`, CRLV por `enviarDocumentoVerificacao`). Mudar dado técnico volta o veículo para `pendente` e exige CRLV novo; mudar só identificação ou modelo, não.
- `frota_placas/{placa}` impede a mesma placa ativa em duas empresas; fechado nas regras.
- Motorista da frota: convite por e-mail de conta registrada, aceite com CNH declarada (`conferida: false`), várias frotas pela mesma conta (`usuarios.frotasIds`). Nunca tocar em `motoristas_cadastros` por aqui.
- Telas: `/empresa/:orgId/frota`, `/empresa/:orgId/motoristas`, `/perfil/frotas`; serviços pelo contexto `src/context/frotaContexto.ts` (real: `src/services/frotaService.ts`).

## Motorista sem veículo e vagas de motorista (fase E3, tarefa T5)
- Regras em `functions/lib/vagas-motorista.js` (cópia de `motivoDeInelegibilidade` e dos formulários em `src/lib/vagasMotorista.ts`, comparada em `tests/unit/vagas-motorista.test.tsx`). Functions em `functions/modulos/vagas.js`.
- Cadastro próprio em `motoristas_sem_veiculo/{uid}` (só a pessoa e a Torre leem) e atividade `usuarios.atividades.motoristaSemVeiculo`. Não é `motoristas_cadastros` (transportador) nem `organizacoes/{id}/motoristas` (frota da T4): as três modalidades não se misturam.
- A CNH só vale depois que a Torre aprova a foto (tipo `cnh`, fila de `verificacoes`, `alvo.tipo = 'motoristaSemVeiculo'`). Mudar categoria, validade ou EAR exige foto nova e volta para análise.
- Vaga: CNH exigida pelo servidor (`habilitacao.js`); veículo da frota só aprovado e em uso; endereço só em `privado/local`. Publicar e decidir: `operacoes.publicar` + `contrataMotorista`. Candidatura uma por pessoa por vaga; a empresa vê só o resumo.
- Telas: `/perfil/motorista-sem-veiculo`, `/vagas/motorista`, `/empresa/:orgId/vagas`; serviços pelo contexto `src/context/vagasContexto.ts` (real: `src/services/vagasService.ts`). Sem valores nem taxas até a E5.

## Fretes para a frota (fase E3, tarefa T6)
- Regras em `functions/lib/fretes-frota.js` (cópia de `motivoMotoristaInapto` em `motoristasParaVeiculo`, `src/lib/frota.ts`, comparada em `tests/unit/fretes-frota.test.tsx`). Functions em `functions/modulos/fretes-frota.js`.
- A empresa não lê o feed de fretes pelas regras: `listarFretesParaFrota` filtra no servidor e devolve só o resumo (nunca contato, documento ou PIN do cliente).
- `atenderFreteComFrota` usa as mesmas condições e os mesmos campos do aceite do autônomo (`alterarStatusOperacionalMotorista`), na mesma transação, mais `frete.frota`. Não mexe em preço, comissão, pagamento, despacho nem liquidação.
- O motorista designado executa no `/motorista` e precisa do cadastro aprovado em `motoristas_cadastros` (incompatibilidade I1, correção na E4). Repasse do frete da frota: decisão CM8 (`frota.repasse = 'a_definir'`).
- Incompatibilidades da visão completa e correções: `docs/arquitetura-mercados.md`, seção 5.

## Vagas de ajudante e "Publicar oportunidade" (fase E3, tarefa T9)
- Cadastro do ajudante = perfil de prestador da etapa 1.4 (`prestadores/{uid}`); não criar outro.
- Regras em `functions/lib/vagas-ajudante.js` (cópia em `src/lib/vagasAjudante.ts`, comparada em `tests/unit/vagas-ajudante.test.tsx`). Functions em `functions/modulos/vagas-ajudante.js`; `functions/modulos/vagas.js` (motorista) não muda.
- Vaga `tipo 'ajudante'`, `atividadeExigida 'prestador'`, capacidade `contrataAjudante`. Elegível: cadastro aprovado, atividade em comum, dentro do raio, livre no turno em todos os dias da vaga. Coordenada exata e endereço só em `privado/local`.
- Remuneração por diária só informativa (`cobranca: 'nenhuma'`); taxa e pagamento só na E5 (CM3 a CM5). O servidor recusa campos que não conhece.
- FEED-1: `segmento` (`SEGMENTOS`) e `esforco` (`ESFORCOS`) na vaga de ajudante, opcionais no servidor (vaga antiga = `null`) e obrigatórios na tela da empresa. Filtros de turno e duração em `src/lib/feedOportunidades.ts`, usados pelos dois feeds de Serviços; o feed de Fretes (`/motorista`) não usa esses componentes. Comparação com as referências: `docs/auditoria-referencias-feeds.md`.
- FEED-2: nota média (1 a 5, sem comentário nem autor) por `resumoReputacao` (`functions/modulos/contratos.js`, export 73): empresas para qualquer pessoa logada; profissionais só para a empresa da vaga e só de quem se candidatou a ela. No app, `reputacaoDasEmpresas`/`reputacaoDosCandidatos` (`contratosContexto`, hooks em `src/hooks/useReputacao.ts`); a falha da nota nunca quebra a tela. Perfil do prestador: `preferencias.turno` (`TURNO_PREFERIDO`), `duracao` (`DURACAO_PREFERIDA`: curtinho 1–7, curto 8–15, médio 16–25, longo 26+) e `feriados`, opcionais (perfil antigo = indiferente); preferência só destaca ("Combina com você"), nunca esconde vaga. Faixas do filtro de duração iguais às da preferência. Completude: `completudeDoPerfil` (`src/lib/prestador.ts`), só orienta, não muda a elegibilidade.
- App: contexto `src/context/ajudantesContexto.ts` (real: `src/services/ajudantesService.ts`), separado do de motorista. Telas `/vagas/ajudante`, `/empresa/:orgId/ajudantes` e `/empresa/:orgId/publicar` (as três modalidades, regra `opcoesDePublicacao` em `src/lib/empresa.ts`).

## Modalidades de transporte (tarefa T1, só documentação; nada aprovado)
- Fatos do código: a taxa de Fretes é 20% (leves) ou 15% (pesados), calculada sobre `bruto − pedágio` e **descontada do motorista**, em 4 cópias em `functions/index.js` (`criarFreteB2B`, `atualizarFreteB2B`, `reprecificarFreteB2B`, `recalcularAutoBid`). O preço de referência é tabela própria (`VEHICLE_FINANCE_CONFIG`), aceita ofertas a partir de 85% e **não compara com o piso da ANTT**.
- Propostas em análise (não tratar como decisão): taxa por fora em todas as modalidades, regressiva em Fretes; M2 (motorista sem veículo) e ajudantes no mesmo motor de contratação por período; M3 (frota) como o lado prestador do mercado de Fretes; `capacidades` na organização sem apagar `papeis`/`modulos`.
- CNH nunca é nome de categoria de frete; a CNH exigida é calculada pelo servidor a partir do veículo. As 7 categorias comerciais continuam.
- Mudança de taxa, piso ANTT ou créditos: só com aprovação específica (decisões CM1 a CM7 em `docs/modelo-comercial-fretogo.md`).

## Conflitos conhecidos (não resolvidos)
- `clientes/{uid}` continua sem regra. Desde a etapa 1.5 o token de push do cliente vai para `dispositivos`; o `Cliente.tsx` ainda tenta ler `clientes/{uid}` na checagem de QA (falha silenciosa, comportamento anterior).
- QA (`isQA`) lê e altera `motoristas_cadastros`, inclusive CPF e links dos documentos (comportamento anterior, mantido). Revisar quando o ambiente de QA for separado.
- Motorista recusado não consegue reenviar o cadastro pelo app (as regras impedem mudar `status`); hoje precisa do suporte.
- Dados da empresa em cada frete (`empresaNome`, `empresaDocumento`, `clienteZap`): desde a etapa 1.5 são fotografia do cadastro oficial quando há `organizacaoId`; nos fretes antigos e nos sem empresa continuam como digitados.
- Acompanhar, pagar e cancelar um frete da empresa continua só na conta de quem publicou (`clienteId`); a equipe só consulta a lista.
- `liquidarViagemMotorista` não confere `reembolsado`/`statusReembolso`: um frete que caiu em `manual_review` (etapa 0.5) depende da Torre antes da liquidação.
- Pagamento com `metadata.cliente_id` divergente continua respondendo 500 no webhook (comportamento anterior, coberto por teste).

## Ambiente de demonstração local (E4-0)
- Guia completo (requisitos, contas, roteiro por perfil, capturas): `docs/demo-local.md`.
- `npm run demo` (em `fretemax-projeto-final/`): sobe os emuladores de Auth, Firestore, Functions e Storage (`firebase.demo.json`, projeto `demo-fretogo`), cria contas e dados fictícios com as **próprias Cloud Functions** (`scripts/demo-semente.mjs`) e serve o **build de produção** em `http://127.0.0.1:5173` (o modo dev do Vite roda efeitos duas vezes e não representa as telas antigas).
- Contas (senha `fretogo-demo`): `empresa-demo`, `transportador-demo`, `motorista-demo`, `ajudante-demo`, `torre-demo` (`@exemplo.test`). A tela `/entrar` mostra o acesso rápido só no modo demo.
- O modo liga só com `VITE_USE_EMULATORS=true` **e** `localhost` (`src/lib/ambienteDemo.ts`, coberto por `tests/unit/ambiente-demo.test.ts`). Nunca definir essa variável na Vercel. `EntradaDemo` é carregada sob demanda para a tela de login não importar o Firebase nos testes.
- `node scripts/demo-tour.mjs <pasta>` (com o demo rodando) entra em cada perfil e salva capturas de celular de cada área: é a evidência visual de cada etapa.
- Limitações: sem Realtime Database emulado (presença antiga) e sem chave do Google Maps (mapas mostram aviso). O `firebase.json` continua sem `storage`.
- Por que existe: os previews da Vercel usam o Firebase de produção (regras de bloqueio total publicadas e só as funções já mescladas), então não mostram os fluxos novos. Recomendação registrada: projeto Firebase de homologação para os previews (decisão do responsável).

## Áreas logadas no novo padrão (UX-3)
- Toda tela dentro do `ContaLayout` passa pela casca `src/components/AreaLogada.tsx` (fundo `bg-nevoa`, menu inferior quando a área tem um). Menus por área em `menuDaArea` (`src/lib/navegacaoConta.ts`): ajudante, motorista sem veículo, frotas da pessoa e empresa (até 5 itens, sempre começando por Início). Tela nova de uma atividade: incluir o caminho ali e em `tests/unit/navegacao-conta.test.ts`.
- `src/pages/empresa/ui.tsx` agora é o tema claro da marca (mesma API: `Pagina`, `Secao`, `Aviso`, `Selo`, `Campo`, `Selecao`, `Marcacao`, `estiloBotao`). Não voltar a usar classes do tema escuro (`bg-slate-900`, `text-cyan-*`, `text-white/..`) nas telas novas.
- O botão "FTI Online" só aparece em `/cliente`, `/motorista` e `/admin` (`mostrarSeloFTI`); o assistente de verdade é da E6. Essas três telas mantêm o visual antigo até serem tocadas.
- `/inicio`: atividades e empresas primeiro; "Contratar frete" e "Trabalhar com o FRETOGO" ficam em "Outras opções" (`separarGruposDoInicio`, `src/lib/conta.ts`).
- Entrada automática (UX-4b): na primeira abertura do `/inicio` em cada sessão (é o `start_url` do PWA), a conta com uma só atividade vai direto ao ambiente dela (`entradaAutomatica`, que usa os mesmos grupos de `opcoesDoInicio`; empresa vai para `/empresa/<id>`). Com várias atividades, a pessoa escolhe. Marca só `fretogo_entrada_automatica` na `sessionStorage`; `/inicio?escolher=1` sempre mostra a escolha. Testes: `tests/unit/ux-4b.test.tsx`; no demo, os roteiros esperam a entrada direta. A decisão espera `carregandoDetalhes` (claims e empresas ainda chegando) ficar falso: sem isso, a Torre e quem tem empresa seriam decididos com a lista incompleta. A conta da Torre também precisa do cadastro básico (`usuarios/{uid}`); a semente do demo registra `torre-demo`.
- Feeds de contratação por período (ajudante e motorista sem veículo) usam `src/components/oportunidades/Feed.tsx`: `Abas`/`PainelAba`, `Chips`, `CartaoOportunidade` (resumo, abre o detalhe) e `DetalheOportunidade` (tela cheia por portal no `body`, Esc fecha, botão de ação fixo no rodapé). Filtros de data e ordem em `src/lib/feedOportunidades.ts` (data local, nunca UTC). A candidatura acontece só no detalhe.
- O tour (`scripts/demo-tour.mjs`) aceita `#detalhe` numa rota de feed para capturar o detalhe aberto.


## "Meu contrato" (fase E4, E4-1)
- O contrato da contratação por período (ajudante e motorista sem veículo) é a própria candidatura confirmada: não criar coleção paralela. Estado novo `concluida` (`functions/lib/contratacoes.js`), só a partir de `confirmada`.
- Regras puras em `functions/lib/contratos.js` (cópia de `momentoLocal`, `ehDiaDeTrabalho` e `motivoPresencaRecusada` em `src/lib/contrato.ts`, comparada em `tests/unit/contrato.test.tsx`). Functions em `functions/modulos/contratos.js`: `registrarPresenca`, `lerFotoPresenca`, `concluirContratacao`, `avaliarContratacao`.
- Hora sempre do servidor, no fuso `America/Sao_Paulo`. Foto e localização são opcionais (negar a permissão não bloqueia); a foto vai para `contratos/{vagaId}/{uid}/` pelo Admin SDK, sem link público, e só sai por `lerFotoPresenca` (profissional, empresa da vaga, Torre). O app nunca recebe o caminho da foto.
- Presença em `candidaturas/{id}/presencas/{dia}` (só o servidor grava; a regra confere a candidatura). Reputação em `reputacao/{prestadores|motoristas_sem_veiculo|organizacoes}_{id}`, fechada ao app.
- Depois do primeiro dia registrado, `desistir` é recusado (fala-se com a empresa). Concluir exige um dia completo. Avaliação uma vez por lado, depois da conclusão.
- Telas: `/vagas/ajudante/contrato/:vagaId` e `/vagas/motorista/contrato/:vagaId` (`src/pages/contratos/MeuContrato.tsx`); na empresa, `src/components/contratos/ContratoNaEmpresa.tsx` dentro do cartão do contratado. Serviços pelo contexto `src/context/contratosContexto.ts` (real: `src/services/contratosService.ts`).
- Sem valores nem cobrança: pagamento da contratação por período é da E5 (CM3 a CM5).

## Histórico de contratos e exclusão de conta (fase E4, E4-2)
- Histórico: `/vagas/ajudante/contratos` e `/vagas/motorista/contratos` (cada um só a sua modalidade; `src/pages/contratos/HistoricoContratos.tsx`) e `/empresa/:orgId/contratos` (`src/pages/empresa/ContratosEmpresa.tsx`, cartão "Contratos" no painel e item no menu da empresa). Contrato = candidatura `confirmada`, `concluida` ou cancelada depois de confirmada (`cancelada`/`desistiu` com `statusAnterior: 'confirmada'`, gravado pelo servidor desde a E4-2; cancelamentos mais antigos não aparecem). Regras em `src/lib/contrato.ts` (`lerItemContrato`, `separarContratos`, `situacaoDoContrato`, `seloDoContrato`, `secoesDoHistorico`). Consultas sem filtro de status (sem índice composto). Qualquer membro ativo consulta; concluir e avaliar continuam com `operacoes.publicar` na modalidade contratada.
- Exclusão de conta (LGPD): a pessoa pede em `/conta` (`src/pages/MinhaConta.tsx`, link no `/inicio`) escrevendo `EXCLUIR`; a Torre decide na aba Frota (`src/pages/torre/FilaExclusoes.tsx`). Functions em `functions/modulos/conta.js` (`solicitarExclusaoConta`, `cancelarExclusaoConta`, `listarSolicitacoesExclusao`, `decidirExclusaoConta`); regras puras em `functions/lib/exclusao-conta.js`. Contexto `src/context/privacidadeContexto.ts` (real: `src/services/privacidadeService.ts`).
- Impedimentos (conferidos de novo na execução): frete em andamento (cliente ou motorista), contrato `confirmada`, única pessoa dona de empresa.
- Executar apaga: `prestadores/{uid}`, `motoristas_sem_veiculo/{uid}`, arquivos pessoais em `verificacoes/{uid}/` (os de verificação de organização e veículo ficam), fotos em `contratos/*/{uid}/`, `dispositivos`, login. Anonimiza: `usuarios/{uid}` (nome "Conta excluída", sem e-mail e telefone), `perfil` das candidaturas, foto e posição da presença, vínculos de equipe e frota (`removido`). Guarda: fretes, pagamentos, auditoria e `motoristas_cadastros` (retido até validação jurídica; a Torre vê o aviso).
- `solicitacoes_exclusao/{uid}`: a pessoa e a Torre leem; só o servidor grava. Exports: 72 (73 desde a FEED-2, 77 desde a CONT-1, 80 desde a CONT-2, 81 desde a CONT-2b, 83 desde a CONT-3, 86 desde a CONT-4, 87 desde a E5-1, 88 desde a ADMIN-1, 91 desde a E5-2, 92 desde a ADMIN-2, 94 desde a ADMIN-2b, 98 desde a UX-4c, 108 desde a E5-3a).
- Homologação pelas telas: `node scripts/demo-homologacao.mjs <pasta>` com o demo rodando (18 etapas dos cinco perfis, incluindo bloqueios e rotas antigas; altera os dados, então reinicie o demo antes de rodar de novo). Resultado e limites em `docs/homologacao-automatizada.md`. `DEMO_COMPUTADOR=1` captura em 1366×900. No demo, a localização da cidade usa a tabela `cidadeDemo` (`src/lib/ambienteDemo.ts`), porque não há chave do Maps.


## Contrato digital (CONT-1)
- Desenho, auditoria e limites: `docs/contrato-digital.md`. Só contratação por período (ajudante e motorista sem veículo); Fretes não muda.
- Seleção gera a versão 1 em PDF (`functions/lib/contrato-pdf.js`, sem dependência nova; `functions/lib/contrato-digital.js`); a empresa assina, depois o profissional. Só a assinatura do profissional deixa a candidatura `confirmada`. `responderCandidatura*` com 'confirmar' é recusado.
- Functions em `functions/modulos/contrato-digital.js` (`gerarContratoDigital`, `lerContratoDigital`, `assinarContratoDigital`, `proporAditivoContrato`), criado no `index.js` antes das vagas e entregue a `vagas.js` e `vagas-ajudante.js` (geração na seleção, conflito de agenda na candidatura).
- Resumo em `candidaturas/{id}.contratoDigital` (`numero`, `versao`, `status`, `hash`, `termos`, `expiraEm`, `aditivoPendente`); versões em `candidaturas/{id}/contrato_versoes/v{n}` (sem regra: o app não lê). PDF em `contratos/{vagaId}/{uid}/contrato-v{n}-{hash12}.pdf`, sem link público, guardado na exclusão de conta.
- Assinatura: o servidor confere o hash do arquivo guardado antes de aceitar; grava uid, papel, versão, hash, declaração (`TERMO_ACEITE`), hora do servidor, provedor e `auth_time`, IP e navegador (só a Torre vê os dois últimos). Validade jurídica **não** declarada: depende do jurídico.
- Termos do contrato mandam na presença e na conclusão (`termosEmVigor`, `vagaComTermos`); mudar a vaga não muda o contrato. Aditivo = versão nova assinada pela empresa ao propor; a anterior vale até o aceite.
- Agenda: limite de 10 contratos ativos e nenhum conflito de horário, conferidos na transação da assinatura; candidatura recusada se choca com contrato confirmado.
- Conclusão: todos os dias com entrada e saída ou exceção com justificativa (`excecaoConclusao`, auditada, enviada ao profissional).
- Testes: `tests/integracao/contrato-digital.test.ts` e `tests/integracao/_contrato.ts` (`assinarPelasDuasPartes`, usado no lugar do antigo 'confirmar'); `tests/unit/contrato-digital.test.ts`.

## Presença comprovada (CONT-2)
- Desenho, parâmetros e limites: `docs/presenca.md`. Regras puras em `functions/lib/presenca.js` (cópia dos números e de `motivoPosicaoRecusada` em `src/lib/contrato.ts`, comparada em `tests/unit/presenca.test.ts`).
- O raio é medido só até `vagas/{id}/privado/local.ponto`, marcado pela empresa por `definirPontoChegada` (endereço ou GPS no local). Nunca usar `localAproximado` nem `privado/local.local` (são o ponto da cidade, para o feed). Sem ponto, a entrada é recusada.
- Entrada: foto obrigatória, posição nova com precisão ≤ `PRECISAO_MAXIMA_M` a até `RAIO_CHEGADA_M` e PIN de `gerarPinPresenca` (hash com sal em `candidaturas/{id}/presenca_pins/{dia}`, sem regra = fechado; nunca gravar o PIN em claro nem em auditoria). Saída: posição precisa obrigatória; fora do raio só alerta (`foraDoRaio`).
- "Estou a caminho" (`deslocamentoPresenca`) grava em `presencas/{dia}.deslocamento`; posição apagada na entrada, ao parar, na exclusão de conta e pela limpeza agendada `limparDeslocamentosVencidos` (CONT-2b, a cada 15 min, pelo índice `deslocamentos_ativos`, fechado ao app). A limpeza nunca toca entrada e saída. Aviso à empresa só no início. O PWA não envia posição com o app fechado.
- Parâmetros provisórios (300 m, 150 m, PIN 2 h e 5 tentativas, trajeto 4 h): não tratar como definitivos.
- Testes: `tests/integracao/presenca.test.ts`; auxiliares `registrarEntrada`/`registrarDiaCompleto` em `tests/integracao/_contrato.ts`. No demo, a homologação usa GPS simulado por perfil (`posicionar`).

## Agenda e lembretes (CONT-3)
- Desenho e limites: `docs/agenda-lembretes.md`. Só contratação por período.
- A agenda é da pessoa (as duas modalidades). Conta só candidatura `confirmada`: seleção não reserva. O servidor recusa candidatura e assinatura que chocam (`conflitoNaAgenda`, `motivoAgendaRecusada`); a frase sai de `textoDoConflito` (data e os dois horários).
- Feeds: a vaga que choca **continua no feed** com "Choca com um contrato seu" e sem "Tenho interesse"; só o filtro "Só as que posso" a esconde. Cópia da regra em `src/lib/agenda.ts` (comparada em `tests/unit/agenda.test.ts`); agenda lida por `useAgendaConfirmada` (`src/hooks/useAgenda.ts`), cuja falha nunca quebra o feed. `ItemContrato.termos` vem do contrato assinado ou da vaga gravada.
- Lembretes: agendada `lembretesContratos` (`functions/modulos/lembretes.js`, regras em `functions/lib/lembretes.js`). Sem repetição por `lembretes_enviados/{id}.create()` (fechado ao app, apagado na exclusão). Janelas provisórias.
- Preferências: `salvarPreferenciasNotificacao` grava `usuarios/{uid}.preferenciasNotificacao` (categorias `lembretes`, `assinaturas`, `pendencias` e silêncio). Cópia em `src/lib/avisos.ts`; tela em `/conta`. Silêncio adia sem registrar. Não afetam avisos imediatos nem Fretes.

## Documento fiscal (CONT-4)
- Desenho e o que depende do contador: `docs/fiscal.md`. Só contratação por período (ajudante e motorista sem veículo); Fretes não usa.
- Regras em `functions/lib/fiscal.js` (cópia em `src/lib/fiscal.ts`, comparada em `tests/unit/fiscal.test.tsx`). Functions em `functions/modulos/fiscal.js`: `enviarDocumentoFiscal` (profissional, só com a candidatura `concluida`), `lerDocumentoFiscal` (profissional, membro ativo, Torre; leitura de terceiros auditada), `conferirDocumentoFiscal` (`operacoes.publicar` ou `financeiro.ver`, ou Torre; recusa exige motivo; decide só a versão mostrada).
- Resumo em `candidaturas/{id}.documentoFiscal` (sem caminho); versões em `candidaturas/{id}/documentos_fiscais/v{n}` (sem regra = fechado). PDF em `contratos/{vagaId}/{uid}/fiscal-v{n}-{hash12}.pdf`, sem link público, guardado na exclusão de conta.
- Nunca emitir nota, calcular tributo, exigir MEI ou ligar "conferido" a pagamento sem decisão contábil e financeira.
- Componente `src/components/contratos/DocumentoFiscal.tsx` (em "Meu contrato" e no `ContratoNaEmpresa`).

## Valores de Serviços (E5-1)
- Desenho: `docs/financeiro-servicos.md`; especificação geral: `docs/E5-0-especificacao.md`. Só cálculo e extrato: nada cobra nem paga. Fretes não usa.
- Regras em `functions/lib/financeiro-servicos.js` (cópia em `src/lib/financeiroServicos.ts`, comparada em `tests/unit/financeiro-servicos.test.tsx`). Valores em centavos inteiros; taxa em pontos-base.
- `POLITICAS_SERVICOS`: versão publicada nunca muda (mudança = versão nova no fim). `servicos-v1` é `status: 'proposta'`, `cobrancaAtiva: false`, `promocaoAtiva: false`. Ativar taxa ou promoção só com decisão (CM3, CD1, CD2).
- Cada vaga nova grava só `politicaServicos` (a versão, sem percentual). `lerExtratoContrato`: profissional vê só o valor dele; membro com `operacoes.publicar` ou `financeiro.ver` e Torre veem taxa e total. Diária = versão assinada do contrato.
- Vaga de motorista sem veículo: `valorDiaria` opcional.

## Torre: limpeza dos fretes de teste (ADMIN-1)
- Desenho: `docs/torre-admin.md`. "Limpar fretes de teste" no `Admin.tsx` chama `limparFretesQA` (só Torre; simula sem `confirmar`, apaga com `confirmar: 'ZERAR'`). Regra em `functions/lib/limpeza-qa.js`: só sai frete com `isQA`/`isQAFreight === true` e sem pagamento real. Auditoria em `auditoria_torre` (fechada ao app).
- `firestore.rules`: `fretes` com `allow delete: if false`. Nunca voltar a apagar frete pelo navegador.

## Livro financeiro (E5-2)
- Desenho: `docs/livro-financeiro.md`. Dois livros que nunca se somam: Serviços (`functions/lib/livro-servicos.js`) e Fretes (`functions/lib/livro-fretes.js`). Nada cobra nem paga.
- Serviços: gatilho `espelharFinanceiroServicos` (`onWrite` em `candidaturas`) grava `financeiro_servicos/{candidaturaId}` e `lancamentos/{id}` só por `create()` (ids fixos: `contratado_v1`, `aditivo_v{n}`, `cancelamento`, `conclusao`), a partir do contrato assinado pelas duas partes. Aditivo = só a diferença. Cancelamento e conclusão registram valor zero e o sugerido; o devido só muda por decisão da Torre (E5-4). Cobrança, repasse e fiscal são campos separados; hoje `sem_cobranca` e `fora_da_plataforma`.
- Fretes: só leitura dos campos atuais do frete (`projecaoFrete`); não grava nada nem cria gatilho em `fretes` (a coleção já tem 4 e recebe a posição do motorista). `financeiro_fretes` gravado só na E5-3, por quem recebe o evento do pagamento.
- `lerFinanceiro` e `listarFinanceiro` (paginada por id, até 50): profissional vê só o valor dele; empresa de Fretes não vê comissão nem valor do motorista; Torre vê tudo. `financeiro_servicos` fechado ao app nas regras. Tela `/empresa/:orgId/financeiro` (abas por mercado); textos em `src/lib/livroFinanceiro.ts` (cópia comparada em `tests/unit/livro-financeiro-app.test.tsx`).
- No módulo, usar `require('firebase-admin/firestore').FieldPath`: no emulador o `admin.firestore.FieldPath` vem vazio e derruba o carregamento de todas as funções.
- Telas da PX × FRETOGO (o que temos, melhorar e falta): `docs/referencias-px-telas.md`. As capturas não entram no repositório (dados pessoais).

## Torre: painel do servidor (ADMIN-2)
- `painelTorre` (`functions/modulos/painel-torre.js`, regra pura `functions/lib/painel-torre.js`, cópia em `src/lib/painelTorre.ts`): cada número é uma agregação do Firestore (`count`/`sum`) sobre a coleção inteira. Nunca voltar a somar no navegador nem usar `limit(500)`.
- Serviços, Fretes e cadastros em blocos separados. Fretes desconta os de teste (`isQA`): total menos o total com `isQA == true`. Valores de Fretes chegam em reais e viram centavos no servidor.
- Cache de 5 minutos em `painel_torre_cache` (fechado ao app). Um indicador que falha (índice composto pendente em produção) fica indisponível sem derrubar os outros.
- Telas `src/pages/torre/PainelTorre.tsx` e `FinanceiroTorre.tsx`, sob demanda no `Admin.tsx` (contexto `painelTorreContexto`). Não aumentar o `Admin.tsx`: área nova da Torre vira módulo em `src/pages/torre/`.
- ADMIN-2b: "Desde o início" = `torre_resumos_controle/estado.acumulado` (soma de `torre_resumos/{dia}`, dias com mais de `JANELA_DIAS` = 35) + registros sem data + janela ao vivo. Hoje, Este mês e 30 dias continuam ao vivo. `resumirTorreDiario` (00:20 SP) avança até 93 dias por vez e confere uma vez por semana; `resumosTorre` (só Torre) tem `estado`, `avancar`, `conferir` e `reconstruir` (auditado). Sem resumo completo, cai para tudo ao vivo. Coleções fechadas ao app. Medição fora do CI: `tests/medicao/`. Escala para milhões não declarada sem medir na homologação.
- Plano de conclusão e matriz única: `docs/FRETOGO_PLANO_CONCLUSAO.md`.

## Código antigo (LEGACY-1)
- Inventário dos 130 arquivos originais: `docs/legado-inventario.md` (classificação, uso real, testes, recomendação). A LEGACY-2 removeu os 40 sem uso (seção 8 do inventário); a linha de base do TypeScript caiu de 16 para 3 erros.
- "Sem uso" só com alcançabilidade a partir das entradas (`main.tsx`, `pwa/sw.js`, `functions/index.js`, `api/*`, inclusive `import()` das rotas) **e** conferência pelo mapa do build; nunca só por busca de import.
- Não remover `ClientContext`/`DriverContext` sem teste do retorno do Mercado Pago e da viagem ativa. A FTI antiga (`src/core/ai`, peças sem uso) fica para a etapa FTI/Gemini.


## Perfil pessoal (UX-4c)
- Foto de perfil e contato de emergência são **da conta** (valem para todas as atividades), editados em `/conta`; não criar campo igual em `prestadores` ou `motoristas_sem_veiculo`.
- Functions em `functions/modulos/perfil-pessoal.js` (regras puras em `functions/lib/perfil-pessoal.js`, cópia em `src/lib/perfilPessoal.ts`, comparada em `tests/unit/ux-4c.test.tsx`): `salvarFotoPerfil`, `lerFotoPerfil`, `salvarContatoEmergencia`, `lerContatoEmergencia`.
- Foto: `perfis/{uid}/foto-{hash12}.{ext}` pelo Admin SDK, sem link público; `usuarios/{uid}.foto` guarda só versão e tipo. Vê: a pessoa, a Torre e membro ativo da empresa da vaga a que a pessoa se candidatou (`vagaId` obrigatório). Cartão do candidato: `src/components/FotoDoCandidato.tsx` (iniciais sem foto).
- Contato de emergência: `contatos_emergencia/{uid}` (fechado nas regras), com o texto e a versão do consentimento. Só a pessoa e a Torre leem; a Torre com motivo, auditado em `auditoria_torre` sem copiar o contato. **A empresa não vê** (liberar durante um contrato é decisão de produto e jurídica). `usuarios/{uid}.temContatoEmergencia` só diz que existe.
- Exclusão de conta apaga a foto e o contato.
- Locomoção do ajudante: `preferencias.locomocao` (várias opções, `LOCOMOCAO_PRESTADOR`; "Só se a empresa levar" é exclusiva). O servidor deriva o campo antigo `transporte` (usado por candidatura, contrato e Torre); perfil antigo sem `locomocao` continua válido.
- Completude: foto e contato entram em `completudeDoPerfil`; só orientam, não mudam quem pode se candidatar.
- PWA e avisos (UX-4c): instalação opcional oferecida em `/conta` (`src/pwa/instalacao.ts`; o `main.tsx` guarda o `beforeinstallprompt`; iPhone com passo a passo). "Ativar avisos neste aparelho" na `/conta` registra o aparelho com o perfil `cliente`, que é o perfil para onde o servidor manda os avisos de Serviços e da empresa. Nunca bloquear o uso por falta de instalação ou de permissão.
- Homologação: `.github/workflows/deploy-homologacao.yml` (manual, recusa `fretemax-4b257`, sem `--force`), travas em `.github/scripts/homologacao.mjs` (sempre a cópia da `main`); acesso ao Google Cloud por Workload Identity Federation (variáveis `FIREBASE_WIF_PROVIDER` e `FIREBASE_CONTA_DEPLOY_HOMOLOGACAO`; a chave JSON é só alternativa; `firebase-adminsdk` recusada), contas e federação criadas por `scripts/homologacao-gcloud.sh` no Cloud Shell (simula por padrão), testes em `tests/unit/workflow-homologacao.test.ts`; nunca colocar `${{ }}` dentro de `run:`. `firestore.indexes.json` só é publicado pela homologação (o `firebase.json` não o declara). CI roda `actionlint` em todos os fluxos. Projeto de homologação: `fretogo-homologacao`; publicar sempre a branch `claude/homologacao` (última etapa + `main`). O `deploy.yml` de produção só roda quando o push na `main` muda `functions/**` ou `firebase.json` (teste em `workflow-homologacao.test.ts`); o resto do `deploy.yml` (`--force`, credencial, versões) só muda com aprovação (proposta na seção 4 do documento). Vercel: nunca mudar o ambiente das variáveis sensíveis existentes; a homologação usa variáveis de Preview presas à branch `claude/homologacao` (`scripts/vercel-homologacao.mjs`, segredos de produção substituídos por bloqueio). Lista do ambiente, o que falta cadastrar e matriz dos perfis em `docs/preparacao-homologacao.md`.
- Homologação: `.github/workflows/deploy-homologacao.yml` (manual, recusa `fretemax-4b257`, sem `--force`), travas em `.github/scripts/homologacao.mjs` (sempre a cópia da `main`), testes em `tests/unit/workflow-homologacao.test.ts`; nunca colocar `${{ }}` dentro de `run:`. `firestore.indexes.json` só é publicado pela homologação (o `firebase.json` não o declara). CI roda `actionlint` em todos os fluxos. Projeto de homologação: `fretogo-homologacao`; publicar sempre a branch `claude/homologacao` (última etapa + `main`). O `deploy.yml` de produção só roda quando o push na `main` muda `functions/**` ou `firebase.json` (teste em `workflow-homologacao.test.ts`); o resto do `deploy.yml` (`--force`, credencial, versões) só muda com aprovação (proposta na seção 4 do documento). Vercel: nunca mudar o ambiente das variáveis sensíveis existentes; a homologação usa variáveis de Preview presas à branch `claude/homologacao` (`scripts/vercel-homologacao.mjs`, segredos de produção substituídos por bloqueio). Lista do ambiente, o que falta cadastrar e matriz dos perfis em `docs/preparacao-homologacao.md`.

## Repasse manual por diária (E5-3a)
- Desenho: `docs/E5-3-4-arquitetura-financeira-comercial.md`. Só Serviços; Fretes não usa. Nada transfere dinheiro: a Torre faz o Pix no banco e registra.
- Regras em `functions/lib/repasses.js` (cópia em `src/lib/repasses.ts`, comparada em `tests/unit/repasses.test.tsx`). Functions em `functions/modulos/repasses.js` (10).
- Obrigação `repasses/{candidaturaId}_{dia}` criada pela saída do dia (gatilho em `presencas`), só se `candidaturas/{id}.pagamentoEmpresa` existir. Sem cobrança ativa nem simulação, produção não cria nada.
- 24 h para a empresa aprovar ou contestar (CM5); sem resposta, `liberarRepassesVencidos` coloca na fila. Contestação segura só aquele dia.
- Chave Pix em `dados_pagamento/{uid}` (fechado); fotografia do beneficiário em `repasses/{id}/privado/beneficiario`. Nunca escrever a chave em log, aviso ou documento. A Torre lê com motivo, auditado sem copiar a chave.
- Registro manual: valor igual ao devido, identificação única (`repasses_transacoes`), comprovante no Storage sem link público; só a conferência marca `pago`. Histórico nunca é apagado.
- `simularPagamentoEmpresa` só com `FRETOGO_AMBIENTE=homologacao` (gravado só pelo `deploy-homologacao.yml`; `tests/unit/workflow-homologacao.test.ts` confere que o `deploy.yml` não tem a variável).
- Datas de vaga e CNH: sempre `America/Sao_Paulo` (PR #64), nunca UTC.
