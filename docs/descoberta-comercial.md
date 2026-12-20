# FRETOGO: descoberta visual e páginas comerciais (UX-1B)

Complementa `docs/ux-arquitetura.md` (UX-1). Aquele documento cobre as telas do app; este cobre a **entrada pública**: Home, páginas comerciais, cadastro progressivo, cookies e privacidade. Nenhum código foi alterado nesta etapa.

Legenda: **[FATO]** verificado (no código ou navegando) · **[OBSERVADO]** visto no site de referência, sem acesso ao que há por trás · **[PROPOSTA]** recomendação · **[DECISÃO]** depende do responsável pelo produto, do jurídico ou de painel externo.

---

## 1. Navegação realizada na Ajudante PX

Navegação feita em 20/12/2026 com Chromium sem tela (Playwright), em 1366×900, a partir de `https://ajudantepx.com.br/empresas`. Não criei conta, não enviei nenhum formulário e não informei dados. No formulário de demonstração, digitei só um texto sem "@" para ver a validação do navegador; nenhuma requisição de envio saiu da página.

### 1.1 O que foi testado

| Página ou ação | Resultado observado |
|---|---|
| `/empresas` | Cabeçalho fixo com "Para empresas", "Para profissionais", "Sobre nós", "Atendimento", "Blog" e dois botões: "Quero contratar" (contorno) e "Quero ser Ajudante PX" (cheio). Na mesma página, "Quero ser Ajudante PX" aparece com dois destinos: a página `/ajudantes` e o formulário de cadastro. |
| Banner principal | Título em duas linhas, uma frase de apoio e um único botão ("Contratar ajudantes"). Abaixo, uma faixa de cartões de profissionais (foto, nome, função, "CONTRATAR") que se movem sozinhos. |
| "Contratar ajudantes" e "Quero contratar" | **Não levam a cadastro.** Abrem uma janela "Agendar demonstração" em 3 passos. O passo 1 pede e-mail corporativo. Pelos textos do código da página, o passo 2 pede nome, telefone e cargo, e o passo 3 pede empresa e CNPJ, com busca pelo nome. Com e-mail inválido aparece "Digite um e-mail válido." e a janela não avança. O código da página também tem um link de WhatsApp ligado a esse formulário. |
| "CONTRATAR" nos cartões do banner | Não respondeu a clique durante o teste (os cartões estão em movimento). |
| Seções de `/empresas` | Logos de clientes ("Quem já confia"); custo comparado ao CLT; 3 tipos de serviço em cartões com foto; 3 vantagens com número ("até 30% de economia", "até 72 horas", "avaliados"); 5 passos (Cadastre-se e adicione créditos → Especifique → Escolha → Na prática → Finalização: avalie e autorize o pagamento); 14 perguntas frequentes em acordeão; rodapé completo. |
| Perguntas frequentes (empresas) | Abri todas. Informações relevantes: contratação por diária e sob demanda; prestadores não são CLT; verificação de documentos, CNPJ ativo e aptidão física; faturamento consolidado por contrato, com nota fiscal; check-in e check-out em todos os contratos; solicitação e acompanhamento pela "plataforma PX". |
| `/ajudantes` (profissionais) | 4 passos do trabalho (candidatar-se → prestar o serviço → finalizar com checklist → receber por Pix); vantagens; 3 passos para entrar (pré-cadastro → validação e contato da equipe → começar no app); 10 perguntas frequentes. Exige CNPJ ativo (MEI ou outro que emita nota de serviço) e maioridade. O suporte de quem já atua é um assistente dentro do app. Um único app ("Motorista PX") atende motorista e ajudante, com a escolha de atuação dentro dele. |
| Cadastro de ajudante (`cadastro.motoristapx.com.br`) | Primeira tela: nome completo, e-mail, CPF, celular, estado, cidade, "onde conheceu", aceite dos termos e da privacidade, "Avançar", e um botão "Trocar para Motorista PX". A lista de estados não carregou, porque a API deles não está liberada na rede desta sessão. **Não avancei** além dessa tela. |
| `/ajudantes-proximos` | Página de captura por cidade, com mapa (não carregou, por bloqueio de rede) e campos de cidade, "Usar minha localização" e 4 seletores, além dos dias (+1, +5, +10 e +20). Opções dos seletores: **quantidade** (de 1 a 10 até mais de 1000), **operação** (Indoor, Rota, Picking, Itinerante), **atividade** (10 itens: carregar e descarregar, montar, organizar e estrechar pallets, separar, receber, conferir, movimentar estoque, inventário) e **esforço** (médio, alto, muito alto, extra-pesado). Mostra um número de ajudantes disponíveis por cidade e tem uma lista de páginas por cidade, organizada por estado. |
| `/atendimento` | Formulário com nome, e-mail, telefone, tipo de suporte (Empresa, Ajudante, Outro) e mensagem, mais o e-mail de contato. Não enviei. |
| `/conheca-a-px` | Institucional: fundadores, investidores, prêmios, vagas. |
| Aviso de cookies | 4 botões: Recusar, Preferências, Aceitar essenciais, Aceitar todos. As categorias guardadas são essencial, funcional, análise e marketing, com data e hora, no armazenamento local. **Depois de "Recusar", o armazenamento ainda tinha a chave e o cookie da ferramenta de análise.** Não verifiquei se ela envia dados; a lição para o FRETOGO é não carregar nada opcional antes do consentimento. |
| Outros | Link "Ir para o conteúdo principal" (acessibilidade), botão "Voltar ao topo", botão fixo de WhatsApp e um arquivo público para IAs (`/llms-full.txt`). |

