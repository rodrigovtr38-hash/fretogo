# Etapa 1.1 — Cadastro único: modelo de dados e autorização

Estrutura de dados, autorização, regras e testes do cadastro único. **Sem telas** (etapa 1.2). Nada do cadastro atual de motoristas nem do fluxo de fretes muda.

## 1. Princípios

1. **Uma identidade, várias atividades.** O `uid` do Firebase Auth é a pessoa. Ela pode ser, ao mesmo tempo, membro de empresas, motorista e prestador. Nada é mutuamente exclusivo.
2. **Empresa é organização, não atividade da pessoa.** A pessoa atua por uma empresa sendo membro dela, com um papel. Uma empresa pode ser contratante, prestadora ou as duas, e usar Fretes, Serviços ou os dois.
3. **O servidor é o único escritor.** As coleções novas são gravadas só pelas Cloud Functions do cadastro. As regras do Firestore liberam apenas leituras e negam toda gravação de cliente. Status de verificação, papéis e vínculos nunca vêm do navegador.
4. **Compatibilidade.** `motoristas_cadastros` continua sendo a fonte da aprovação do motorista e do fluxo de fretes. O cadastro novo só aponta para ele, sem copiar o status.
5. **Um só PWA.** As atividades habilitadas ficam na conta. O app decide o que mostrar a partir de `usuarios/{uid}`, sem apps separados.

## 2. Coleções

### `usuarios/{uid}` — identidade
| Campo | Tipo | Quem grava | Observação |
|---|---|---|---|
| `uid`, `email` | string | servidor (do token) | |
| `nome` | string ≤120 | usuário, via `registrarUsuario` | |
| `telefone` | string, só dígitos, com DDD (10–13) | usuário | |
| `consentimentos.termosUso` / `.privacidade` | `{ versao, aceitoEm }` | servidor | versão definida no servidor (`VERSAO_TERMOS`); texto jurídico pendente (J6) |
| `atividades.motorista` | `{ habilitada, fonte: 'motoristas_cadastros' }` | servidor | o status vem de `motoristas_cadastros/{uid}.status`, não é copiado |
| `atividades.prestador` | `{ habilitada, status }` | servidor | `status`: `pendente`, `aprovado`, `recusado`, `suspenso` |
| `organizacoesIds` | string[] | servidor | índice para o app listar as empresas da pessoa |
| `criadoEm`, `atualizadoEm` | timestamp | servidor | |

### `organizacoes/{orgId}` — empresa
| Campo | Tipo | Quem grava | Observação |
|---|---|---|---|
| `razaoSocial`, `nomeFantasia` | string ≤160 | dono/gestor | |
| `tipoDocumento` | `CNPJ` ou `CPF` | criação | CPF permite contratante pessoa física (o app atual já aceita) |
| `documento` | só dígitos, dígito verificador conferido | criação | **imutável**; único na plataforma (`organizacoes_documentos`) |
| `telefone`, `email`, `endereco{cep,logradouro,numero,bairro,cidade,uf}` | | dono/gestor | |
| `papeis.contratante`, `papeis.prestadora` | boolean | dono/gestor | uma empresa pode ser as duas (ex.: RR Operações) |
| `modulos.fretes`, `modulos.servicos` | boolean | dono/gestor | ao menos um |
| `verificacao` | `{ status, motivo, atualizadaEm }` | **só servidor/Torre** | começa `pendente` |
| `criadoPor`, `criadoEm`, `atualizadoEm` | | servidor | |

### `organizacoes/{orgId}/membros/{uid}` — vínculo e papel
`{ uid, papel, status: 'ativo'|'suspenso', adicionadoPor, criadoEm, atualizadoEm }`. Gravado só pelo servidor.

### `organizacoes_documentos/{TIPO_documento}` — unicidade
`{ organizacaoId }`. Impede duas empresas com o mesmo CNPJ/CPF. Ninguém lê pelo app.

