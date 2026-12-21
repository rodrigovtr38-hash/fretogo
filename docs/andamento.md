# FRETOGO: andamento geral

Registro único do estado do projeto. Atualizado a cada etapa. Última atualização: COM-4 (21/12/2026).

O objetivo final são **os dois marketplaces funcionando** (Fretes e Serviços). Páginas públicas são a entrada, não o produto pronto.

## 1. Situação da produção

- O site www.fretogo.com.br mostra a `main`, ainda sem nenhuma das etapas abaixo.
- Nenhum PR foi mesclado. Tudo está em PRs empilhados, cada um com base no anterior.
- Merge e deploy só com autorização do responsável pelo produto.

## 2. PRs, na ordem de merge

| # | Etapa | Conteúdo | Situação |
|---|---|---|---|
| 1 | 0.1 | Lockfiles, testes, CI | Pronto para revisão |
| 2 | 0.2 | Regras do Firestore (F1, F4, F5) | Pronto para revisão |
| 3 | 0.3 | Correções nas Cloud Functions | Pronto para revisão |
| 4 | 0.4 | Torre por custom claim, auditoria financeira | Pronto para revisão |
| 5 | 1.1 | Cadastro único (dados e regras) | Pronto para revisão |
| 6 | 1.2 | `/entrar`, `/inicio`, rotas protegidas | Pronto para revisão |
| 7 | PWA-1 | Manifesto, service worker, push | Pronto para revisão |
| 8 | 1.3 | Área da empresa | Pronto para revisão |
| 9 | 1.4 | Perfil do prestador, documentos, Torre | Pronto para revisão |
| 10 | 1.5 | Frete ligado à empresa, aparelhos de push | Pronto para revisão |
| 11 | 0.5 | Correções de pagamento A1 a A5 | Pronto para revisão |
| 12 | UX-1 | Arquitetura de experiência (docs) | Pronto para revisão |
| 13 | UX-1B | Descoberta comercial (docs) | Pronto para revisão |
| 14 | UX-1C | Fretebras × PX (docs) | Pronto para revisão |
| 15 | UX-2 | Design system | Pronto para revisão |
| 16 | COM-1 | Aviso de cookies | Pronto para revisão |
| 17 | COM-2 | Home nova | Pronto para revisão |
| 18 | — | Mensagens de erro do login, robots, sitemap | Pronto para revisão |
| 19 | COM-3 | `/fretes` e `/fretes/motoristas` | Pronto para revisão |
| 21 | COM-4 | `/servicos` e `/servicos/prestadores` | Pronto para revisão |
| 20 | — | Pasta `fretemax-projeto-final` → `fretogo-app` (rascunho) | **Por último**, junto com a troca do Root Directory na Vercel |

Regras de merge: "Create a merge commit"; antes de cada merge, trocar a base do PR seguinte para `main`. Cada merge na `main` publica as Cloud Functions (`deploy.yml`, com `--force`; nenhuma função é removida, passam de 32 para 46).

## 3. O que depende de ação nos painéis

| Painel | Ação | Quando |
|---|---|---|
| Firebase Authentication | Domínios autorizados: `www.fretogo.com.br`, `fretogo.com.br` e, para testar, o endereço do Preview | Agora (o login no Preview depende disso) |
| Firebase | Confirmar que a conta da Torre tem a permissão `admin` (script `scripts/permissoes-admin.mjs`) | Antes do PR #3 |
| Firebase Firestore | Publicar `firestore.rules` | Depois dos merges |
| Vercel | `VITE_FIREBASE_VAPID_KEY` (push); `MERCADO_PAGO_WEBHOOK_SECRET` (opcional) | Antes de publicar |
| Vercel | Root Directory: `fretogo-app` | No mesmo momento do merge do #20 |
| Google Cloud | Chave do Maps aceitando os dois domínios | Antes de publicar |
| Search Console | Enviar `sitemap.xml` | Depois de publicar |

## 4. Roteiro

| Ordem | Etapa | Situação |
|---|---|---|
| 1 | COM-4: Serviços e Prestadores | **Entregue (PR #21)** |
| 2 | COM-5: `/empresas` e `/ajuda` | Próxima |
| 3 | CAD-1 a CAD-3: cadastros em passos | Pendente |
| 4 | Marketplace de Fretes (feed sem dados pessoais, filtros, interesse, propostas) | Pendente |
| 5 | Marketplace de Serviços (vagas, candidaturas, seleção, contrato, presença, nota, pagamento) | Pendente; depende de decisões financeiras e jurídicas |
| 6 | Validação ponta a ponta, aparelhos reais e publicação | Pendente |

## 5. Decisões em aberto

- Comerciais: cobrança do mural (D-M1), feed público de fretes (D-M2), garantia de pagamento em Serviços (D-M4), valores de Serviços.
- Jurídicas e contábeis: documentos por perfil, termos e privacidade, contrato de Serviços, notas fiscais.
- Conteúdo: razão social, CNPJ e endereço no rodapé; fotos com autorização de imagem.
