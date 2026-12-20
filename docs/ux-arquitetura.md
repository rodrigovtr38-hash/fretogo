# FRETOGO: arquitetura de UX/UI (etapa UX-1)

Documento de referência para as telas dos dois mercados (Fretes e Serviços operacionais).
Nada aqui muda o comportamento atual do app: é o desenho que guia as próximas etapas.

Protótipo navegável (12 telas, dados de exemplo, nenhuma gravação):
https://claude.ai/artifact/8oXVPgNJY1xgPj2HWLmCXk

Legenda: **[FATO]** conferido no código · **[PADRÃO]** prática comum de mercado, não verificada em produto específico · **[DECISÃO]** proposta que precisa de aprovação.

---

## 1. Diagnóstico do frontend atual

| Tema | Situação | Evidência |
|---|---|---|
| Stack | React 18, Vite 5, Tailwind 4, TypeScript, PWA única | `package.json`, `src/pwa/` |
| Rotas | Mapa único, áreas carregadas sob demanda | `src/routes/AppRoutes.tsx` |
| Logo oficial | Existe só como ícone do PWA: fundo azul-marinho `#08294F`, "F" branco com faixa de estrada e seta amarela `#FECE02`, palavra FRETOGO | `public/icon-512.png` (cores medidas nos pixels) |
| Logo na interface | Não é usada. A Navbar desenha um quadrado ciano com a letra "F" | `src/components/home/Navbar.tsx` |
| Identidade visual | Fundo quase preto (`slate-900/950`) com ciano e verde neon; sem relação com as cores da logo | contagem de classes: `bg-slate-900` 129×, `text-cyan-400` 88× |
| Tipografia | `Inter` declarada no CSS, mas nenhuma fonte é carregada: o app usa a fonte do sistema | `src/index.css`, `index.html` sem link de fonte |
| Componentes comuns | Só a área da empresa tem um kit (`Pagina`, `Secao`, `Aviso`, `Selo`, `Campo`); Cliente, Motorista e Admin têm estilos próprios em cada arquivo | `src/pages/empresa/ui.tsx` |
| Telas grandes | `Cliente.tsx` 1.781 linhas, `Home.tsx` 1.180, `Motorista.tsx` 769, `DriverActiveTrip.tsx` 713, `Admin.tsx` 706 | `wc -l` |
| Peso do build | Maiores pedaços: Firebase 588 KB, Cliente 260 KB, React 160 KB, Maps 152 KB, Motorista 144 KB (sem gzip) | `npm run build` |
| Ícones e animação | `lucide-react` em 26 arquivos; `framer-motion` em 4 | busca no `src/` |
| Telefone de suporte | Fixo no código em 4 lugares (contra a decisão D8) | `src/config/platformLinks.ts`, `DriverRadar.tsx`, `DriverDashboard.tsx`, `DriverDashboardLayout.tsx` |
| Serviços operacionais | Só o perfil do prestador existe; feed, vaga, candidatura e contrato não existem | `src/lib/conta.ts` marca "Encontrar serviços" e "Solicitar ajudantes" como `em_breve` |

### O que já funciona e deve ser preservado
- Fretes: publicação guiada com cotação assinada, pagamento antecipado no Mercado Pago, feed e oferta ao motorista, viagem ativa com GPS, PIN, chat e comprovação (`Cliente.tsx`, `Motorista.tsx`, `DriverActiveTrip.tsx`).
- Conta única: `/entrar`, `/inicio`, área da empresa, perfil do prestador, envio de documentos, fila da Torre (etapas 1.2 a 1.5).
- PWA: manifesto e service worker únicos, aviso de nova versão fora das telas operacionais.

### O que está incompleto
- Feed do motorista mostra dados pessoais do cliente (planejado para a Fase 2).
- Sem filtros reais no feed (rota, raio, data), sem propostas e sem avaliações.
- Financeiro: não há extrato para a empresa nem para o motorista.
- Suporte: só WhatsApp com número fixo.

---

## 2. Princípios de experiência