### `prestadores/{uid}` — perfil de prestador de serviços operacionais
| Campo | Observação |
|---|---|
| `funcoes` | lista de funções (lista inicial em `functions/lib/cadastro-regras.js`, **pendente de validação do produto**) |
| `regiao{cidade,uf,lat,lng}`, `raioKm` (1–200) | base do feed de Serviços |
| `disponibilidade{seg..dom: [{inicio,fim}]}` | horários `HH:MM`, até 3 faixas por dia |
| `preferencias.transporte` | `proprio`, `publico`, `fornecido_pela_empresa` (pendente de validação) |
| `preferencias.alimentacao` | `propria`, `fornecida_pela_empresa`, `indiferente` (pendente de validação) |
| `vinculo` | `{ tipo: 'autonomo' }` ou `{ tipo: 'organizacao', organizacaoId }` (empresa prestadora da qual a pessoa é membro ativo) |
| `cpf` | opcional nesta etapa; conferido se informado. Obrigatoriedade depende de decisão jurídica (repasse e nota) |
| `verificacao` | `{ status, motivo, atualizadaEm, pedidoEm? }`, só servidor/Torre. `pedidoEm` (1.4) existe enquanto há pedido aguardando a Torre |

### `verificacoes/{id}` — documentos e decisão da Torre
`{ alvo: {tipo: 'organizacao'|'prestador', id}, solicitadoPor, documentos: [{tipo, caminho}], status, decididoPor, decididoEm, motivo, criadoEm }`.
- `caminho` é o **caminho interno** no Storage (`verificacoes/{uid}/...`), nunca uma URL de download.
- Etapa 1.4: o arquivo chega pelo servidor (`enviarDocumentoVerificacao`, Admin SDK, sem token de download) e o pedido só é aceito se cada caminho existir no bucket. Só a Torre lê o conteúdo (`lerDocumentoVerificacao`), e cada leitura gera `documento_consultado` na auditoria.
- A aprovação do **motorista** continua em `motoristas_cadastros`. Etapa 1.4: a Torre decide por `decidirCadastroMotorista`, que grava só `status` (`aprovado` ou `rejeitado`), `motivoDecisao`, `decididoPor`, `decididoEm` e `historicoDecisoes`; CNH, documento, selfie e demais campos ficam como estão. Esses campos novos são protegidos nas regras (o motorista não os grava).
- Organização: `verificacao.pedidoEm` marca o pedido em análise, como no prestador.

### `auditoria_cadastro/{id}`
Registro de cada criação, mudança de papel e decisão de verificação. Ninguém lê pelo app.

## 3. Papéis na organização

Matriz padrão (proposta; validar com o produto). Definida em `functions/lib/cadastro-regras.js`.

| Permissão | dono | gestor | operador | financeiro |
|---|:-:|:-:|:-:|:-:|
| Ver dados da empresa | ✓ | ✓ | ✓ | ✓ |
| Editar dados da empresa (exceto documento e verificação) | ✓ | ✓ | | |
| Ver a lista de membros | ✓ | ✓ | | |
| Gerir operador e financeiro | ✓ | ✓ | | |
| Gerir gestor e dono | ✓ | | | |
| Publicar e acompanhar fretes e serviços (próximas etapas) | ✓ | ✓ | ✓ | |
| Financeiro: extratos, pagamentos e notas (próximas etapas) | ✓ | | | ✓ |
| Pedir verificação da empresa | ✓ | ✓ | | |

- A empresa sempre tem ao menos um dono ativo. O último dono não pode ser removido nem rebaixado.
- Ninguém altera o próprio papel.

