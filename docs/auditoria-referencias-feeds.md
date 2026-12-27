# Auditoria Fretebras, PX e FRETOGO: três feeds e área da empresa (27/12/2026)

Complementa `consolidacao-mercados.md` (Fretebras em 20/12) e `FRETOGO_PLANO_UNICO.md` §1.6 (telas da PX enviadas pelo responsável). Não repete o que já está lá: acrescenta o que mudou, a sequência completa de uso de cada referência, a matriz por feed e o plano de implementação.

**Legenda**
- **OBSERVADO:** visto hoje na página pública, sem login.
- **DESCRITO:** está em material público (loja de aplicativo, imprensa, termos), mas não foi visto funcionando.
- **NÃO VERIFICADO:** não houve acesso.
- **CÓDIGO:** comprovado no repositório.

Nenhuma conta foi criada, nenhum formulário foi enviado e não houve login.

## 1. Fretebras: o que foi possível ver em 27/12

### 1.1 Limites de acesso desta sessão
| Fonte | Situação |
|---|---|
| `www.fretebras.com.br`: `/caminhoneiros`, `/fretes` e detalhe do frete | OBSERVADO |
| `/veiculos` (busca de veículos para empresas), planos e termos do chat | NÃO VERIFICADO: as páginas redirecionam para um endereço fora da rede liberada |
| Central de ajuda (`fretebras2.zendesk.com`) | NÃO VERIFICADO: endereço fora da rede liberada. Para ler, é preciso liberar esse endereço no ambiente |
| Área do assinante (`central.fretebras.com.br`: meus fretes, cadastrar frete, pagamento) | NÃO VERIFICADO: fora da rede e exige login |
| Apps "Fretebras: fretes pra caminhão" (Android) e "Fretebras - Chat Empresa" (iOS) | DESCRITO: pela loja e pela imprensa |

### 1.2 Transportador com veículo próprio: sequência completa
| Passo | Como a Fretebras faz | Fonte |
|---|---|---|
| 1. Instalar | App Android. No iPhone, usa-se o site | OBSERVADO (`/caminhoneiros`) |
| 2. Começar | "Quero buscar fretes": CPF e telefone | OBSERVADO |
| 3. Dados | Dados da pessoa e do caminhão | OBSERVADO (os campos exatos não são públicos) |
| 4. Identidade | Selfie (reconhecimento facial) | OBSERVADO |
| 5. CNH | Foto da CNH mais atual | OBSERVADO |
| 6. Senha | 8 caracteres, com letras e números | OBSERVADO |
| 7. Validação do veículo | Placa e RNTRC conferidos na ANTT. A empresa pode exigir motorista validado ao publicar | DESCRITO (imprensa) |
| 8. Encontrar fretes | Feed com filtros: origem, destino, raio (50, 100 e 200 km), 17 veículos em três grupos, 24 carrocerias em três grupos, rastreador, agenciador, preço informado, tipo de carga (completa, complemento, agregamento). Cargas "no perfil do veículo" | OBSERVADO |
| 9. Cartão | Origem → destino, produto, distância, veículo (+N), preço oculto sem login, selo "Patrocinado" | OBSERVADO |
| 10. Detalhe | Datas de coleta e entrega, rastreador, agenciamento, produto, espécie, tipo, peso, distância, veículos, carroceria, forma de pagamento (Pix, TED), adiantamento (%), pedágio incluso, aviso do piso mínimo da ANTT, dados da contratante mascarados ("ativa há 7 anos") | OBSERVADO |
| 11. Disponibilidade | "Disponível para novos fretes" e "check-in" de localização: a transportadora vê o caminhão compatível perto e entra em contato | OBSERVADO (`/caminhoneiros`) e DESCRITO (imprensa) |
| 12. Negociar | Contato após login. Chat dentro do app (texto, áudio, imagem e arquivo), criado para tirar a negociação do WhatsApp | DESCRITO (loja do app da empresa e imprensa) |
| 13. Segurança | Avaliação de empresas, detecção de frete suspeito, "saldo garantido" quando o adiantamento passa pela conta da Fretebras | OBSERVADO |
| 14. Ganhos e custos | Calculadora de custos do frete, postos parceiros, plano pago "Motorista VIP" (preço não público) | OBSERVADO |
| 15. Viagem | A empresa "cria uma viagem" a partir do frete e acompanha o rastreio depois do aceite | DESCRITO (perguntas frequentes de `/empresas`, 20/12) |