1. **Uma conta, várias atividades.** O `/inicio` mostra só o que a pessoa pode fazer; cada atividade tem a sua área com navegação própria.
2. **Feeds separados.** Motorista vê só fretes compatíveis com o veículo; prestador vê só serviços compatíveis com função, distância e dias. Nunca misturar os dois na mesma lista.
3. **Valor primeiro.** Em todo cartão de oportunidade, o número que interessa vem em destaque: "Você recebe" (motorista), "por dia / total" (prestador), "Total" (empresa).
4. **Privacidade por etapa.** Endereço exato, telefone e nome completo só aparecem depois do aceite ou da seleção.
5. **Nenhum botão decorativo.** O que não existe fica sem link e com o selo "Em breve".
6. **Celular primeiro.** Alvos de toque ≥ 44 px, ação principal fixa no rodapé, uma decisão por tela nos fluxos guiados.
7. **Leve.** Sem imagens pesadas no feed; ícones em SVG; fontes com `display=swap`.

Referências usadas como padrão funcional (sem copiar marca, textos ou visual):
- **PX (capturas enviadas pelo responsável):** feed de contratos em cartões com valor por dia e total, filtros em atalhos, local aproximado até a seleção, preferências de locomoção, refeição, disponibilidade, distância e duração, perfil com progresso de completude, assistente de suporte com avaliação ao final, navegação inferior com quatro abas.
- **[PADRÃO] Fretebras, Uber Driver e 99:** botão de disponibilidade (online/offline), oferta com valor líquido e rota resumida, aceite com um toque, navegação inferior. Não foram verificadas telas reais desses produtos nesta etapa.

Partes da PX que **não** entram no FRETOGO agora: loja de produtos, academia de cursos, gamificação por pontos e níveis. Podem ser avaliadas depois; não fazem parte do ciclo de contratação.

---

## 3. Mapa de navegação

```
/                      Página inicial (pública)
└─ /entrar             Google → completar cadastro
   └─ /inicio          Atividades da conta
      ├─ Empresa       /empresa/:orgId
      │   ├─ Publicar frete        /cliente?org=:orgId   (fluxo atual)
      │   ├─ Solicitar ajudantes   /empresa/:orgId/servicos/nova   [novo]
      │   ├─ Minhas oportunidades  /empresa/:orgId/fretes  +  /servicos [novo]
      │   ├─ Candidatos            /empresa/:orgId/servicos/:id/candidatos [novo]
      │   ├─ Equipe                /empresa/:orgId/equipe
      │   └─ Financeiro            /empresa/:orgId/financeiro [novo]
      ├─ Motorista     /motorista  (feed, oferta, viagem ativa; rota preservada)
      │   └─ Detalhe do frete      /motorista/frete/:id [novo, Fase 2]
      ├─ Prestador     /servicos   [novo]
      │   ├─ Detalhe do serviço    /servicos/:id
      │   └─ Meus serviços         /servicos/meus
      ├─ Perfil        /perfil, /perfil/prestador, /perfil/documentos
      ├─ Ajuda         /ajuda [novo]
      └─ Torre         /admin (rota preservada)
```

Rotas que não podem mudar: `/cliente` (retorno do Mercado Pago), `/motorista` (PWAs instalados), `/admin` e os 7 redirecionamentos antigos.

### Navegação inferior por área (celular)

| Área | Aba 1 | Aba 2 | Aba 3 | Aba 4 |
|---|---|---|---|---|
| Empresa | Painel | Publicar | Oportunidades | Equipe |
| Motorista | Fretes | Viagens | Mensagens | Perfil |
| Prestador | Serviços | Meus serviços | Mensagens | Perfil |

No computador (≥ 1024 px) a mesma navegação vira menu lateral; o conteúdo fica em coluna de até 720 px (formulários) ou grade de 2–3 colunas (listas e painel).

---

## 4. Jornadas completas

### Empresa: frete
Página inicial → Entrar (Google) → Completar cadastro → Início → Área da empresa → Publicar frete (rota → carga e veículo → data e valor → revisar) → Pagamento no Mercado Pago → retorno em `/cliente?order=` → frete no feed → motorista aceita → acompanhamento (mapa, PIN, chat) → entrega confirmada → encerramento (avaliação na Fase 2).
Hoje existe até o encerramento, sem avaliação.

### Empresa: serviços operacionais [novo]
Área da empresa → Solicitar ajudantes (pessoas, funções, endereço, datas, condições, resumo) → publicação → candidatos chegam → empresa escolhe → contrato aceito pelos dois → garantia de pagamento conforme modelo aprovado → check-in → execução com fotos → check-out → nota fiscal → validação → repasse → avaliação.