## 4. Cloud Functions novas (callables)
| Função | Quem chama | O que faz |
|---|---|---|
| `registrarUsuario` | qualquer usuário logado | cria ou atualiza `usuarios/{uid}`; registra consentimentos; detecta motorista legado |
| `criarOrganizacao` | usuário registrado | cria a empresa, o índice do documento e o vínculo `dono`, numa transação |
| `atualizarOrganizacao` | dono, gestor | muda dados permitidos |
| `adicionarMembroOrganizacao` | dono, gestor | vincula um usuário existente (por e-mail) com um papel |
| `alterarMembroOrganizacao` | dono, gestor | muda o papel, suspende, reativa ou remove |
| `listarMembrosOrganizacao` (1.3) | dono, gestor | lista a equipe com nome, e-mail, papel e status (só esses campos) |
| `salvarPerfilPrestador` | usuário registrado | cria ou atualiza `prestadores/{uid}`; habilita a atividade com status `pendente` |
| `solicitarVerificacao` | dono/gestor (empresa), o próprio (prestador) | registra os documentos (caminhos) para a Torre |
| `decidirVerificacao` | Torre | aprova ou recusa; atualiza o status no alvo |
| `enviarDocumentoVerificacao` (1.4) | usuário registrado | recebe o arquivo (JPG, PNG ou PDF, até 4 MB, conferido pela assinatura do arquivo), grava em `verificacoes/{uid}/` e devolve o caminho; até 30 arquivos por pessoa |
| `lerDocumentoVerificacao` (1.4) | Torre | devolve o conteúdo de um documento de um pedido; registra a consulta |
| `decidirCadastroMotorista` (1.4) | Torre | aprova ou recusa (motivo obrigatório) um cadastro de motorista `pendente`; histórico e auditoria; avisa o motorista por push quando há token |

Total de exports das Functions: 32 → 40 (1.1) → 41 (1.3) → 44 (1.4).

Regras de negócio implementadas (e cobertas por `tests/integracao/cadastro.test.ts`):
- Todas as funções validam a entrada por lista de campos permitidos (`functions/lib/cadastro-regras.js`); campo administrativo enviado pelo cliente (`verificacao`, `status`, `criadoPor`, `atividades`...) é recusado ou ignorado.
- "Organização não existe" e "você não é membro" devolvem a mesma mensagem (`permission-denied`), para não revelar empresas alheias. CNPJ repetido devolve `already-exists` sem dizer de quem é.
- Ninguém altera o próprio vínculo. A organização nunca fica sem dono ativo.
- Gestor só adiciona e gere operador e financeiro; dono gere todos.
- Membro removido de uma empresa prestadora volta a ser prestador autônomo.
- Pedido de verificação: recusado quando o cadastro já está aprovado ou suspenso, e quando já há um pedido pendente. Trocar o CPF de um prestador aprovado o devolve a `pendente`.
- Recusa exige motivo. Uma verificação só é decidida uma vez.
- Cada ação relevante grava em `auditoria_cadastro` (sem acesso pelo app).

## 5. Mapa de impacto

| Área | Impacto |
|---|---|
| `motoristas_cadastros`, `motoristas_online`, `fretes`, `secrets`, `chat`, `ofertas` | nenhum (regras e código intactos; `registrarUsuario` só **lê** `motoristas_cadastros`) |
| Cloud Functions existentes (32) | nenhuma muda; o módulo novo fica em `functions/modulos/cadastro.js` |
| `/api` (Mercado Pago) | nenhum |
| `firestore.rules` | blocos novos para `usuarios`, `organizacoes`, `membros`, `prestadores`, `verificacoes`; o resto inalterado |
| App (`src/`) | nenhum nesta etapa |
| Índices | nenhum índice composto novo: as duas consultas (`membros` por `papel`+`status`; `verificacoes` por `alvoChave`+`status`) usam só igualdade, que o Firestore atende com os índices automáticos |
| Custos | nenhum serviço pago novo |

## 6. Conflitos encontrados e decisão tomada

