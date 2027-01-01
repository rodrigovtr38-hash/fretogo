# Homologação automatizada (demo local)

Data: 2026-12-30T01:14:16.719Z · 43/43 etapas aprovadas

| # | Perfil | Etapa | Resultado | Captura |
|---|---|---|---|---|
| 1 | empresa | Painel da empresa abre com as três contratações e a frota | aprovada | 01-empresa.png |
| 2 | empresa | Entrada automática: cada perfil cai no próprio ambiente logo depois do login (UX-4b) | aprovada | 02-empresa.png |
| 3 | empresa | Publica serviço para ajudantes (formulário completo, cidade localizada) | aprovada | 03-empresa.png |
| 4 | ajudante | Encontra o serviço novo no feed e diz "Tenho interesse" | aprovada | 04-ajudante.png |
| 5 | ajudante | Põe foto de perfil e contato de emergência com consentimento em Minha conta (UX-4c) | aprovada | 05-ajudante.png |
| 6 | empresa | Vê o candidato e seleciona | aprovada | 06-empresa.png |
| 7 | empresa | Lê e assina o contrato digital do ajudante escolhido (CONT-1) | aprovada | 07-empresa.png |
| 8 | ajudante | Abre "Meu contrato", lê o PDF e assina: a contratação fica confirmada | aprovada | 08-ajudante.png |
| 9 | ajudante | Vê os valores do contrato: só o valor dele, sem taxa e sem cobrança (E5-1) | aprovada | 09-ajudante.png |
| 10 | empresa | Vê os valores do contrato com a taxa proposta e o total (E5-1) | aprovada | 10-empresa.png |
| 11 | ajudante | Vaga que choca com o contrato assinado continua no feed com aviso, sem candidatura (CONT-3) | aprovada | 11-ajudante.png |
| 12 | ajudante | Próximos dias no histórico e preferências de aviso salvas em Minha conta (CONT-3) | aprovada | 12-ajudante.png |
| 13 | empresa | Gera o PIN de entrada de hoje do ajudante (ponto já marcado pelo endereço) | aprovada | 13-empresa.png |
| 14 | ajudante | Sem foto não confirma; entrada com foto, GPS e PIN; saída com a localização (CONT-2) | aprovada | 14-ajudante.png |
| 15 | empresa | Conclui o serviço com confirmação e avalia o ajudante | aprovada | 15-empresa.png |
| 16 | ajudante | Vê o contrato concluído no histórico e avalia a empresa | aprovada | 16-ajudante.png |
| 17 | ajudante | Vê a pendência fiscal; arquivo que não é PDF é recusado; envia o PDF (CONT-4) | aprovada | 17-ajudante.png |
| 18 | empresa | Abre o PDF enviado e recusa com motivo | aprovada | 18-empresa.png |
| 19 | ajudante | Vê o motivo da recusa e envia o documento corrigido | aprovada | 19-ajudante.png |
| 20 | empresa | Confere a versão 2; a tela avisa que isso não libera pagamento | aprovada | 20-empresa.png |
| 21 | empresa | Assina o contrato da motorista escolhida na vaga de carreta | aprovada | 21-empresa.png |
| 22 | motorista | Assina o contrato e ele aparece no histórico | aprovada | 22-motorista.png |
| 23 | motorista | "Estou a caminho": compartilha o trajeto a 2 km do pátio | aprovada | 23-motorista.png |
| 24 | empresa | Vê a motorista a caminho, marca o ponto de chegada no local e gera o PIN do dia | aprovada | 24-empresa.png |
| 25 | motorista | Entrada recusada: longe do pátio (fora do raio de 300 m) | aprovada | 25-motorista.png |
| 26 | motorista | Entrada recusada: localização bloqueada no navegador | aprovada | 26-motorista.png |
| 27 | motorista | Entrada recusada: GPS sem precisão (sinal fraco) | aprovada | 27-motorista.png |
| 28 | motorista | Entrada recusada: PIN incorreto (conta tentativa) | aprovada | 28-motorista.png |
| 29 | motorista | Entrada registrada no pátio com foto, GPS e o PIN certo | aprovada | 29-motorista.png |
| 30 | motorista | PIN reutilizado e entrada duplicada não passam; saída registrada | aprovada | 30-motorista.png |
| 31 | empresa | Vê o dia comprovado (PIN, foto, distância) e conclui sem exceção | aprovada | 31-empresa.png |
| 32 | empresa | Abre o Financeiro: Serviços e Fretes separados, valores registrados e nada cobrado (E5-2) | aprovada | 32-empresa.png |
| 33 | torre | Recusa o pedido de exclusão com motivo | aprovada | 33-torre.png |
| 34 | torre | Limpa os fretes de teste: simula, confirma com ZERAR e os fretes reais ficam (ADMIN-1) | aprovada | 34-torre.png |
| 35 | torre | Painel calculado pelo servidor: Serviços e Fretes separados, fretes de teste fora das contas (ADMIN-2) | aprovada | 35-torre.png |
| 36 | torre | "Desde o início" diz de onde vêm os números (ADMIN-2b: sem resumos no demo, tudo ao vivo) | aprovada | 36-torre.png |
| 37 | transportador | Vê a recusa e o motivo em Minha conta | aprovada | 37-transportador.png |
| 38 | ajudante | Pede exclusão e a tela mostra o impedimento (contrato confirmado) | aprovada | 38-ajudante.png |
| 39 | ajudante | Não abre a empresa de outra pessoa | aprovada | 39-ajudante.png |
| 40 | ajudante | Não vê vagas de motorista (feeds separados) | aprovada | 40-ajudante.png |
| 41 | motorista | Não vê serviços de ajudante (feeds separados) | aprovada | 41-motorista.png |
| 42 | transportador | Sem permissão de Torre, /admin não mostra a fila | aprovada | 42-transportador.png |
| 43 | transportador | Rotas antigas: /motoristas leva a /motorista; /cliente?order= guarda o pedido | aprovada | 43-transportador.png |