### 1.2 O que não foi possível testar

- **Área logada da empresa e o app do profissional:** não há entrada pública. A empresa entra pelo contato comercial e o profissional pelo app. Sem conta de teste autorizada, não acessei.
- **Passos 2 e 3 da demonstração e passos seguintes do cadastro:** exigiriam enviar dados reais.
- **Mapa, lista de estados e scripts de análise:** os servidores deles estão bloqueados pela rede desta sessão.
- **Blog e páginas por cidade:** vistos só como links.
- **Celular:** a navegação foi só em largura de computador.

### 1.3 Padrões que vale adaptar (sem copiar textos, fotos, marca ou cores)

1. **Uma página por público, com um caminho só:** cada página tem uma ação principal, repetida ao fim de cada seção.
2. **Mostrar o processo em passos numerados:** reduz a dúvida de quem nunca usou.
3. **Perguntas frequentes em acordeão, separadas por público.**
4. **Seletores fechados em vez de texto livre:** quantidade, tipo de operação, atividade e esforço. Os quatro conceitos valem para o formulário "Solicitar ajudantes".
5. **Cookies com 4 escolhas e categorias.**
6. **Rodapé com dados legais da empresa, horário de atendimento e links de privacidade e termos.**

### 1.4 Onde o FRETOGO deve ser diferente

| PX | FRETOGO [PROPOSTA] |
|---|---|
| A empresa só entra depois de falar com um vendedor | Cadastro da empresa pelo próprio site (já existe: `/empresa/nova`), com um contato comercial opcional |
| Número de profissionais e economia de 30% em destaque | Só números reais e comprováveis; enquanto não houver, nenhum número |
| Logos de clientes | Só com autorização por escrito |
| Um mercado (serviços) | Dois mercados, com páginas separadas, na mesma conta |
| Cartões de profissionais com nome e foto na página pública | Não expor pessoas reais na página pública (LGPD) |

---

## 2. Mapa de páginas e jornadas

### 2.1 Páginas públicas

| Rota | Página | Público | Situação |
|---|---|---|---|
| `/` | Home principal: apresenta a plataforma e leva ao mercado certo | Todos | EXISTE (`Home.tsx`, 1.180 linhas, tema escuro). Será reconstruída por partes |
| `/fretes` | FRETOGO Fretes, para quem publica carga | Empresas e transportadoras | NOVA |
| `/fretes/motoristas` | FRETOGO Fretes, para quem transporta | Motoristas | NOVA |
| `/servicos` | FRETOGO Serviços, para quem contrata ajudantes | Empresas | NOVA |
| `/servicos/prestadores` | FRETOGO Serviços, para quem presta serviço | Ajudantes e empresas prestadoras | NOVA |
| `/empresas` | Uma conta para os dois mercados | Empresas | NOVA |
| `/ajuda` | Central de ajuda pública (perguntas por público) e contato | Todos | NOVA (UX-6 define o canal humano) |
| `/privacidade`, `/termos`, `/cookies` | Textos legais | Todos | NOVAS, mas o conteúdo depende do jurídico (J6) |

**Por que cinco páginas comerciais e não três:** a Home, Fretes e Serviços são as três experiências pedidas, e cada mercado tem dois públicos com mensagens opostas (quem contrata e quem trabalha). Juntar os dois públicos na mesma página foi o que mais confundiu na Home atual. O cabeçalho de `/fretes` e `/fretes/motoristas` tem uma troca "Para empresas | Para motoristas"; o de `/servicos` e `/servicos/prestadores`, "Para empresas | Para prestadores". `/empresas` é a página "conta única", para quem quer os dois mercados.

### 2.2 Entrada e conta