1. **`clientes/{uid}`**: `Cliente.tsx` lê e `notificationService.ts`/`sendPushInternal` gravam e leem o token de push do cliente nessa coleção, mas não há regra para ela (a regra geral nega tudo). Hoje essa coleção não funciona pelo app. **Decisão:** não mexer nela nesta etapa; a identidade nova é `usuarios/{uid}`. **Resolvido na etapa 1.5:** o token vai para `dispositivos/{sha256(token)}` pelo servidor (ver seção 8); o envio lê os dois durante a transição.
2. **Regras do Storage fora do repositório**: não há `storage.rules` nem bloco `storage` no `firebase.json`; `DriverCadastro.tsx` grava no Firestore as URLs de download (com token) da CNH, documento e selfie. **Decisão:** `verificacoes` guarda só caminhos internos; o acesso da Torre a arquivos privados será por URL assinada gerada no servidor (etapa 1.3). Não adicionar `storage.rules` ao `firebase.json` antes de conhecer as regras atuais do painel (um deploy poderia sobrescrevê-las).
3. **Dados da empresa copiados em cada frete** (`empresaNome`, `empresaDocumento`, `clienteZap` em `criarFreteB2B`): mantidos nesta etapa para não quebrar o fluxo em produção. **Resolvido na etapa 1.5:** o frete passa a gravar `organizacaoId`, e os campos antigos vêm do cadastro oficial como fotografia (ver seção 8).

## 7. Decisões pendentes
- Lista de funções do prestador e opções de transporte e alimentação (produto).
- Obrigatoriedade de CPF do prestador e de CNPJ para empresa prestadora; MEI em carga e descarga (jurídico/contábil: J3, C2).
- Textos e versão dos termos e da política de privacidade; consentimento para selfie e documentos (jurídico: J6).
- Matriz de papéis da seção 3 (produto).
- Se motoristas autônomos poderão se vincular a transportadoras (a estrutura já permite via `membros`).

## 8. Etapa 1.5: empresa nos fretes e aparelhos de push

### `fretes/{id}`: campos novos (só o servidor grava)
| Campo | Tipo | Quem define | Observação |
|---|---|---|---|
| `organizacaoId` | string | `criarFreteB2B`, depois de conferir vínculo ativo, papel com `operacoes.publicar`, `modulos.fretes` e empresa não suspensa | Nunca muda depois da criação. Ausente nos fretes antigos e nos publicados sem empresa |
| `publicadoPor` | string (uid) | servidor | Quem publicou em nome da empresa |
| `organizacaoFotografia` | map | servidor | `razaoSocial`, `nomeFantasia`, `tipoDocumento`, `documento`, `telefone` no momento da publicação |

`empresaNome`, `empresaDocumento`, `clienteNome`, `clienteDocumento` e `clienteZap` (este só se a empresa tiver telefone) passam a vir do cadastro da empresa quando há `organizacaoId`. `clienteId` e `empresaId` continuam sendo o uid de quem publicou: pagamento, PINs, chat e cancelamento não mudaram.

Leitura: além de `clienteId`, motorista, feed, Torre e QA, qualquer **membro ativo** da empresa lê os fretes com o `organizacaoId` dela. `secrets` (PINs) continua restrito a `clienteId`, Torre e QA.

### `dispositivos/{sha256(token)}`
| Campo | Tipo | Observação |
|---|---|---|
| `uid` | string | Dono atual do aparelho. Se outra conta entra no mesmo aparelho, o token passa para ela |
| `token` | string | Token do FCM. Nunca sai do servidor |
| `perfis` | `cliente` / `motorista` | Para quais pushes o aparelho serve |
| `plataforma` | `android` / `ios` / `desktop` / `outro` | |
| `criadoEm`, `atualizadoEm` | timestamp | |

Regras: leitura e gravação negadas ao app (inclusive para a Torre). Até 10 aparelhos por conta (os mais antigos saem). Callables: `registrarDispositivo({token, perfil, plataforma})` e `removerDispositivo({token})` (só o dono remove). Fretes antigos e `clientes/{uid}` não são migrados nem apagados.

