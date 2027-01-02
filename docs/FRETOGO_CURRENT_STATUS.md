# FRETOGO: estado atual

Atualizar ao fim de cada etapa: o que foi feito, arquivos, testes, decisões, pendências e o próximo passo exato.

## Última atualização: 02/01/2027, E5-3a repasse manual por diária
- Feito (PR da branch `claude/e5-repasse-manual`, base `claude/maps-navegador`):
  - Chave Pix do profissional em `/conta` ("Dados para receber (Pix)"), privada; a empresa nunca vê; a Torre lê só com motivo, auditado.
  - Cada dia trabalhado de um contrato pré-pago vira um pagamento (`repasses/{candidaturaId}_{dia}`). A empresa aprova ou contesta em 24 h; sem resposta, entra na fila sozinho.
  - Torre: aba **Repasses** com números, fila, "Registrar pagamento manual" (valor igual ao devido, data, identificação do Pix, provedor, comprovante) e conferência (pago ou falha). Mesmo Pix não vale para dois dias.
  - Simulação do pagamento da empresa só na homologação (`FRETOGO_AMBIENTE=homologacao`, gravada só pelo deploy de homologação).
  - CM5 passou de 48 h para 24 h por dia (uma só regra). Documento: `docs/E5-3-4-arquitetura-financeira-comercial.md`.
  - Correção à parte (PR #64): data de "hoje" das vagas em UTC recusava a vaga de hoje depois das 21 h.
- Testes: unitários 737, Functions 59, regras 87, integração 199 (+ 17 das vagas com a correção), build, type-check, actionlint. Homologação real: **72 aprovadas, 0 reprovadas, 1 bloqueada** (Maps). 108 Functions publicadas na homologação, nenhuma apagada.
- Não feito: cobrança Pix real (E5-3b), Fretes (E5-4), ANTT, telas validadas no preview.
- **Próximo passo exato:** E5-3b, cobrança Pix por contrato no Mercado Pago em sandbox (webhook assinado, consulta no servidor, idempotência, reembolso). Depende das credenciais de **teste** do Mercado Pago no ambiente de homologação.
## Última atualização: 01/01/2027, auditoria dos bloqueios e Maps no navegador
- **Auditoria** (tabela em `docs/preparacao-homologacao.md`, sem exibir valores):
  - site da branch ligado só ao `fretogo-homologacao`;
  - nenhuma credencial de produção na branch;
  - Functions republicadas: 98 de 98, nenhuma apagada (53153662732).
- **Ainda faltam:**
  - o segredo `GOOGLE_MAPS_API_KEY_HOMOLOGACAO` (chega vazio);
  - a chave do navegador na branch;
  - `FIREBASE_ADMIN_CREDENTIAL` da `vercel-api-homologacao` (ainda é o bloqueio);
  - `--qa-teste --aplicar`;
  - o endereço do link do preview.
- **PR #63 (Maps no navegador):** Places (New) no autocompletar do `/cliente` e mapa sem `DirectionsService`, só com `VITE_MAPS_NOVO=true`. A produção não muda. Já está na `claude/homologacao`.
- **O ciclo de Fretes e as telas continuam bloqueados** pelos itens acima. Nada novo foi declarado homologado.
- **Entrada nas telas:** a interface só tem login Google. Proposta sem mudar o aplicativo: o teste entra pela API do Firebase e grava a sessão no navegador do teste. A alternativa, um botão de e-mail só na homologação, mudaria a autenticação e precisa de aprovação.

## Última atualização: 31/12/2026, Maps no servidor e motorista sem veículo completo
- **Maps no servidor migrado para a Routes API**, só na homologação (`MAPS_ROTAS=routes`). A produção continua no caminho antigo, sem mudança.
  - A mesma rota dá a mesma cotação assinada pelos dois caminhos (11 testes, controle negativo).
  - O `--chaves-maps` pede só APIs atuais. Detalhe: `docs/preparacao-homologacao.md`.
- Functions republicadas na homologação: 98 de 98, nenhuma apagada.
- **Motorista sem veículo, ciclo inteiro no ambiente real:** presença, conclusão, avaliações e extrato (R$ 200,00; taxa proposta só para a empresa). Fase B: 51 aprovadas, 0 reprovadas, 1 bloqueada.
- **Fretes continua bloqueado por três coisas:**
  1. a chave do servidor;
  2. a `api/pagamento` da Vercel (o frete só vai aos motoristas depois do pagamento, até no simulado da QA);
  3. o acesso ao preview.
- **Navegador ainda legado** (autocompletar e desenho da rota do `/cliente`): próxima etapa, depois da chave.

## Última atualização: 31/12/2026, homologação real (fase B)
- O responsável deu `admin` à conta fictícia da Torre, só na homologação.
- **Fase B: 47 aprovadas, 0 reprovadas, 1 bloqueada** (Fretes, pelo Maps). Detalhe em `docs/homologacao-real.md`.
  - **Ajudante, ciclo inteiro no ambiente real:** a Torre aprova pela fila; vaga; candidatura; seleção; contrato em PDF v1; empresa e ajudante assinam; ponto de chegada; PIN; entrada com foto, GPS e PIN; saída; conclusão; avaliações dos dois lados; extrato.
  - **Motorista sem veículo:** vaga, candidatura com CNH E aprovada, seleção, contrato e assinaturas; o choque de agenda é recusado.
  - **Transportador:** aprovado pela Torre.
  - **Recusas com o motivo certo:** chegada a 11,2 km; PIN incorreto; entrada repetida; saída sem entrada; versão de contrato errada; profissional assinando antes da empresa; empresa decidindo verificação; profissional no feed da outra modalidade.
  - **Extrato:** o profissional vê só R$ 150,00. A empresa vê a taxa proposta de 15% (R$ 22,50) com `sem_cobranca`. Nada cobra.
- **Bloqueios restantes:**
  1. Maps, para o ciclo de Fretes;
  2. link "Share" do preview, para as telas;
  3. chave da `api/` (Mercado Pago de teste);
  4. aparelhos reais.

## Última atualização: 31/12/2026, homologação real (fase A)
- O responsável ligou o login por e-mail em `fretogo-homologacao`.
  - Contas fictícias criadas: `torre`, `empresa`, `transportador`, `motorista` e `ajudante`, todas `-hml@exemplo.test`.
  - A senha fica fora do repositório.
- **Fase A** (`scripts/homologacao-real.mjs`, resultado em `docs/homologacao-real.md`): **30 aprovadas, 0 reprovadas, 2 bloqueadas** (Maps e Torre).
  - **Autenticação:** login, senha errada recusada, recuperação de senha.
  - **Cadastro:** cadastro único dos cinco; empresa com as quatro capacidades; CNPJ repetido recusado.
  - **Profissionais e documentos:** documentos no Storage privado e pedidos à Torre; perfil do ajudante; CNH do motorista sem veículo; cadastro do transportador pendente, sem conseguir se aprovar sozinho.
  - **Feed:** do ajudante pelas regras; sem filtro de atividade, recusado.
  - **Recusas de permissão:** painel da Torre e vaga de outra empresa.
- **Fase B pronta:** roda assim que a conta fictícia da Torre tiver `admin`, por `bash homologacao-gcloud.sh --torre-teste --aplicar`, só na homologação.
- **Preview:** o responsável pediu um link "Share" de 24 h, só do deployment. Não há integração MCP da Vercel nesta sessão e a API do projeto não oferece esse link. Ele é gerado no painel, pelo responsável. Nada da proteção foi mudado.

## Última atualização: 31/12/2026, testes reais e domínio
- **Functions da homologação respondem:** `painelTorre` sem login devolve 401 "Entre na conta para continuar." (autenticação exigida).
- **Preview:** fechado pela proteção da Vercel (login na Vercel). Ainda não existe acesso para automação no projeto. Criar um depende da autorização do responsável, e a proteção não foi desligada.
- **Contas de teste:** o login por e-mail está desligado em `fretogo-homologacao` (`OPERATION_NOT_ALLOWED`). Nenhuma conta foi criada. O Google não pode ser automatizado, então os ciclos dos cinco perfis esperam o responsável ligar o e-mail (só na homologação).
- **Domínio:** `fretogo.com.br` e `www` estão verificados no projeto `fretogo`, com SSL válido e HSTS; o `sw.js` não fica em cache.
  - O apex redireciona com 307 (temporário); recomenda-se 308, no painel da Vercel.
  - **A troca para a versão nova não mexe no DNS da Hostinger**: é a cadeia de PRs chegando à `main`, com o "Instant Rollback" da Vercel como retorno.
- **BLOQUEADO até ação do responsável:**
  1. login por e-mail na homologação;
  2. acesso de automação ao preview;
  3. chave da `api/`;
  4. chaves do Maps;
  5. merge do PR #62.

## Última atualização: 31/12/2026, primeira publicação real da homologação
- **PR #61 integrado** na `main` (merge `a4b8a69`).
  - Nenhum "Deploy Cloud Functions" rodou: o último continua sendo o do 8e691db.
  - A Vercel publicou a produção `dpl_8AUbXYQ3NsxNCHxHhmnDcuK5vsgf`, com a saída idêntica.
  - www.fretogo.com.br responde, com o manifesto `fretogo-app-v2` e `start_url` `/inicio`.
- **Firestore publicado** em `fretogo-homologacao`, pela federação, sem chave (execução 53041853696): regras compiladas e publicadas, índices publicados. Leitura sem login é recusada (`PERMISSION_DENIED` em `fretes`, `usuarios` e `vagas`).
- **Functions publicadas** (execução 53042246501): 98 de 98 criadas, nenhuma apagada, trava final ok.
  - A primeira tentativa (53042009310) parou na listagem do código: o `firebase-admin` 12 recusa a credencial federada.
  - Corrigido no fluxo, sem tocar no `index.js`. Para a `main`: PR #62, aguardando autorização.
- O que isso prova: as contas, as permissões e a federação que o responsável criou funcionam.
- Ainda falta para os ciclos reais:
  - chave da `api/` na Vercel (bloqueio);
  - chaves do Maps (cotação de frete);
  - um login testável por automação;
  - a Torre de teste;
  - acesso desta sessão ao preview e às Functions.

## Última atualização: 31/12/2026, auditoria antes da primeira publicação
- Acessos desta sessão:
  - GitHub: lê PRs e CI; não lê nem cadastra variáveis e não dispara fluxo (403).
  - Vercel: o token vale para o projeto.
  - Google Cloud e Firebase: **sem conta**.
  - O que o responsável informou ter feito no Google Cloud e no GitHub **não pôde ser conferido**. A primeira execução de "Deploy homologação" é a prova.
- Vercel, conferido sem exibir valores:
  - Production intacta, com 14 variáveis, e nada mudou desde a fotografia;
  - na branch: configuração web toda da homologação e 5 bloqueios;
  - `FIREBASE_ADMIN_CREDENTIAL` ainda é o bloqueio.
- #61: a recompilação da produção que o merge provoca dá **saída idêntica byte a byte**. Nenhum arquivo dele dispara o deploy das Functions.
- Achado:
  - a cotação de frete precisa do Maps no servidor, com APIs legadas que um projeto novo só liga por formulário;
  - preparados o segredo opcional `GOOGLE_MAPS_API_KEY_HOMOLOGACAO`, o `--so-maps` (Vercel) e o `--chaves-maps` (Cloud Shell).
- Fretes conferido no código: 15% pesados e 20% leves, sobre bruto menos pedágio; valor mínimo de 85% da referência própria; 7 categorias; nenhuma comparação com o piso da ANTT (CM9 pendente).
- Testes: 66 do fluxo e dos scripts; `actionlint` e `shellcheck` sem problemas.
- **Próximo passo exato:**
  1. Merge do #61, com autorização.
  2. "Deploy homologação" com alvo `firestore`.
  3. Depois, `functions,firestore`.
  4. Em paralelo: chave da `api/` na Vercel e chaves do Maps.

## Última atualização: 31/12/2026, roteiro do Cloud Shell (script ainda não executado)
- O script `scripts/homologacao-gcloud.sh` **não foi executado** ainda. Nada existe no Google Cloud por causa dele.
- Passo a passo com o resultado esperado de cada etapa: `preparacao-homologacao.md`, seção 3 ("Passo a passo no Cloud Shell").
- O que o responsável roda no Cloud Shell, em ordem:
  1. simulação;
  2. conferir o número `1019790136177`;
  3. `--aplicar`;
  4. `gcloud app create`, se o script pedir;
  5. `--aplicar` de novo.
- Variáveis do GitHub: esta sessão não consegue lê-las (403). A prova vem do primeiro passo do fluxo.
- **Falta antes do merge do #61:**
  1. Script executado, com tudo `[ok]` na segunda rodada.
  2. Três variáveis e o segredo `APP_SECRET_HOMOLOGACAO` cadastrados no GitHub.
  3. Autorização do merge.
- O #61 está com CI e Vercel verdes e pode ser mesclado em qualquer ordem em relação a esses passos, porque não publica nada sozinho. Mas sem as variáveis, a primeira execução do fluxo para no passo de acesso.
- **Próximo passo exato:** o responsável roda a simulação e cola aqui as linhas `[falta]` (não há nada secreto nelas).

## Última atualização: 31/12/2026, acesso sem chave e roteiro do Cloud Shell
- Acessos desta sessão:
  - GitHub: lê PRs e CI; **não** cadastra segredo nem dispara fluxo (403).
  - Vercel: lê e cria variáveis.
  - Google Cloud: **sem acesso** (401; nenhum computador conectado). Nada foi criado no Google Cloud por mim.
- Feito:
  - O fluxo "Deploy homologação" agora entra por **Workload Identity Federation** (sem chave guardada), com a chave JSON como alternativa. Travas novas: `acesso` e `federada`; `firebase-adminsdk` recusada.
  - `scripts/homologacao-gcloud.sh`, para o responsável rodar no Cloud Shell: confere tudo, cria só o que falta e nunca apaga.
  - Mesmo código nas três branches: #61, `ux-4c` e `claude/homologacao`.
- Auditoria da `claude/homologacao`: Node 22, lock coerente, 98 exports, 2 índices, regras, nenhum `functions.config()`, 10 Functions agendadas (Cloud Scheduler, menos de US$ 1 por mês), região padrão `us-central1`.
- Testes: type-check sem erro novo, build ok, 684 unitários, 87 de regras, 59 de Functions, 194 de integração; actionlint e shellcheck sem problemas.
- Risco anotado: a conta `fretogo-homologacao@appspot` pode não existir no projeto novo. O script avisa e mostra o comando.
- **Próximo passo exato:** o responsável roda o script no Cloud Shell, cadastra as 3 variáveis e o `APP_SECRET_HOMOLOGACAO` no GitHub e autoriza o merge do #61. Depois, "Deploy homologação" na `claude/homologacao`.

## Última atualização: 31/12/2026, Preview da homologação: variáveis criadas
- Feito: as 8 variáveis de configuração web foram criadas só no Preview da branch `claude/homologacao` (os 5 bloqueios já estavam lá). As 19 anteriores ficaram intactas e Production continua com 14 (conferência por fotografia de ids, ambientes e datas).
- Testado com a chave pública:
  - Auth: projeto certo e domínio do preview autorizado.
  - Firestore e Storage existem (403, contra 404 do controle) e negam acesso até as regras serem publicadas.
  - Installations: o par de chaves é válido.
- Preview novo conferido: deploy de preview da `claude/homologacao` (commit `937f927`), READY, criado depois das variáveis. O build reproduzido com as mesmas variáveis tem a homologação e nenhuma referência à produção (detalhe em `preparacao-homologacao.md`, seção 3).
- Mesmo depois disso, o preview não funciona de ponta a ponta enquanto Functions e regras não forem publicadas na homologação.
- **Próximo passo exato:** o responsável cria as duas contas de serviço, cadastra os 2 segredos e a variável do GitHub e autoriza o merge do #61; então "Deploy homologação" na `claude/homologacao` (`functions,firestore`).

## Última atualização: 31/12/2026, configuração web do Preview (parcial)
- Recebidos do responsável: chave VAPID pública e bucket. Ambos passaram na validação do script (formato e projeto).
- Sem acesso autenticado ao Firebase nesta sessão (API de apps web: HTTP 401). O `apiKey` e o `appId` do app "FRETOGO Homologacao Web" precisam ser informados pelo responsável. Nada foi adivinhado.
- As 8 variáveis de configuração **não** foram criadas ainda: o script só cria o conjunto completo, para o preview nunca misturar a configuração de produção com a de homologação.
- **Próximo passo exato:** com `apiKey` e `appId`, rodar `scripts/vercel-homologacao.mjs --aplicar`, gerar preview novo da `claude/homologacao` e conferir no pacote publicado que o `projectId` é `fretogo-homologacao`.

## Última atualização: 31/12/2026, especificação mestre e bloqueio do Preview
- Feito:
  - `docs/FRETOGO_ESPECIFICACAO_MESTRE.md`: fonte única do produto e do estado de cada item, com seis estados (implementado, só em branch, emulador, infraestrutura real, a desenvolver, aguardando decisão). Nenhum item está em infraestrutura real.
  - Fretes de hoje explicados pelo código: tarifa no pagamento antecipado, conexão no aceite, sem negociação no app.
  - Comercial: o que está em vigor e o que é proposta; divergências corrigidas em `decisoes-comerciais.md`, `modelo-comercial-fretogo.md` e `FRETOGO_PLANO_CONCLUSAO.md` (a matriz antiga virou histórico).
  - Vercel: 5 variáveis de bloqueio criadas só no Preview da `claude/homologacao`. A branch não herda mais a credencial do Firebase de produção nem os tokens do Mercado Pago. As 14 existentes ficaram intactas (conferência independente).
- Não veio na mensagem: `apiKey`, `appId` e VAPID pública. As 8 variáveis de configuração web esperam esses valores; o bucket já está fixo no script.
- **Próximo passo exato:**
  1. Com os 3 valores, rodo `scripts/vercel-homologacao.mjs --aplicar`.
  2. Com os segredos do GitHub cadastrados e o merge do #61 autorizado, mesclo, confiro que o deploy de produção não rodou e acompanho "Deploy homologação" na `claude/homologacao`.
  3. Depois, a validação dos cinco perfis no preview.

## Última atualização: 31/12/2026, auditoria do ambiente real de homologação
- Acessos desta sessão: GitHub (PRs e CI: sim; segredos, variáveis e disparo de fluxos: **não**, 403); Vercel (leitura e variáveis do projeto `fretogo`: sim); Google Cloud e Firebase: **não** (nenhuma credencial).
- Feito pelo responsável (informado): Blaze, Firestore em `southamerica-east1`, Storage, app web, login Google, domínio do preview autorizado, FCM v1, chave VAPID.
- Feito aqui: `scripts/vercel-homologacao.mjs` refeito para **não alterar nenhuma variável existente** (as 13 compartilhadas são sensíveis; mudar o ambiente delas não tem garantia de preservar o valor de Production). Agora cria variáveis de Preview presas à branch `claude/homologacao`: 8 de configuração e 5 de bloqueio, para a branch não herdar segredo de produção. Simulado: 14 existentes, nenhuma alterada, 13 a criar. Credencial da `api/` com menor privilégio definida (conta nova só com `roles/datastore.user`). Testes automáticos no preview: bypass para automação da Vercel, sem desligar a proteção.
- Pendências verdadeiras: me passar `apiKey`, `appId` e a VAPID pública; conferir alerta de orçamento e região do Storage; criar as contas de serviço de publicação e de execução da `api/`; cadastrar os 2 segredos e a variável do GitHub; autorizar o merge do #61 e a aplicação do script; decidir o login por e-mail só na homologação.
- **Próximo passo exato:** com os 3 valores públicos, aplico o script da Vercel; com os segredos do GitHub cadastrados e o merge do #61 autorizado, mesclo, confiro que o deploy de produção não rodou e acompanho "Deploy homologação" na `claude/homologacao`.

## Última atualização: 31/12/2026, conferência da homologação (projeto `fretogo-homologacao` criado)
- Feito: branch `claude/homologacao` (última etapa + `main`, Functions em Node 22); trava de Node 22; `deploy.yml` de produção com filtro de caminhos (só publica quando mudam `functions/**` ou `firebase.json`), no #61; homologação com `firebase-tools` 16.0.1 fixo; `scripts/vercel-homologacao.mjs` (separação do Preview, simulação); auditoria do `deploy.yml` com proposta; documento de preparação corrigido com o que falta cadastrar.
- Testes: 666 unitários, 87 regras, 59 Functions, 194 integração; `actionlint` sem problemas.
- Pendências do responsável: Firebase (Blaze com alerta, Firestore, Storage, login Google e domínio do preview, app web, VAPID, conta de serviço de publicação); GitHub (2 segredos e 1 variável); autorizar o merge do #61 e a separação do Preview na Vercel; decidir o acesso dos testes automáticos ao preview; autorizar a correção do nome do segredo do webhook em produção.
- **Próximo passo exato:** o responsável cadastra Firebase e GitHub e autoriza o #61; depois do merge, confere-se que o deploy de produção não rodou, e o responsável roda "Deploy homologação" na `claude/homologacao` com `functions,firestore`.

## 30/12/2026, UX-4c

**UX-4c, perfil pessoal e locomoção (30/12/2026)**: branch `claude/ux-4c-perfil-pessoal` (base: ADMIN-2b, #59).
- Locomoção do ajudante com várias opções (carro, moto, bicicleta, ônibus, aplicativo, a pé, "só se a empresa levar"); o servidor deriva o campo antigo `transporte`, então candidatura, contrato e Torre não mudaram, e os perfis antigos continuam válidos.
- Foto de perfil na conta (`/conta`), guardada sem link público; aparece no cartão do candidato só para a empresa da vaga; iniciais quando não há foto.
- Contato de emergência na conta, com consentimento escrito e versionado; só a pessoa e a Torre leem (Torre com motivo, auditado). A empresa não vê.
- Completude do perfil do ajudante ganhou foto e contato. A exclusão de conta apaga os dois. Exports 94 → 98.
- Testes: type-check ok, build ok, unitários 620, regras 87, funções 59, integração da UX-4c 8/8 (mais a exclusão e o cadastro), homologação pelas telas 43/43 (etapa nova: foto e contato com consentimento; a empresa vê a foto do candidato). Evidência em `docs/evidencias/ux-4c/`.
- **Auditoria do PWA e dos avisos:** as áreas novas não ofereciam instalação nem orientação para iPhone; agora a `/conta` oferece as duas (opcional, sem bloquear nada). **Falha corrigida:** ajudante, motorista sem veículo e empresa nunca registravam o aparelho (só `/cliente` e `/motorista` faziam isso), então não recebiam push; agora "Ativar avisos neste aparelho" na `/conta`. WhatsApp: não há integração oficial (só um envio genérico para `WHATSAPP_API_URL` nos fretes agendados); o que falta está documentado, sem simular envio.
- **Homologação preparada no código:** matriz dos cinco perfis, lista de variáveis por nome e fluxo `.github/workflows/deploy-homologacao.yml` (só por botão, recusa produção). Tudo em `docs/preparacao-homologacao.md`.
- **Decisão pendente (produto e jurídico):** a empresa deve ver o contato de emergência durante um contrato confirmado? Hoje não vê.
- **Próximo passo exato (depende do responsável):** criar o projeto Firebase de homologação e cadastrar o segredo, a variável do GitHub e as variáveis do Preview da Vercel (`docs/preparacao-homologacao.md`, seção 3). Em paralelo, no código: E5-3 (pagamento de teste) e o feed nacional de transportadores.

## 30/12/2026, ADMIN-2b

**ADMIN-2b, resumos diários da Torre (30/12/2026)**: branch `claude/admin-2b-resumos` (base: UX-4b, #58).
- "Desde o início" deixa de contar o histórico inteiro a cada atualização: os dias com mais de 35 dias vêm de resumos diários (`torre_resumos`), e os últimos 35 dias continuam ao vivo. Os outros períodos não mudaram.
- Tarefa às 00:20 de São Paulo (`resumirTorreDiario`) e gerência pela Torre (`resumosTorre`: estado, avançar, conferir, reconstruir com auditoria). Exports 92 → 94 (decisão consciente: o `deploy.yml` publica as duas novas).
- Testes: unitários 611, regras 86, funções 59, integração 186 (8 novos dos resumos: números iguais aos ao vivo, sem duplicar, mudança recente e tardia, cancelamento e aditivo, limpeza de QA, histórico longo, só leitura).
- Medição no emulador (fora do CI): com 15 mil registros em 400 dias, 1,8 s → 0,37 s e cerca de 465 → 63 leituras por atualização. Não é medição de produção.
- **Próximo passo exato:** UX-4c (locomoção, foto de perfil, contato de emergência, completude).

## 30/12/2026, UX-4b

**UX-4b, entrada automática depois do login (30/12/2026)**: branch `claude/ux-4b-entrada-automatica` (base: UX-4a, #57).
- Ao abrir o app (`/inicio`, que é o endereço inicial do PWA), a conta com uma só atividade vai direto ao ambiente dela: transportador `/motorista`, ajudante `/vagas/ajudante`, motorista sem veículo `/vagas/motorista`, motorista de frota `/perfil/frotas`, empresa `/empresa/<id>` e Torre `/admin`. Com várias atividades, a pessoa escolhe. Só na primeira abertura da sessão; depois o "Início" mostra a escolha; `/inicio?escolher=1` sempre mostra.
- Corrigida no caminho uma condição de corrida: a conta ficava "pronta" antes das permissões da Torre e das empresas chegarem. Agora a conta informa `carregandoDetalhes` e a entrada espera.
- Demo: a Torre de demonstração ganhou o cadastro básico (sem ele o app pede "Complete seu cadastro", que é o comportamento certo para qualquer conta).
- Testes: type-check ok, build ok, unitários 602 (12 novos), PWA 11, homologação pelas telas 41/41 (etapa nova confere a entrada dos cinco perfis). Evidência em `docs/evidencias/ux-4b/`.
- **Próximo passo exato:** ADMIN-2b (resumos diários da Torre, sem mudar os números) e UX-4c (locomoção com várias opções, foto e contato de emergência no perfil). Depende do responsável: Firebase de homologação (plano, seção 4B).

## 30/12/2026, UX-4a

**UX-4a, páginas públicas no formato da PX (29/12/2026)**: branch `claude/ux-4a-paginas-publicas` (base: ADMIN-2, #56).
- Três páginas de profissional no mesmo formato e com oferta própria: `/servicos/ajudantes` (nova), `/servicos/motoristas` (nova, motorista sem veículo) e `/fretes/motoristas` (transportador, refeita no modelo e com as 7 categorias). Página `/sobre` (nova). Menu por público: Empresas, Ajudantes, Motorista sem veículo, Transportadores, Ajuda e Sobre. Home com entrada da empresa e cartões com ilustração própria para cada profissional. Três ilustrações novas em SVG, próprias.
- Corrigido: o `robots.txt` escondia dos buscadores a página pública `/empresas` (bloqueio `/empresa` por prefixo).
- Plano de conclusão: divergência da cadeia com a `main` conferida (só commits de merge, conteúdo idêntico, sem conflito), homologação (o que o código já permite e o que depende de painel) e escala da Torre (sem declarar milhões; ADMIN-2b com resumos diários).
- Testes: type-check ok, build ok, unitários 590 (16 novos em `ux-4a.test.tsx`). Capturas de celular e computador em `docs/evidencias/ux-4a/`.
- **Próximo passo exato:** UX-4b (entrada automática depois do login) e ADMIN-2b (resumos diários da Torre). Depende do responsável: criar o Firebase de homologação (plano, seção 4B).

## 29/12/2026, ADMIN-2

**ADMIN-2, painel da Torre calculado pelo servidor + plano de conclusão (29/12/2026)**: branch `claude/admin-2-torre` (base: E5-2, #55). Desenho: `docs/torre-admin.md`. Plano e matriz única: `docs/FRETOGO_PLANO_CONCLUSAO.md`.
- `painelTorre` (só Torre): números por agregação do Firestore sobre as coleções inteiras (fim do `limit(500)` no navegador). Blocos separados: Serviços (volume contratado, valor dos profissionais, taxa proposta não cobrada, situações, pendências), Fretes (publicados, pagos, recebido, comissão, entregues, a repassar, repassado, reembolsado, revisão, cancelados, testes fora das contas) e cadastros/filas. Períodos no fuso de São Paulo, cache de 5 minutos, indicador que falha não derruba os outros. Exports 91 → 92.
- Financeiro por mercado na Torre (`listarFinanceiro` sem empresa, paginado). `Admin.tsx` ficou menor: o cálculo antigo saiu e o filtro "Hoje/Histórico" foi para a aba Operação.
- Regra nova `painel_torre_cache` fechada ao app: **não publicada** (entra com P1). Índices compostos para os períodos em produção: criar junto com a P1 (ver `torre-admin.md`).
- Testes: type-check ok (3 antigos), build ok, unitários 574, regras 85, funções 59, integração 178 (5 novos, com 525 fretes), PWA 11, homologação pelas telas 40/40. Evidência em `docs/evidencias/admin-2/`.
- **Próximo passo exato:** integrar a cadeia na `main` pelos grupos do plano (G2 = #8 a #11 primeiro), com autorização a cada merge; em paralelo, UX-4 (páginas no padrão PX e entrada automática por atividade).

## 29/12/2026, E5-2

**E5-2, livro financeiro dos dois mercados (29/12/2026)**: branch `claude/e5-2-lancamentos` (base: ADMIN-1, #54). Desenho: `docs/livro-financeiro.md`.
- Serviços: registro gravado pelo servidor a partir do contrato assinado pelas duas partes (`financeiro_servicos` + lançamentos só por acréscimo: contratado, aditivo como diferença, cancelamento e conclusão com valor sugerido). Cobrança, repasse e fiscal em campos separados. Hoje `sem_cobranca` e `fora_da_plataforma`.
- Fretes: leitura dos campos atuais do frete, sem gravar nada e sem gatilho novo. A empresa não vê comissão nem valor do motorista. Taxas de Fretes sem mudança.
- `lerFinanceiro` e `listarFinanceiro` (paginada). Gatilho `espelharFinanceiroServicos`. Exports 88 → 91. Tela `/empresa/:orgId/financeiro` (o cartão "Financeiro" saiu do "Em breve").
- Regra nova `financeiro_servicos` fechada ao app: **não publicada** (entra com P1).
- Referência das telas da PX: `docs/referencias-px-telas.md` (sem dados pessoais).
- Testes: type-check ok (3 antigos), build ok, unitários 564, regras 84, funções 59, integração 173, PWA 11, homologação pelas telas 39/39 (etapa nova do Financeiro). Evidência em `docs/evidencias/e5-2/`.
- **Próximo passo exato:** ADMIN-2 (Torre por áreas e números do painel calculados no servidor a partir do livro). Depois E5-3 (checkout de teste do Mercado Pago, exige a credencial de teste do responsável).

## 29/12/2026, ADMIN-1

**ADMIN-1, limpeza segura dos fretes de teste (29/12/2026)**: branch `claude/admin-1-torre` (base: E5-1, #53). Desenho: `docs/torre-admin.md`.
- O "Zerar QA" apagava pelo navegador todo frete sem `transactionId`, inclusive fretes reais ainda não pagos. Agora ele é "Limpar fretes de teste" e chama `limparFretesQA` (só a Torre).
- O servidor simula primeiro, pede ZERAR e apaga só frete marcado como teste e sem pagamento real. Registra em `auditoria_torre`. Exports 87 → 88.
- `firestore.rules`: o app não apaga mais frete (`allow delete: if false`). **Não publicada**: entra com o plano P1.
- Testes: type-check ok, build ok, unitários 538, regras 83, funções 59, integração 163, PWA 11, homologação pelas telas 38/38.
- **Próximo passo exato:** ADMIN-2 (casca modular da Torre e resumos diários) ou E5-2 (lançamentos e estados de cobrança e repasse, sem dinheiro real), conforme a decisão do responsável.

## 29/12/2026, E5-1

**E5-1, valores da contratação por período (29/12/2026)**: branch `claude/e5-1-valores-servicos` (base: E5-0, #52). Desenho: `docs/financeiro-servicos.md`.
- Política versionada `servicos-v1` (15%, promoção de 10% desligada, `status: proposta`, cobrança desligada), gravada em cada vaga nova (`politicaServicos`). Cálculo em centavos inteiros. A empresa vê na publicação uma simulação (valor dos profissionais, taxa proposta e total) e, no contrato, o extrato. O profissional vê só o valor dele.
- `lerExtratoContrato` (só leitura; exports 86 → 87). A diária vem da versão assinada do contrato (o aditivo aceito muda o valor).
- Vaga de motorista sem veículo aceita diária opcional (aparece no contrato e no extrato; o aditivo pode mudar).
- Nada cobra nem paga. Fretes sem mudança. Regras do Firestore sem mudança.
- Testes: type-check ok (3 antigos), build ok, unitários 533, regras 82, funções 59, integração 159, homologação pelas telas 37/37 (2 etapas novas). Capturas em `docs/evidencias/e5-1/`.
- **Próximo passo exato:** ADMIN-1 (casca modular da Torre e correção do "Zerar QA"), em branch própria a partir da E5-1; depois E5-2 (lançamentos e estados de cobrança e repasse, sem dinheiro real).

## 29/12/2026, E5-0

**E5-0, especificação comercial, feeds, Torre, escala e PWA (29/12/2026)**: branch `claude/e5-0-especificacao` (base: CONT-4, #51). Só documentação: `docs/E5-0-especificacao.md`.
- Dois modelos comerciais: Serviços (ajudante e motorista sem veículo; taxa por fora 15%/10% como proposta, simulações R$ 130 a R$ 250) e Fretes (Conecta novo + Gestão atual; regressiva por faixas como proposta). Taxas atuais de Fretes sem mudança.
- Inteligência de preço: V1 só recomenda; V2 (aumento só para cima, com teto da empresa) depois de dados. Nunca reduzir o valor do profissional.
- Achado bloqueante antes da P1: botão "Zerar QA" do `Admin.tsx` apaga do navegador fretes sem `transactionId` (inclui fretes reais ainda não pagos). Correção planejada na ADMIN-1.
- Torre: auditoria (cálculo no navegador com `limit(500)`, `onSnapshot` em coleções inteiras) e plano ADMIN-1 a ADMIN-6. App: entrada direta quando há uma só atividade; PWA agora, Play Store (TWA) depois.
- Mercado Pago: split 1:1 não é custódia; E5 começa com recebimento na conta FRETOGO e repasse pela Torre.
- **Próximo passo exato:** aprovação do responsável (CM1–CM4, CM10, CM11, CD4); depois E5-1 (cálculo puro e política versionada de Serviços, sem cobrança) e ADMIN-1 (casca modular + correção do "Zerar QA").

## 29/12/2026, CONT-4

**CONT-4, documento fiscal da contratação por período (29/12/2026)**: branch `claude/cont-4-fiscal` (base: COM-7, #50). Desenho, limites e o que depende do contador: `docs/fiscal.md`.
- Depois da conclusão, o profissional (ajudante ou motorista sem veículo) envia o PDF do documento que ele emitiu (NFS-e, RPA ou outro), com número opcional. A empresa (dono, gestor, operador ou financeiro) ou a Torre abre o PDF e marca "conferido" ou "recusado" com motivo; depois da recusa, o profissional envia a versão seguinte.
- Não emite nota, não calcula tributo, não exige MEI e não mexe em pagamento. "Conferido" só registra que a empresa viu o documento.
- Servidor: `functions/lib/fiscal.js` e `functions/modulos/fiscal.js` (3 funções; exports 83 → 86). Arquivo privado em `contratos/{vagaId}/{uid}/fiscal-v{n}-{hash12}.pdf`, com hash; caminho nunca vai ao app; leitura de terceiros auditada; arquivo guardado na exclusão de conta. Regras do Firestore sem mudança.
- Telas: seção "Documento fiscal" em "Meu contrato" e no contrato da empresa; pendência no histórico ("Documento fiscal pendente", "Documento recusado", "Documento em conferência"). Matriz pública: `servico-fiscal` em `branch`.
- Transportador (Fretes) fora desta etapa: documentos de transporte próprios.
- Testes: type-check ok (3 antigos), build ok, unitários 518, regras 82, funções 59, integração 152, PWA 11, homologação pelas telas 35/35 (4 etapas novas). Capturas em `docs/evidencias/cont-4/`.
- **Próximo passo exato:** E5, arquitetura financeira (valor bruto, remuneração, taxa, tributos, líquido, situação, conciliação), só com Mercado Pago de teste e sem mudar tarifas; decisões CM1 a CM7 continuam pendentes.

## Atualização anterior: 29/12/2026, COM-7

**COM-7, apresentação pública coerente com o que existe (29/12/2026)**: branch `claude/com-7-apresentacao` (base: plano de lançamento, #49). Só frontend e documentação; nenhuma função, regra ou pagamento muda.
- Matriz única de disponibilidade em `src/publico/disponibilidade.ts`. Níveis: planejado, em branch, na `main`, em produção. Selos públicos:
  - "Disponível": só o que está homologado em produção;
  - "Em homologação": já desenvolvido, ainda não em produção;
  - "Em breve": ainda não desenvolvido.
- Nenhuma página escreve o selo à mão (`tests/unit/com7.test.tsx`).
- `/servicos` e `/servicos/prestadores` apresentam os três mercados:
  - ajudantes operacionais;
  - motoristas sem veículo, com seção própria e link para `/perfil/motorista-sem-veiculo`;
  - transportadores, apontando para Fretes.
- Textos de Home, Empresas, Ajuda e Fretes: sem "em construção" nem "em breve, contrate".
- Endereço, compartilhamento e busca:
  - `index.html` com título, descrição, `theme-color` #08294F, Open Graph e Twitter;
  - imagem própria `public/og-fretogo.png` (1200×630, fora do cache do app);
  - cada página pública troca título, descrição, canônico e as tags de compartilhamento;
  - barra do app instalado no marinho (o `id` do manifesto não muda);
  - `robots.txt` bloqueia também `/vagas` e `/conta`.
- O plano de lançamento ganhou:
  - seção 3A: matriz por funcionalidade, conferida por teste;
  - seção 3B: CONT-4, E5, UX-4, FTI, E6 e E7;
  - seção 3C: ações de painel do responsável, com o caminho de cada menu;
  - seção 3D: proposta do `deploy.yml`, não aplicada.
- Revisão final (pedida pelo responsável): o fluxo original de Fretes (`frete-publicar`, `frete-motorista`, `frete-acompanhar`) estava em `producao`, mas as regras oficiais estão em bloqueio total. A correção:
  - essas três entradas foram para `main`, e as 20 entradas da matriz foram revistas;
  - `REGRAS_OFICIAIS = 'bloqueio_total'` foi incluído, igual à seção 1 do plano;
  - entrada em `producao` passa a exigir o campo `homologacao`;
  - com bloqueio total, nenhum selo "Disponível", nem na legenda.
  O controle negativo confirma: com `producao` de volta, 4 testes falham. Hoje nenhum recurso aparece "Disponível".
- Testes: type-check ok (3 erros antigos), build ok, unitários 504, regras 82, funções 59, integração 142, PWA 11. Capturas de celular e computador em `docs/evidencias/com-7/`.
- **Próximo passo exato:** CONT-4 (documento fiscal: envio, guarda privada e conferência manual, sem emissão nem pagamento), em branch própria a partir da COM-7.

## Atualização anterior: 28/12/2026, LEGACY-2

**LEGACY-2, limpeza do código sem uso (28/12/2026)**: branch `claude/legacy-2-limpeza` (base: LEGACY-1). Evidências: seção 8 de `docs/legado-inventario.md`.
- 40 arquivos removidos (33 candidatos, 2 duplicatas, 5 substituídos), cada um conferido na `main` e na ponta dos 39 PRs abertos.
- Regressão antes e depois: TypeScript de 16 para 3 erros antigos (nenhum novo); mesmas 581 fontes no pacote, mesmos 83 exports, mesmas 47 rotas; unitários 482, regras 82, funções 59, integração 142, PWA 11 e telas 31/31 iguais nos dois lados.
- Fora da limpeza: FTI antiga, `ClientContext`/`DriverContext`, rotas antigas, Mercado Pago, Firebase, Functions, fretes, despacho, PIN, rastreamento e configuração da Vercel.
- Plano de lançamento em `docs/plano-lancamento-producao.md` (PR próprio, só documentação): ordem dos PRs, regras P1 a P4, Firebase de homologação, SEO (COM-7), testes dos cinco perfis e retorno.
- Próximo passo (na época): COM-7 (pedida antes da CONT-4), depois CONT-4 e E5.

## Atualização anterior: 28/12/2026, LEGACY-1

**LEGACY-1, inventário do código original (28/12/2026)**: branch `claude/legacy-1-inventario` (base: CONT-3), só documentação. Detalhes: `docs/legado-inventario.md`.
- 130 arquivos da versão original (`main` em `2fb04e7`) avaliados, um por um: função original e atual, quem importa, rota, integrações, testes e recomendação.
- Totais: 10 reaproveitados sem alteração, 14 modernizados, 4 divididos em módulos, 38 legado necessário, 7 substituídos, 2 duplicados, 22 sem uso comprovado (FTI antiga), 33 candidatos à remoção.
- Uso medido por alcançabilidade a partir das entradas (incluindo import dinâmico das rotas) e conferido pelo mapa do build: os 62 arquivos fora de uso (4.571 linhas) não entram no pacote publicado. As 32 funções originais continuam exportadas. 13 dos 16 erros antigos de TypeScript estão nesses arquivos.
- Nada excluído. Achado de integração: a cadeia não contém a `main` atual; o merge simulado é limpo e mantém o Node 22.
- Próximo passo (na época): aprovação da LEGACY-2 (remover 33 candidatos + 2 duplicatas + 5 substituídos, com regressão antes e depois); em paralelo, CONT-4 (fluxo fiscal sem emissão), E5, UX-4, FTI, E6, E7.

## Atualização anterior: 28/12/2026, CONT-3

**CONT-3, agenda e lembretes (28/12/2026)**: branch `claude/cont-3-agenda` (base: CONT-2b). Detalhes: `docs/agenda-lembretes.md`.
- Auditoria: a recusa no servidor (candidatura e assinatura), o limite de 10 e "seleção não reserva" já existiam desde a CONT-1. Faltava o aviso no feed, os lembretes e as preferências.
- Feeds de ajudante e de motorista sem veículo: vaga que choca com um contrato confirmado (de qualquer das duas modalidades) continua no feed com o aviso, a data e os dois horários, sem "Tenho interesse". Aviso quando há 10 contratos em andamento. Próximos 7 dias de trabalho no histórico.
- Lembretes agendados a cada 15 min: véspera, turno (2 h antes, sem entrada), PIN do dia para a empresa, ponto de chegada sem marcar, saída esquecida, contrato aguardando assinatura (empresa e profissional). Nunca repete (registro criado antes do envio). Janelas provisórias.
- Preferências em `/conta`: três categorias e horário de silêncio (adia, não descarta). Avisos imediatos e Fretes não mudam.
- Exports: 83 (2 funções novas; o deploy cria, não apaga nenhuma). Regras do Firestore sem mudança.
- Testes: unitários 482, regras 82, funções 59, integração 142, PWA 11, type-check e build ok, homologação pelas telas 31/31.
- Próximo passo (na época): LEGACY-1, depois CONT-4, E5, UX-4, FTI, E6, E7.

## Atualização anterior: 28/12/2026, CONT-2b

**CONT-2b, limpeza automática do trajeto (28/12/2026)**: branch `claude/cont-2b-limpeza-trajeto` (base: CONT-2). Detalhes: `docs/presenca.md`, seção 5.1.
- Função agendada `limparDeslocamentosVencidos` (a cada 15 min) apaga posição e distância dos trajetos com mais de 4 h, sem depender de a pessoa voltar ao app; ficam só os horários e quem encerrou. Índice próprio `deslocamentos_ativos` (sem coordenada, fechado ao app) evita índice novo no painel.
- Entrada e saída (evidência do contrato) nunca são tocadas. Repetir é seguro; registro com defeito não trava os outros; a exclusão de conta apaga o índice.
- Exports: 81 (o deploy cria a função agendada; usa o mesmo Cloud Scheduler dos watchdogs). Regras sem mudança.
- Próximo passo (na época): CONT-3, depois LEGACY-1, CONT-4, E5.

## Atualização anterior: 28/12/2026, CONT-2

**CONT-2, presença comprovada (28/12/2026)**: branch `claude/cont-2-presenca` (base: CONT-1). Detalhes: `docs/presenca.md`.
- Lacuna encontrada e corrigida: o raio era medido até o centro da cidade (ajudante) ou até nenhum ponto (motorista). Agora a empresa marca o **ponto de chegada** da vaga (pelo endereço ou estando no local).
- Entrada: foto obrigatória + localização precisa (≤ 150 m) a até 300 m do ponto + PIN do dia gerado pela empresa (individual, 2 h, uso único, 5 tentativas, só hash no banco). Saída: localização precisa obrigatória; longe do ponto registra com alerta.
- "Estou a caminho": opcional, com a tela aberta, até a chegada ou 4 h; a empresa recebe um aviso e vê a distância; a posição é apagada na chegada, ao parar e na exclusão de conta.
- Painel da empresa: PIN do dia, "a caminho", PIN conferido, fora do raio, foto, distância. Conclusão: todos os dias ou exceção (CONT-1).
- 3 funções novas (exports: 80; o deploy cria, não apaga nenhuma). Regras do Firestore sem mudança (o PIN fica numa subcoleção sem regra, logo fechada).
- Parâmetros (300 m, 150 m, 2 h, 5 tentativas, 4 h) **provisórios**: dependem de medição em campo. PIN de saída avaliado e não exigido (ver `docs/presenca.md`, seção 4).
- Testes: unitários 458, regras 82, funções 59, integração 130, type-check e build ok, homologação pelas telas 29/29 (ajudante e motorista sem veículo, profissional e empresa, positivos e negativos).
- Próximo passo (na época): CONT-3 (conflito de agenda visível no feed e lembretes), depois fluxo fiscal sem emissão (CONT-4), notificações (som/vibração no limite do PWA), auditoria Maps/Routes; Firebase de homologação, inventário do código antigo, E5. Merges: #8 em diante, um por vez, com autorização.

## Atualização anterior: 27/12/2026, CONT-1

**CONT-1, contrato digital (27/12/2026)**: branch `claude/cont-1-contrato-digital` (base: FEED-2). Detalhes: `docs/contrato-digital.md`.
- Seleção gera o contrato em PDF (número único, todas as cláusulas, hash SHA-256); empresa assina, depois o profissional; só então a contratação fica confirmada. Recusa, prazo de assinatura, aditivo com versão nova, agenda com limite de 10 contratos e sem conflito de horário, tudo no servidor.
- Conclusão passa a exigir todos os dias do contrato ou exceção justificada e auditada.
- PDF do contrato guardado na exclusão de conta.
- 4 funções novas (exports: 77; o deploy da `main` cria, não apaga nenhuma). Regras do Firestore sem mudança.
- Testes: unitários 444, regras 82, funções 59, integração 123, type-check e build ok, homologação pelas telas 19/19.
- Validade jurídica da assinatura **não** declarada: precisa do jurídico antes da produção.
- Próximo passo (na época): CONT-2 (foto obrigatória, PIN da empresa, raio de proximidade, "Estou a caminho"), depois agenda no feed, fluxo fiscal (sem emissão), auditoria Maps/Routes, notificações; Firebase de homologação, inventário do código antigo, E5. Merges: #8 em diante, um por vez, com autorização.

## Atualização anterior: 27/12/2026, FEED-2

**FEED-2, reputação e preferências (27/12/2026)**: branch `claude/feed-2-reputacao-perfil` (base: FEED-1).
- Nota da empresa (média e quantidade) no cartão e no detalhe dos feeds de ajudante e de motorista sem veículo; nota do profissional na lista de candidatos da empresa. Função nova `resumoReputacao` (exports: 73; o deploy da `main` cria a função, não apaga nenhuma). A coleção `reputacao` continua fechada ao app; nenhum comentário nem autor sai.
- Perfil do prestador: turno (só de dia, só à noite, tanto faz), duração (curtinho 1–7, curto 8–15, médio 16–25, longo 26+, tanto faz) e feriados. Opcionais no servidor: perfis antigos continuam válidos. No feed, "Combina com você" só destaca.
- Lista "Seu perfil: N de 7" (o que falta), sem mudar a elegibilidade.
- Filtro de duração dos dois feeds com as mesmas faixas da preferência.
- Ainda não feito da especificação de preferências: refeição "marmita" e distância por rota (Routes API, depende do painel do Google e de custo).
- Testes: unitários 430, regras 82, funções 59, integração 118, type-check e build ok, homologação 18/18, capturas de celular e computador sem erro de página.
- Próximo passo (na época): auditoria e classificação da especificação mestra (contrato digital, agenda e limite de 10, PIN de entrada, conclusão com todos os dias, fiscal) e o desenho do contrato digital; depois Firebase de homologação, inventário do código antigo, E5. Merges: #8 em diante, um por vez, com autorização.

## Atualização anterior: 27/12/2026, auditoria Fretebras e FEED-1

**Auditoria Fretebras × PX × FRETOGO (27/12/2026)**: `docs/auditoria-referencias-feeds.md`, branch `claude/auditoria-fretebras-feeds` (base: E4-2), só documentação.
- O que contém: a sequência completa do transportador e da empresa na Fretebras, separando o OBSERVADO no site público do DESCRITO em loja e imprensa; a matriz por feed (ajudante, motorista sem veículo, transportador, área da empresa); a arquitetura definitiva dos três feeds; o plano FEED-1, FEED-2, UX-4 e F-Mural.
- Ficou sem leitura nesta sessão (endereços fora da rede liberada): a central de ajuda (`fretebras2.zendesk.com`), `/veiculos` e os planos.
- Auditoria da PX na conta do responsável: ainda depende de um computador conectado (Remote Control ou Claude in Chrome).

**FEED-1, filtros dos feeds de Serviços (27/12/2026)**: branch `claude/feed-1-servicos` (base: auditoria).
- Vaga de ajudante com segmento da operação e esforço físico. O servidor aceita sem os dois (gravados como `null`), então vagas antigas e o app antigo continuam funcionando; a tela da empresa pede os dois.
- Feed do ajudante: segmento e esforço no cartão e no detalhe, e "Mais filtros" (turno, duração, segmento, esforço).
- Feed do motorista sem veículo: filtro por veículo (as 7 categorias), turno e duração.
- Regras puras em `src/lib/feedOportunidades.ts` (`faixaDoTurno`, `noTurno`, `naDuracao`).
- Nada muda em Fretes, regras do Firestore, exports (72) ou cobrança.
- Testes: unitários 426, regras 82, funções 59, integração 118, type-check e build ok, homologação pelas telas 18/18.
- Próximo passo (na época): FEED-2 (nota da empresa no detalhe e do profissional na lista de candidatos, turno e duração preferidos no perfil, completude do perfil). Em seguida: Firebase de homologação, inventário do código antigo, E5. Merges: #8 em diante, um por vez, com autorização.

## Atualização anterior: 27/12/2026, E4-2

**PR #7 mesclado (27/12/2026, `8e691db`)**: Functions sem mudança (40 "Skipped", nenhuma apagada); Vercel READY; domínio com o manifesto `fretogo-app-v2` (`start_url` `/inicio`), `/sw.js` ativo e sem aviso de nova versão em `/cliente`; rotas antigas sem erro.

**E4-2, histórico e exclusão de conta (27/12/2026)**: branch `claude/e4-2-historico-lgpd` (base: E4-1).
- Histórico: `/vagas/ajudante/contratos`, `/vagas/motorista/contratos` (cada um só a sua modalidade) e `/empresa/:orgId/contratos` (filtro Todos/Ajudantes/Motoristas, painel do contrato com presença, foto, conclusão e avaliação). Cartão "Contratos" no painel e no menu da empresa.
- Exclusão de conta (LGPD): `/conta` (link no `/inicio`) com a frase `EXCLUIR`, motivo opcional, impedimentos e cancelamento; fila na Torre (aba Frota) com exclusão confirmada ou recusa com motivo. 4 funções novas (72). Detalhes do que é apagado, anonimizado e guardado: `CLAUDE.md`, seção E4-2.
- Regras: `solicitacoes_exclusao/{uid}` (pessoa e Torre leem; só o servidor grava). Nada publicado.
- Contratos cancelados: o servidor grava `statusAnterior` ao cancelar a vaga ou na desistência; o histórico mostra a seção "Cancelados" com quem encerrou.
- Homologação pelas telas (`scripts/demo-homologacao.mjs`): 18/18 etapas dos cinco perfis (`docs/homologacao-automatizada.md`).
- Testes: unitários 422, regras 82, funções 59, integração 117 (4 novos da exclusão, com controle negativo: sem a checagem de impedimentos o teste falha), PWA 11, type-check e build ok. Tour: 30 telas no celular e 30 no computador, sem erro de página.
- Pendente de validação jurídica: prazo de guarda de fretes e pagamentos; apagar ou não `motoristas_cadastros` de quem pede exclusão (hoje fica retido e a Torre é avisada).
- **Próximo passo exato:** homologação automatizada da plataforma inteira no demo; preparação do Firebase de homologação; relatório de situação e inventário do código antigo; depois E5. Merges: #8 em diante, um por vez, com autorização.

## Atualização anterior: 27/12/2026, E4-1

**E4-1, "Meu contrato" (27/12/2026)**: branch `claude/e4-1-meu-contrato` (base: PR #37, UX-3).
- O contrato é a própria candidatura confirmada (sem coleção paralela). Vale igual para ajudante e motorista sem veículo; Fretes não muda.
- Servidor: `functions/lib/contratos.js` (regras puras) e `functions/modulos/contratos.js` com `registrarPresenca`, `lerFotoPresenca`, `concluirContratacao` e `avaliarContratacao` (68 exports).
  - Entrada e saída com a hora do servidor (fuso de São Paulo). A entrada abre 2 h antes do turno e fecha no fim dele; só nos dias de trabalho da vaga; uma entrada e uma saída por dia.
  - Foto e localização são opcionais: negar a permissão não impede o trabalho. A foto vai privada para `contratos/{vagaId}/{uid}/` (Admin SDK, sem link público); só o profissional, a empresa da vaga e a Torre a abrem, por função. A distância até o endereço exato é calculada no servidor.
  - Depois do primeiro dia registrado, o profissional não desiste pelo app: fala com a empresa.
  - Concluir: só a empresa (papel que publica e capacidade da modalidade), com pelo menos um dia completo. Avaliação de 1 a 5, uma vez por lado, depois da conclusão; soma em `reputacao/` (fechada ao app).
- Regras: `candidaturas/{id}/presencas/{dia}` legível pela pessoa, pela empresa da vaga e pela Torre (conferido na candidatura); `reputacao` fechada. Nada publicado.
- App: `/vagas/ajudante/contrato/:vagaId` e `/vagas/motorista/contrato/:vagaId` (mantêm o menu da atividade); "Abrir meu contrato" na aba de candidaturas; na empresa, cada contratado mostra os dias, a distância (alerta acima de 500 m), "Ver foto", "Concluir serviço" com confirmação e a avaliação.
- Demo: a semente cria um contrato confirmado com a entrada de hoje e uma foto de exemplo desenhada (`scripts/demo-foto-presenca.jpg`); o tour captura o contrato e os candidatos da empresa.
- Testes: unitários 406, regras 81, funções 59, integração 113 (3 novos do ciclo completo), PWA 11, type-check e build ok. Tour: 24 telas, sem erro de página.
- Limitações: a vaga não muda de estado com a presença ou a conclusão (continua "preenchida" ou "aberta"); sem valores nem pagamento (E5); a exclusão de conta (LGPD) fica na E4-2.
- **Próximo passo exato:** com autorização, merge do PR #7. Em paralelo, E4-2 (histórico e situação dos contratos, exclusão de conta pela fila da Torre) e o inventário do código antigo.

**Merge do PR #6, etapa 1.2 (27/12/2026)**: `main` em `1ef8f2a`. Functions sem mudança (40, nenhuma apagada), Vercel READY, domínio conferido (rotas antigas e retorno do Mercado Pago intactos). PR #7 atualizado com a `main` e esperando autorização.

### Antes (UX-3)

**UX-3, áreas logadas no novo padrão (27/12/2026)**: branch `claude/ux-3-areas-logadas` (base: PR #36, E4-0).
- Casca única das áreas da conta (`AreaLogada`) com menu inferior por atividade (`menuDaArea`, `src/lib/navegacaoConta.ts`).
- Tema claro com as cores da logo em todas as telas novas (`src/pages/empresa/ui.tsx` reescrito com a mesma API, mais 23 telas ajustadas). `/cliente`, `/motorista` e `/admin` não mudaram.
- FTI só nas rotas antigas; `/inicio` com a atividade principal primeiro.
- Feeds do ajudante e do motorista sem veículo no padrão da PX: abas (oportunidades e candidaturas), filtros rápidos por data, ordem e atividade ou estado, cartão resumido e detalhe em tela cheia com o botão "Tenho interesse" fixo. Componentes em `src/components/oportunidades/Feed.tsx`, regras em `src/lib/feedOportunidades.ts`.
- Nada mudou em Functions, regras, pagamentos ou dados.
- Testes: unitários 391, regras 80, funções 59, integração 110, PWA 11, type-check e build ok. Tour visual: 22 telas abertas, sem erro de página.
- **Próximo passo exato:** com autorização, merge do PR #6 (já atualizado com a `main` e revalidado). Depois, E4 operacional ("Meu contrato": confirmação, check-in e check-out, conclusão e avaliação).

**E4-0, ambiente de demonstração (27/12/2026)**: branch `claude/e4-demo-local` (base: PR #34).
- `npm run demo` sobe os emuladores com os dados fictícios dos 5 perfis; `scripts/demo-tour.mjs` gera as capturas.
- Corrigido o X5 (`/motorista` carregando para sempre quando a leitura do cadastro falha).
- Testes: unitários 368, regras 80, funções 59, integração 110, PWA 11, type-check e build ok.
- Achados de experiência X1 a X6 e caminho revisado: `FRETOGO_PLANO_UNICO.md` §1.8 e §1.9.
- **Próximo passo exato:** com autorização, merge do PR #6. Em paralelo, UX-3 começando pelo profissional.

**Merge do PR #5, etapa 1.1, primeiro do Grupo 2 (27/12/2026)**: `main` em `fe63d59`.
- **Functions:** 40 publicadas (8 novas: `registrarUsuario`, `criarOrganizacao`, `atualizarOrganizacao`, `adicionarMembroOrganizacao`, `alterarMembroOrganizacao`, `salvarPerfilPrestador`, `solicitarVerificacao`, `decidirVerificacao`), nenhuma excluída.
- **Vercel:** READY.
- **Testes:** unitários 37/37, regras 62/62, funções 26/26, integração 39/39, type-check e build ok.
- **Regras:** o `firestore.rules` da `main` ganhou `usuarios`, `organizacoes` (+ `membros`), `organizacoes_documentos`, `prestadores`, `verificacoes` e `auditoria_cadastro`, todas fechadas para gravação pelo app. Nada foi publicado; em produção continua o bloqueio total. As funções novas gravam pelo servidor e funcionam mesmo com o bloqueio. Ler `usuarios/{uid}` pelo app (necessário no `/inicio` do PR #6) só funciona depois da publicação; até lá, o app trata a conta como `indisponivel` e mostra os atalhos antigos.
- **Telas:** o PR #5 não tem telas (camada de dados). As primeiras telas do Grupo 2 vêm no PR #6 (`/entrar` e `/inicio`).
- **Próximo:** PR #6, com autorização.

**Diagnóstico pós-Grupo 1 (27/12/2026):** auditoria das regras, telas da PX × FRETOGO e sequência até o lançamento estão no `FRETOGO_PLANO_UNICO.md`, §1.5 a §1.7.
- **Próximo passo exato:** com a aprovação do responsável, R0 (publicar as regras da `main`) e o Grupo 2, um PR por vez, começando pelo #5.
- Nenhuma regra foi publicada, nenhuma permissão foi concedida e não houve merge desde o #4.

**Merge do PR #4, que conclui o Grupo 1 (27/12/2026)**: `main` em `47855b4`.
- **Vercel:** READY.
- **Functions:** 32 atualizadas, nenhuma excluída.
- **Endpoints:** `/api/pagamento` e `/api/reembolso` recusam sem login (401) e com token falso (401). Nenhuma cobrança nem reembolso foi feito.
- **Testes na `main`:** unitários 22/22, regras 52/52, funções 26/26, integração 21/21, type-check e build ok.
- **Torre e QA:** iguais nas quatro camadas (Functions, `/api`, app e regras): claim `admin`/`isQA` **ou** o identificador antigo durante a transição. A Torre atual, que não tem o claim, continua entrando pelo identificador antigo, como antes. Nenhum claim foi concedido.
- **A1, A2 e A3 continuam em produção**, como já estavam antes. Os testes `it.fails` confirmam que o defeito ainda existe; a correção vem no PR #11 (Grupo 2).
- **Pendente:**
  - publicar as regras, com aprovação específica (hoje o app não lê o Firestore);
  - conceder `admin` à Torre e `isQA` ao QA, com aprovação;
  - homologar com aparelho;
  - Grupo 2, com autorização.

**Homologação do PR #3 no emulador (27/12/2026)**: cenário único, sobre a `main` em `c8e850a`, com dados fictícios. 3 de 3 passaram.

| Item | Resultado |
|---|---|
| Publicação | `criarFreteB2B` cria o frete em `aguardando_pagamento` (o pagamento aprovado foi simulado no emulador) |
| PIN | PIN de coleta de 4 dígitos e 2 PINs de entrega em `secrets/pins`, fora do documento público |
| Categoria e peso | Moto em frete de carro: recusado (`categoria_incompativel`). Carro com 5.000 kg: recusado (`peso_excedido`). Carro com 50 kg: aceito, e o PIN é mantido |
| PIN de coleta | Não pula para o transporte sem PIN. PIN antes da foto: recusado. Outro motorista: recusado. PIN errado: "Restam 2 tentativas". PIN certo: `em_transporte`, tentativas zeradas, PIN consumido |
| Ofertas vencidas | Vencida → `sem_motorista`; ainda válida e já aceita continuam iguais |
| Exceções da Torre | Sem foto, ou pedida por outro motorista: recusada. Do motorista da viagem: fica pendente, e o status não muda. Aprovação por quem não é Torre: recusada. Pela Torre: `em_transporte`. Três PINs errados bloqueiam a viagem, inclusive o PIN certo, e só a Torre desbloqueia |

**Falta homologar fora do emulador:**
- o pagamento real de ponta a ponta (webhook do Mercado Pago);
- o app do motorista e do cliente no celular (telas, GPS, câmera e upload da foto no Storage);
- o despacho automático por gatilho;
- o watchdog agendado em produção;
- tudo isso depende de regras do Firestore que deixem o app ler e gravar.

**⚠ Regras em produção:** com as regras publicadas bloqueando tudo, as telas que leem o Firestore direto (feed do motorista, acompanhamento do cliente, chat, Torre) não funcionam para ninguém, embora as funções do servidor continuem rodando. O caminho é publicar o `firestore.rules` da `main` (PR #2, já mesclado), o que depende da sua aprovação específica.

**Merge do PR #3 (27/12/2026)**: `main` em `c8e850a`.
- **Functions:** as 32 foram publicadas com as correções da etapa 0.3, sem exclusão.
- **Vercel:** READY; `/`, `/cliente`, `/motorista` e `/admin` carregam.
- **Testes na `main`:** funções 24/24, unitários 15/15, regras 46/46, type-check e build ok.
- **Falta validar em produção** (responsável, com conta de QA):
  - um frete de teste nasce com PIN de coleta;
  - o motorista aceita só na própria categoria e dentro do peso;
  - um pedido "sem PIN" fica esperando a Torre;
  - o log da função `watchdogOfertasExpiradas` no Console roda a cada minuto sem erro de índice.
- **Regras:** não publicadas.
- **Próximo:** PR #4, com a sua autorização.

**Merge do PR #2 (27/12/2026)**: `main` em `8116b25`.
- **Vercel:** produção READY.
- **Functions:** nenhuma mudou.
- **Regras do Firestore:** **não publicadas**. As regras novas (F1, F4, F5) estão só no código, e a publicação espera aprovação específica.
- **Firestore em produção:** sem login, recusa leitura (403). O sinal F-REGRAS da auditoria de 26/12 não se repetiu numa leitura de lista.
- **Testes na `main`:** type-check sem erro novo, build ok, unitários 2/2, regras 46/46.
- **Próximo:** PR #3, com a sua autorização.

**Merge do PR #35 (27/12/2026)**: `main` em `9aa6171`.
- **Cloud Functions:** publicadas pela primeira vez desde 12/10, com as 32 funções no Node 22 e nenhuma exclusão.
- **Vercel:** produção READY.
- **Domínio:** `/`, `/cliente`, `/motorista`, `/admin`, o manifesto e o `sw.js` respondem 200, e as telas carregam sem erro de código.
- **Próximo:** PR #2 (trocar a base para `main` e mesclar), com a sua autorização. As regras continuam sem publicar.

**Merge do PR #1 (26/12/2026)**: mesclado na `main` com merge commit, `c3477a2`.
- **Vercel:** produção READY, com as páginas `/`, `/cliente`, `/motorista` e `/admin` funcionando.
- **Cloud Functions:** o deploy **falhou antes de enviar qualquer função**, com o erro "Runtime Node.js 20 was decommissioned on 2026-10-30". Produção segue com as funções de 12/10.
- **Correção:** PR #35 (Node 22), a mesclar antes do #3. Até lá, nenhum deploy de funções passa, nem de mudanças na `main` antiga.
- **Próximo:** PR #2 (só regras no código e o selo do chat; não depende das funções) ou PR #35, conforme a sua autorização.

**Verificações do Grupo 1 (responsável, 26/12/2026)**: categorias OK (16 aprovados, nenhum impedido), Torre sem `admin` mas coberta pelo acesso antigo do PR #4, índice do watchdog ativo, regras publicadas bloqueando, com o texto ainda a comparar. **O Grupo 1 está liberado tecnicamente; os merges esperam a sua ordem.** Visão por perfil e plano com validações: `FRETOGO_PLANO_UNICO.md` §1.2 a §1.4.

**Auditoria da Vercel pela API (26/12/2026)**: projeto `fretogo`, produção = `main`, último deploy de produção `2fb04e7` (12/10), domínios verificados, 34 Previews (33 READY). Achados V1 a V4 e o sinal F-REGRAS em `FRETOGO_PLANO_UNICO.md` §1.1. As consultas do Grupo 1 continuam pendentes (sem login do Google nesta sessão); nenhum merge foi feito.

**Leia primeiro `docs/FRETOGO_PLANO_UNICO.md`.** Situação conferida: a `main` continua em `2fb04e7`, os 34 PRs seguem abertos, sem conflito, com CI verde (o #20 falha na Vercel de propósito), e o domínio ainda serve o build antigo. Termos da PX reconferidos sem mudança; a Fretebras bloqueou a leitura automatizada. A E4 não começou. **Próximo passo exato**: sua autorização para o Grupo 1 (#1 a #4) ou para iniciar a E4 nas branches.

## 23/12/2026, fase E3 (T9 concluída; E3 completa)

**Diagnóstico do domínio oficial (23/12/2026, antes da E4; detalhes em `docs/integracao.md`, seção 0)**
- `www.fretogo.com.br` mostra a versão antiga porque nenhum dos 34 PRs foi mesclado. A produção da Vercel é a `main`, no commit `2fb04e7` (12/10/2026).
- O domínio está no projeto certo (`fretogo`, Root Directory `fretemax-projeto-final`) e `fretogo.com.br` redireciona para `www`. O repositório tem uma aplicação só.
- A versão nova é a `28201b2` (PR #34), com Preview pronto. O processo para no merge para a `main`, que depende da autorização do responsável, na ordem dos grupos da `integracao.md`, seção 5 (agora com os Grupos 6 e 7 para os PRs #24 a #34).
- As 32 Functions da produção continuam entre as 64 da versão nova.
- A E4 não começou.

**T9 (PR #34, empilhado sobre o #33)**: vagas de ajudante (mercado de Serviços) de ponta a ponta até a seleção e a tela "Publicar oportunidade" com as três modalidades (I6 resolvida).
- Cadastro do ajudante: o perfil de prestador da etapa 1.4 (`/perfil/prestador`: atividades, região com coordenada, raio, disponibilidade por dia e horário, transporte, alimentação, autônomo ou por empresa prestadora, documentos e análise da Torre). Nada novo no cadastro; nada de motorista nem de frota foi tocado.
- Servidor:
  - `functions/lib/vagas-ajudante.js`: validação da vaga (título, atividades da lista de `FUNCOES_PRESTADOR`, 1 a 50 ajudantes, cidade/UF com coordenada, endereço e contato só no privado, datas até 1 ano, dias da semana, turno no mesmo dia, alimentação, transporte, EPIs e se a empresa fornece, requisitos, diária de R$ 30 a R$ 3.000) e `motivoDeInelegibilidadeAjudante` (cadastro aprovado pela Torre, alguma atividade em comum, dentro do raio declarado e disponível no turno em todos os dias da semana da vaga).
  - Remuneração por diária só informativa: `remuneracao {forma 'diaria', valorDiaria, porProfissional, totalEstimado, cobranca 'nenhuma'}`. Sem taxa, cobrança nem pagamento (E5, CM3 a CM5); qualquer campo de taxa no pedido é recusado.
  - `functions/modulos/vagas-ajudante.js` (5 Functions novas, exports de 59 para 64): `publicarVagaAjudante`, `cancelarVagaAjudante`, `candidatarVagaAjudante`, `decidirCandidaturaAjudante`, `responderCandidaturaAjudante`. Mesmo modelo da T5 (`vagas` com `tipo 'ajudante'` e `atividadeExigida 'prestador'`, `candidaturas/{vagaId}_{uid}`, estados de `contratacoes.js`), com `contrataAjudante` e `operacoes.publicar`. No público só a coordenada com 2 casas; a exata fica em `privado/local`. A empresa vê só o resumo do candidato (nome, atividades, cidade, distância, preferências, autônomo ou por empresa), nunca CPF nem documentos.
  - As Functions de motorista não reconhecem vaga de ajudante e vice-versa (teste). `firestore.rules` não mudou: o feed já exige a atividade da pessoa.
- Telas:
  - `/empresa/:orgId/publicar` ("Publicar oportunidade"): três cartões (Publicar frete → `/cliente?org=`, Contratar motorista sem veículo → `/empresa/:id/vagas`, Solicitar ajudantes → `/empresa/:id/ajudantes`), cada um dizendo quem vê; sem a opção ou sem papel, aparece o motivo e, para quem edita a empresa, "Ativar nos dados da empresa". Regra em `opcoesDePublicacao` (`src/lib/empresa.ts`).
  - `/empresa/:orgId/ajudantes` ("Solicitar ajudantes"): formulário próprio (atividades, quantidade, local com "Confirmar localização da cidade", datas, dias da semana, turno, alimentação, transporte, EPIs, requisitos, diária com resumo de dias, valor por ajudante e total da equipe, aviso de que a taxa vem depois), lista de serviços, candidatos, selecionar, não selecionar, cancelar com confirmação; financeiro só consulta.
  - `/vagas/ajudante` (feed exclusivo do ajudante): diária, quanto recebe no período, distância, turno e dias, alimentação, transporte, EPIs; filtro por atividade e "só os que posso"; motivo quando não pode; "Tenho interesse"; minhas candidaturas; confirmar; desistir com confirmação; endereço depois da seleção.
  - Painel: cartão novo "Publicar oportunidade" e "Solicitar ajudantes" deixou de ser "Em breve". `/inicio`: "Encontrar serviços" (prestador) e "Solicitar ajudantes" (empresa) passaram a funcionar.
  - App: `src/lib/vagasAjudante.ts` (cópia das regras), `src/context/ajudantesContexto.ts` e `src/services/ajudantesService.ts`, separados dos de motorista.
- Testes: integração 4 novos (110/110), unitários 15 novos (364/364; 9 antigos atualizados porque "Em breve" virou disponível e entrou o cartão novo), regras 1 novo (80/80), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: desligar a conferência do raio faz 1 teste unitário e 1 de integração falharem.
- Limitações: sem cobrança, taxa e pagamento (E5); sem contrato, check-in, conclusão e avaliação (E4); empresa prestadora ainda não indica a equipe dela para um serviço (`prestaServico`, "Prestar serviços" continua "Em breve"); a coordenada da cidade usa o Google Maps (mesma busca do perfil do prestador); push só se houver aparelho. As 5 Functions só chegam à produção depois do merge.

**T6 (PR #33, empilhado sobre o #32)**: "Fretes para minha frota" (empresa com frota própria no mercado de Fretes) e conferência da arquitetura contra a visão completa (`arquitetura-mercados.md`, seção 5: incompatibilidades I1 a I7 e correções propostas).
- Servidor:
  - `functions/lib/fretes-frota.js`: frete aberto (as mesmas condições do aceite atual: disponível, pago, sem reembolso, sem motorista, oferta válida), veículo compatível (aprovado, em uso, tabela do aceite `regras-operacionais.js` e capacidade cadastrada), motorista apto (vínculo ativo, CNH declarada que atende a exigida e não vencida) e o resumo do frete sem contato, documento nem PIN do cliente.
  - `functions/modulos/fretes-frota.js` (2 Functions novas, exports de 57 para 59): `listarFretesParaFrota` (qualquer membro ativo de empresa com `prestaFrete`; ignora QA, fretes da própria empresa e incompatíveis) e `atenderFreteComFrota` (dono, gestor e operador; empresa aprovada pela Torre e não suspensa). O aceite roda numa transação e grava os **mesmos campos** do aceite do autônomo (`alterarStatusOperacionalMotorista`), com veículo e placa da frota, mais `frota` (empresa, veículo, motorista, quem designou, `repasse: 'a_definir'`). Idempotente; quem aceita primeiro leva (frota ou autônomo).
  - A viagem segue no app atual do motorista (`/motorista`: PIN, GPS, entrega), por isso ele precisa ter o cadastro de motorista aprovado (`motoristas_cadastros`, incompatibilidade I1, correção na E4). Preço, comissão, pagamento, despacho e liquidação não mudaram.
  - Regras: membro ativo da empresa da frota lê o frete que atende (`frete.frota.organizacaoId`); os PINs continuam fechados.
- Tela: `/empresa/:orgId/fretes-frota` (lista com rota, categoria, peso, distância, carga, coleta e valor do transportador; escolher veículo compatível e motorista com CNH válida para ele; aceitar com confirmação; estados vazio, erro, empresa não aprovada, financeiro só consulta). Painel e `/inicio`: "Fretes para minha frota" deixou de ser "Em breve".
- Testes: integração 6 novos (106/106), unitários 7 novos (349/349), regras 1 novo (79/79), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: desligar a conferência da CNH do motorista faz 1 teste unitário e 1 de integração falharem.
- Limitações: quem recebe o repasse do frete da frota é a decisão CM8 (até lá a Torre confere antes de pagar); o motorista da frota ainda precisa do cadastro de transportador (I1, E4); sem proposta nem contraoferta (mural, fase 2); sem piso ANTT (I4, CM9). As 2 Functions e a regra nova só chegam à produção depois do merge e da publicação manual das regras.

**T5 (PR #32, empilhado sobre o #31)**: motorista sem veículo, vagas de motorista, feed exclusivo, candidaturas e seleção. Sem valores nem taxas (fase E5).
- Servidor:
  - `functions/lib/vagas-motorista.js`: validação do perfil (CNH com B, C, D ou E, validade, EAR, experiência, as 7 categorias já dirigidas, região, distância, dias), validação da vaga (título, veículo da frota ou descrito, cidade/UF, endereço, datas até 1 ano, horário, 1 a 50 motoristas, experiência mínima, EAR) e `motivoDeInelegibilidade` (cadastro aprovado, CNH conferida pela Torre, CNH válida até o fim da vaga, categoria que atende a exigida, EAR, experiência).
  - `functions/modulos/vagas.js` (6 Functions novas, exports de 51 para 57): `salvarPerfilMotoristaSemVeiculo`, `publicarVagaMotorista`, `cancelarVagaMotorista`, `candidatarVagaMotorista`, `decidirCandidaturaMotorista`, `responderCandidaturaMotorista`.
  - Cadastro em `motoristas_sem_veiculo/{uid}` (regras: só a pessoa e a Torre leem; ninguém grava pelo app) e atividade `usuarios.atividades.motoristaSemVeiculo`. A foto da CNH (tipo de documento novo `cnh`) vai para a fila de `verificacoes` (`alvo.tipo = 'motoristaSemVeiculo'`); `decidirVerificacao` aprova ou recusa e só a aprovação marca `cnh.conferida`. Mudar categoria, validade ou EAR, ou reenviar depois de recusa, exige foto nova e volta para análise; mudar região, dias ou experiência, não.
  - Vaga: CNH exigida e exame toxicológico calculados pelo servidor (`habilitacao.js`, o mesmo da T4). Veículo da frota só se aprovado e em uso, com os dados técnicos copiados da frota. Endereço e contato só em `vagas/{id}/privado/local`.
  - Publicar, selecionar, recusar e cancelar: dono, gestor e operador (`operacoes.publicar`), empresa não suspensa, com `contrataMotorista`. Financeiro só consulta.
  - Candidatura `{vagaId}_{uid}`: uma por pessoa por vaga; quem é da equipe da empresa não se candidata; a empresa vê só o resumo (nome, CNH, EAR, experiência, região, apresentação), nunca CPF nem documentos. Seleção até a quantidade; ao completar, a vaga fica "Preenchida"; desistência de selecionado reabre. Cancelar a vaga encerra as candidaturas ativas. Avisos por push (melhor esforço).
  - Modalidades separadas: `motoristas_cadastros` (transportador) e a frota da T4 (`organizacoes/{id}/motoristas`, `frotasIds`) não são tocados; o feed só mostra vagas com `atividadeExigida == 'motoristaSemVeiculo'`.
- Telas: `/perfil/motorista-sem-veiculo` (cadastro, foto da CNH, situação, motivo da recusa), `/vagas/motorista` (feed com filtro por estado e "só as que posso", motivo quando não pode, "Tenho interesse", minhas candidaturas, confirmar, desistir com confirmação, endereço depois da seleção) e `/empresa/:orgId/vagas` (publicar com prévia da CNH, vagas, candidatos, selecionar, não selecionar, cancelar com confirmação). Painel: "Contratar motorista" deixou de ser "Em breve". `/inicio`: grupo "Motorista sem veículo" e "Motorista para dirigir veículo de empresa" passou a levar ao cadastro. Torre: "Motorista sem veículo" na mesma fila de análise.
- Testes: integração 11 novos (100/100), unitários 15 novos (342/342), regras 2 novos (78/78), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: desligar a conferência da categoria da CNH faz 1 teste unitário e 1 de integração falharem.
- Limitações: sem valores, pagamento e taxa (E5, depende de CM1 a CM7); EAR e D × C dependem do jurídico; sem filtro por distância real (só estado e o raio declarado); push só se houver aparelho registrado; sem contrato, check-in ou avaliação (E4). As 6 Functions e as regras novas só chegam à produção depois do merge e da publicação manual das regras.

**T4 (PR #31, empilhado sobre o #30)**: frota da empresa, veículos e motoristas vinculados.
- Servidor:
  - `functions/lib/habilitacao.js`: CNH exigida calculada pelo veículo (moto → A; articulado → E, ou C se o reboque tiver menos de 6.000 kg informados; PBT acima de 3.500 kg → C; senão B). Quem atende quem: E atende B, C, D, E; C atende B, C; D atende B, D (D × C depende do jurídico). Exame toxicológico para C, D e E.
  - `functions/lib/frota.js`: as 7 categorias com composições e eixos permitidos, placas por composição, carrocerias, validação completa do veículo (o navegador nunca define CNH nem status).
  - `functions/modulos/frota.js` (5 Functions novas, exports de 46 para 51): `salvarVeiculoFrota`, `alterarVeiculoFrota`, `vincularMotoristaFrota`, `alterarVinculoMotoristaFrota`, `responderVinculoFrota`. Exigem `prestaFrete`; cadastro e vínculos só por dono e gestor (`org.editar`).
  - Análise pela Torre: o veículo usa a fila de `verificacoes` (`alvo.tipo = 'veiculo'`) com o CRLV enviado por `enviarDocumentoVerificacao`; `decidirVerificacao` passou a aprovar e recusar veículo. Veículo novo, ou com placa, PBT, capacidade, eixos, carroceria ou RNTRC alterados, volta para `pendente` e exige CRLV novo.
  - `frota_placas/{placa}`: índice do servidor; a mesma placa não fica ativa em duas empresas.
  - Motorista vinculado: convite pelo e-mail de uma conta já registrada; o motorista aceita na própria conta informando categoria e validade da CNH (declarada, ainda não conferida). Pode estar em várias frotas (`usuarios/{uid}.frotasIds`), sem conta duplicada. `motoristas_cadastros` não é tocado.
- Telas: `/empresa/:orgId/frota` (lista, cadastro com prévia da CNH, CRLV, editar, tirar de uso com confirmação), `/empresa/:orgId/motoristas` (convidar, suspender, reativar, desvincular com confirmação, "pode dirigir"), `/perfil/frotas` (aceitar com CNH, recusar, atualizar CNH, sair). Painel: "Minha frota" e "Motoristas da frota" deixaram de ser "Em breve". `/inicio` mostra "Motorista de frota" para quem tem convite ou vínculo. Torre: veículos na mesma fila de análise.
- Regras: `frota_placas` fechado para todos.
- Testes: integração 10 novos (89/89), unitários 18 novos (327/327), regras 1 novo (76/76), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: mudar o limite de PBT da CNH B faz 2 testes falharem.
- Limitações: CNH declarada (a conferência pela Torre entra com o cadastro de motorista sem veículo, T5); a hierarquia D × C depende do jurídico; o convite usa o push do perfil de motorista (se houver aparelho); ainda não há "Fretes para minha frota" (T6). As 5 Functions e a regra nova só chegam à produção depois do merge e da publicação manual das regras.

**T3 (PR #30, empilhado sobre o #29)**: modelo de dados e regras de leitura de frota, vagas e candidaturas. Sem telas e sem Cloud Function nova.
- `functions/lib/contratacoes.js`: tipos de vaga (`motorista` exige a atividade `motoristaSemVeiculo` e a capacidade `contrataMotorista`; `ajudante` exige `prestador` e `contrataAjudante`), estados e transições da vaga e da candidatura, id fixo da candidatura `{vagaId}_{uid}`. Sem valores nem taxas (fase E5).
- `firestore.rules` (só leitura; o app não grava nada disso):
  - `organizacoes/{id}/veiculos`: membro ativo da empresa e Torre.
  - `organizacoes/{id}/motoristas/{uid}`: empresa, o próprio motorista e Torre.
  - `vagas/{id}`: a empresa vê as suas (inclusive rascunho); o profissional vê só as **abertas da própria atividade** (ajudante não vê vaga de motorista e vice-versa). Sem endereço exato.
  - `vagas/{id}/privado/local`: endereço e contato, só empresa e candidato **selecionado ou confirmado**.
  - `candidaturas/{id}`: o candidato vê a sua; a empresa da vaga vê todas; outro candidato não vê.
- Testes: 7 de regras (permitido, negado, isolamento entre empresas, consultas do feed) e 5 unitários. Regras 75/75, unitários 309/309, type-check sem erro novo. Controle negativo: tirar a exigência de atividade do feed faz 2 testes falharem.
- **As regras novas só valem depois de publicadas pelo responsável**, junto com as dos grupos anteriores (`docs/integracao.md`).

**CAD-2 (PR #29, empilhado sobre o #28)**: as três atividades profissionais separadas no `/inicio`.
- "Fretes com meu veículo" (transportador; cadastro atual de `/motorista`, aprovação em `motoristas_cadastros`), "Serviços de ajudante" (`/perfil/prestador`) e, em "Trabalhar com o FRETOGO", o que a pessoa ainda pode ativar: "Transportador com veículo próprio" → `/motorista`, "Motorista para dirigir veículo de empresa" → **Em breve, sem link** (cadastro de CNH na fase E3/E4), "Ajudante em serviços operacionais" → `/perfil/prestador`.
- Os botões de ação continuam com os mesmos nomes e destinos ("Encontrar fretes" → `/motorista`); motorista antigo entra sem refazer nada.
- Arquivo: `src/lib/conta.ts`; testes `conta.test.ts` e `navegacao.test.tsx`. Unitários 304/304, integração 79/79, PWA 11/11, build ok, type-check sem erro novo.

**Critério da E2 no plano mestre**: empresa antiga igual (lida de `papeis × modulos`, testado); empresa nova escolhe capacidades (testado no servidor e na tela); o menu muda sozinho conforme capacidades e atividades (painel, início). Cumprido nos PRs #27, #28 e #29.

**CAD-1 (PR #28, empilhado sobre o #27)**: cadastro da empresa em 4 passos.
- `/empresa/nova`: 1. Empresa (documento e nome), 2. Contato (telefone e endereço), 3. Atividades (capacidades), 4. Revisar. Barra de progresso e "Etapa X de 4".
- "Continuar" só libera com o que é daquele passo; "Voltar" não perde nada. Uma única chamada a `criarOrganizacao` no fim. O rascunho fica só na memória da tela (o CNPJ não vai para o aparelho).
- A edição em Configurações continua numa tela só, com os mesmos campos.
- `?atividade=prestaServico` (ou outras capacidades separadas por vírgula) já marca as opções; o que não é conhecido é ignorado. Os botões "Sou empresa prestadora" e "Cadastrar empresa prestadora" de `/servicos/prestadores` usam isso (`DESTINOS.cadastrarEmpresaPrestadora`, montado por `linkCadastroEmpresa`).
- Arquivos: `FormularioEmpresa.tsx`, `NovaEmpresa.tsx`, `src/lib/capacidades.ts` (`capacidadesDoLink`, `linkCadastroEmpresa`), `conteudoHome.ts`, `ServicosPrestadores.tsx`, testes em `empresa.test.tsx`, `capacidades.test.ts`, `paginas-servicos.test.tsx`.
- Testes: type-check sem erro novo; build ok; unitários 303/303; PWA 11/11. Controle negativo: tirar o bloqueio dos passos faz 4 testes falharem.

**T2 (PR #27)**: capacidades da empresa (ver `CLAUDE.md`, seção "Capacidades da empresa"). Empresa antiga lida de `papeis × modulos`, sem migração; unitários 299, Functions 59, integração 79, regras 68, PWA 11.

## Esperando o responsável
1. **Revisar e mesclar** os PRs empilhados, na ordem de `docs/integracao.md` (nada foi mesclado).
2. **Decisões comerciais** CM1 a CM9 (`modelo-comercial-fretogo.md`), principalmente CM1 (taxa de Fretes por fora) e CM8 (repasse do frete atendido pela frota).
3. **Grupo 1 de merges**: resultado dos dois scripts de leitura (`auditar-categorias-motoristas.mjs` e `permissoes-admin.mjs consultar`) para liberar os PRs #3 e #4.
4. **Google Cloud**: as cinco respostas de `FRETOGO_INTEGRATIONS.md` (APIs ativas, restrições, cotas, faturamento, contestação).
5. **Homologação**: criar o projeto Firebase de homologação e a credencial de teste do Mercado Pago (`FRETOGO_TEST_PLAN.md`), quando chegar a fase E5.

## Próximo passo exato
A E3 está completa (T3, T4, T5, T6, T9). Segue a **E4, ambiente profissional**, com branch nova a partir de `claude/e3-t9-vagas-ajudante`. Primeiro item: **contratação por período** para as vagas de motorista sem veículo e de ajudante: depois da confirmação, contrato com o resumo do que foi combinado, check-in e check-out com horário e local, conclusão confirmada pela empresa e avaliação dos dois lados (I7). Sem valores cobrados nem pagamento: isso fica na E5 e depende de CM3 a CM5.
- Na mesma fase: T6b (o motorista da frota executa o frete com a CNH conferida, sem depender de `motoristas_cadastros`, I1) e a área `/profissional`, que junta as atividades da pessoa.