| Rota | Página | Situação |
|---|---|---|
| `/entrar` | Entrar com Google; depois, cadastro curto | EXISTE (etapa 1.2) |
| `/entrar` (e-mail e senha) | Entrar e criar conta com e-mail e senha | [DECISÃO D-C1]. Hoje só há Google (D2) |
| `/entrar/confirmar-email` | Aviso "confirme seu e-mail" e reenvio | Só se D-C1 for aprovada |
| `/entrar/recuperar-senha` | Pedido de nova senha | Só se D-C1 for aprovada |
| `/inicio` | Atividades da conta e ativação de novas | EXISTE |
| `/empresa/nova` | Cadastro da empresa | EXISTE. Será dividido em passos |
| `/perfil/prestador` | Perfil do prestador | EXISTE |
| `/motorista` | Cadastro e área do motorista | EXISTE (a rota não pode mudar) |
| `/empresa/:orgId` | Painel da empresa | EXISTE |
| `/admin` | Torre | EXISTE (a rota não pode mudar) |

### 2.3 Jornadas de entrada

- **Empresa que publica carga:** `/` → "Publicar carga" → `/fretes` → "Criar conta da empresa" → `/entrar?destino=/empresa/nova` → cadastro em passos → painel → "Publicar frete" → `/cliente?org=<id>` (fluxo atual, sem mudança).
- **Empresa que contrata ajudantes:** `/` → "Contratar ajudantes" → `/servicos` → "Criar conta da empresa" → mesmo cadastro, com o módulo Serviços marcado. Enquanto o mercado de Serviços não existir, o painel mostra "Solicitar ajudantes: em breve", sem link.
- **Motorista:** `/` → "Encontrar fretes" → `/fretes/motoristas` → "Cadastrar como motorista" → `/motorista` (cadastro atual, que a Torre aprova).
- **Prestador:** `/` → "Trabalhar como ajudante" → `/servicos/prestadores` → "Criar meu perfil" → `/entrar?destino=/perfil/prestador` → perfil → documentos → aguardar a Torre.
- **Empresa prestadora (ex.: RR Operações):** `/servicos/prestadores` → "Sou empresa prestadora" → `/entrar?destino=/empresa/nova?papel=prestadora` → cadastro com "prestadora" marcado.

O parâmetro `destino` já passa pela validação de `destinoSeguro` (`src/lib/conta.ts`). O `papel=prestadora` é novo e só preenche uma opção do formulário; quem grava continua sendo o servidor.

---

## 3. Estrutura visual das páginas comerciais

Princípios: celular primeiro; uma ação principal por página; nada de número, depoimento ou logo sem prova; "Em breve" sem link para o que não existe. Usa as cores aprovadas (azul-marinho `#08294F`, amarelo `#FECE02`, branco) e o design system de `ux-arquitetura.md` (§7).

### 3.1 Home principal (`/`)

1. **Cabeçalho fixo:** logo, "Fretes", "Serviços", "Para empresas", "Ajuda", "Entrar" (contorno) e "Criar conta" (amarelo). No celular, um menu com os mesmos itens e os dois botões no fim.
2. **Banner:** título curto sobre os dois mercados; duas ações lado a lado, "Preciso transportar uma carga" e "Preciso de ajudantes"; e, abaixo, links de texto "Sou motorista" e "Quero trabalhar como ajudante". Fundo com 3 imagens que trocam a cada 6 s (ver §6.4).
3. **Escolha o seu caminho:** 4 cartões (Empresa: fretes · Empresa: serviços · Motorista · Prestador), cada um com uma frase e um link para a página do público.
4. **Uma conta, dois mercados:** explicação para empresas, com link para `/empresas`.
5. **Como funciona:** 3 passos genéricos (Crie a conta → Publique ou encontre oportunidades → Acompanhe pelo app).
6. **O que já está disponível e o que vem a seguir:** Fretes disponível; Serviços "Em breve".
7. **Perguntas frequentes:** 6 a 8, só sobre o que existe.
8. **Faixa final:** "Criar conta".
9. **Rodapé:** ver §3.4.

### 3.2 FRETOGO Fretes (`/fretes` e `/fretes/motoristas`)

**`/fretes` (empresas):**
1. Banner: "Publique a sua carga e acompanhe a entrega" (texto final na etapa de copy), com o botão "Publicar carga". Sem conta: leva à criação; com conta: leva ao painel.
2. As 7 categorias de veículo, em cartões com a capacidade real do servidor (moto 30 kg … bitrem 45.000 kg).
3. Como funciona, em 5 passos reais do fluxo atual: publicar → pagar → motorista aceita → coleta com PIN → entrega com PIN e comprovante.
4. O que a empresa acompanha: mapa, status e chat (recursos que já existem).
5. Pagamento: "pagamento antecipado pelo Mercado Pago, com reembolso conforme as regras". Sem taxa escrita até a decisão comercial.
6. Perguntas frequentes para empresas.
7. Faixa final.