### Motorista
Início → Encontrar fretes → feed filtrado pelo veículo → detalhe → Aceitar (hoje) ou Negociar (Fase 2) → viagem ativa (já existe) → entrega → valor liberado → histórico.

### Prestador [novo]
Início → Meu perfil (funções, distância, dias, transporte, refeição, documentos) → Encontrar serviços → detalhe → Quero participar → seleção → aceitar contrato → check-in com foto e localização → check-out → envio de nota (se exigida) → pagamento → histórico.

### Torre de Controle
Admin → filas: cadastros (existe), exceções de PIN (existe), reembolsos em revisão (`manual_review`, etapa 0.5), denúncias e suporte humano [novo] → cada decisão com motivo, autor e data.

---

## 5. Inventário de telas

Formato: **objetivo** · conteúdo · ações (→ destino) · estados · próxima etapa · celular × computador.
"P" = existe no protótipo.

### A. Página inicial (`/`) · P1
- **Objetivo:** explicar os dois mercados e levar ao cadastro.
- **Conteúdo:** logo, frase principal, três caminhos (empresa, motorista, prestador), "como funciona" em 3 passos, aviso do que ainda não existe, rodapé institucional.
- **Ações:** Entrar → `/entrar`; Começar agora → `/entrar`; cada caminho → `/entrar?perfil=…` (o perfil escolhido pré-seleciona o `/inicio`).
- **Estados:** sem dados dinâmicos; AdSense só aqui (decisão D6).
- **Computador:** herói em duas colunas; caminhos em grade de 3.

### B. Entrar e cadastro (`/entrar`) · P2
- **Objetivo:** login Google e cadastro mínimo.
- **Conteúdo:** botão Google; depois nome, celular, aceite dos termos.
- **Ações:** Continuar com Google → popup; Concluir cadastro → `registrarUsuario` → `/inicio` (ou o destino seguro pedido).
- **Estados:** carregando ao abrir o Google; erro "Não foi possível entrar" com Tentar de novo; termos obrigatórios (botão desativado até marcar).

### C. Início (`/inicio`) · P3
- **Objetivo:** escolher a atividade.
- **Conteúdo:** um cartão por atividade (empresa, motorista, prestador) com situação (Aprovado, Em análise, Recusado) e ações; "Trabalhar com o FRETOGO" para ativar novas atividades; Ajuda.
- **Ações:** Publicar frete → `/cliente?org=`; Solicitar ajudantes → `/empresa/:org/servicos/nova` (Em breve até a Fase 3); Área da empresa → `/empresa/:org`; Encontrar fretes → `/motorista`; Encontrar serviços → `/servicos` (Em breve); Meu perfil → `/perfil/prestador`; sino → notificações.
- **Estados:** conta indisponível → só atalhos antigos (já implementado); sem atividade → só "Trabalhar com o FRETOGO".

### D. Painel da empresa (`/empresa/:orgId`) · P4
- **Objetivo:** visão da operação e atalhos de publicação.
- **Conteúdo:** números do dia (fretes ativos, aguardando pagamento, candidatos novos), dois atalhos grandes, lista "Minhas oportunidades" com selo de situação, equipe, financeiro.
- **Ações:** Publicar frete; Solicitar ajudantes; item da lista → detalhe do frete ou do serviço; Equipe → `/empresa/:org/equipe`; Financeiro → Em breve.
- **Estados:** sem oportunidades → "Nada publicado ainda" + Publicar frete; papel financeiro → sem atalhos de publicação (regra `operacoes.publicar`).
- **Computador:** números em linha; lista e equipe lado a lado.

### E. Publicar frete · P5
- **Objetivo:** publicar em 4 passos curtos, sem perder o fluxo atual.
- **Passos:** Rota → Carga e veículo (7 categorias, capacidade do servidor) → Data e valor (valor de referência do servidor, piso) → Revisar.
- **Ações:** Continuar; Voltar; Confirmar e pagar → `/api/pagamento` → Mercado Pago.
- **Estados:** endereço inválido; peso acima da capacidade; valor abaixo do piso; `VALOR_DO_FRETE_ALTERADO` → "O valor mudou, confira e tente de novo"; cartão recusado → frete continua aguardando, botão Tentar de novo.
- **Implementação:** reorganizar a tela de `Cliente.tsx` em passos, mantendo hooks e serviços atuais (`useClientFreight`, `useClientPayment`).

