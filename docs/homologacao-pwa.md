# Homologação do PWA em aparelhos reais (PWA-1)

Os testes automáticos (`npm run test:unit` e `npm run test:pwa`) cobrem o que um navegador sem tela consegue provar:
- manifesto único;
- registro do service worker;
- cache;
- funcionamento sem internet;
- atualização controlada;
- rotas antigas;
- permissão de notificação;
- telas de 320 e 360 px.

**Nada abaixo foi testado em aparelho.** Cada item só vale como aprovado depois de feito num aparelho físico, com o resultado anotado.

Use o Preview da Vercel do PR, ou um ambiente de testes. Nunca faça pagamentos reais: use o sandbox do Mercado Pago ou uma conta de QA.

## Antes de começar
- Instale a partir do Preview, não da produção. Num aparelho que já tem o FRETOGO de produção instalado, o Preview vira um segundo app (outro domínio).
- Para testar a atualização das instalações antigas, é preciso que o PR esteja em produção. Esse teste fica para depois do merge, com a sua autorização.

## Android (Chrome)
| # | Passo | Esperado | Resultado |
|---|---|---|---|
| A1 | Abrir o site e usar "Instalar app" no menu | Ícone FRETOGO sem bordas brancas (ícone adaptável) | não testado |
| A2 | Abrir pelo ícone | Abre em `/inicio` (sem login, vai para `/entrar`) | não testado |
| A3 | Tocar e segurar o ícone | Atalhos "Encontrar fretes", "Publicar frete" e "Início" | não testado |
| A4 | Entrar com Google | Volta ao app logado | não testado |
| A5 | Motorista: permitir notificações | O aviso do sistema aparece; o token é salvo | não testado |
| A6 | Push com o app fechado | Notificação aparece; tocar abre o app | não testado |
| A7 | GPS na viagem ativa | Posição atualiza no mapa do cliente | não testado |
| A8 | Câmera (foto de comprovante) | Abre a câmera e envia a foto | não testado |
| A9 | Modo avião | Aviso "Sem internet..."; o app abre | não testado |
| A10 | Zoom com dois dedos | A página amplia | não testado |

## iPhone (Safari e app instalado)
| # | Passo | Esperado | Resultado |
|---|---|---|---|
| I1 | Safari → Compartilhar → "Adicionar à Tela de Início" | Ícone FRETOGO de 180 px | não testado |
| I2 | Abrir pelo ícone | Tela cheia, barra de status preta, abre em `/inicio` | não testado |
| I3 | Entrar com Google dentro do app instalado | A janela do Google abre e volta logado (ponto de risco conhecido) | não testado |
| I4 | Notificações (iOS 16.4 ou superior, só com o app instalado) | O pedido de permissão aparece | não testado (ver limitação L1) |
| I5 | Push com o app fechado | Notificação aparece | não testado |
| I6 | GPS e câmera | Pedem permissão e funcionam | não testado |
| I7 | Parte de baixo da tela (indicador de início) | Botões fixos no rodapé não ficam cobertos | não testado (ver limitação L3) |
| I8 | Zoom com dois dedos | A página amplia | não testado |

## Atualização durante a viagem (Android e iPhone)
| # | Passo | Esperado | Resultado |
|---|---|---|---|
| U1 | Motorista com viagem ativa em `/motorista`; publicar versão nova | Nada recarrega, nenhum aviso aparece | não testado |
| U2 | Fechar e reabrir o app | Já abre na versão nova, a viagem continua | não testado |
| U3 | Em `/inicio`, com versão nova publicada | Aviso "Nova versão disponível"; "Depois" esconde; "Atualizar agora" recarrega | não testado |
| U4 | Cliente voltando do Mercado Pago (`/cliente?order=...`) | Nenhum aviso de atualização interrompe | não testado |

## Telas pequenas
| # | Aparelho | Esperado | Resultado |
|---|---|---|---|
| T1 | iPhone SE ou Android de 360 px | `/`, `/entrar`, `/inicio`, `/motorista` e `/cliente` sem rolagem lateral | não testado (o teste automático cobre só `/` e `/entrar`) |
| T2 | Fonte do sistema ampliada | Textos legíveis, botões tocáveis | não testado |

## Limitações conhecidas
- **L1:** o pedido de notificação acontece ao abrir `/motorista` e `/cliente`, sem toque da pessoa. O iOS exige um toque, então no iPhone o pedido pode não aparecer. A correção (um botão "Ativar notificações") muda a tela e fica para uma etapa de telas.
- **L2:** o token de push do cliente é gravado em `clientes/{uid}`, que não tem regra no Firestore e por isso falha. O do motorista é gravado em `motoristas_cadastros`, e isso funciona. A mudança está prevista na etapa 1.5.
- **L3:** o app não usa `viewport-fit=cover`. No iPhone, a página fica dentro da área segura, e a barra de status é preta e opaca. Botões fixos no rodapé precisam ser conferidos no I7.
- **L4:** a mensagem push depende da chave VAPID (`VITE_FIREBASE_VAPID_KEY`) e das variáveis `VITE_FB_*` no momento do build na Vercel. Sem elas, o app funciona, mas não recebe push.