**`/fretes/motoristas`:**
1. Banner: "Fretes compatíveis com o seu veículo", com o botão "Cadastrar como motorista" → `/motorista`.
2. Como funciona: cadastro → aprovação da Torre → ficar online → aceitar → viagem com PIN → repasse.
3. Categorias: "veja os fretes da sua categoria".
4. Documentos pedidos hoje (nome, CPF, telefone, categoria, veículo, placa, CNH, selfie), com o motivo de cada um.
5. Perguntas frequentes para motoristas e faixa final.

### 3.3 FRETOGO Serviços (`/servicos` e `/servicos/prestadores`)

**`/servicos` (empresas):**
1. Banner: ajudantes e equipes por diária, com o botão "Criar conta da empresa" e um selo "Lançamento em breve" enquanto o mercado não existir.
2. Tipos de atividade: as 6 funções já cadastradas no servidor (`src/lib/prestador.ts`).
3. Como vai funcionar: publicar → receber candidatos → escolher → contrato → check-in e check-out → validação e pagamento. Identificado como "como vai funcionar", não como recurso pronto.
4. Uma conta para Fretes e Serviços.
5. Perguntas frequentes e faixa final.

**`/servicos/prestadores`:**
1. Banner: "Encontre serviços perto de você", com o botão "Criar meu perfil" → `/perfil/prestador`.
2. O que você define: funções, região e distância, dias, transporte e alimentação (campos que já existem).
3. Autônomo ou por empresa prestadora, com o link "Sou empresa prestadora".
4. Documentos e verificação pela Torre (o que existe hoje) e a observação de que nenhum documento é exigência legal enquanto o jurídico não validar.
5. Perguntas frequentes e faixa final.

### 3.4 Rodapé comum

Colunas Plataforma (Fretes, Serviços, Empresas), Para você (Motoristas, Prestadores, Entrar), Ajuda (Central de ajuda, Contato) e Legal (Privacidade, Termos, Cookies, "Preferências de cookies", que reabre o painel). Embaixo: razão social, CNPJ e endereço da empresa operadora do FRETOGO [DECISÃO D-C8: dados a fornecer] e o ano.

---

## 4. Cadastro de cada perfil, campo por campo

Princípio [PROPOSTA]: o cadastro em passos usa as **mesmas funções do servidor** que já existem; só a tela muda. Cada passo é conferido antes de avançar, e o servidor confere tudo de novo.

**Salvar o progresso:** o rascunho fica no aparelho (`sessionStorage`) só para campos não sensíveis. CPF, CNPJ e documentos não ficam no rascunho. O registro definitivo só acontece no último passo, numa chamada única ao servidor, como hoje.

### 4.1 Responsável (toda conta) — `usuarios/{uid}` via `registrarUsuario` [EXISTE]

| Campo | Situação |
|---|---|
| Nome | EXISTE (vem do Google, pode editar) |
| E-mail | EXISTE (vem do Google; não editável) |
| Telefone | EXISTE |
| Aceite dos termos e da privacidade | EXISTE (a versão do texto é provisória até J6) |

### 4.2 Empresa — `organizacoes/{id}` via `criarOrganizacao` [EXISTE]

| Passo | Campos | Situação |
|---|---|---|
| 1. Identificação | CNPJ (conferência dos dígitos no servidor), razão social, nome fantasia | EXISTE. A consulta automática do CNPJ na Receita exige um serviço externo [DECISÃO D-C6]; hoje a Torre confere à mão |
| 2. Contato | Telefone e e-mail da empresa | EXISTE |
| 3. Endereço | CEP, logradouro, número, bairro, cidade, UF | EXISTE no servidor (`validarEndereco`). Preencher pelo CEP exige um serviço externo [D-C6] |
| 4. Atuação | Papéis (contratante, prestadora ou os dois) e módulos (Fretes, Serviços ou os dois) | EXISTE |
| 5. Revisão | Resumo e "Criar empresa" | NOVA tela, mesma chamada |
| Depois | Documentos (cartão CNPJ, contrato social etc.) pelo `EnvioDocumentos`, e verificação pela Torre | EXISTE (etapa 1.4) |

### 4.3 Motorista — `motoristas_cadastros/{uid}` [EXISTE, legado preservado]

| Passo | Campos | Situação |
|---|---|---|
| 1. Dados | Nome, CPF, telefone | EXISTE (`DriverCadastro.tsx`) |
| 2. Veículo | Categoria (7), modelo, placa | EXISTE |
| 3. Documentos | CNH e selfie | EXISTE (URLs no cadastro antigo; não migrar) |
| 4. Endereço ou região base | Cidade e UF | **NÃO EXISTE.** Seria útil para filtrar fretes por região (Fase 2) |
| Depois | Aprovação da Torre (`decidirCadastroMotorista`) | EXISTE |

