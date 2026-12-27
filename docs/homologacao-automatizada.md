# Homologação automatizada da FRETOGO (demo local)

O roteiro `scripts/demo-homologacao.mjs` usa o app pelas telas, como uma pessoa faria. Ele roda no ambiente de demonstração (`npm run demo`: emuladores e projeto `demo-fretogo`, só com dados fictícios).

O roteiro faz duas coisas:
- **Usa os fluxos**: publica, se candidata, seleciona, confirma, registra presença, conclui, avalia e pede e decide exclusão de conta.
- **Confere os bloqueios**: verifica o que cada perfil não pode ver e testa as rotas antigas.

Ele não substitui as suítes automáticas: unitários, regras, funções, integração e PWA cobrem os casos positivos e negativos de cada função no servidor.

## Como rodar

1. Inicie o demo em um terminal: `npm run demo` (em `fretemax-projeto-final/`).
2. Em outro terminal, rode o roteiro: `node scripts/demo-homologacao.mjs demo-telas/homologacao`.
3. Veja o resultado em `demo-telas/homologacao/relatorio.md`, com uma captura por etapa. Essa pasta fica fora do Git.

O código de saída do roteiro é 0 só quando todas as etapas passam.

O roteiro altera os dados. Para rodar de novo, ou para usar o tour (`scripts/demo-tour.mjs`) depois, reinicie o demo antes.

Para capturar no formato de computador (1366×900), defina `DEMO_COMPUTADOR=1` antes do tour ou da homologação.

## Resultado de 27/12/2026 (branch da E4-2)

18 de 18 etapas aprovadas.

| # | Perfil | Etapa | Resultado |
|---|---|---|---|
| 1 | empresa | Painel da empresa abre com as três contratações e a frota | aprovada |
| 2 | empresa | Publica serviço para ajudantes (formulário completo, cidade localizada) | aprovada |
| 3 | ajudante | Encontra o serviço novo no feed e diz "Tenho interesse" | aprovada |
| 4 | empresa | Vê o candidato e seleciona | aprovada |
| 5 | ajudante | Confirma a presença no serviço escolhido | aprovada |
| 6 | ajudante | Registra a saída no contrato de hoje (sem foto, sem local) | aprovada |
| 7 | empresa | Conclui o serviço com confirmação e avalia o ajudante | aprovada |
| 8 | ajudante | Vê o contrato concluído no histórico e avalia a empresa | aprovada |
| 9 | empresa | Seleciona a motorista na vaga de carreta | aprovada |
| 10 | motorista | Confirma a vaga e o contrato aparece no histórico | aprovada |
| 11 | torre | Recusa o pedido de exclusão com motivo | aprovada |
| 12 | transportador | Vê a recusa e o motivo em Minha conta | aprovada |
| 13 | ajudante | Pede exclusão e a tela mostra o impedimento (contrato confirmado) | aprovada |
| 14 | ajudante | Não abre a empresa de outra pessoa | aprovada |
| 15 | ajudante | Não vê vagas de motorista (feeds separados) | aprovada |
| 16 | motorista | Não vê serviços de ajudante (feeds separados) | aprovada |
| 17 | transportador | Sem permissão de Torre, /admin não mostra a fila | aprovada |
| 18 | transportador | Rotas antigas: /motoristas leva a /motorista; /cliente?order= guarda o pedido | aprovada |

**Suítes no mesmo commit:**

| Suíte | Resultado |
|---|---|
| type-check | sem erro novo |
| build | ok |
| unitários | 422 |
| regras | 82 |
| funções | 59 |
| integração | 117 |
| PWA | 11 |

**Tour visual:** 30 telas no celular e 30 no computador, sem erro de página.

## O que o roteiro ainda não cobre (e por quê)

- **Fretes do transportador (aceite, PIN, GPS, entrega)**
  - Coberto pelas suítes de funções e integração: `operacao.test.ts` e `fretes-frota.test.ts`.
  - Fica fora do navegador porque o `/motorista` depende do Google Maps e do Realtime Database, que o demo não emula.
- **Pagamento pelo Mercado Pago**
  - Coberto por `pagamentos.test.ts`, com o Mercado Pago simulado.
  - Um teste ponta a ponta exige o projeto de homologação, com credenciais de teste do Mercado Pago: veja `homologacao-firebase.md`.
- **Push, câmera, GPS real e PWA instalado**
  - Dependem de aparelho real: veja `homologacao-pwa.md`.