### 1.3 Empresa: sequência completa
| Passo | Como a Fretebras faz | Fonte |
|---|---|---|
| Cadastro | CNPJ, ramo, fretes por mês, e-mail, CPF, nome, celular, "é sócio?" | OBSERVADO (20/12) |
| Plano | Assinatura obrigatória para publicar: mensal, trimestral, semestral ou anual. Há um endereço "15 dias grátis". Banner "Encontre caminhoneiros por R$ 10 ao dia". Preço não publicado | OBSERVADO (endereço e banner) e DESCRITO (planos) |
| Publicar | Rota, datas, produto, espécie, peso, veículos aceitos, carroceria, rastreador, preço (opcional), pagamento, adiantamento, pedágio. Opção de publicar só para motoristas validados | Campos deduzidos do detalhe público (OBSERVADO). Opção de motoristas validados: DESCRITO |
| Encontrar motorista | Busca de veículos e motoristas (assinantes), caminhões disponíveis perto da coleta, histórico e avaliações | DESCRITO |
| Negociar e fechar | Chat com o caminhoneiro, proposta enviada ou recebida | DESCRITO |
| Pagar | Conta digital, com adiantamento e saldo pela plataforma | DESCRITO |
| Acompanhar | Viagem com rastreio, CT-e e MDF-e, gerenciamento de risco | DESCRITO |

### 1.4 O que a Fretebras ensina (e o que não serve ao FRETOGO)
- **Serve:**
  - filtros por veículo e carroceria;
  - detalhe com pagamento, adiantamento e pedágio;
  - contato só depois do login;
  - disponibilidade do caminhoneiro;
  - avaliação das empresas;
  - aviso do piso da ANTT;
  - negociação dentro do app, nunca por WhatsApp.
- **Não serve como está:**
  - O modelo é de assinatura com preço escondido. A decisão CM do FRETOGO é sem mensalidade obrigatória.
  - O frete é negociado fora do pagamento. O FRETOGO cobra antes e libera o frete só pago (fluxo rápido, preservado).
  - Resultado: o "mural" com propostas (Fase 2 de `consolidacao-mercados.md`) é a ponte entre os dois modelos.

## 2. Matriz por feed

Prioridade: **P1** = na próxima entrega (FEED-1). **P2** = depois, com dependência. **P3** = avaliar depois do lançamento.

### 2.1 Feed 1: ajudante (Serviços, por diária)
| Funcionalidade | Referência (PX) | FRETOGO hoje (CÓDIGO) | Diferença ou problema | Melhoria | Prioridade | Arquivos e rotas | Testes |
|---|---|---|---|---|---|---|---|
| Filtros | Dias da semana, início do turno, duração, hoje ou amanhã, bônus, região, atividade, segmento, esforço | Quando, ordem, atividade, "só os que posso" (`VagasAjudante.tsx`) | Faltam turno, duração, segmento e esforço | Filtros de turno (manhã, tarde, noite) e duração (1 dia, 2 a 7, mais de 7). Segmento e esforço dependem de campos novos na vaga | P1 (turno e duração), P1 (segmento e esforço, com campos novos) | `src/lib/feedOportunidades.ts`, `VagasAjudante.tsx`, `functions/lib/vagas-ajudante.js` | Unitário das regras de filtro; integração da validação dos campos novos |
| Cartão | Diária, total, datas, "dorme em casa", cidade, horário, função, segmento | Diária, total, datas, turno, cidade | Faltam segmento e esforço | Mostrar segmento e esforço quando houver | P1 | `CartaoOportunidade` (`Feed.tsx`), `VagasAjudante.tsx` | Unitário do cartão |
| Detalhe | Valores, calendário, local aproximado no mapa, nota e diferenciais da empresa, esforço, EPIs, botão fixo | Diária, total, dias, turno, atividades, EPIs, alimentação, transporte, botão fixo (UX-3) | Faltam nota da empresa, esforço e mapa | Nota da empresa a partir de `reputacao/organizacoes_*` (resumo pelo servidor). Mapa aproximado: P2 (chave do Maps) | Nota: P2 (função de leitura). Mapa: P2 | `functions/modulos/vagas-ajudante.js` (feed), `DetalheOportunidade` | Integração: a nota sai sem identificar avaliadores |
| Preferências | Locomoção (6), refeição (3), turno, distância (0 a 3.000 km), duração | Funções, região e raio, dias, transporte (3), alimentação (3) | Faltam turno e duração preferidos | Turno e duração preferidos no perfil, usados como filtro inicial | P2 | `prestador.ts` (app e servidor) | Comparação das listas, como já é feito |
| Completude do perfil | "Destaque seu perfil (6/7)" | — | Ausente | Lista do que falta (documento, foto, notificações, preferências) | P2 | `PerfilPrestador.tsx` | Unitário |
| Bônus | Valor base + bônus | Só a diária | — | Campo opcional da vaga, ligado à E5 (cobrança) | P3 (depende de E5) | — | — |

