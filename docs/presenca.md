# Presença comprovada (CONT-2)

Contratação por período (ajudante e motorista sem veículo). Fretes não muda.
Base: E4-1 (presença com foto e local opcionais) e CONT-1 (contrato digital).

## 1. O que existia (auditoria antes da CONT-2)

| Item | Antes | Problema |
|---|---|---|
| Entrada | hora do servidor; foto e localização opcionais | qualquer pessoa confirmada registrava de casa |
| Distância | calculada até `privado/local.local` | na vaga de ajudante esse ponto é o **centro da cidade** (geocodificação da cidade para o feed); na vaga de motorista **não havia ponto nenhum** |
| Alerta para a empresa | acima de 500 m (só na tela) | o ponto de referência estava errado |
| PIN | não existia | — |
| Deslocamento | não existia | — |
| Saída | exigia entrada; sem localização | sem evidência |
| Conclusão | CONT-1: todos os dias do contrato ou exceção justificada e auditada | mantido |

Lacuna principal: **não havia um ponto exato da operação**. Comparar o GPS com o
centro da cidade recusaria quase todos. A CONT-2 criou o **ponto de chegada**.

## 2. Fluxo

1. **Ponto de chegada** (empresa, cartão da vaga): "Usar o endereço da vaga"
   (busca no Maps pelo navegador) ou "Estou no local agora" (GPS do aparelho,
   precisão ≤ 150 m). Fica em `vagas/{id}/privado/local.ponto`
   (`definirPontoChegada`, auditado; até 100 km da cidade da vaga, no Brasil).
   Sem ponto, a entrada é recusada com a mensagem "a empresa ainda não marcou o ponto".
2. **Estou a caminho** (profissional, opcional): só no dia de trabalho, antes da
   entrada, por até 4 h. A posição é enviada a cada minuto **enquanto a tela está
   aberta** e fica em `presencas/{dia}.deslocamento` (lida pela pessoa e pela
   empresa). É apagada na chegada (entrada) ou ao tocar em "Parar de compartilhar".
   A empresa recebe **um** aviso (push) quando o acompanhamento começa; repetir o
   toque não gera outro aviso.
3. **PIN de entrada** (empresa): "Gerar PIN de entrada de hoje" no cartão do
   contratado. 6 dígitos, individual por contrato, vale 2 h e uma entrada, 5
   tentativas. Gerar outro cancela o anterior. O banco guarda só o hash com sal
   (`candidaturas/{id}/presenca_pins/{dia}`, fechado ao app, inclusive à Torre);
   o PIN aparece uma vez, na resposta para a empresa. Nenhuma auditoria guarda o PIN.
4. **Entrada** (profissional): foto obrigatória + localização nova (sem cache) com
   precisão ≤ 150 m e a até 300 m do ponto + PIN. Ordem das recusas: dia/estado
   do contrato → localização → PIN → foto gravada. Recusa antes do PIN não gasta
   tentativa; PIN errado conta tentativa e a foto enviada é apagada.
5. **Saída**: localização nova com precisão ≤ 150 m obrigatória; foto opcional. A
   distância é registrada; acima de 300 m, `foraDoRaio: true` e a empresa vê
   "(longe)". Não bloqueia (a pessoa pode estar saindo).
6. **Painel da empresa**: por dia, hora oficial, distância, "PIN conferido",
   "fora do raio", "Ver foto"; aviso de "a caminho" com distância; "Atualizar os
   registros".
7. **Conclusão**: inalterada desde a CONT-1 (todos os dias do contrato ou exceção
   justificada).

Duplicidade: entrada e saída são conferidas na transação (a segunda é recusada);
a tela só oferece a ação seguinte. Hora oficial: sempre do servidor
(`America/Sao_Paulo`).

## 3. Parâmetros (provisórios)

| Parâmetro | Valor | Por quê | Precisa validar |
|---|---|---|---|
| Raio de chegada | 300 m | portaria de galpão/CD costuma ficar a 100–250 m do ponto geocodificado do endereço | medir em 5 a 10 operações reais por tipo de local |
| Precisão mínima | 150 m | GPS ao ar livre: 5–30 m; dentro de galpão: 50–150 m ou pior | taxa de recusa por sinal fraco em aparelhos de entrada |
| Validade do PIN | 2 h | cobre atraso na chegada sem deixar o PIN valer o dia todo | se a empresa precisa gerar antes do turno |
| Tentativas do PIN | 5 | evita adivinhação (1 em 1.000.000 por tentativa) | — |
| "Estou a caminho" | 4 h, 1 gravação/min | trajeto típico urbano; limita escrita e dado guardado | — |