### F. Solicitar ajudantes [novo] · P6
- **Objetivo:** publicar vaga de serviço operacional.
- **Conteúdo:** quantidade, funções (mesma lista de `src/lib/prestador.ts`), endereço, início e fim, valor por pessoa/dia, refeição, transporte, equipamentos, requisitos; resumo com valor dos profissionais e taxa da plataforma em linhas separadas.
- **Ações:** Publicar oportunidade → função de servidor nova; Salvar rascunho.
- **Estados:** taxa "a definir" até aprovação comercial; empresa sem módulo Serviços → bloqueio com explicação.

### G. Feed de fretes (`/motorista`) · P7
- **Objetivo:** encontrar fretes compatíveis.
- **Conteúdo:** veículo e capacidade no topo, botão Online/Offline, filtros (distância, hoje, rota de volta, maior valor), cartões com "Você recebe", rota, km, peso, distância até a coleta.
- **Ações:** cartão → detalhe; Online/Offline; filtros; Limpar filtros.
- **Estados:** offline → aviso e lista vazia; sem resultado → "Nenhum frete com esses filtros"; sem internet → aviso do PWA; cadastro em análise → tela de situação (existe).
- **Regra:** dados vindos da projeção pública (Fase 2), sem telefone e sem endereço completo.

### H. Feed de serviços (`/servicos`) [novo] · P9
- **Objetivo:** encontrar serviços compatíveis.
- **Conteúdo:** resumo das preferências, filtros (hoje ou amanhã, distância, noturno, vários dias, refeição), cartões com valor por dia, total, função, datas, horário, cidade e distância, selos.
- **Ações:** cartão → detalhe; Preferências → perfil.
- **Estados:** perfil em análise → pode ver, não pode se candidatar; sem resultado → sugerir aumentar a distância.

### I. Detalhe da oportunidade · P8 (frete) e P10 (serviço)
- **Frete:** mapa com área aproximada, valor garantido, rota, carga, comprovação por PIN, empresa verificada; ações Aceitar frete e Negociar (Fase 2).
- **Serviço:** valor por dia e total, linha do tempo da candidatura (candidatura, seleção, contrato, check-in, check-out, nota e pagamento), quando e onde (aproximado), atividades, esforço, o que levar, refeição; ação Quero participar / Desistir.
- **Estados:** já aceito por outro → "Este frete não está mais disponível" e volta ao feed; reembolso em andamento → aceite recusado (etapa 0.5).

### J. Candidaturas, propostas e seleção [novo]
- Empresa: lista de candidatos com nota, serviços concluídos, distância e documentos verificados; ações Selecionar, Recusar, Ver perfil; limite = quantidade de vagas.
- Motorista (Fase 2): contraproposta com valor; empresa aceita, recusa ou contrapropõe; prazo de resposta.

### K. Contratos e acompanhamento
- Frete: tela de viagem atual (`DriverActiveTrip.tsx` e `ClientStatusCard.tsx`) mantida.
- Serviço [novo]: contrato com resumo, aceite eletrônico (validade jurídica pendente, J7), check-in com foto e localização, check-out, envio de nota, validação pela empresa, divergência.

### L. Perfil, documentos e preferências · P11
- Progresso de completude, documentos com situação (Enviado, Pendente, Recusado com motivo), preferências de serviço (distância, funções, dias, transporte, refeição), dados da conta, sair.
- Reaproveita `PerfilPrestador.tsx` e `EnvioDocumentos.tsx`.

### M. Notificações, chat e suporte · P12
- Suporte guiado: módulo → operação → problema → resposta automática → "Resolveu?" → se não, atendimento humano com o contexto já preenchido. O canal humano vem da configuração da Torre (D8), nunca de número no código.
- Chat por frete (existe) e por serviço [novo]; central de notificações com o mesmo modelo de evento.

### N. Financeiro [novo]
- Empresa: extrato de Fretes e extrato de Serviços separados, situação de cada pagamento, reembolsos, notas fiscais.
- Motorista e prestador: valores a receber, recebidos, previsão; cada lançamento ligado à oportunidade.

### O. Torre de Controle (`/admin`)
- Filas: cadastros, exceções de PIN, reembolsos em revisão, suporte humano, denúncias; configuração do canal de suporte; cada decisão com motivo e histórico.