Mudar a tela do motorista exige cuidado: `/motorista` é a rota dos apps instalados e o cadastro antigo continua sendo a fonte da aprovação. Recomendo só dividir em passos, sem mudar o que é gravado.

### 4.4 Prestador — `prestadores/{uid}` via `salvarPerfilPrestador` [EXISTE]

| Passo | Campos | Situação |
|---|---|---|
| 1. O que você faz | Funções (6) | EXISTE |
| 2. Onde | Cidade, UF, localização opcional, distância máxima | EXISTE |
| 3. Quando | Dias da semana | EXISTE |
| 4. Como | Transporte e alimentação | EXISTE |
| 5. Vínculo | Autônomo ou por empresa prestadora | EXISTE |
| 6. Documentos | Identidade, CPF opcional, selfie e comprovante, conforme `docs/documentos-por-perfil.md` | EXISTE |
| Ideias da referência | Tipo de operação e nível de esforço que aceita | NÃO EXISTE. Avaliar na Fase 3, junto com o formulário de vagas |

### 4.5 Empresa prestadora

Usa o cadastro da empresa (§4.2) com "prestadora" marcado; a equipe entra pela "Minha equipe" (EXISTE). O que falta: **serviços oferecidos e região de atuação da empresa prestadora** (NÃO EXISTE no servidor; vai para a Fase 3).

### 4.6 Confirmação de e-mail, senha e proteção contra robôs

| Recurso | O que o Firebase oferece [FATO, recurso do produto] | Situação no FRETOGO |
|---|---|---|
| Login com Google | `signInWithPopup` | EXISTE em `ContaProvider`, `Cliente.tsx` e `DriverAuth.tsx` |
| E-mail e senha | `createUserWithEmailAndPassword` e `signInWithEmailAndPassword` | NÃO EXISTE. Precisa ativar o provedor no painel do Firebase [D-C1] |
| Confirmação de e-mail | `sendEmailVerification` (link por e-mail, modelo editável no painel) | NÃO EXISTE. Para quem entra pelo Google, o e-mail já vem confirmado |
| Recuperação de senha | `sendPasswordResetEmail` | NÃO EXISTE |
| Código por SMS | Existe no Firebase, mas tem custo por mensagem | Fora (D2) |
| Proteção contra robôs | Firebase App Check com reCAPTCHA. Os limites gratuitos e os preços precisam ser conferidos no painel do Google Cloud antes de decidir | NÃO EXISTE [DECISÃO D-C7] |

**Recomendação:** manter só o Google no lançamento. É o caminho mais seguro, sem senha para guardar e com o e-mail já confirmado. Incluir e-mail e senha só se houver demanda real (por exemplo, motoristas sem conta Google). Nesse caso entram junto a confirmação de e-mail, a recuperação de senha e o App Check.

---

## 5. Matriz de botões das páginas públicas

Situação: **EXISTE** (tela pronta) · **NOVA** (a criar nesta frente) · **EM BREVE** (aparece sem link).

| Botão | Página | Ação | Próxima tela | Integração | Situação |
|---|---|---|---|---|---|
| Entrar | Cabeçalho (todas) | Navegar | `/entrar` | Firebase Auth | EXISTE |
| Criar conta | Cabeçalho (todas) | Navegar | `/entrar` | Firebase Auth | EXISTE |
| Fretes / Serviços / Para empresas / Ajuda | Cabeçalho | Navegar | `/fretes`, `/servicos`, `/empresas`, `/ajuda` | — | NOVA |
| Preciso transportar uma carga | Home | Navegar | `/fretes` | — | NOVA |
| Preciso de ajudantes | Home | Navegar | `/servicos` | — | NOVA |
| Sou motorista | Home | Navegar | `/fretes/motoristas` | — | NOVA |
| Quero trabalhar como ajudante | Home | Navegar | `/servicos/prestadores` | — | NOVA |
| Publicar carga | `/fretes` | Com conta e empresa: painel. Com conta sem empresa: `/empresa/nova`. Sem conta: `/entrar?destino=/empresa/nova` | Conforme a conta | `useConta` | NOVA (destinos EXISTEM) |
| Cadastrar como motorista | `/fretes/motoristas` | Navegar | `/motorista` | Cadastro legado | NOVA (destino EXISTE) |
| Criar conta da empresa | `/servicos`, `/empresas` | Navegar | `/entrar?destino=/empresa/nova` | — | NOVA (destino EXISTE) |
| Solicitar ajudantes | Painel da empresa | — | — | Mercado de Serviços | EM BREVE |
| Criar meu perfil | `/servicos/prestadores` | Navegar | `/entrar?destino=/perfil/prestador` | — | NOVA (destino EXISTE) |
| Sou empresa prestadora | `/servicos/prestadores` | Navegar | `/entrar?destino=/empresa/nova?papel=prestadora` | — | NOVA |
| Pergunta frequente | Todas | Abrir ou fechar a resposta | Mesma página | — | NOVA |
| Pausar / continuar o banner | Home | Parar ou retomar a troca de imagens | Mesma página | — | NOVA |
| Falar com o suporte | `/ajuda` | Abrir o canal configurado pela Torre | Canal externo | `config` da Torre (UX-6) | NOVA. Até a UX-6, usa o link atual de `platformLinks.ts` |
| Recusar não essenciais / Aceitar essenciais / Aceitar todos | Aviso de cookies | Gravar a escolha e fechar | Mesma página | Armazenamento local | NOVA |
| Preferências | Aviso de cookies | Abrir o painel de categorias | Painel | — | NOVA |
| Salvar preferências | Painel de cookies | Gravar as categorias e fechar | Mesma página | — | NOVA |
| Preferências de cookies | Rodapé | Reabrir o painel | Painel | — | NOVA |
| Privacidade / Termos / Cookies | Rodapé e aviso | Navegar | `/privacidade`, `/termos`, `/cookies` | — | NOVA (o texto depende de J6) |
| Voltar ao topo | Rodapé | Rolar até o topo | Mesma página | — | NOVA |