Os números ficam em `functions/lib/presenca.js` e têm cópia em `src/lib/contrato.ts`
(comparada em `tests/unit/presenca.test.ts`). Nenhum deles foi medido em campo:
**não são definitivos**.

## 4. PIN de saída (avaliação, não implementado)

Recomendação: **não exigir no lançamento**.
- A saída pode acontecer sem ninguém da empresa por perto (fim de turno, troca de
  encarregado). Um PIN obrigatório travaria o fechamento do dia, e a jornada sem
  saída exige exceção na conclusão.
- A evidência de saída é a hora do servidor + localização precisa (+ foto opcional),
  com o alerta "fora do raio".
- Quando for necessário (operações com controle de portaria), a estrutura do PIN
  (`novoRegistroDePin`/`conferirPin`) aceita um segundo registro por dia; seria
  uma configuração da vaga, decidida pela empresa e escrita no contrato.

## 5. Privacidade

- Foto: Storage pelo Admin SDK, sem link; só sai por `lerFotoPresenca` (profissional,
  empresa da vaga, Torre). Apagada na exclusão de conta.
- Endereço e ponto: `privado/local`, lido só pela empresa e por quem foi selecionado.
- Posição do trajeto: só com o toque em "Estou a caminho", só com a tela aberta,
  apagada na chegada, ao parar, na exclusão de conta e, **sem depender da
  pessoa**, pela limpeza automática (seção 5.1).

### 5.1 Retenção do trajeto (CONT-2b)

| Dado | Fica até | Depois |
|---|---|---|
| Posição e distância do trajeto (`presencas/{dia}.deslocamento.posicao`, `distanciaMetros`) | a chegada, "Parar", exclusão da conta ou **no máximo 4 h + 15 min** do início | apagadas (`null`) |
| Horários do trajeto (`iniciadoEmMs`, `expiraEmMs`, `atualizadoEmMs`, `encerradoPor`, `encerradoEmMs`) | junto com o registro do dia | ficam: mostram que houve acompanhamento, sem dizer onde a pessoa estava |
| Índice `deslocamentos_ativos/{candidatura}_{dia}` (uid, vaga, dia, prazo; nenhuma coordenada) | enquanto o trajeto está aberto | apagado na chegada, ao parar, na limpeza e na exclusão da conta |
| Auditoria (`deslocamento_iniciar`, `_parar`, `_expirado`) | como o resto de `auditoria_cadastro` | nunca guarda coordenada |

Mecanismo: função agendada `limparDeslocamentosVencidos` (a cada 15 min, até 200
trajetos por rodada). Para cada índice vencido, numa transação: relê o índice
(se a pessoa recomeçou, o prazo é novo e nada muda), apaga posição e distância
do dia, marca `encerradoPor: 'prazo'` e apaga o índice. Repetir é seguro (sem
posição, nada é gravado nem auditado). Um registro com defeito vai para o log e
não impede os outros; o índice sem registro do dia é só apagado. Entrada e saída
(evidência do contrato) **nunca** são tocadas.

Alternativas avaliadas: a TTL do Firestore apaga documentos inteiros (apagaria o
registro do dia com a entrada) e é configurada no painel; uma consulta direta às
presenças precisaria de índice de *collection group* publicado no painel. O índice
próprio evita os dois. A função agendada usa o mesmo Cloud Scheduler dos
watchdogs que já rodam em produção.
- Nenhuma chave nova. A busca do endereço usa a mesma chave do Maps que o app já
  carrega no navegador (chave de navegador, restrita por domínio no painel do
  Google); nenhum segredo de servidor vai para o app.

## 6. Arquivos

- Servidor: `functions/lib/presenca.js` (novo), `functions/modulos/contratos.js`
  (`registrarPresenca` reescrita; `gerarPinPresenca`, `deslocamentoPresenca`,
  `definirPontoChegada` novas; `limparDeslocamentosVencidos` agendada, CONT-2b),
  `functions/modulos/conta.js` (apaga a posição do trajeto e o índice). Exports: 77 → 81.