### 2.2 Feed 2: motorista sem veículo (Serviços, por período)
| Funcionalidade | Referência (Motorista PX: material público; a conta do responsável é de ajudante) | FRETOGO hoje | Diferença ou problema | Melhoria | Prioridade | Arquivos | Testes |
|---|---|---|---|---|---|---|---|
| Filtros | Período de uso, região (DESCRITO) | Quando e estado | Faltam ordem, "só as que posso", categoria do veículo e CNH | Mesmo conjunto do ajudante: ordenar, "só as que posso", filtro de veículo (as 7 categorias) e turno | P1 | `VagasMotorista.tsx`, `src/lib/feedOportunidades.ts` | Unitário |
| Cartão e detalhe | — | CNH exigida, veículo, experiência, toxicológico, horário | O cartão não mostra a CNH exigida antes de abrir | CNH exigida e EAR no cartão | P1 | `VagasMotorista.tsx` | Unitário |
| Critérios próprios | CNH, EAR, experiência | Calculados pelo servidor (`habilitacao.js`, `vagas-motorista.js`) | — | Manter: não compartilhar critérios com o ajudante | — | — | Já coberto |

### 2.3 Feed 3: transportador com veículo próprio (Fretes, por viagem)
| Funcionalidade | Fretebras | FRETOGO hoje (`/motorista`, `Motorista.tsx`) | Diferença ou problema | Melhoria | Prioridade | Arquivos | Testes |
|---|---|---|---|---|---|---|---|
| Compatibilidade | Cargas no perfil do veículo | Filtra pela categoria do motorista (`isCategoriaCompativel`) e o servidor confere peso e categoria no aceite (0.3) | Equivalente | Manter | — | — | Já coberto |
| Filtros | Origem e destino, raio, veículo, carroceria, rastreador, preço, tipo de carga | Origem e destino em texto livre, "modo retorno" | Sem raio, carroceria nem tipo | Filtro por raio a partir da posição (o feed já calcula `distanciaColetaKm`), tipo (imediato ou agendado) e ordenação visível | P2: `/motorista` é rota protegida e ainda tem o visual antigo; mexer exige o PR próprio da UX-4 com regressão do despacho | `Motorista.tsx` | Regressão: aceite, PIN, despacho e `test:pwa` |
| Cartão | Rota, produto, distância, veículo, preço oculto | Valor líquido, coleta, entrega, ganho por km, distância, peso, tipo de carga, urgente ou agendado | O FRETOGO mostra mais (o preço é aberto porque o frete já está pago). Faltam datas de coleta e entrega no cartão | Data de coleta no cartão | P2 | `Motorista.tsx` | Unitário de formatação |
| Detalhe | Pagamento, adiantamento, pedágio, piso ANTT, contratante verificada | Aceite direto ("Aceitar e Viajar") | Não há tela de detalhe antes do aceite; a forma de pagamento é sempre a plataforma | Detalhe antes do aceite, com o que a empresa exige. Aviso do piso ANTT só depois da decisão CM (piso não calculado hoje) | P2 (detalhe), CM (ANTT) | `Motorista.tsx` | Regressão do aceite |
| Negociação | Chat e proposta | Sem negociação: preço fixo, já pago | Diferença de modelo, não é falha | Mural com propostas = Fase 2 (F-Mural), com cota gratuita na publicação | Decisão comercial pendente | — | — |
| Disponibilidade | "Disponível para novos fretes", check-in | "Ficar online" com posição em tempo real (Realtime Database) | Equivalente; o FRETOGO usa para o despacho automático | Manter | — | — | — |
| Avaliação da empresa | Sim | Não há para fretes | Ausente | Reaproveitar `reputacao` da E4 para fretes concluídos | P2 | `contratos`/`reputacao` | Integração |
| Segurança | Validação de placa e RNTRC | Cadastro aprovado pela Torre; RNTRC não consultado | Consulta à ANTT ausente | Campo RNTRC conferido pela Torre; consulta automática só com serviço oficial | P3 | `motoristas_cadastros` | — |

