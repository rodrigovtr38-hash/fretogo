# FRETOGO: especificação mestre (31/12/2026)

Fonte única do **que o produto é** e do **estado de cada parte**. Substitui a matriz da seção 3 do `FRETOGO_PLANO_CONCLUSAO.md`; o plano continua com a integração, as fases e o que depende do responsável. Os documentos de referência continuam valendo para o detalhe (lista na seção 9). Quando um deles divergir deste, vale este, e a divergência é registrada na seção 8.

## 1. O produto em uma página

Uma conta por pessoa. Uma empresa usa os dois mercados com um só cadastro e tem **três opções de publicação** (`/empresa/:id/publicar`, regra `opcoesDePublicacao`).

| | **Serviços** (contratação por período) | | **Fretes** (por viagem) |
|---|---|---|---|
| Modalidade | Ajudante | Motorista sem veículo (dirige o veículo da empresa) | Transportador com veículo próprio (autônomo ou frota de empresa) |
| Referência de experiência | PX (Ajudante PX) | PX (Motorista PX) | Fretebras |
| Cadastro | `prestadores/{uid}` | `motoristas_sem_veiculo/{uid}` (CNH aprovada pela Torre) | `motoristas_cadastros/{uid}` (antigo, fonte da aprovação); frota em `organizacoes/{id}/veiculos` e `/motoristas` |
| Oportunidade | `vagas` `tipo 'ajudante'` | `vagas` `tipo 'motorista'` | `fretes` |
| Feed | `/vagas/ajudante` | `/vagas/motorista` | `/motorista` (despacho por oferta) e lista da frota no painel da empresa |
| Contrato | candidatura confirmada + contrato digital PDF | igual | o próprio frete (status, PIN, GPS) |
| Preço | diária definida pela empresa | diária (opcional) definida pela empresa | tabela própria `VEHICLE_FINANCE_CONFIG` (piso de oferta 85%) |
| Piso da ANTT | não se aplica | **não se aplica** (não é frete: o veículo é da contratante) | se aplica (hoje **não** comparado; decisão CM9) |
| Livro financeiro | `financeiro_servicos` | `financeiro_servicos` | `financeiro_fretes` (só leitura do frete por enquanto) |

Regras que nunca mudam sem decisão:
- feeds, contratos, estados, cálculos e livros de Serviços e de Fretes não se misturam; os dois livros nunca se somam;
- ajudante e motorista sem veículo compartilham a casca visual (`Feed.tsx`), mas os critérios de cada um ficam no servidor;
- a infraestrutura é compartilhada: identidade, organizações, notificações, suporte e Torre.

## 2. Estados usados nesta especificação

| Sigla | Estado | Quer dizer |
|---|---|---|
| **MAIN** | implementado | código na `main` (vai para produção pelo deploy das Functions e pela Vercel) |
| **BR** | apenas em branch | código numa branch da cadeia, CI aprovado, ainda não integrado |
| **EMU** | testado em emulador | testes de integração com emuladores e/ou roteiro do demo pelas telas |
| **REAL** | validado em infraestrutura real | testado no projeto `fretogo-homologacao` (ou em produção) com contas de teste |
| **DEV** | pendente de desenvolvimento | ainda não existe ou falta parte do fluxo |
| **DEC** | aguardando decisão | depende de decisão do responsável, jurídica, contábil ou de painel |

Um item pode ter mais de um estado (por exemplo, BR + EMU + DEC).

Em 31/12/2026, **nenhum item está em REAL**:
- o projeto de homologação existe, mas nada foi publicado nele;
- em produção, as regras do Firestore estão em bloqueio total, então nem os fluxos antigos funcionam pelo navegador.

Teste verde nunca é REAL.

## 3. Matriz de estado

