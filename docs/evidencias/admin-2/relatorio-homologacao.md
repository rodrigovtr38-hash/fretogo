# Homologação automatizada (demo local)

Data: 2026-12-29T22:57:39.682Z · 40/40 etapas aprovadas

| # | Perfil | Etapa | Resultado | Captura |
|---|---|---|---|---|
| 1 | empresa | Painel da empresa abre com as três contratações e a frota | aprovada | 01-empresa.png |
| 2 | empresa | Publica serviço para ajudantes (formulário completo, cidade localizada) | aprovada | 02-empresa.png |
| 3 | ajudante | Encontra o serviço novo no feed e diz "Tenho interesse" | aprovada | 03-ajudante.png |
| 4 | empresa | Vê o candidato e seleciona | aprovada | 04-empresa.png |
| 5 | empresa | Lê e assina o contrato digital do ajudante escolhido (CONT-1) | aprovada | 05-empresa.png |
| 6 | ajudante | Abre "Meu contrato", lê o PDF e assina: a contratação fica confirmada | aprovada | 06-ajudante.png |
| 7 | ajudante | Vê os valores do contrato: só o valor dele, sem taxa e sem cobrança (E5-1) | aprovada | 07-ajudante.png |
| 8 | empresa | Vê os valores do contrato com a taxa proposta e o total (E5-1) | aprovada | 08-empresa.png |
| 9 | ajudante | Vaga que choca com o contrato assinado continua no feed com aviso, sem candidatura (CONT-3) | aprovada | 09-ajudante.png |
| 10 | ajudante | Próximos dias no histórico e preferências de aviso salvas em Minha conta (CONT-3) | aprovada | 10-ajudante.png |
| 11 | empresa | Gera o PIN de entrada de hoje do ajudante (ponto já marcado pelo endereço) | aprovada | 11-empresa.png |
| 12 | ajudante | Sem foto não confirma; entrada com foto, GPS e PIN; saída com a localização (CONT-2) | aprovada | 12-ajudante.png |
| 13 | empresa | Conclui o serviço com confirmação e avalia o ajudante | aprovada | 13-empresa.png |
| 14 | ajudante | Vê o contrato concluído no histórico e avalia a empresa | aprovada | 14-ajudante.png |
| 15 | ajudante | Vê a pendência fiscal; arquivo que não é PDF é recusado; envia o PDF (CONT-4) | aprovada | 15-ajudante.png |
| 16 | empresa | Abre o PDF enviado e recusa com motivo | aprovada | 16-empresa.png |
| 17 | ajudante | Vê o motivo da recusa e envia o documento corrigido | aprovada | 17-ajudante.png |
| 18 | empresa | Confere a versão 2; a tela avisa que isso não libera pagamento | aprovada | 18-empresa.png |
| 19 | empresa | Assina o contrato da motorista escolhida na vaga de carreta | aprovada | 19-empresa.png |
| 20 | motorista | Assina o contrato e ele aparece no histórico | aprovada | 20-motorista.png |
| 21 | motorista | "Estou a caminho": compartilha o trajeto a 2 km do pátio | aprovada | 21-motorista.png |
| 22 | empresa | Vê a motorista a caminho, marca o ponto de chegada no local e gera o PIN do dia | aprovada | 22-empresa.png |
| 23 | motorista | Entrada recusada: longe do pátio (fora do raio de 300 m) | aprovada | 23-motorista.png |
| 24 | motorista | Entrada recusada: localização bloqueada no navegador | aprovada | 24-motorista.png |
| 25 | motorista | Entrada recusada: GPS sem precisão (sinal fraco) | aprovada | 25-motorista.png |
| 26 | motorista | Entrada recusada: PIN incorreto (conta tentativa) | aprovada | 26-motorista.png |
| 27 | motorista | Entrada registrada no pátio com foto, GPS e o PIN certo | aprovada | 27-motorista.png |
| 28 | motorista | PIN reutilizado e entrada duplicada não passam; saída registrada | aprovada | 28-motorista.png |
| 29 | empresa | Vê o dia comprovado (PIN, foto, distância) e conclui sem exceção | aprovada | 29-empresa.png |
| 30 | empresa | Abre o Financeiro: Serviços e Fretes separados, valores registrados e nada cobrado (E5-2) | aprovada | 30-empresa.png |
| 31 | torre | Recusa o pedido de exclusão com motivo | aprovada | 31-torre.png |
| 32 | torre | Limpa os fretes de teste: simula, confirma com ZERAR e os fretes reais ficam (ADMIN-1) | aprovada | 32-torre.png |
| 33 | torre | Painel calculado pelo servidor: Serviços e Fretes separados, fretes de teste fora das contas (ADMIN-2) | aprovada | 33-torre.png |
| 34 | transportador | Vê a recusa e o motivo em Minha conta | aprovada | 34-transportador.png |
| 35 | ajudante | Pede exclusão e a tela mostra o impedimento (contrato confirmado) | aprovada | 35-ajudante.png |
| 36 | ajudante | Não abre a empresa de outra pessoa | aprovada | 36-ajudante.png |
| 37 | ajudante | Não vê vagas de motorista (feeds separados) | aprovada | 37-ajudante.png |
| 38 | motorista | Não vê serviços de ajudante (feeds separados) | aprovada | 38-motorista.png |
| 39 | transportador | Sem permissão de Torre, /admin não mostra a fila | aprovada | 39-transportador.png |
| 40 | transportador | Rotas antigas: /motoristas leva a /motorista; /cliente?order= guarda o pedido | aprovada | 40-transportador.png |
