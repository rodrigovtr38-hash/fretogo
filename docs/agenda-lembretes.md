# Agenda e lembretes (CONT-3)

Só a contratação por período (ajudante e motorista sem veículo). Fretes não usam nada disto.

## 1. O que já existia (auditoria antes de implementar)

| Ponto | Estado antes da CONT-3 | Onde |
|---|---|---|
| Candidatura recusada quando choca com contrato confirmado | já existia no servidor (CONT-1) | `functions/modulos/contrato-digital.js` (`conflitoNaAgenda`), chamada em `vagas.js` e `vagas-ajudante.js` |
| Limite de 10 contratos ativos e conflito conferidos na assinatura | já existia (CONT-1) | `motivoAgendaRecusada`, na transação de `assinarContratoDigital` |
| Seleção não reserva agenda | já era assim: só `status == 'confirmada'` conta, e só a assinatura do profissional confirma | `contratosAtivos` |
| Aditivo | o servidor confere a agenda ao aceitar a versão nova; até lá vale a anterior | `assinarContratoDigital` (ramo do aditivo) |
| Aviso no feed | **não existia**: a pessoa descobria o conflito só ao tocar em "Tenho interesse" | — |
| Lembretes antes do serviço, pendências, prazo de assinatura | **não existiam** (só avisos imediatos: seleção, contrato para assinar, cancelamento) | — |
| Preferências de aviso e silêncio | **não existiam** | — |

A frase de conflito do servidor dizia só "choca com outro contrato". Agora diz a data e os dois horários (`textoDoConflito`), igual no app e no servidor.

## 2. Agenda no feed

- Os dois feeds (`/vagas/ajudante` e `/vagas/motorista`) leem os contratos confirmados da pessoa nas **duas modalidades** (`listarMeusContratos`): a agenda é da pessoa, não da modalidade.
- Vaga que choca **continua no feed**. O cartão mostra "Choca com um contrato seu". O detalhe explica: "Você já tem um contrato confirmado em DD/MM/AAAA nesse horário ("Título", HH:MM às HH:MM). Este serviço é das HH:MM às HH:MM." O botão "Tenho interesse" não aparece.
- Vagas de outras datas e horários seguem normais. O filtro "Só as que posso me candidatar" esconde as que chocam (quem escolheu o filtro pediu isso).
- Com 10 contratos em andamento, aviso no topo: pode se candidatar, mas só assina outro depois de concluir um (a regra do servidor já era essa).
- Falha ao ler a agenda nunca quebra o feed: sem agenda não há aviso, e o servidor recusa de novo na candidatura.
- A regra do app é cópia da do servidor (`src/lib/agenda.ts`, comparada em `tests/unit/agenda.test.ts`). Aceita o turno que vira a noite (22:00 às 06:00 choca com 05:00 do dia seguinte; 06:00 não).
- "Próximos dias de trabalho" no histórico do profissional: os próximos 7 dias, das duas modalidades.

## 3. Lembretes

Função agendada `lembretesContratos` (a cada 15 min, `functions/modulos/lembretes.js`). Regras puras em `functions/lib/lembretes.js`. Hora sempre de São Paulo, pelo servidor.

| Tipo | Para quem | Quando | Categoria | Só se |
|---|---|---|---|---|
| `inicio_amanha` | profissional | véspera do 1º dia, a partir das 18:00 | lembretes | contrato confirmado |
| `turno_em_breve` | profissional | até 2 h antes do turno, em cada dia de trabalho | lembretes | ainda sem entrada no dia |
| `pin_pendente` | empresa (quem publicou) | de 1 h antes a 1 h depois do início | pendências | PIN do dia ainda não gerado |
| `ponto_pendente` | empresa | até 24 h antes do 1º dia (um por vaga) | pendências | ponto de chegada sem marcar |
| `saida_pendente` | profissional | de 1 h a 12 h depois do fim do turno | pendências | entrada feita e saída não |
| `assinatura_empresa` | empresa | 12 h depois de o contrato ser gerado | assinaturas | contrato aguardando a empresa |
| `assinatura_profissional` | profissional | nas 12 h finais do prazo de assinatura | assinaturas | contrato aguardando o profissional |

- Considera ontem, hoje e amanhã, então funciona com turno que vira a noite.
- Os termos do contrato assinado mandam (como na presença). Contrato antigo sem termos: os da vaga gravada na candidatura.
- **Sem repetição**: antes de enviar, o servidor cria `lembretes_enviados/{id}` com `create()` (falha se já existe). O id junta destinatário, tipo, contrato e dia, então duas rodadas sobrepostas não enviam duas vezes. Registros com mais de 30 dias são apagados pela própria rotina.
- `lembretes_enviados` guarda só uid, tipo, vaga, chave e horário (nenhuma localização nem conteúdo do contrato). É fechado ao app nas regras (nenhuma regra = negado) e apagado na exclusão de conta.
- Conta excluída não recebe lembrete.
- O envio usa o mesmo caminho de push das outras notificações (`sendPushInternal`: aparelhos registrados e token antigo).