### Estados

| Situação | Comportamento |
|---|---|
| Carregando a conta (ao clicar em "Publicar carga") | O botão mostra "Abrindo…" e fica desativado. Sem conta resolvida em 5 s, segue para `/entrar` |
| Sem internet | Páginas públicas abrem pelo cache do PWA; o aviso do `AvisosPWA` já cobre |
| Erro ao carregar imagem do banner | Fica o fundo azul-marinho, sem quebrar o texto |
| Página que não existe | Vai para `/` (comportamento atual) |
| Cookies salvos | O aviso some e não volta até a versão da política mudar |
| Recurso futuro | Selo "Em breve", sem link nem cursor de clique |

---

## 6. Design system e animações

Vale o §7 de `ux-arquitetura.md` (cores, tipografia, componentes, acessibilidade). Complementos para as páginas públicas:

### 6.1 Cores nas páginas públicas
- Fundo branco e seções alternadas em `#F4F7FB`.
- Azul-marinho `#08294F` em títulos, cabeçalho ao rolar e rodapé.
- Amarelo `#FECE02` **só** no botão principal e em destaques pequenos. Texto sobre o amarelo sempre azul-marinho (contraste ≥ 7:1). Texto amarelo sobre fundo branco nunca, por falta de contraste.

### 6.2 Tipografia
Títulos em Space Grotesk 700 (40–64 px no computador, 32–40 px no celular). Texto em Inter 400/500 (16–18 px). As fontes ficam no próprio servidor, sem depender do Google Fonts, como já decidido para os sons.

### 6.3 Imagens
- Fotos próprias, de banco de imagens licenciado ou ilustrações [DECISÃO D-C3]. Nunca fotos de terceiros nem de pessoas reais sem autorização de uso de imagem.
- Formato WebP ou AVIF, com `width` e `height` definidos e carregamento tardio fora do banner.
- Peso alvo por imagem do banner: ≤ 150 KB.

### 6.4 Animações
| Elemento | Animação | Regra |
|---|---|---|
| Banner | Troca de imagem com transição suave (opacidade, 600 ms) a cada 6 s | Botão visível de pausar, já que o movimento passa de 5 s (WCAG 2.2.2). Para ao receber foco ou passar o mouse. Sem rotação com `prefers-reduced-motion` |
| Mensagem do banner | Troca junto com a imagem, no máximo 3 mensagens | O título principal não muda; só a linha de apoio. Os leitores de tela recebem só o título fixo |
| Seções ao aparecer | Subir 16 px e aparecer (300 ms), uma vez | Sem animação com `prefers-reduced-motion` |
| Cartões | Sombra e elevação de 2 px ao passar o mouse | Só em computador |
| Acordeão | Abrir a altura em 200 ms | Respeita `prefers-reduced-motion` |
| Faixa de categorias | Rolagem lateral **manual** com indicador de posição | Sem rolagem automática (a da referência não deixou clicar nos cartões) |

Tudo em CSS (transições e `IntersectionObserver`). O `framer-motion` já está no projeto, mas não deve entrar na Home, que fica no pacote principal.