### 2.4 Área da empresa: publicação e gestão
| Funcionalidade | Referência | FRETOGO hoje | Melhoria | Prioridade |
|---|---|---|---|---|
| Escolher o que publicar | Fretebras: só frete. PX: só profissional | "Publicar oportunidade" com as três modalidades (T9) | Manter; é vantagem do FRETOGO | — |
| Publicar vaga de ajudante | PX: atividades, segmento, esforço, EPIs, alimentação, transporte, valor base e bônus | Tudo menos segmento, esforço e bônus | Segmento e esforço (P1, junto com o feed); bônus na E5 | P1 / E5 |
| Ver candidatos | PX: perfil, nota e documentos | Resumo do candidato (T5 e T9), sem nota | Nota do profissional a partir de `reputacao` | P2 |
| Contratos | PX: em andamento, presença, conclusão, avaliação | `/empresa/:orgId/contratos` (E4-2) | — | Feito |
| Encontrar transportador perto | Fretebras: veículos disponíveis perto da coleta | Despacho automático pelo servidor (ofertas aos mais próximos) | Manter o despacho; uma lista visível de "disponíveis perto" exige decisão de privacidade (posição de terceiros) | P3 |

## 3. Arquitetura definitiva dos três feeds

| | Feed 1: ajudante | Feed 2: motorista sem veículo | Feed 3: transportador |
|---|---|---|---|
| Mercado | Serviços (por período) | Serviços (por período) | Fretes (por viagem) |
| Origem dos dados | `vagas` (`tipo 'ajudante'`) | `vagas` (`tipo 'motorista'`) | `fretes` (pago, sem motorista) |
| Quem vê | `atividadeExigida 'prestador'`, nas regras | `atividadeExigida 'motoristaSemVeiculo'`, nas regras | Motorista aprovado em `motoristas_cadastros`, mesma categoria |
| Ação | "Tenho interesse" (candidatura) | "Tenho interesse" (candidatura) | "Aceitar e viajar" (hoje); proposta no mural (Fase 2) |
| Contrato | Candidatura confirmada (E4) | Candidatura confirmada (E4) | O próprio frete (status, PIN, GPS) |
| Componentes | `Feed.tsx` compartilhado (abas, chips, cartão, detalhe) | `Feed.tsx` compartilhado | Próprios (`Motorista.tsx`); não usam `Feed.tsx` |
| Critérios | Atividade, raio, disponibilidade | CNH, EAR, experiência, toxicológico | Categoria, peso e pagamento aprovado |

Os feeds 1 e 2 compartilham a casca visual, mas cada um tem os seus critérios no servidor. O feed 3 não mistura candidatura nem contrato por período.

## 4. Plano de implementação
| Entrega | Conteúdo | Muda regra comercial? | Branch / PR |
|---|---|---|---|
| **FEED-1** | Ajudante: segmento e esforço físico na vaga (servidor, formulário, cartão, detalhe e filtros), filtros de turno e duração. Motorista sem veículo: ordenar, "só as que posso", filtro de veículo e turno, CNH no cartão | Não | `claude/feed-1-servicos` |
| FEED-2 | Nota da empresa no detalhe e do profissional na lista de candidatos (resumo pelo servidor); turno e duração preferidos no perfil; completude do perfil | Não | próprio |
| UX-4 | `/motorista` no novo padrão: detalhe antes do aceite, filtros de raio e tipo, data de coleta no cartão. Regressão completa do despacho, do PIN e do GPS | Não | próprio |
| F-Mural | Propostas e negociação dentro do app | **Sim** (cota gratuita, taxa): exige decisão CM | depois da aprovação |
| Auditoria PX na conta | Ajudante, motorista e PJ, só leitura | — | Precisa do computador conectado (Remote Control ou Claude in Chrome) |

## Fontes públicas usadas
- Site oficial: `https://www.fretebras.com.br/caminhoneiros`, `/fretes` e o detalhe de um frete (lidos em 27/12/2026).
- [App "Fretebras - Chat Empresa" (App Store)](https://apps.apple.com/app/id6738953973).
- [Fretebras investe em novas funções de segurança ao negociar frete (Mundo Logística)](https://mundologistica.com.br/noticias/fretebras-investe-em-novas-funcoes-de-seguranca-ao-negociar-frete).
- [Grátis: Fretebras libera sistema de validação de motoristas (Mundo Logística)](https://mundologistica.com.br/noticias/gratis-fretebras-libera-sistema-de-validacao-de-motoristas).
- [Fretebras oferece canal de busca e oferta de fretes (Mundo Logística)](https://mundologistica.com.br/noticias/fretebras-oferece-canal-de-busca-e-oferta-de-fretes-para-a-america-do-sul).
- [Fretebras: como funciona (blog Melhor Envio)](https://melhorenvio.com.br/blog/frete-e-logistica/fretebras/).
- [Gerenciar frota no RNTRC (gov.br)](https://www.gov.br/pt-br/servicos/modificar-frota-de-transportadores-no-rntrc).
