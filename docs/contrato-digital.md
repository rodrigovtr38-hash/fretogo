# Contrato digital e ciclo de serviços (CONT-1)

Contratação por período: ajudante e motorista sem veículo. Fretes (transportador com veículo e frota) **não** usam este contrato e não mudaram.

Branch `claude/cont-1-contrato-digital` (base: FEED-2). Nada foi publicado em produção.

## 1. Auditoria do que existia antes da CONT-1

Classificação: **implementada**, **parcial**, **inexistente** ou **dependente** (de decisão, painel ou validação externa).

| Item da especificação | Antes da CONT-1 | Evidência |
|---|---|---|
| Candidatura, seleção e confirmação | implementada | `functions/modulos/vagas.js`, `vagas-ajudante.js` (`responderCandidatura*` com 'confirmar') |
| Contrato = candidatura confirmada (sem coleção paralela) | implementada | E4-1, `functions/lib/contratacoes.js` |
| Contrato em PDF | inexistente | nenhuma geração de documento no servidor |
| Assinatura das partes, versão e hash | inexistente | a confirmação era um clique do profissional, sem aceite da empresa |
| Aditivo | inexistente | mudar a vaga mudava as condições sem aceite |
| Agenda e limite de contratos simultâneos | inexistente | candidatura só conferia disponibilidade semanal do perfil |
| Presença (entrada e saída, hora do servidor, foto e local opcionais) | implementada | `registrarPresenca` (E4-1) |
| Foto obrigatória, PIN da empresa, raio de proximidade | inexistente | foto e local opcionais; distância só informativa |
| "Estou a caminho" e rastreamento temporário | inexistente | |
| Conclusão | parcial | aceitava **um** dia completo (`functions/lib/contratos.js`, antigo `motivoConclusaoRecusada`) |
| Avaliação e histórico | implementada | E4-1, E4-2, FEED-2 |
| Exclusão de conta com retenção | parcial | apagava **todos** os arquivos de `contratos/{vaga}/{uid}/`, que agora incluem o PDF |
| Documento fiscal (NFS-e, RPA etc.) | inexistente / dependente | depende de validação jurídica e contábil e de integração autorizada |
| Pagamento e repasse da contratação por período | inexistente / dependente | fase E5, decisões CM3 a CM5 |
| Distância por rota e ETA (Routes API) | dependente | painel do Google, custo e chave de servidor |

## 2. O que a CONT-1 implementa

### Fluxo
Empresa publica → profissional se candidata → empresa seleciona → **o servidor gera o contrato (versão 1, PDF)** → empresa lê e assina → profissional é avisado → abre e lê o PDF → marca a declaração e assina → **o servidor confere as duas assinaturas sobre a mesma versão, a integridade do arquivo e a agenda** → candidatura `confirmada`, contrato `assinado`.

- Seleção **não** é contrato: `responderCandidatura*` com 'confirmar' passou a ser recusado ("leia e assine o contrato digital").
- O endereço exato continua liberado na seleção, como antes (regras do Firestore inalteradas).
- Desistir antes de assinar = contrato `recusado`; cancelar a vaga = contrato `cancelado`. A vaga volta a receber candidaturas.
- Prazo de assinatura do profissional: 48 h depois da assinatura da empresa, nunca depois do início do serviço, nunca menos de 2 h. Vencido: candidatura cancelada, vaga reaberta, `contrato_expirado` na auditoria.

### Conteúdo do PDF (`functions/lib/contrato-digital.js`, `documentoDoContrato`)
Identificação e número único (`FG-AAAA-XXXXXXXX`), partes (CNPJ/CPF formatados; "não informado" quando o cadastro não tem), modalidade e atividades, período, dias da semana e total de dias de trabalho, horário, diária e total previsto (ajudante), alimentação (inclusive "o profissional leva a própria marmita"), transporte, EPIs, local, presença, conclusão, responsabilidades, documento fiscal (pendente de validação), cancelamento e alteração, suporte, assinatura eletrônica. No aditivo, a seção 15 lista cada mudança ("de … para …") e a justificativa.

Cláusulas que **não** prometem o que não existe: o pagamento é combinado entre as partes enquanto a E5 não existir; o FRETOGO não cobra nem retém valores; não emite documento fiscal; modelo e assinatura "sujeitos a validação jurídica".

O PDF é gerado sem dependência nova (PDF 1.4 escrito à mão, `functions/lib/contrato-pdf.js`), é determinístico (mesmos dados, mesmo hash) e fica em `contratos/{vagaId}/{uid}/contrato-v{n}-{hash12}.pdf`, gravado pelo Admin SDK, sem link público.

### Evidência de cada assinatura
Em `candidaturas/{id}/contrato_versoes/v{n}.assinaturas.{empresa|profissional}`: uid, papel, nome, versão, hash SHA-256 do PDF, texto da declaração, hora do servidor, provedor de login e `auth_time` do token, IP e navegador. As partes veem quem assinou e quando; IP e navegador só a Torre. Antes de assinar, o servidor baixa o PDF e confere o hash: arquivo diferente é recusado e auditado (`contrato_documento_alterado`).

**Não** está declarado que isso tem validade jurídica. Pontos para o jurídico decidir antes da produção: se basta assinatura eletrônica simples (Lei 14.063/2020) para esse tipo de contrato; se é preciso confirmação extra (código por e-mail ou SMS, login recente); o texto das cláusulas; a retenção do PDF depois da exclusão da conta.

