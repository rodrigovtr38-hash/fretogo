# FRETOGO: mapa de telas

Rotas confirmadas em `fretemax-projeto-final/src/routes/AppRoutes.tsx` (PR #26). Protótipo visual das telas novas (privado do responsável): https://claude.ai/artifact/W1cFPXeCE6v6ZVeoFfXFPM

## 1. Telas que existem

| Rota | Arquivo | Para quem | Situação |
|---|---|---|---|
| `/` | `src/pages/Home.tsx` | Público | Nova Home (COM-2/COM-6), ainda não publicada |
| `/fretes`, `/fretes/motoristas` | `src/publico/paginas/Fretes*.tsx` | Público | Prontas (COM-3) |
| `/servicos`, `/servicos/prestadores` | `src/publico/paginas/Servicos*.tsx` | Público | Prontas (COM-4) |
| `/empresas`, `/ajuda`, `/cookies` | `src/publico/paginas/` | Público | Prontas (COM-1, COM-5) |
| `/entrar` | `src/pages/Entrar.tsx` | Todos | Login Google; depende dos domínios autorizados no Firebase |
| `/inicio` | `src/pages/Inicio.tsx` | Logado | Escolha da área conforme as atividades |
| `/empresa`, `/empresa/nova`, `/empresa/:orgId` (+ `equipe`, `dados`, `configuracoes`, `fretes`) | `src/pages/empresa/` | Membro | Prontas (1.3, 1.5); tema escuro antigo |
| `/perfil/prestador` | `src/pages/perfil/PerfilPrestador.tsx` | Prestador | Formulário único (1.4) |
| `/cliente` | `src/pages/Cliente.tsx` | Quem publica frete | Fluxo de frete em produção: publicar, pagar, acompanhar |
| `/motorista` | `src/pages/Motorista.tsx`, `DriverActiveTrip.tsx` | Motorista aprovado | Feed de fretes, aceite, viagem com PIN e GPS, em produção |
| `/admin` | `src/pages/Admin.tsx`, `src/pages/torre/` | Torre | Painel em produção + fila de cadastros (1.4) |
| 7 redirecionamentos antigos | `REDIRECIONAMENTOS_LEGADOS` | — | Não podem mudar |

Rotas que **não podem mudar**: `/cliente` (retorno do Mercado Pago), `/motorista` (endereço dos PWAs instalados), `/admin`.

## 2. Telas novas

Nomes de rota propostos; cada uma entra na etapa indicada.

### Ambiente Empresa (`/empresa/:orgId/...`)
| Tela | Rota | Etapa |
|---|---|---|
| Início da empresa (cartões por capacidade) | `/empresa/:orgId` (evolui) | T2 |
| Capacidades (o que a empresa usa) | `/empresa/:orgId/configuracoes` (evolui) | T2 |
| Contratar motorista (publicar vaga) | `/empresa/:orgId/vagas/nova?tipo=motorista` | T5 |
| Solicitar ajudantes (publicar vaga) | `/empresa/:orgId/vagas/nova?tipo=servico` | T9 |
| Vagas e candidatos | `/empresa/:orgId/vagas`, `/empresa/:orgId/vagas/:id` | T5 |
| Minha frota (veículos) | `/empresa/:orgId/frota` | T4 |
| Motoristas vinculados | `/empresa/:orgId/motoristas` | T4 |
| Fretes para minha frota | `/empresa/:orgId/fretes-disponiveis` | T6 |
| Contratos e operações | `/empresa/:orgId/contratos` | T5 |
| Financeiro (Fretes e Contratações separados) | `/empresa/:orgId/financeiro` | T8 |
| Documentos da empresa | `/empresa/:orgId/dados` (já tem envio) | — |
| Publicar frete | `/cliente?org=<id>` (EXISTE, não duplicar) | — |

### Ambiente Profissional (`/profissional/...`, novo, convive com `/motorista`)
| Tela | Rota | Etapa |
|---|---|---|
| Início (resumo, próximos contratos, perfil completo) | `/profissional` | T4 |
| Oportunidades com abas Fretes / Motorista / Serviços | `/profissional/oportunidades` | T5 |
| Detalhe da vaga | `/profissional/vagas/:id` | T5 |
| Minhas candidaturas | `/profissional/candidaturas` | T5 |
| Meus contratos e execução (check-in, check-out) | `/profissional/contratos`, `/profissional/contratos/:id` | T5 |
| Perfil (menu) | `/profissional/perfil` | T4 |
| Atividades (ativar transportador, motorista, ajudante) | `/profissional/atividades` | T4 |
| Preferências em passos (funções, distância, dias e turnos, duração, locomoção, refeição) | `/perfil/prestador` (evolui em passos) | CAD-3 |
| CNH e certificados | `/profissional/habilitacao` | T4 |
| Meus veículos | `/profissional/veiculos` | T4 |
| Avaliações | `/profissional/avaliacoes` | T5 |
| Notificações | `/notificacoes` (compartilhada) | T5 |

O feed de fretes do motorista **continua em `/motorista`** (viagem, PIN e GPS já funcionam lá). A aba Fretes do `/profissional/oportunidades` leva para ele até a fase de mural.

### Compartilhadas
| Tela | Rota | Etapa |
|---|---|---|
| Minha conta (telefone, contato de emergência, endereço, excluir conta) | `/conta` | T4 |
| Suporte (assunto → resposta automática → humano) | `/suporte` | T6 |

### Torre (`/admin`)
| Aba | Etapa |
|---|---|
| Cadastros (EXISTE), veículos e CNH | T4 |
| Vagas, contratos e ocorrências | T5 |
| Financeiro (liquidação EXISTE; contratações) | T8 |

## 3. Menus

**Empresa** (lateral no computador, inferior no celular com "Mais"):
Início · Publicar · Oportunidades e candidatos · Contratos · Frota* · Motoristas* · Fretes para minha frota* · Financeiro · Equipe · Documentos · Configurações · Suporte
(* só com a capacidade ativa)

**Profissional** (inferior, 4 itens, como na PX):
Início · Oportunidades · Meus contratos · Perfil

## 4. Estados de toda tela
Carregando (esqueleto), vazio (frase + uma ação), erro (mensagem clara + tentar de novo), sem internet (aviso do PWA, EXISTE), sem permissão (explica e leva ao `/inicio`). Nenhum botão sem destino: o que não existe aparece "Em breve", sem link.
