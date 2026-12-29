# CONT-4: documento fiscal da contratação por período

Situação: em branch (`claude/cont-4-fiscal`). Não está na `main` nem em produção.

## O que o FRETOGO faz e o que não faz

| Faz | Não faz |
|---|---|
| Recebe o PDF que o profissional já emitiu, depois que a empresa conclui o contrato | Não emite nota, RPA ou recibo em nome de ninguém |
| Guarda o arquivo em local privado (`contratos/{vagaId}/{uid}/fiscal-v{n}-{hash12}.pdf`), sem link público, com hash SHA-256 | Não calcula ISS, INSS, IR nem outra retenção |
| Mostra o documento ao profissional, aos membros ativos da empresa da vaga e à Torre (leitura de terceiros auditada) | Não exige MEI, CNPJ ou CNAE de ninguém |
| Deixa a empresa (ou a Torre) marcar "conferido" ou "recusado" com motivo, com histórico de versões | Não libera, segura nem altera pagamento: "conferido" é só registro de que a empresa viu o documento |
| Avisa a empresa no envio e o profissional na decisão | Não valida o documento na prefeitura ou na Receita |

## Fluxo

1. A empresa conclui o contrato (CONT-1/CONT-2). A situação fiscal passa de `nao_se_aplica` para `aguardando_envio`.
2. O profissional abre "Meu contrato" e vê "Envie o documento fiscal deste contrato". Escolhe o tipo (NFS-e, RPA ou outro), informa o número (opcional) e envia o PDF (até 5 MB). Estado: `em_conferencia`.
3. A empresa abre o contrato em `/empresa/:orgId/contratos`, abre o PDF e:
   - marca como conferido (`conferido`, fim do fluxo), ou
   - recusa com motivo (`recusado`); o profissional vê o motivo e envia a versão seguinte.
4. A decisão vale só para a versão que a tela mostrava; se o profissional mandou outra no meio, o servidor recusa e pede para abrir a mais recente.

Quem confere: dono, gestor e operador (`operacoes.publicar`) e financeiro (`financeiro.ver`) da empresa da vaga, ou a Torre. Membro removido, pessoa de fora e o próprio profissional não conferem.

## Dados

- Resumo em `candidaturas/{id}.documentoFiscal`: `versao`, `tipo`, `numero`, `status`, `hash`, `enviadoEmMs`, `decididoEmMs`, `decididoPor` (`empresa` ou `torre`), `motivo`. Lido pelas regras que já existem para a candidatura (profissional, membro ativo da empresa e Torre). O caminho do arquivo nunca está aqui.
- Versões em `candidaturas/{id}/documentos_fiscais/v{n}` (com o caminho). Sem regra: fechado ao app.
- Auditoria em `auditoria_cadastro`: `documento_fiscal_enviado`, `documento_fiscal_conferido`, `documento_fiscal_recusado`, `documento_fiscal_lido`.
- Exclusão de conta: o PDF fiscal é registro fiscal e fica guardado, como o PDF do contrato (`resumo.documentosFiscaisMantidos`).
- Regras do Firestore: **nenhuma mudança** (a subcoleção nova fica fechada por não ter regra).

## Funções (exports 83 → 86)

`enviarDocumentoFiscal`, `lerDocumentoFiscal`, `conferirDocumentoFiscal` em `functions/modulos/fiscal.js`; regras puras em `functions/lib/fiscal.js`, com cópia em `src/lib/fiscal.ts` comparada em `tests/unit/fiscal.test.tsx`.

## Por modalidade

| Modalidade | Mercado | Situação nesta etapa |
|---|---|---|
| Ajudante | Serviços | Envio e conferência implementados. Tipos aceitos: NFS-e, RPA, outro |
| Motorista sem veículo | Serviços | Igual ao ajudante |
| Transportador com veículo próprio, frota | Fretes | **Não usa este fluxo.** O frete tem documentos de transporte próprios (CT-e, MDF-e, CIOT, RNTRC) e outro fluxo financeiro; fica para a etapa de Fretes, depois da validação contábil |

## A validar com contador e jurídico (nada disto está decidido no código)

- **CPF sem MEI**: quem presta serviço eventual como pessoa física costuma receber por RPA emitido pelo contratante, com retenções a cargo de quem paga. Se for assim, quem emite é a empresa, não o profissional. O tipo "RPA" foi aceito como envio para não bloquear esse caso, mas o responsável pela emissão precisa ser definido.
- **MEI**: a regra geral é emitir NFS-e (padrão nacional) quando presta serviço a empresa. É preciso confirmar se as atividades (carga e descarga, motorista) cabem no CNAE permitido ao MEI; algumas atividades de motorista podem não caber.
- **CNPJ (ME/EPP ou outras)**: NFS-e do município do prestador ou padrão nacional; retenções (ISS, INSS, IR, PIS/COFINS/CSLL) dependem do serviço, do município e do regime.
- **Empresa prestadora** (ex.: equipe vinculada a uma prestadora): a nota seria da prestadora, não da pessoa. Ainda não há esse caso no modelo de contratação por período.
- **Prazo de guarda** dos PDFs fiscais (hoje: guardados sem prazo, inclusive após exclusão de conta).
- Se "conferido" deve virar condição para pagamento na E5. Hoje não é: a E5 decide, com aprovação financeira.

## Testes

- Unitários (`tests/unit/fiscal.test.tsx`, 14): cópia app × servidor, validações puras (PDF, tipo, número, campo desconhecido, motivo, versão), pendência no histórico, componente (envio, arquivo que não é PDF, recusa com motivo, conferência, consulta sem permissão, falha de leitura).
- Integração (`tests/integracao/fiscal.test.ts`, 10): envio com arquivo privado e auditoria; recusas (antes da conclusão, outra pessoa, envio repetido, não-PDF, tipo, campo extra, acima de 5 MB, sem arquivo órfão); conferência pelo financeiro; recusa e versão 2; decisão sobre versão antiga; permissões (removido, estranho, próprio profissional); leitura auditada; arquivo adulterado aparece não íntegro; motorista sem veículo. `exclusao-conta.test.ts` confere que o PDF fiscal fica guardado.
- Pelas telas (`scripts/demo-homologacao.mjs`, etapas 13 a 16): envio, recusa com motivo, reenvio e conferência. Capturas em `docs/evidencias/cont-4/`.