- App: `src/lib/contrato.ts` (cópia das regras, tipos), `src/lib/fotoPresenca.ts`
  (`obterPosicao`, `acompanharPosicao`, textos por falha), `src/context/contratosContexto.ts`,
  `src/services/contratosService.ts`, `src/pages/contratos/MeuContrato.tsx`,
  `src/components/contratos/ContratoNaEmpresa.tsx`, `src/components/contratos/PontoDeChegada.tsx` (novo),
  `src/pages/empresa/AjudantesEmpresa.tsx`, `src/pages/empresa/VagasEmpresa.tsx`.
- Testes: `tests/integracao/presenca.test.ts` (novo, 7), `tests/unit/presenca.test.ts` (novo),
  `tests/unit/contrato.test.tsx`, `tests/rules/firestore.rules.test.ts`, `tests/integracao/_contrato.ts`
  (`registrarEntrada`, `registrarDiaCompleto`), ajustes em `contratos` e `exclusao-conta`.
- Demo: `scripts/demo-semente.mjs` (ponto do ajudante; contrato de hoje da motorista),
  `scripts/demo-homologacao.mjs` (29 etapas; GPS simulado por perfil).

## 7. Limitações conhecidas

- **PWA não envia posição com o app fechado.** "Estou a caminho" só funciona com a
  tela aberta (limite do navegador; app nativo resolveria, decisão D7).
- Entre o fim do prazo (4 h) e a próxima rodada da limpeza, a posição pode ficar
  gravada por até 15 min.
- GPS falso (aplicativos de localização simulada) não é detectado no navegador. O
  PIN entregue em mão na portaria é a prova forte; o GPS é a segunda camada.
- Sem GPS (permissão negada ou aparelho sem sinal) não há entrada; o dia fica sem
  registro e a conclusão exige a exceção justificada da empresa. Não existe ainda
  "entrada registrada pela empresa".
- A busca do endereço depende da chave do Maps (não existe no demo: ali se usa
  "Estou no local agora").
- Distância em linha reta (haversine), não por rota. Rota (Routes API) seria custo
  novo e não é necessária para o raio.
- Nada de documento fiscal nem pagamento: E5 (CM3 a CM5). Nenhuma tela promete
  nota fiscal ou pagamento.

## 8. Testes

- Integração (`presenca.test.ts`): sem localização, sinal fraco, precisão
  desconhecida, fora do raio, sem foto, foto inválida e GIF (nenhum arquivo
  gravado, PIN não gasto); ponto de chegada (ausente, permissão, GPS fraco, outra
  cidade, fora do Brasil, campo desconhecido); PIN (ausente, formato, incorreto
  com limite de 5, bloqueado, vencido, substituído, uso único, só hash no banco e
  na auditoria); quem gera (profissional, outra empresa, financeiro, sem login,
  sem contrato assinado); saída (sem entrada, sem localização, sinal fraco,
  duplicada, fora do raio com alerta e foto); "Estou a caminho" (começa uma vez,
  intervalo de 1 min, parar apaga, expira, outra pessoa não usa, chegada apaga);
  contrato de 2 dias com PIN por dia e conclusão sem exceção.
- Regras: PIN fechado para pessoa, empresa, operador e Torre; o app não grava o
  deslocamento.
- Telas (unitário): foto e PIN obrigatórios, PIN só números, localização negada /
  indisponível / fraca não envia, erro do servidor aparece, saída longe com alerta,
  "Estou a caminho" começa e para (limpa o acompanhamento), empresa gera e vê o
  PIN, vê "a caminho" e alertas, sem permissão não gera, ponto de chegada pelo
  GPS e pelo endereço, GPS fraco não marca.
- Demo pelas telas (29 etapas): ajudante (PIN gerado pela empresa, sem foto não
  confirma, entrada e saída) e motorista sem veículo ("Estou a caminho", empresa
  vê, marca o ponto no local, gera o PIN; recusas por raio, permissão bloqueada,
  sinal fraco e PIN errado; entrada certa; sem segunda entrada; saída; empresa vê
  PIN/foto/distância e conclui sem exceção).