---

## 6. Matriz de botões principais

| Tela | Botão | Destino ou efeito | Existe hoje |
|---|---|---|---|
| Página inicial | Entrar / Começar agora | `/entrar` | Sim |
| Entrar | Continuar com Google | Popup Google → cadastro ou `/inicio` | Sim |
| Entrar | Concluir cadastro | `registrarUsuario` → `/inicio` | Sim |
| Início | Publicar frete | `/cliente?org=` | Sim |
| Início | Solicitar ajudantes | `/empresa/:org/servicos/nova` | Não (Em breve) |
| Início | Encontrar fretes | `/motorista` | Sim |
| Início | Encontrar serviços | `/servicos` | Não (Em breve) |
| Painel | Item da lista | Detalhe do frete ou do serviço | Parcial (lista só leitura) |
| Publicar frete | Confirmar e pagar | `/api/pagamento` → Mercado Pago | Sim |
| Solicitar ajudantes | Publicar oportunidade | Função nova de servidor | Não |
| Feed de fretes | Online/Offline | Disponibilidade do motorista | Sim |
| Detalhe do frete | Aceitar frete | `alterarStatusOperacionalMotorista` | Sim |
| Detalhe do frete | Negociar | Proposta (Fase 2) | Não |
| Detalhe do serviço | Quero participar | Candidatura (Fase 3) | Não |
| Perfil | Salvar preferências | `salvarPerfilPrestador` | Sim |
| Ajuda | Falar com uma pessoa | Canal configurado pela Torre | Não (hoje número fixo) |

---

## 7. Design system

### Cores (da logo oficial)
| Papel | Cor | Uso |
|---|---|---|
| Marca | `#08294F` azul-marinho | Cabeçalhos, botões secundários, texto de destaque |
| Destaque | `#FECE02` amarelo | Ação principal (com texto `#08294F`), aba ativa |
| Fundo | `#F4F6FA` | Fundo das telas |
| Superfície | `#FFFFFF` com borda `#D9DFEA` | Cartões e campos |
| Texto | `#0F1B2D` | Texto principal |
| Texto secundário | `#4A5873` | Legendas (contraste ≥ 4,5:1 sobre branco) |
| Sucesso | `#0B6B45` sobre `#E3F4EC` | Aprovado, pago |
| Atenção | `#6B4E00` sobre `#FFF4CC` | Em análise, pendente |
| Erro | `#B42318` | Recusado, falha |

O amarelo nunca é usado como texto sobre branco (contraste insuficiente). Situações diferem também pela palavra do selo, não só pela cor.

**[DECISÃO]** Trocar o tema escuro com ciano por este tema claro com as cores da logo. O tema escuro pode continuar como opção na viagem ativa do motorista à noite.

### Tipografia
- Títulos: Space Grotesk 600/700; texto: Inter 400–700; ambas com `display=swap` (ou fontes locais no build, para não depender de rede).
- Escala: 30 / 24 / 20 / 17 / 15 / 13 px; texto mínimo 13 px; campos com 16 px (evita zoom no iPhone).

### Logo
- Usar o arquivo da logo (hoje `public/icon-512.png`); pedir ao responsável a versão vetorial (SVG) e a versão horizontal.
- Sobre fundo azul-marinho ou branco; área livre mínima de metade da altura do "F"; tamanho mínimo 32 px.

### Componentes
| Componente | Regras |
|---|---|
| Botão principal | Amarelo, texto azul-marinho, 52 px de altura, cantos 14 px; um por tela |
| Botão secundário | Branco com borda `#C5D0E2`, texto azul-marinho |
| Botão de perigo | Texto `#B42318`, borda da mesma cor |
| Campo | 48 px, rótulo sempre visível acima, ajuda abaixo, erro em vermelho com texto |
| Chip de filtro | 40–44 px, `aria-pressed`, ativo em azul-marinho (ou amarelo sobre o cabeçalho) |
| Cartão de oportunidade | Valor em destaque, rota ou função, 3 metadados, selos; cartão inteiro clicável |
| Selo de situação | Texto curto + cor funcional |
| Barra superior | Azul-marinho, voltar à esquerda, título, ação opcional |
| Navegação inferior | 4 abas, ícone + rótulo, barra amarela na ativa, `aria-current` |
| Aviso | Sucesso, atenção, erro, com `role="status"` ou `role="alert"` |
| Linha do tempo | Etapas numeradas com estado concluído, atual e futuro |
| Folha inferior (modal) | Para confirmar ações irreversíveis (aceitar, cancelar, pagar) |