### Janelas provisórias

18:00, 2 h, 1 h, 12 h, 24 h e 30 dias são escolhas iniciais, como os parâmetros da presença. Ajustar depois de uso real (taxa de entrada atrasada, saída esquecida).

## 4. Preferências e silêncio

- Em `/conta`, seção "Avisos": liga ou desliga **lembretes**, **contratos para assinar** e **pendências do dia**; horário de silêncio (de/até, aceita virar a noite).
- Gravadas por `salvarPreferenciasNotificacao` em `usuarios/{uid}.preferenciasNotificacao` (validação estrita: campos desconhecidos, horário inválido ou início igual ao fim são recusados). A pessoa lê pelas regras de `usuarios`; só o servidor grava.
- Sem preferências gravadas, tudo ligado e sem silêncio.
- **Silêncio adia, não descarta**: o lembrete não é registrado como enviado e sai na primeira rodada depois do silêncio, se ainda estiver na janela. Um lembrete de turno pode se perder se o turno começar antes de o silêncio acabar (avisado na tela).
- Valem só para os lembretes da CONT-3. Avisos imediatos (foi escolhido, contrato para assinar logo após a empresa assinar, serviço cancelado) e os de Fretes continuam iguais.
- Na exclusão de conta, `preferenciasNotificacao` vira `null` junto com o resto da anonimização.

## 5. Funções e dados

| Item | Mudança |
|---|---|
| `salvarPreferenciasNotificacao` | callable nova |
| `lembretesContratos` | agendada nova (a cada 15 min, mesmo Cloud Scheduler dos watchdogs) |
| Exports | 83 (eram 81). O deploy cria as duas; nenhuma é apagada |
| `lembretes_enviados` | coleção nova, só servidor |
| `usuarios/{uid}.preferenciasNotificacao` | campo novo, só servidor grava |
| `firestore.rules` | sem mudança (coleção sem regra = fechada) |

## 6. Testes

- `tests/unit/lembretes.test.ts`: regras puras (janelas, noite, silêncio, validação).
- `tests/unit/agenda.test.ts`: cópia app × servidor (datas, conflito, frase, limite, preferências), termos do histórico, próximos dias.
- `tests/unit/vagas-ajudante.test.tsx` e `vagas-motorista.test.tsx`: aviso no cartão e no detalhe, sem "Tenho interesse", outras datas livres, limite de 10, falha da agenda não quebra o feed.
- `tests/unit/e4-2.test.tsx`: preferências em `/conta` (recusa silêncio igual, salva) e próximos dias no histórico.
- `tests/integracao/agenda-lembretes.test.ts` (emulador):
  - mesmo dia sobreposto (recusado, com a frase), dias diferentes e horário seguido (aceitos);
  - noite (contrato 22:00 às 06:00 × 05:00 e 06:00 do dia seguinte);
  - seleção sem reserva (quem assina primeiro fica);
  - cancelamento e conclusão liberam;
  - aditivo pendente vale o horário antigo e o aceite é recusado se criar conflito;
  - lembretes: véspera e ponto (uma vez só, sem repetir), turno e PIN (somem depois de gerar o PIN e registrar a entrada), saída pendente, assinatura da empresa e do profissional nas janelas, categoria desligada, silêncio (adiado e enviado depois), validação e permissão.
- `tests/integracao/exclusao-conta.test.ts`: apaga `lembretes_enviados` e limpa as preferências.
- `tests/rules/firestore.rules.test.ts`: `lembretes_enviados` fechado ao profissional, à empresa e à Torre; a pessoa não grava `preferenciasNotificacao`.
- Homologação pelas telas (`scripts/demo-homologacao.mjs`): vaga que choca aparece com o aviso e sem candidatura; próximos dias no histórico; preferências salvas e relidas.

## 7. Limites

- O PWA só recebe o push se a pessoa permitiu notificações e o aparelho está registrado. Sem isso, os lembretes não chegam (o app não tem outro canal hoje; e-mail e SMS não existem).
- A rotina lê no máximo 500 contratos confirmados e 500 aguardando assinatura por rodada. Acima disso, precisa de paginação (registrado para a E7, com o volume real).
- O lembrete chega com até 15 min de atraso (intervalo da rotina).
