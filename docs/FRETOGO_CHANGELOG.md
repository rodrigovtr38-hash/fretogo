# FRETOGO: registro de mudanças

Um PR por etapa, empilhados (cada um parte do anterior). Nenhum foi mesclado até 22/12/2026. Ordem de merge e riscos: `integracao.md`.

| PR | Etapa | Estado |
|---|---|---|
| #1 | Etapa 0.1: base técnica (lockfiles, testes, CI e .gitignore) | aberto |
| #2 | Etapa 0.2: corrige F1, F4 e F5 nas regras do Firestore | aberto |
| #3 | Etapa 0.3: correções nas Cloud Functions (PIN, exceção, askFTI, watchdog, aceite) | aberto |
| #4 | Etapa 0.4: segurança administrativa, auditoria financeira e código antigo | aberto |
| #5 | Etapa 1.1: cadastro único (dados, autorização, regras e testes) | aberto |
| #6 | Etapa 1.2: área inicial da conta única (/entrar, /inicio, rotas protegidas) | mesclado em 27/12 (`1ef8f2a`) |
| #7 | PWA-1: manifesto e service worker únicos, push e atualização segura | mesclado em 27/12 (`8e691db`) |
| #8 | Etapa 1.3: área da empresa ligada ao cadastro único | aberto |
| #9 | Etapa 1.4: perfil do prestador, documentos privados e Torre | aberto |
| #10 | Etapa 1.5: frete ligado à empresa e aparelhos de push | aberto |
| #11 | Etapa 0.5: correções financeiras A1–A5 | aberto |
| #12 | UX-1: arquitetura de experiência e design system | aberto |
| #13 | UX-1B: descoberta visual e plano das páginas comerciais (documentação) | aberto |
| #14 | UX-1C: Fretebras × PX e modelo consolidado dos dois mercados (documentação) | aberto |
| #15 | UX-2: design system do FRETOGO (src/ui) | aberto |
| #16 | COM-1: consentimento de cookies e AdSense só com permissão | aberto |
| #17 | COM-2: Home pública com a identidade da logo | aberto |
| #18 | Publicação: causa do erro de login, robots, sitemap e canônico | aberto |
| #19 | COM-3: páginas /fretes e /fretes/motoristas | aberto |
| #20 | Renomear a pasta do app para fretogo-app (rascunho) | rascunho |
| #21 | COM-4: páginas /servicos e /servicos/prestadores | aberto |
| #22 | COM-5: páginas /empresas e /ajuda | aberto |
| #23 | COM-6: ilustrações próprias, demonstrações e animações leves | aberto |
| #24 | Consolidação operacional: auditoria das categorias e plano único | aberto |
| #25 | Modalidades de transporte (E1): diagnóstico, modelo comercial e plano | aberto |
| #26 | E0/E1: mapa completo do produto (documentação) | aberto |
| #27 | E2/T2: capacidades da empresa (contratar fretes, motorista e ajudantes; oferecer frota e serviços) | aberto |
| #28 | E2/CAD-1: cadastro da empresa em passos e link de empresa prestadora | aberto |
| #29 | E2/CAD-2: três atividades profissionais separadas no início | aberto |
| #30 | E3/T3: modelo e regras de frota, vagas e candidaturas | aberto |
| #31 | E3/T4: frota, veículos e motoristas vinculados | aberto |
| #32 | E3/T5: motorista sem veículo, vagas de motorista e candidaturas | aberto |
| #33 | E3/T6: fretes para a frota da empresa e conferência da visão completa | aberto |
| #34 | E3/T9: vagas de ajudante e "Publicar oportunidade" (três modalidades) | aberto |
| #34 | Diagnóstico do domínio oficial × Previews e plano de publicação (só documentação, `docs/integracao.md` seção 0) | aberto |
| #34 | Diagnóstico e plano único de 26/12/2026 (`FRETOGO_PLANO_UNICO.md`), só documentação | aberto |
| #34 | Auditoria da Vercel pela API e achados V1–V4, F-REGRAS (só documentação) | aberto |
| #34 | Resultados das verificações do Grupo 1, visão por perfil e plano com critérios de validação (só documentação) | aberto |
| #35 | Runtime das Cloud Functions para Node 22 (mesclado em 27/12, deploy das 32 funções ok) | mesclado |
| #2 | Regras F1, F4 e F5 no código e selo da Torre no chat (mesclado em 27/12; regras ainda não publicadas) | mesclado |
| #3 | Correções das Cloud Functions: PIN, exceção, askFTI, watchdog, categoria e peso (mesclado e publicado em 27/12) | mesclado |
| #4 | Torre e QA centralizados, auditoria financeira, código antigo (mesclado em 27/12; Grupo 1 concluído) | mesclado |
| #34 (docs) | Auditoria das regras pós-Grupo 1, telas da PX × FRETOGO e sequência R0 → G2 → G3 → G4 → E4 a E7 | aberto |
| #5 | Cadastro único: dados, autorização, regras e 8 funções (mesclado em 27/12) | mesclado |
| #52 | E5-0: especificação comercial, feeds, Torre, escala e PWA (só documentação) | aberto |
| #53 | E5-1: valores da contratação por período (política versionada, simulação e extrato; sem cobrança) | aberto |
| #54 | ADMIN-1: limpeza segura dos fretes de teste pela Torre (servidor; fretes reais nunca apagados) | aberto |
| #55 | E5-2: livro financeiro dos dois mercados, separados (Serviços por acréscimo, Fretes por leitura), tela Financeiro da empresa e referência das telas da PX; nada cobra nem paga | aberto |
| #56 | ADMIN-2: painel da Torre calculado pelo servidor (agregações sobre as coleções inteiras, Serviços e Fretes separados, fretes de teste fora), financeiro por mercado na Torre e plano definitivo de conclusão | aberto |
| #57 | UX-4a: páginas dos três profissionais no formato da PX (`/servicos/ajudantes`, `/servicos/motoristas`, `/fretes/motoristas`), página `/sobre`, menu por público, cartões de entrada com ilustração própria, correção do `robots.txt` que escondia `/empresas`; plano com integração, homologação e escala da Torre | aberto |
| #58 | UX-4b: entrada automática depois do login (conta com uma atividade vai direto ao seu ambiente; com várias, escolhe; só na primeira abertura da sessão) | aberto |
| #60 | UX-4c: locomoção com várias opções, foto de perfil (empresa da vaga vê) e contato de emergência com consentimento (só a pessoa e a Torre); completude; exclusão apaga os dois. Exports 94 → 98. Mais: instalação opcional e avisos neste aparelho na `/conta` (corrige push que não chegava a Serviços), matriz dos cinco perfis e fluxo manual de publicação na homologação | aberto |
| #61 | Fluxo manual de publicação na homologação, auditado: segredos e entradas só por variável de ambiente, credencial conferida (projeto, tipo, e-mail) e mascarada, produção recusada, travas sempre da `main`, sem `--force` (trava própria contra Function apagada), política de limpeza das imagens, conferência final, limpeza com `if: always()`; `firestore.indexes.json` com os dois índices do código; job `actionlint` no CI; 35 testes | aberto |
| — | Branch `claude/homologacao` (última etapa + `main`: Functions em Node 22), trava de Node ≥ 22 no fluxo, `scripts/vercel-homologacao.mjs` (separação do Preview, simulação por padrão), achados de produção (credencial e token de produção nos previews; nome do segredo do webhook) | branch |
| — | Homologação (31/12/2026): script da Vercel só cria variáveis na branch `claude/homologacao` (nenhuma existente muda; bloqueio dos segredos de produção); menor privilégio da `api/`; estado real do Firebase, GitHub e Vercel. | aberto |
| — | Especificação mestre (`FRETOGO_ESPECIFICACAO_MESTRE.md`) com seis estados por item; divergências comerciais corrigidas; bloqueio dos segredos de produção aplicado no Preview da `claude/homologacao` (nenhuma variável existente alterada). | aberto |
| Acesso sem chave | `deploy-homologacao.yml` com Workload Identity Federation e travas `acesso`/`federada`; `scripts/homologacao-gcloud.sh` (Cloud Shell, simula por padrão); 55 testes novos ou ajustados |
| Maps e auditoria pré-publicação | segredo opcional `GOOGLE_MAPS_API_KEY_HOMOLOGACAO`; `--so-maps` (Vercel) e `--chaves-maps` (Cloud Shell); build da `main` com e sem o #61 idêntico byte a byte |
| Primeira publicação da homologação | #61 integrado sem deploy de Functions em produção; regras, índices e 98 Functions publicados em `fretogo-homologacao` pela federação; listagem corrigida (PR #62) |
| Homologação real, fase A | `scripts/homologacao-real.mjs` (30 aprovadas, 2 bloqueadas) e `--torre-teste` no script do Cloud Shell |
| Homologação real, fase B | 47 aprovadas, 0 reprovadas; ciclo completo do ajudante no ambiente real; 3 ajustes no roteiro (o servidor estava certo) |
| Auditoria dos bloqueios (01/01) | Vercel e GitHub conferidos sem exibir valores; segredo do Maps ainda vazio; Functions 98 de 98 |
| Maps no navegador (PR #63) | Places (New) e mapa sem DirectionsService, só com `VITE_MAPS_NOVO=true` |
| `--qa-teste` | `isQA` só nas contas fictícias da empresa e do transportador |
| Maps: Routes API no servidor | `functions/lib/rotas.js`; ligada só com `MAPS_ROTAS=routes` (homologação); a mesma cotação pelos dois caminhos; chaves só com APIs atuais |
| Homologação real, fase B (2ª rodada) | motorista sem veículo com ciclo inteiro e extrato; 0 reprovadas |
| #59 | ADMIN-2b: resumos diários da Torre ("Desde o início" = resumos dos dias com mais de 35 dias + janela ao vivo; conferência semanal; reconstrução auditada; medição no emulador). Exports 92 → 94 | aberto |
| #64 | Correção: data de "hoje" das vagas no fuso do Brasil | aberto |
| (este) | E5-3a: repasse manual por diária (chave Pix, fila da Torre, comprovante) | aberto |
| E4-0 | Ambiente de demonstração local (emuladores + dados fictícios + tour visual) e correção da tela de carregamento infinita do `/motorista` | aberto |
| UX-3 | Áreas logadas no novo padrão: casca com menu inferior por atividade, tema claro da marca nas telas novas, FTI só nas rotas antigas, `/inicio` com prioridade e feeds do ajudante e do motorista sem veículo com abas, filtros e detalhe (X1 a X4) | aberto |
| E4-1 | "Meu contrato" (ajudante e motorista sem veículo): entrada e saída com hora do servidor, foto e localização opcionais e privadas, distância do local, desistência bloqueada depois de começar, conclusão pela empresa com confirmação, avaliação dos dois lados e reputação fechada; 4 funções novas (68 no total) | aberto |
| E4-2 | Histórico dos contratos (profissional, por modalidade, e empresa, com filtro) e exclusão de conta (LGPD) pedida em `/conta` e decidida pela Torre, com impedimentos, anonimização e retenção legal; 4 funções novas (72 no total) | aberto |
| Auditoria | Fretebras (sequência do transportador e da empresa, observado × descrito) × PX × FRETOGO: matriz por feed, arquitetura dos três feeds, plano FEED/UX-4/F-Mural (`docs/auditoria-referencias-feeds.md`) | aberto |
| FEED-1 | Segmento e esforço físico na vaga de ajudante (opcionais no servidor); filtros de turno, duração, segmento e esforço (ajudante) e de veículo, turno e duração (motorista sem veículo) | aberto |
| FEED-2 | Nota da empresa nos feeds de Serviços e do profissional na lista de candidatos (`resumoReputacao`, export 73); turno, duração e feriados preferidos no perfil do prestador; "Combina com você"; completude do perfil; faixas de duração 1–7/8–15/16–25/26+ | aberto |
| CONT-1 | Contrato digital da contratação por período: PDF gerado na seleção (número, cláusulas, SHA-256), assinatura da empresa e do profissional com evidências, recusa, prazo, aditivo com versão nova, agenda (limite de 10, sem conflito), conclusão com todos os dias ou exceção justificada, PDF guardado na exclusão; 4 funções (exports 77); `docs/contrato-digital.md` | aberto |
| CONT-2 | Presença comprovada: ponto de chegada marcado pela empresa, entrada com foto + GPS preciso no raio + PIN do dia (uso único, tentativas, só hash), saída com localização e alerta, "Estou a caminho" limitado ao trajeto, painel da empresa; 3 funções (exports 80); `docs/presenca.md` | aberto |
| CONT-2b | Limpeza automática do trajeto vencido (função agendada a cada 15 min, índice sem coordenada), retenção documentada; exports 81 | aberto |
| CONT-3 | Agenda e lembretes: vaga que choca com contrato confirmado fica no feed com aviso, data e horários (sem candidatura); próximos dias no histórico; lembretes agendados (véspera, turno, PIN, ponto, saída, assinatura) sem repetição; preferências e silêncio em `/conta`; 2 funções (exports 83); `docs/agenda-lembretes.md` | aberto |
| LEGACY-1 | Inventário dos 130 arquivos originais (só documentação): classificação, uso real por alcançabilidade + mapa do build, totais e proposta da LEGACY-2; nada excluído; `docs/legado-inventario.md` | aberto |
| LEGACY-2 | 40 arquivos sem uso removidos; regressão idêntica antes e depois (pacote, exports, rotas, 6 suítes e telas 31/31); TypeScript de 16 para 3 erros antigos | aberto |
| Plano de lançamento | `docs/plano-lancamento-producao.md`: ordem dos PRs, regras P1 a P4, checklist, retorno (só documentação) | aberto (#49) |
| COM-7 | Apresentação pública: três mercados, matriz de disponibilidade (`src/publico/disponibilidade.ts`) com selo "Em homologação", título e descrição, `theme-color` #08294F, Open Graph e Twitter com imagem própria 1200×630, `robots.txt` com `/vagas` e `/conta`; plano de lançamento com matriz, etapas futuras, ações de painel e proposta do `deploy.yml` | aberto |
| Plano de lançamento | `docs/plano-lancamento-producao.md`: estado da main e da produção, ordem dos PRs, regras P1–P4, Firebase de homologação, Mercado Pago de teste, PWA, SEO (COM-7), cinco perfis, publicação e retorno | aberto |
| CONT-4 | Documento fiscal da contratação por período: envio do PDF pelo profissional depois da conclusão, conferência ou recusa com motivo pela empresa ou Torre, versões, hash, leitura auditada, guardado na exclusão de conta; sem emissão, tributo ou pagamento; 3 funções (exports 86); `docs/fiscal.md` | aberto |