### Movimento e desempenho
- Transições de até 200 ms, só em opacidade e posição; desligadas com `prefers-reduced-motion`.
- `framer-motion` fica só onde já existe; componentes novos usam CSS.
- Listas com no máximo 20 itens por página; mapa carregado só no detalhe.

### Acessibilidade
- Alvos ≥ 44 px, contraste AA, foco visível, rótulos reais em campos, `aria-live` em contadores e avisos, zoom liberado (já está).

---

## 8. Arquitetura de componentes e arquivos

```
src/ui/                    [novo] design system
  tema.css                 variáveis de cor, fonte, raio e espaçamento (Tailwind 4 @theme)
  Botao.tsx  Campo.tsx  Chip.tsx  Selo.tsx  Aviso.tsx
  Cartao.tsx  BarraSuperior.tsx  NavegacaoInferior.tsx
  LinhaDoTempo.tsx  FolhaInferior.tsx  EstadoVazio.tsx  Logo.tsx
src/pages/empresa/ui.tsx   passa a reexportar de src/ui (compatível)
src/features/fretes/       [novo] CartaoFrete, FiltrosFrete, DetalheFrete
src/features/servicos/     [novo] CartaoServico, FiltrosServico, DetalheServico, NovaVaga
src/features/suporte/      [novo] AssistenteSuporte (árvore de respostas em dados)
src/config/suporte.ts      [novo] lê o canal humano de uma configuração da Torre
```

Regras:
- Telas antigas (`Cliente.tsx`, `Motorista.tsx`, `Admin.tsx`) migram por partes, componente a componente, com testes de navegação já existentes.
- `src/ui` não importa Firebase; recebe dados por props (testável com `@testing-library/react`).
- Fretes e Serviços não compartilham estados nem cálculos; só compartilham `src/ui`.

---

## 9. Plano de implementação por módulos

| Etapa | Entrega | Depende de | Critério de aceite |
|---|---|---|---|
| UX-2 | `src/ui` (tema, 12 componentes, Logo) + testes de acessibilidade | Aprovação deste documento | Componentes com testes; build sem aumento relevante |
| UX-3 | `/`, `/entrar`, `/inicio`, empresa e perfil no tema novo | UX-2 | Testes de navegação e PWA verdes; rotas preservadas |
| UX-4 | Publicar frete em 4 passos dentro de `/cliente` | UX-2 | Mesmo payload e mesmo pagamento; testes de pagamentos verdes |
| UX-5 | Feed e detalhe do motorista no tema novo | Fase 2 (projeção pública) | Feed sem dados pessoais; aceite inalterado |
| UX-6 | Suporte guiado + canal configurável pela Torre (D8) | UX-2 | Nenhum telefone no código |
| Fase 3 | Telas de Serviços (F, H, I, J, K) | Modelo de dados e regras de Serviços | Ciclo completo em emulador |
| UX-7 | Financeiro (N) | Ledger por módulo | Extratos separados |

---

## 10. Decisões e pendências

| # | Tema | Proposta | Precisa de |
|---|---|---|---|
| UX-D1 | Tema claro com as cores da logo | Adotar; escuro só na viagem ativa | Aprovação do responsável |
| UX-D2 | Fontes Space Grotesk + Inter | Adotar, empacotadas no build | Aprovação |
| UX-D3 | Logo vetorial e versão horizontal | Enviar arquivo | Responsável pela marca |
| UX-D4 | Taxa de Serviços exibida separada | Mostrar "a definir" até aprovação comercial | Aprovação comercial |
| UX-D5 | Loja, cursos e gamificação (vistos na PX) | Fora do escopo agora | Decisão de produto |
| UX-D6 | Rotas novas `/servicos` e `/ajuda` | Criar | Aprovação |
| UX-D7 | Aceite eletrônico do contrato de serviço | Registro das interações | Jurídico (J7) |

Pendências de aparelho: o protótipo não foi testado em celular real; validar legibilidade ao sol, tamanho dos alvos e desempenho em Android de entrada.