### 6.5 Aviso de cookies [PROPOSTA]
- **Categorias:** essenciais (sempre ativas: sessão do Firebase, preferências do app e do PWA); análise (nenhuma ferramenta hoje); publicidade (AdSense).
- **Botões:** "Recusar não essenciais", "Aceitar essenciais" (equivale a recusar; mantido por clareza), "Aceitar todos" e "Preferências". Os três botões de decisão têm o mesmo peso visual, sem destacar só "Aceitar todos".
- **Registro:** `fretogo_consentimento` no armazenamento local, com `{versao, categorias, data}`. Se a versão da política mudar, o aviso volta.
- **Regra técnica:** nenhum script opcional (o AdSense, por exemplo) é carregado antes da escolha.
- **Registro no servidor** para quem tem conta (prova do consentimento): proposta para depois, porque exige mudar a função `registrarUsuario`.

---

## 7. Arquitetura técnica e dependências

### 7.1 Fatos do código atual relevantes para esta frente
- **[FATO] A Home carrega o AdSense sem pedir consentimento** (`useAdSensePaginaPublica`, `src/pages/Home.tsx` ~linha 1113). Risco de LGPD.
- **[FATO] O único aviso de cookies do projeto (`src/layouts/AppLayout.tsx`) não é usado por nenhuma tela** e só tinha o botão "aceitar". Na prática, o site não pede consentimento.
- **[FATO] A Home tem 1.180 linhas e fica no pacote principal.** Hoje leva a `/cliente`, `/motorista`, `/inicio`, ao WhatsApp do suporte (`PLATFORM_LINKS.SUPPORT_WHATSAPP`) e a um grupo de motoristas.
- **[FATO] Não há página de privacidade, termos nem cookies no app.**
- **[FATO] O login é só com Google**, por janela pop-up, em três lugares (`ContaProvider.tsx`, `Cliente.tsx`, `DriverAuth.tsx`).
- **[FATO] `/entrar?destino=` já existe** e passa por `destinoSeguro` (`src/lib/conta.ts`).

### 7.2 Arquivos propostos [PROPOSTA]

| Arquivo | Papel | Depende de |
|---|---|---|
| `src/ui/*` | Componentes visuais (etapa UX-2) | Tema |
| `src/publico/PublicoLayout.tsx` | Cabeçalho, rodapé e aviso de cookies das páginas públicas | `src/ui`, consentimento |
| `src/publico/paginas/{Home,Fretes,Motoristas,Servicos,Prestadores,Empresas,Ajuda,Legal}.tsx` | Páginas | `src/publico/secoes/*` |
| `src/publico/secoes/{Banner,Passos,Categorias,Perguntas,FaixaFinal}.tsx` | Seções reutilizáveis | `src/ui` |
| `src/publico/conteudo.ts` | Textos e listas das páginas, num só lugar | Listas reais (`prestador.ts` e as categorias) |
| `src/lib/consentimento.ts` | Regras puras do consentimento (ler, gravar, versão, `podeCarregar(categoria)`) | — |
| `src/publico/consentimento/{ConsentimentoProvider,AvisoCookies,PreferenciasCookies}.tsx` | Telas do consentimento | `src/lib/consentimento.ts` |
| `src/routes/AppRoutes.tsx` | Novas rotas públicas, carregadas sob demanda (exceto a Home) | — |
| `src/pages/Home.tsx` | Substituída pela nova Home **no fim**, num PR só dela | — |

**Precisam mudar juntos:**
- `AppRoutes.tsx` com `tests/unit/navegacao.test.tsx`: as rotas protegidas e os 7 redirecionamentos antigos não mudam.
- O carregamento do AdSense com o consentimento.
- A página `/ajuda` com `platformLinks.ts`, até a UX-6.

**Não muda nesta frente:** `Cliente.tsx`, `Motorista.tsx`, `Admin.tsx`, Functions, regras, `/api`, pagamentos e o manifesto do PWA (`start_url` continua `/inicio`).

### 7.3 Impacto no PWA
As páginas públicas entram no cache do service worker como arquivos do build (regra atual). As imagens do banner devem ficar fora do pré-cache para não pesar na instalação; entram no cache só quando forem vistas.

---

## 8. Funcionalidades: existentes, novas e pendentes