### 3.1 Conta, cadastro e entrada (compartilhado)
| Item | Estado | Depende de |
|---|---|---|
| Login Google e conta única (`/entrar`, `/inicio`) | MAIN + EMU | regras publicadas (P1) para funcionar em produção |
| Cadastro da empresa em passos, equipe e papéis | BR + EMU | integração do grupo G2 |
| Capacidades da empresa (contrata frete, motorista, ajudante; presta frete, serviço) | BR + EMU | G2 |
| Documentos privados e fila da Torre | BR + EMU | G2 |
| Entrada automática por atividade (UX-4b) | BR + EMU | — |
| Foto de perfil, contato de emergência, locomoção (UX-4c) | BR + EMU | DEC: a empresa vê o contato de emergência durante o contrato? |
| Exclusão de conta (LGPD) | BR + EMU | DEC jurídico: retenção de `motoristas_cadastros` |
| Login por e-mail só na homologação (para testes automáticos) | DEV + DEC | aprovação |

### 3.2 Serviços: ajudante
| Item | Estado | Depende de |
|---|---|---|
| Perfil (funções, região, raio, dias, turno, duração, feriados, locomoção) | BR + EMU | — |
| Publicar vaga (segmento, esforço, pessoas, datas, turnos, EPIs, alimentação, diária) | BR + EMU | — |
| Feed com filtros, "Combina com você", nota da empresa, conflito de agenda | BR + EMU | — |
| Candidatura, seleção, contrato PDF, assinatura das duas partes, aditivo | BR + EMU | DEC jurídico: validade da assinatura (J) |
| Presença: a caminho, ponto de chegada, GPS, foto, PIN, entrada, saída | BR + EMU | REAL em aparelho (GPS e câmera); parâmetros provisórios (300 m, 150 m, PIN 2 h) |
| Lembretes e preferências de aviso | BR + EMU | REAL (push em aparelho) |
| Conclusão (todos os dias ou exceção auditada), avaliação, histórico | BR + EMU | — |
| Documento fiscal (envio e conferência, sem emitir nota) | BR + EMU | DEC contábil (C1) |
| Valores e extrato (taxa **proposta**, cobrança desligada) | BR + EMU | DEC comercial (CD1, CD2, CM3) |
| Livro financeiro de Serviços | BR + EMU | — |
| Repasse manual por diária (Serviços): chave Pix, fila da Torre, comprovante, conferência | **REAL** no servidor da homologação (02/01, 72/0/1); telas só em BR | E5-3a |
| Cobrança da empresa por contrato (Pix Mercado Pago) | DEV | E5-3b + DEC (CM3, CM4, J4) + Mercado Pago |
| Repasse do transportador (Fretes) e taxa progressiva | DEV | E5-4 + DEC (CM1, CM2) |

### 3.3 Serviços: motorista sem veículo
| Item | Estado | Depende de |
|---|---|---|
| Cadastro com CNH, categoria, validade, EAR, experiência; CNH aprovada pela Torre | BR + EMU | — |
| Publicar vaga (CNH exigida calculada pelo servidor; veículo da frota opcional) | BR + EMU | — |
| Feed, candidatura, seleção, contrato, presença, conclusão, avaliação, fiscal | BR + EMU (mesmo motor do ajudante) | iguais aos do ajudante |
| Exigir CNPJ/MEI como a PX | DEC (CM7, J3) | — |
| Taxa da modalidade | DEC (CM3) | — |

