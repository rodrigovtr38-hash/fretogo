# Homologação automatizada (demo local)

Data: 2026-12-30T00:15:21.641Z · 41/41 etapas aprovadas

| # | Perfil | Etapa | Resultado | Captura |
|---|---|---|---|---|
| 1 | empresa | Painel da empresa abre com as três contratações e a frota | aprovada | 01-empresa.png |
| 2 | empresa | Entrada automática: cada perfil cai no próprio ambiente logo depois do login (UX-4b) | aprovada | 02-empresa.png |
| 3 | empresa | Publica serviço para ajudantes (formulário completo, cidade localizada) | aprovada | 03-empresa.png |
| 4 | ajudante | Encontra o serviço novo no feed e diz "Tenho interesse" | aprovada | 04-ajudante.png |
| 5 | empresa | Vê o candidato e seleciona | aprovada | 05-empresa.png |
| 6 | empresa | Lê e assina o contrato digital do ajudante escolhido (CONT-1) | aprovada | 06-empresa.png |
| 7 | ajudante | Abre "Meu contrato", lê o PDF e assina: a contratação fica confirmada | aprovada | 07-ajudante.png |
| 8 | ajudante | Vê os valores do contrato: só o valor dele, sem taxa e sem cobrança (E5-1) | aprovada | 08-ajudante.png |
| 9 | empresa | Vê os valores do contrato com a taxa proposta e o total (E5-1) | aprovada | 09-empresa.png |
| 10 | ajudante | Vaga que choca com o contrato assinado continua no feed com aviso, sem candidatura (CONT-3) | aprovada | 10-ajudante.png |
| 11 | ajudante | Próximos dias no histórico e preferências de aviso salvas em Minha conta (CONT-3) | aprovada | 11-ajudante.png |
| 12 | empresa | Gera o PIN de entrada de hoje do ajudante (ponto já marcado pelo endereço) | aprovada | 12-empresa.png |
| 13 | ajudante | Sem foto não confirma; entrada com foto, GPS e PIN; saída com a localização (CONT-2) | aprovada | 13-ajudante.png |
| 14 | empresa | Conclui o serviço com confirmação e avalia o ajudante | aprovada | 14-empresa.png |
| 15 | ajudante | Vê o contrato concluído no histórico e avalia a empresa | aprovada | 15-ajudante.png |
| 16 | ajudante | Vê a pendência fiscal; arquivo que não é PDF é recusado; envia o PDF (CONT-4) | aprovada | 16-ajudante.png |
| 17 | empresa | Abre o PDF enviado e recusa com motivo | aprovada | 17-empresa.png |
| 18 | ajudante | Vê o motivo da recusa e envia o documento corrigido | aprovada | 18-ajudante.png |
| 19 | empresa | Confere a versão 2; a tela avisa que isso não libera pagamento | aprovada | 19-empresa.png |
| 20 | empresa | Assina o contrato da motorista escolhida na vaga de carreta | aprovada | 20-empresa.png |
| 21 | motorista | Assina o contrato e ele aparece no histórico | aprovada | 21-motorista.png |
| 22 | motorista | "Estou a caminho": compartilha o trajeto a 2 km do pátio | aprovada | 22-motorista.png |
| 23 | empresa | Vê a motorista a caminho, marca o ponto de chegada no local e gera o PIN do dia | aprovada | 23-empresa.png |
| 24 | motorista | Entrada recusada: longe do pátio (fora do raio de 300 m) | aprovada | 24-motorista.png |
| 25 | motorista | Entrada recusada: localização bloqueada no navegador | aprovada | 25-motorista.png |
| 26 | motorista | Entrada recusada: GPS sem precisão (sinal fraco) | aprovada | 26-motorista.png |
| 27 | motorista | Entrada recusada: PIN incorreto (conta tentativa) | aprovada | 27-motorista.png |
| 28 | motorista | Entrada registrada no pátio com foto, GPS e o PIN certo | aprovada | 28-motorista.png |
| 29 | motorista | PIN reutilizado e entrada duplicada não passam; saída registrada | aprovada | 29-motorista.png |
| 30 | empresa | Vê o dia comprovado (PIN, foto, distância) e conclui sem exceção | aprovada | 30-empresa.png |
| 31 | empresa | Abre o Financeiro: Serviços e Fretes separados, valores registrados e nada cobrado (E5-2) | aprovada | 31-empresa.png |
| 32 | torre | Recusa o pedido de exclusão com motivo | aprovada | 32-torre.png |
| 33 | torre | Limpa os fretes de teste: simula, confirma com ZERAR e os fretes reais ficam (ADMIN-1) | aprovada | 33-torre.png |
| 34 | torre | Painel calculado pelo servidor: Serviços e Fretes separados, fretes de teste fora das contas (ADMIN-2) | aprovada | 34-torre.png |
| 35 | transportador | Vê a recusa e o motivo em Minha conta | aprovada | 35-transportador.png |
| 36 | ajudante | Pede exclusão e a tela mostra o impedimento (contrato confirmado) | aprovada | 36-ajudante.png |
| 37 | ajudante | Não abre a empresa de outra pessoa | aprovada | 37-ajudante.png |
| 38 | ajudante | Não vê vagas de motorista (feeds separados) | aprovada | 38-ajudante.png |
| 39 | motorista | Não vê serviços de ajudante (feeds separados) | aprovada | 39-motorista.png |
| 40 | transportador | Sem permissão de Torre, /admin não mostra a fila | aprovada | 40-transportador.png |
| 41 | transportador | Rotas antigas: /motoristas leva a /motorista; /cliente?order= guarda o pedido | aprovada | 41-transportador.png |