| Funcionalidade | Situação |
|---|---|
| Login Google, conta única, `/inicio` | EXISTE |
| Cadastro da empresa, equipe, módulos | EXISTE (tela única; vai ganhar passos) |
| Perfil do prestador e documentos | EXISTE |
| Cadastro e aprovação do motorista | EXISTE |
| Publicar e pagar frete | EXISTE |
| Home pública | EXISTE (será substituída) |
| Páginas `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, `/ajuda` | NOVA |
| Aviso de cookies com categorias | NOVA |
| Privacidade, termos e cookies | NOVA, bloqueada pelo texto jurídico (J6) |
| E-mail e senha, confirmação e recuperação | PENDENTE de decisão (D-C1) |
| Proteção contra robôs (App Check) | PENDENTE de decisão (D-C7) |
| Consulta de CNPJ e CEP | PENDENTE de decisão (D-C6) |
| Mercado de Serviços (vagas, candidaturas) | PENDENTE (Fase 3) |
| Suporte com canal configurado pela Torre | PENDENTE (UX-6) |
| Região base do motorista | PENDENTE (Fase 2) |

---

## 9. Plano de implementação (PRs pequenos)

A ordem segue o pedido: Home e as três experiências comerciais primeiro. Cada PR fica em cima do anterior, sem mudar backend nem pagamentos.

| PR | Conteúdo | Depende de | Testes | Critério de aceite |
|---|---|---|---|---|
| **UX-2** | Tema e componentes `src/ui` (botão, campo, cartão, seletor, acordeão, selo, cabeçalho, rodapé, `Logo`) | Aprovação do tema (UX-D1) | Testes de componente; contraste das cores | Build sem aumento relevante do pacote principal |
| **COM-1** | Consentimento de cookies e AdSense condicionado à escolha | UX-2; D-C4 | Unitários de `consentimento.ts`; teste de tela: o AdSense **não** é injetado antes de aceitar a publicidade; Playwright confere que não há requisição ao AdSense antes da escolha | Nenhum script opcional antes do consentimento; a escolha persiste e pode ser alterada |
| **COM-2** | `PublicoLayout` e nova Home | COM-1 | Teste de tela de cada botão (destino da §5); teste de 320 px; banner parado com `prefers-reduced-motion`; o teste de navegação antigo continua verde | Nenhum link quebrado; Home no pacote principal sem crescer mais de ~10% |
| **COM-3** | `/fretes` e `/fretes/motoristas` | COM-2 | Destinos conforme a conta (sem conta, com conta, com empresa); categorias e capacidades conferidas com o servidor | Rotas `/cliente` e `/motorista` sem mudança |
| **COM-4** | `/servicos` e `/servicos/prestadores` | COM-2 | "Em breve" sem link; destinos do perfil e da empresa prestadora; funções conferidas com `prestador.ts` | Nenhuma promessa de recurso que não existe |
| **COM-5** | `/empresas`, `/ajuda` e páginas legais | COM-2; textos do jurídico (J6) | Perguntas por público; rodapé completo | Sem o texto jurídico, as páginas legais não são publicadas |
| **CAD-1** | Cadastro da empresa em passos e `papel=prestadora` | UX-2 | Unitários dos passos; o rascunho não guarda CNPJ; uma única chamada a `criarOrganizacao`; testes da etapa 1.3 verdes | Mesmos dados gravados que hoje |
| **CAD-2** | Cadastro do motorista e do prestador em passos | CAD-1 | Testes do legado do motorista; cadastro antigo intacto | Motorista antigo entra sem refazer nada |
| **CAD-3** (opcional) | E-mail e senha, confirmação, recuperação e App Check | D-C1, D-C7 e painel do Firebase | Emulador de Auth; e-mail não confirmado bloqueado nas áreas que exigem | Só com a decisão aprovada |

**Para todos os PRs:** type-check sem erro novo, build, testes unitários, PWA (Playwright) e CI verde. Antes do lançamento: teste em aparelhos reais (Android e iPhone), conforme `docs/homologacao-pwa.md`.

---

## 10. Decisões pendentes

| # | Decisão | Recomendação |
|---|---|---|
| D-C1 | Incluir e-mail e senha (com confirmação e recuperação) além do Google | Manter só Google no lançamento (D2) |
| D-C2 | Cinco páginas comerciais (Fretes e Serviços, cada uma com os dois públicos) mais `/empresas` | Aprovar |
| D-C3 | Origem das imagens: fotos próprias, banco licenciado ou ilustração | Fotos próprias da operação, com autorização de imagem; enquanto isso, ilustração |
| D-C4 | AdSense nas páginas públicas: manter com consentimento ou retirar | Retirar das páginas comerciais (prejudica a credibilidade B2B e a velocidade); se mantiver, só com consentimento |
| D-C5 | Contato comercial (demonstração) para empresas grandes, além do cadastro direto | Cadastro direto agora; contato comercial depois, se houver equipe de vendas |
| D-C6 | Consulta automática de CNPJ e CEP (serviços externos) | Começar com conferência manual pela Torre; avaliar custos depois |
| D-C7 | Proteção contra robôs (App Check com reCAPTCHA) | Ativar junto com o e-mail e senha, se D-C1 for aprovada; conferir preço no painel |
| D-C8 | Dados legais do rodapé (razão social, CNPJ e endereço do operador) e textos de privacidade, termos e cookies | Fornecer; dependem do jurídico (J6) |
| D-C9 | Números e logos de clientes nas páginas | Só com dados reais e autorização por escrito |