### Aditivo
A empresa propõe mudança de diária (ajudante), último dia, horário, endereço ou atividades (ajudante), com justificativa de 10 a 500 caracteres; campos desconhecidos são recusados. Propor = assinar a nova versão pela empresa. A versão anterior **continua valendo** até o profissional aceitar (passa a `substituida`) ou recusar (o aditivo fica `recusado`). Um aditivo pendente por vez. A data nova não pode ser anterior a hoje nem ao último dia trabalhado.

### Agenda (no servidor, em transação)
- Ao se candidatar: recusado se o período e o horário chocarem com um contrato já confirmado (as outras vagas continuam aparecendo).
- Ao assinar (versão 1 ou aditivo): limite de **10 contratos ativos** e nenhum conflito de horário, incluindo jornada que vira a noite.
- Candidaturas não contam no limite; contratos concluídos ou cancelados saem dele.

### Termos em vigor e conclusão
- Presença e conclusão usam os termos do **contrato** (`candidatura.contratoDigital.termos`), não os da vaga: mudar a vaga não muda o que foi assinado.
- Concluir exige todos os dias do contrato com entrada e saída, **ou** uma exceção com justificativa (10 a 500 caracteres), gravada em `excecaoConclusao` (dias previstos, comprovados, quem autorizou), auditada (`contratacao_concluida_com_excecao`) e enviada ao profissional.

### Exclusão de conta
O PDF do contrato fica guardado (registro contratual, como fretes e pagamentos); as fotos de presença continuam sendo apagadas. O resumo da exclusão conta `contratosMantidos`.

## 3. Arquivos

Servidor
- `functions/lib/contrato-pdf.js` (novo): gerador de PDF.
- `functions/lib/contrato-digital.js` (novo): termos, documento, prazo, aditivo, agenda, conclusão.
- `functions/modulos/contrato-digital.js` (novo): `gerarContratoDigital`, `lerContratoDigital`, `assinarContratoDigital`, `proporAditivoContrato` (exports: 77).
- `functions/index.js`: cria o módulo antes das vagas e o entrega a `vagas.js` e `vagas-ajudante.js`.
- `functions/modulos/vagas.js`, `vagas-ajudante.js`: geração na seleção, 'confirmar' recusado, conflito de agenda na candidatura, estado do contrato na desistência e no cancelamento.
- `functions/modulos/contratos.js`: presença e conclusão pelos termos do contrato; exceção.
- `functions/lib/contratos.js`: saiu a regra antiga de conclusão.
- `functions/modulos/conta.js`: guarda o PDF na exclusão.

App
- `src/components/contratos/ContratoDigital.tsx` (novo): número, versão, situação, assinaturas, PDF, declaração e "Li, concordo e assino digitalmente", recusa com confirmação, aditivo, aviso de arquivo alterado.
- `src/components/contratos/ContratoNaEmpresa.tsx`: contrato digital na seleção e no contrato, "Propor aditivo", conclusão com exceção.
- `src/pages/contratos/MeuContrato.tsx`: selecionado vê só o contrato para assinar; depois, o contrato junto com a presença.
- `src/pages/vagas/VagasAjudante.tsx`, `VagasMotorista.tsx`: "Ler e assinar o contrato" no lugar de "Confirmar".
- `src/pages/empresa/AjudantesEmpresa.tsx`, `VagasEmpresa.tsx`, `ContratosEmpresa.tsx`: o cartão do contrato aparece a partir da seleção.
- `src/lib/contrato.ts`, `src/context/contratosContexto.ts`, `src/services/contratosService.ts`: leitura do contrato digital e as operações.

Regras do Firestore: **sem mudança**. `contrato_versoes` não tem regra, então o app não lê (só pelas funções).

## 4. Testes

- `tests/integracao/contrato-digital.test.ts`: ciclo completo; leitura negada a outra empresa e a outra pessoa; assinatura fora de ordem, sem aceite, com código errado e repetida; documento alterado; recusa; expiração; geração idempotente; aditivo (sem motivo, sem mudança, campo estranho, aceite, recusa, versões); agenda (conflito, jornada noturna sem conflito, limite de 10).
- `tests/integracao/contratos.test.ts`: conclusão com dias faltando pede exceção; presença segue os termos do contrato.
- `tests/integracao/exclusao-conta.test.ts`: PDF guardado depois da exclusão.
- `tests/unit/contrato-digital.test.ts`: regras puras e PDF (determinismo, hash muda com o conteúdo, cláusulas).
- `tests/unit/contrato.test.tsx`: telas de assinatura (profissional, empresa, financeiro sem assinatura, recusa, arquivo alterado, aditivo, exceção).
- Homologação pelas telas: `scripts/demo-homologacao.mjs`, 19 etapas (empresa e profissional assinam nas duas modalidades).

## 5. Fica para os próximos PRs

| PR | Conteúdo | Depende de |
|---|---|---|
| CONT-2 presença | foto obrigatória, PIN da empresa (individual, temporário, uso único, tentativas limitadas), raio de proximidade, "Estou a caminho", saída com evidências | decisão do raio e da política de PIN |
| CONT-3 agenda no feed | marcar no feed "choca com seu contrato" antes de se candidatar; lembretes | CONT-1 |
| CONT-4 fiscal | pedido do documento, envio do PDF, conferência, devolução | validação jurídica e contábil (CPF, MEI, CNPJ, RPA, NFS-e); nada é emitido em nome do profissional |
| E5 financeiro | remuneração, taxa, retenções e líquido separados; liberação depois da validação | decisões CM3 a CM5; nenhum pagamento real sem autorização |
| Mapas | geocodificação do endereço da empresa, distância por rota e ETA | painel do Google, custo da Routes API, chave só no servidor |
| Notificações | lembretes de assinatura e de início, sem repetição; som e vibração no Android dentro dos limites do PWA | aparelho real |
