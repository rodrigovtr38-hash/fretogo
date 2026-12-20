# Documentos por perfil (etapa 1.4)

Esta matriz diz o que o FRETOGO pede hoje a cada perfil, em três colunas:

- **Técnica:** sem isso o cadastro não é salvo (validado no servidor).
- **Segurança da plataforma:** pedido para a Torre conferir a identidade ou a empresa. É **opcional na tela**, e a Torre decide caso a caso.
- **Legal ou fiscal:** **nada aqui é exigência legal ainda.** São pontos a validar com o jurídico e o contador antes de virarem obrigatórios.

Enviar documentos **não aprova** ninguém. A aprovação é sempre uma decisão da Torre, com registro de quem decidiu e quando.

## Motorista (cadastro atual, `motoristas_cadastros`)

| Item | Técnica | Segurança da plataforma | Legal ou fiscal (pendente) |
|---|---|---|---|
| Nome, WhatsApp, CPF, placa, veículo e categoria | Obrigatórios (tela atual `DriverCadastro.tsx`) | — | — |
| Foto da CNH | Pedida pela tela atual | Conferida pela Torre | CNH na categoria do veículo e EAR (exerce atividade remunerada): a validar |
| Documento do veículo (CRLV) | Pedido pela tela atual | Conferido pela Torre | Veículo em nome de terceiro: a validar |
| Selfie | Pedida pela tela atual | Conferida pela Torre | Dado biométrico: consentimento LGPD específico (J6) |
| RNTRC (ANTT) | Não pedido | — | Exigência para transporte remunerado de carga: a validar (J1, J2) |

Motoristas antigos **não refazem** o cadastro: os documentos e a aprovação que já existem ficam como estão. A etapa 1.4 só acrescenta a decisão da Torre (aprovar ou recusar com motivo).

## Prestador de serviços operacionais (`prestadores/{uid}`)

| Item | Técnica | Segurança da plataforma | Legal ou fiscal (pendente) |
|---|---|---|---|
| Funções, região, distância, dias, transporte e alimentação | Obrigatórios | — | Listas de funções e preferências: a validar pelo produto |
| CPF | Opcional (conferido se informado) | Ajuda a Torre | Obrigatoriedade para repasse e nota (J3, C2) |
| Documento com foto (RG ou CNH) | — | Sugerido primeiro na tela | Consentimento LGPD (J6) |
| Comprovante de endereço | — | Sugerido | — |
| Certificado ou curso (ex.: empilhadeira, NR-11) | — | Sugerido | Exigência para operar equipamento: a validar |
| CNPJ ou MEI | **Não pedido** | — | MEI em carga e descarga (CNAE) e risco de vínculo trabalhista (J3, C2) |

## Empresa (contratante ou prestadora, `organizacoes/{id}`)

| Item | Técnica | Segurança da plataforma | Legal ou fiscal (pendente) |
|---|---|---|---|
| CNPJ (ou CPF, para pessoa física), razão social e telefone | Obrigatórios, CNPJ/CPF conferido pelo dígito | Único na plataforma | — |
| Cartão CNPJ | — | Sugerido primeiro na tela | — |
| Contrato social ou certificado MEI | — | Sugerido | Poderes de quem cadastra: a validar |
| Comprovante de endereço | — | Sugerido | — |
| Inscrição municipal, alvarás e certidões | Não pedidos | — | Para prestadoras em Serviços: a validar (C1, C3) |

Quem envia os documentos da empresa: dono ou gestor (permissão `verificacao.solicitar`).

## Como os arquivos são guardados

- Formatos: JPG, PNG ou PDF, até 4 MB. Fotos grandes são reduzidas no aparelho antes do envio. O servidor confere o conteúdo pela assinatura do arquivo, não só pelo tipo informado.
- O arquivo vai para o servidor (`enviarDocumentoVerificacao`), que grava em `verificacoes/{uid}/` no Storage pelo Admin SDK. Nenhuma URL de download é criada ou gravada: o Firestore guarda só o caminho interno.
- Só a Torre abre o arquivo, pelo servidor (`lerDocumentoVerificacao`), e cada abertura fica registrada em `auditoria_cadastro`.
- Limite de 30 arquivos por pessoa, contra abuso.
- Arquivos enviados e não usados num pedido ficam guardados. A limpeza depende da política de retenção (J6).

## O que falta validar

| Código | Questão | Quem valida |
|---|---|---|
| J1, J2 | RNTRC, piso de frete e documentos de transporte | Jurídico |
| J3 | Vínculo trabalhista em Serviços (CPF, MEI, recorrência) | Jurídico |
| J6 | Consentimento para selfie e documentos, prazo de guarda e exclusão | Jurídico |
| C1, C2, C3 | Nota fiscal, MEI em carga e descarga, ISS | Contador |
| Produto | Lista final de funções, transporte e alimentação | Responsável pelo produto |