### 3.4 Fretes: transportador com veículo próprio
| Item | Estado | Depende de |
|---|---|---|
| Publicar frete com preço de referência e pagamento antecipado (Mercado Pago) | MAIN + EMU | P1 |
| Frete em nome da empresa (`organizacaoId`, dados oficiais) | BR + EMU | G2 |
| Despacho por oferta às categorias compatíveis (fila, depois mural aberto) | MAIN + EMU | P1 |
| Aceite com conferência de categoria e peso, PIN de coleta, GPS, entrega | MAIN + EMU (correções do #3) | P1; REAL em aparelho |
| Webhook com assinatura e reembolso protegido | BR + EMU | G2 + nome correto do segredo na Vercel (achado 2) |
| Frota da empresa, veículos com CRLV pela Torre, motoristas vinculados | BR + EMU | — |
| Fretes atendidos pela frota | BR + EMU | DEC (CM8: repasse para a empresa ou para o motorista) |
| Livro de Fretes (leitura dos campos do frete) | BR + EMU | — |
| Detalhe do frete antes do aceite, filtros de raio e tipo no `/motorista` | DEV | UX-4 do motorista |
| Mural com propostas e negociação dentro do app | DEV + DEC | CM (cota gratuita CD4, taxa) |
| Comparação com o piso da ANTT | DEV + DEC | CM9 (aviso ou bloqueio) + coeficientes oficiais |
| Taxa por fora e regressiva | DEC (CM1, CM2) | — |
| Repasse pela Torre (`liquidarRepasseAdmin` não existe) | DEV | E5-4 |
| Registro do pagamento em `financeiro_fretes` | DEV | E5-3 + credencial de teste do Mercado Pago |

### 3.5 Torre de Controle
| Item | Estado | Depende de |
|---|---|---|
| Acesso só por claim `admin` | MAIN + EMU | nenhuma conta tem o claim em produção (autorização) |
| Fila de cadastros, documentos, veículos e CNH | BR + EMU | G2 |
| Limpeza segura dos fretes de teste | BR + EMU | P1 |
| Painel calculado no servidor e resumos diários | BR + EMU (medido só no emulador) | índices em produção; medir na homologação |
| Fila de exclusões de conta | BR + EMU | — |
| Operação ao vivo (mapa) | MAIN | ADMIN-3 (ainda lê coleções inteiras) |
| Papéis internos e auditoria visível | DEV | ADMIN-3 a ADMIN-6 |

### 3.6 Páginas públicas, PWA, notificações e suporte
| Item | Estado | Depende de |
|---|---|---|
| Home, páginas de Fretes, Serviços, Empresas, Ajuda, Sobre, páginas dos três profissionais | BR + EMU (testes de tela) | integração das páginas |
| Cookies com consentimento, SEO, Open Graph, `robots.txt`, `sitemap.xml` | BR | — |
| Selos de disponibilidade (nada "Disponível" enquanto a regra oficial for bloqueio total) | BR | subir só depois da homologação em produção |
| PWA única (`fretogo-app-v2`, `sw.js`, instalação opcional em `/conta`) | MAIN (PWA-1) + BR (UX-4c) | REAL em Android e iPhone |
| Push (dispositivos, avisos de Serviços) | BR + EMU | REAL (FCM com a VAPID da homologação) |
| Suporte com atendente humano | DEV | E6 |
| Assistente FTI | DEV | E6 (FTI/Gemini) |

### 3.7 Infraestrutura de homologação
| Item | Estado | Depende de |
|---|---|---|
| Projeto `fretogo-homologacao` (Blaze, Firestore `southamerica-east1`, Storage, app web, Google, domínio do preview, FCM v1, VAPID) | feito pelo responsável | conferir alerta de orçamento e região do Storage |
| Fluxo "Deploy homologação" com travas (#61) | BR + testes do fluxo | merge autorizado + 2 segredos e 1 variável no GitHub |
| `deploy.yml` de produção só publica quando mudam as Functions (#61) | BR | merge |
| Preview da `claude/homologacao`: segredos de produção bloqueados | **feito na Vercel em 31/12** (5 variáveis só nessa branch; nenhuma existente alterada) | — |
| Preview da `claude/homologacao`: configuração web da homologação | **variáveis criadas na Vercel em 31/12** (8, só nessa branch); chave conferida no Auth do projeto `1019790136177`; Installations aceita o par `apiKey`/`appId`; preview `937f927` pronto, criado depois das variáveis, e pacote reproduzido sem nenhuma referência à produção | abrir logado e testar o login |
| Acesso do GitHub ao Google Cloud (publicação da homologação) | BR + testes (federação sem chave, chave JSON como alternativa; script do Cloud Shell testado com `gcloud` simulado) | rodar o script, cadastrar as variáveis, merge do #61 |
| Primeira publicação da homologação (regras, índices e 98 Functions em `fretogo-homologacao`) | HML-PUBLICADO (31/12/2026, execuções 53041853696 e 53042246501) | ciclos dos perfis ainda não executados no ambiente real |
| Homologação real, fase A (contas, cadastro, documentos, perfis, feed, recusas de segurança) | HML-VALIDADO (31/12/2026, 30 aprovadas; `docs/homologacao-real.md`) | fase B espera a Torre de teste; Fretes espera o Maps; telas esperam o link do preview |
| Homologação real, fase B (ajudante e motorista sem veículo, ciclos completos; Torre; extratos) | HML-VALIDADO (31/12/2026, 0 reprovadas; `docs/homologacao-real.md`) | Fretes bloqueado pela chave do Maps e pela `api/pagamento` |
| Maps no servidor pela Routes API (cotação e distância) | HML-PREPARADO (código e testes; ligado só na homologação; falta a chave para validar no ambiente real) | produção segue no Directions e Distance Matrix até decisão; navegador ainda legado |
| Maps no navegador (Places New no autocompletar; mapa sem DirectionsService) | BRANCH (PR #63; ligado só com `VITE_MAPS_NOVO=true`; falta testar no preview) | desenho da rota pela estrada no navegador ainda não feito |
| Google Maps na homologação (cotação de frete no servidor; mapa, Places e rota no navegador) | DEV (segredo opcional, `--so-maps`, `--chaves-maps`) | chaves do projeto de homologação; Directions, Distance Matrix e Places legados exigem o formulário do Google; migração para Routes API é etapa própria |
| Credencial da `api/` (homologação, só `roles/datastore.user`) e token de teste do Mercado Pago | DEV | responsável cria e troca o bloqueio no painel |
| Bypass para automação do preview | DEV + DEC | responsável gera na Vercel |

## 4. Fretes hoje: quando há conexão, negociação e tarifa (conferido no código)

1. A empresa publica o frete em `/cliente` (`criarFreteB2B`). O servidor calcula a referência pela tabela própria e recusa valor abaixo de **85%** da referência (`pisoPermitido`). **Não existe proposta nem contraproposta**: o preço é o da empresa.
2. **A tarifa entra aqui.** A empresa paga **antes**, o valor inteiro, pelo Mercado Pago (`api/pagamento.js`). A comissão (15% pesados, 20% leves, sobre `bruto − pedágio`) já está dentro desse valor e é **descontada do transportador** (`valorLiquidoMotorista`).
3. Depois do pagamento, o despacho oferece o frete a transportadores aprovados e compatíveis, em fila (`ofertando_fila`). Se ninguém aceita, ele vira mural aberto (`mural_aberto`).
4. **A conexão acontece no aceite.** Na oferta, o transportador vê o nome da empresa (`FreightRequestModal`), mas não o contato. Depois do aceite, a empresa vê o motorista e o telefone dele (`ClientStatusCard`, link de WhatsApp) e o motorista tem o contato do cliente na viagem ativa (`clienteZap`). O que cada lado vê exatamente é conferido de novo na homologação.
5. **Não há negociação dentro do app.** Qualquer conversa depois do aceite é direta, fora da plataforma (WhatsApp).
6. Coleta com PIN, GPS e entrega no app. O transportador recebe depois, pela liquidação manual da Torre (`liquidarViagemMotorista`).

Comparação com a Fretebras (`auditoria-referencias-feeds.md`, seções 1.2 a 1.4):

| Ponto | Fretebras |
|---|---|
| Publicação | exige assinatura da empresa |
| Preço | pode ser oculto |
| Contato | depois do login |
| Negociação | por chat dentro do app |
| Pagamento | fora da plataforma ou pela conta digital |

O FRETOGO cobra antes e conecta no aceite. O mural com propostas (DEV + DEC) é a ponte entre os dois modelos e só entra com decisão comercial.

## 5. Modelo comercial: o que está valendo e o que é proposta

| Item | Situação |
|---|---|
| Fretes: comissão 15% pesados / 20% leves, descontada do transportador, sobre `bruto − pedágio` | **em vigor no código** (CD3: preservar até revisão) |
| Serviços: 15% cobrada da empresa, por fora | **proposta** (CD1), parametrizada em `POLITICAS_SERVICOS` (`servicos-v1`, `status: 'proposta'`, `cobrancaAtiva: false`) |
| Serviços: 10% promocional de lançamento | **proposta** (CD2), `promocaoAtiva: false` |
| Motorista sem veículo: 15% / 10% | **proposta** (CM3) |
| Fretes: taxa por fora e regressiva (12% a 3%) | **proposta** (CM1, CM2) |
| Mural de fretes com publicação gratuita e cota | **proposta** (CD4; a cota N não foi definida) |
| Sem mensalidade obrigatória; plano mensal opcional depois | **proposta** (CM6) |
| Créditos pré-pagos ou pagamento por operação | **proposta** (CM4; por operação é o que existe em Fretes) |
| Prazo de confirmação tácita da conclusão (48 h) | **proposta** (CM5) |
| Repasse do frete atendido pela frota | **aguardando decisão** (CM8; hoje `frota.repasse = 'a_definir'`) |
| Piso da ANTT: aviso ou bloqueio | **aguardando decisão** (CM9). Coeficientes de 2026 sem fonte oficial conferida (`classificacao-antt.md`). |

Nenhuma taxa proposta é ativada sem autorização expressa. O cálculo da ANTT vale só para Fretes (M1 e M3), nunca para o motorista sem veículo.

## 6. Decisões pendentes (quem decide)

| # | Decisão | Quem |
|---|---|---|
| CD1, CD2, CM3 | ativar a taxa de Serviços e a promocional | responsável |
| CD4, CM1, CM2, CM6 | mural, taxa de Fretes, plano opcional | responsável |
| CM4, CM5, CM8, CM9 | créditos, confirmação tácita, repasse da frota, piso ANTT | responsável (CM9 com o jurídico) |
| CM7, J3 | CNPJ/MEI do motorista sem veículo; enquadramento | jurídico |
| J | validade jurídica do contrato digital e da assinatura | jurídico |
| C1 | modelo fiscal (NFS-e, ISS) do documento do profissional e da taxa | contador |
| LGPD | retenção de `motoristas_cadastros` na exclusão de conta | jurídico |
| UX-4c | empresa vê o contato de emergência durante o contrato? | responsável e jurídico |
| Homologação | login por e-mail só nos builds de homologação | responsável |

## 7. Caminho até REAL
1. Infraestrutura (seção 3.7): segredos do GitHub, merge do #61, "Deploy homologação" na `claude/homologacao` (`functions,firestore`), configuração web do preview, credencial da `api/` e token de teste.
2. Validação dos cinco perfis no preview, pela matriz de `preparacao-homologacao.md` (seção 1). Cada item que passar sobe para REAL nesta especificação, com a data.
3. Aparelhos reais (Android e iPhone): GPS, câmera, push, instalação.
4. Só então a integração dos grupos na `main` e a publicação das regras de produção (P1 a P4, `plano-lancamento-producao.md`), com autorização.

## 8. Divergências encontradas entre os documentos (corrigidas aqui)
| Documento | Divergência | Como fica |
|---|---|---|
| `decisoes-comerciais.md` | chama CD1 a CD4 de "decisão" e cita `config/policies/*` | são propostas para parametrizar; a política mora em `POLITICAS_SERVICOS` (código), desligada; o documento ganhou aviso no topo |
| `modelo-comercial-fretogo.md` | diz que CD1/CD2 estão "já decidido como proposta" | proposta, cobrança desligada |
| `FRETOGO_PLANO_CONCLUSAO.md` | "o projeto de homologação ainda não existe" | existe desde 31/12; nada publicado |
| `consolidacao-mercados.md` (22/12) | Serviços "PROPOSTA" | o motor de Serviços existe em branch (BR + EMU) |

## 9. Documentos de referência (detalhe)
- Plano e integração: `FRETOGO_PLANO_UNICO.md`, `FRETOGO_PLANO_CONCLUSAO.md`, `plano-lancamento-producao.md`.
- Referências de mercado: `auditoria-referencias-feeds.md` (Fretebras e PX por feed), `referencias-px-telas.md`, `consolidacao-mercados.md`.
- Comercial e financeiro: `modelo-comercial-fretogo.md`, `decisoes-comerciais.md`, `financeiro-servicos.md`, `livro-financeiro.md`, `classificacao-antt.md`.
- Homologação: `preparacao-homologacao.md` (matriz dos perfis e ambiente).
