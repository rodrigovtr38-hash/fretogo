# FRETOGO: Fretebras × PX e o modelo consolidado dos dois mercados (UX-1C)

Fecha a descoberta iniciada em `docs/ux-arquitetura.md` (UX-1, telas do app) e `docs/descoberta-comercial.md` (UX-1B, PX e páginas públicas). Este documento acrescenta a Fretebras, compara as duas referências e consolida o modelo do FRETOGO. Nenhum código foi alterado.

**Classificação usada em todo o documento:**
- **TESTADO:** cliquei ou abri e vi o resultado.
- **OBSERVADO:** visto na página pública, mas não usado.
- **EXISTENTE NO CÓDIGO:** comprovado no repositório.
- **AUSENTE:** não existe no FRETOGO.
- **PROPOSTA FRETOGO:** recomendação.

---

## 1. Navegação na Fretebras

Navegação feita em 20/12/2026 com Chromium sem tela, em 1366×900. Não criei conta, não enviei formulário, não digitei CPF nem CNPJ e não fiz pagamento.

### 1.1 Páginas e botões

| Página ou ação | Resultado | Classe |
|---|---|---|
| Cabeçalho | Fretes, Para Empresas, Para Caminhoneiros, Contato (central de ajuda externa), Entrar, Fazer cadastro | TESTADO |
| "Entrar" e "Fazer cadastro" | Levam a uma tela de escolha: "Sou Caminhoneiro" ou "Sou Empresa" | TESTADO |
| "Sou Caminhoneiro" (entrar) | Tela pedindo **só o CPF** e "Continuar" | TESTADO (não avancei) |
| "Sou Empresa" (cadastrar) | Formulário em 3 etapas (Cadastro → Confirmação → Conclusão). Etapa 1: CNPJ, ramo da empresa, quantidade de fretes por mês, e-mail comercial, CPF, nome, celular, "é sócio?", aceite dos termos e da privacidade. Ao prosseguir, a pessoa aceita receber comunicações por WhatsApp | TESTADO (não enviei; as opções dos seletores não abriram no teste) |
| Home | Título institucional; botões "Ver todos os fretes" e "Anunciar fretes"; atalhos por estado, com a quantidade de fretes; formulário curto (Sou Empresa ou Sou Caminhoneiro, CNPJ, e-mail, nome, WhatsApp); 3 passos ("empresas publicam → caminhoneiros procuram fretes compatíveis com o veículo → negociam direto, sem intermediário"); números da plataforma; logos de clientes; app; blog | OBSERVADO |
| `/empresas` | Dores do público-alvo (frota reduzida, falta de motoristas, golpes, intermediários); soluções (busca de motoristas com documentos, histórico e avaliações; gerenciamento de risco; emissão de CT-e e MDF-e; monitoramento em tempo real; pagamento na conta do motorista com proteção contra golpes); depoimento; "Falar com especialista"; 7 perguntas frequentes | TESTADO (perguntas abertas) |
| "Falar com especialista" | Abre o WhatsApp em nova aba | TESTADO (o WhatsApp não abriu, por bloqueio de rede) |
| "Transporte conosco" | Leva ao cadastro da empresa | TESTADO |
| Página de planos | Endereços de planos levam ao formulário de cadastro; **preços não são públicos**. Única menção vista: um banner no feed, "Encontre caminhoneiros por apenas R$ 10 ao dia" | OBSERVADO |
| `/caminhoneiros` | App para motorista: fretes perto, filtros por veículo, carga e raio; calculadora de frete; "disponível para novos fretes"; avaliações; postos parceiros; plano pago para motorista ("VIP"); avaliação de empresas; detecção de fraude; garantia do saldo quando o adiantamento passa pela conta da plataforma; atendimento humano. Todos os botões levam à loja do app | OBSERVADO |
| Feed público `/fretes` | **TESTADO.** Detalhes a seguir |
| Detalhe do frete | **TESTADO.** Detalhes a seguir |
| Aviso de cookies | Nenhum aviso apareceu. Os scripts de terceiros estavam bloqueados pela rede, então o aviso pode depender deles | Não verificado |
| Rodapé | Termos de uso, termos do chat, termo de proteção de carga, política de privacidade, política de cookies, área do assinante (Meus fretes, Cadastrar frete, Pagamento, em outro domínio) | OBSERVADO |

### 1.2 Feed público de fretes (TESTADO)

- **Filtros:**
  - origem e destino (destino opcional);
  - raio (50, 100 e 200 km);
  - **veículo**, em três grupos: Leves (Furgão até 650 kg, Picape aberta, Van, VUC, 3/4, Toco), Médios (Truck, Bitruck) e Pesados (Carreta, Carreta LS, Vanderléia, Carreta 4º eixo, Bitrem 7 eixos, Bitrem 9 eixos, Rodotrem);
  - **carroceria**: Abertas, Fechadas (Sider, Baú, Baú frigorífico, Baú refrigerado) e Especiais;
  - rastreador, agenciador e preço informado (Sim, Não ou Ambos);
  - tipo de carga (Completa, Complemento, Agregamento).
- **Cartão do frete:** origem → destino, produto, distância, veículo (mais "+N" outros aceitos), preço oculto ("R$ •••••") e o selo "Patrocinado" nos primeiros. A lista é paginada, com 20 fretes por página.
- **Detalhe sem login:**
  - datas de coleta e entrega;
  - rastreador e agenciamento exigidos;
  - produto, espécie, tipo, peso e distância;
  - veículos e carroceria;
  - forma de pagamento, adiantamento (%) e se o pedágio está incluso;
  - aviso sobre o piso mínimo do frete (ANTT).
- **O que fica escondido até o login:** o preço, o contato e o nome da contratante ("Entre para ver o contato"). Ficam visíveis a cidade e o tempo de atividade, mascarados.

### 1.3 Perguntas frequentes de empresas (TESTADO, abertas)

- A empresa publica e o frete aparece só para caminhoneiros cadastrados.
- A empresa pode **enviar ou receber proposta**.
- Há uma busca de motoristas exclusiva para assinantes.
- Os veículos têm a placa validada no RNTRC (ANTT).
- Rastreamento: a empresa "cria uma viagem" a partir do frete e envia ao motorista. Depois do aceite, acompanha o rastreio.

### 1.4 O que não consegui verificar
- Área logada da empresa (publicar frete, propostas, chat, pagamento), que fica em outro domínio, bloqueado nesta sessão.
- App do motorista.
- Etapas 2 e 3 do cadastro.
- Preço dos planos.
- Aviso de cookies.
- Celular.

**Nenhuma função da área logada é afirmada como testada.**

---

## 2. Comparação funcional: Fretebras × PX × FRETOGO

| Recurso | Fretebras | PX (Ajudante) | FRETOGO hoje | PROPOSTA FRETOGO |
|---|---|---|---|---|
| Público | Transportadoras, embarcadoras e caminhoneiros autônomos (OBSERVADO) | Empresas e ajudantes com CNPJ (OBSERVADO) | Clientes e motoristas de 7 categorias (EXISTENTE) | Empresas, transportadoras, motoristas, prestadores e empresas prestadoras numa conta |
| Aquisição | Feed público de fretes, páginas por estado, blog, formulário curto na Home (OBSERVADO) | Páginas por cidade, blog, demonstração (OBSERVADO) | Home com botões para `/cliente` e `/motorista` (EXISTENTE) | Páginas por público (UX-1B); o feed público vem depois, sem dados pessoais |
| Cadastro da empresa | Sozinha, em 3 etapas, com CNPJ e CPF do responsável (TESTADO) | Por contato comercial (TESTADO) | Sozinha, `/empresa/nova` (EXISTENTE) | Sozinha, em passos (CAD-1) |
| Cadastro do profissional | App, entrada por CPF (TESTADO) | Pré-cadastro na web, depois contato da equipe e app (TESTADO) | Google + `DriverCadastro` ou perfil do prestador (EXISTENTE) | Google + passos; Torre aprova |
| Menus | Fretes / Empresas / Caminhoneiros / Contato (TESTADO) | Empresas / Profissionais / Sobre / Atendimento / Blog (TESTADO) | Home única e escura (EXISTENTE) | Fretes / Serviços / Empresas / Ajuda + Entrar e Criar conta |
| Publicação | Na área do assinante (OBSERVADO) | Pela plataforma, com créditos pré-pagos (OBSERVADO) | `/cliente` com cotação do servidor e pagamento antecipado (EXISTENTE) | Fretes: fluxo atual em passos (UX-4). Serviços: novo (Fase 3) |
| Cartão do feed | Rota, produto, distância, veículo, preço oculto, patrocinado (TESTADO) | Valor por dia e total, local aproximado (OBSERVADO nas capturas do app) | Oferta e radar do motorista (EXISTENTE) | Rota, categoria, peso, data e valor; nunca nome nem telefone antes do aceite |
| Filtros | Origem, destino, raio, veículo, carroceria, carga etc. (TESTADO) | Distância, dias e atividades (OBSERVADO) | Só a categoria do motorista (EXISTENTE) | Fretes: origem, destino, raio e data. Serviços: distância, função, dia |
| Proposta e negociação | Proposta nos dois sentidos, contato direto (OBSERVADO) | Candidatura e escolha pela empresa (OBSERVADO) | **AUSENTE.** Preço fixo do servidor e aceite direto (`aceito`) | Fretes: dois modos (§3.2). Serviços: candidatura |
| Seleção | A empresa escolhe com quem negociar (OBSERVADO) | A empresa escolhe o ajudante (OBSERVADO) | Despacho automático e primeiro aceite (EXISTENTE: `iniciarDespachoAutomatico`) | Mantido no modo rápido; seleção manual no modo mural e em Serviços |
| Contrato | "Criar viagem" (OBSERVADO) | Contrato por serviço (OBSERVADO) | AUSENTE (o aceite é o vínculo) | Serviços: contrato com aceite eletrônico (jurídico J7) |
| Comunicação | Chat e WhatsApp (OBSERVADO) | Assistente no app (OBSERVADO) | Chat por frete (EXISTENTE: `ChatFrete`) | Chat por operação nos dois mercados; sem telefone exposto |
| Notificações | App (OBSERVADO) | App (OBSERVADO) | Push pelo FCM e `dispositivos` (EXISTENTE) | Mesma infraestrutura, eventos por mercado |
| Execução | Rastreamento (OBSERVADO) | Check-in e check-out (OBSERVADO) | GPS, PIN de coleta e entrega, evidências e comprovante (EXISTENTE) | Fretes: atual. Serviços: check-in e check-out com localização e foto (reaproveitando evidências) |
| Pagamento | Pix e adiantamento informados no frete; conta da plataforma com garantia (OBSERVADO) | Créditos pré-pagos; Pix ao prestador; nota fiscal do prestador (OBSERVADO) | Antecipado pelo Mercado Pago e liquidação ao motorista (EXISTENTE) | Fretes: atual. Serviços: financeiro próprio (§3.5); sem copiar regras de terceiros |
| Monetização | Assinatura da empresa; plano pago do motorista; destaque patrocinado (OBSERVADO) | Não publicado (OBSERVADO) | Comissão no frete (EXISTENTE, não muda) | Decisões comerciais já registradas (taxa de Serviços, mural com cota gratuita) |
| Suporte | Central de ajuda e atendimento humano (OBSERVADO) | Formulário e assistente no app (TESTADO e OBSERVADO) | WhatsApp fixo no código (EXISTENTE) | Triagem guiada e canal humano configurado pela Torre (UX-6) |

**O que não copiamos:**
- o motorista pago para ter vantagem na busca (fere a ideia de "motorista gratuito");
- o preço escondido como isca de cadastro;
- a demonstração obrigatória para empresas;
- números e logos sem comprovação.

---

## 3. Modelo de produto do FRETOGO

### 3.1 Entidades e relações [PROPOSTA; o que existe está marcado]

```
usuarios/{uid}  ── atividades: motorista, prestador         (EXISTENTE)
   │
   ├── membro de ──► organizacoes/{orgId}                    (EXISTENTE)
   │                  papeis: contratante, prestadora
   │                  modulos: fretes, servicos
   │                  ├── membros/{uid}  papel: dono | gestor | operador | financeiro   (EXISTENTE)
   │                  ├── veiculos/{id}   frota da transportadora                 (AUSENTE)
   │                  └── servicosOferecidos (empresa prestadora)                 (AUSENTE)
   │
   ├── motoristas_cadastros/{uid}  categoria, veículo, placa, aprovação           (EXISTENTE, legado)
   └── prestadores/{uid}  funções, região, raio, dias, preferências               (EXISTENTE)

fretes/{id}         ── organizacaoId?, clienteId, status, motoristaId               (EXISTENTE)
  └── propostas/{motoristaId}   valor, mensagem, status                            (AUSENTE, Fase 2)

servicos/{id}       ── organizacaoId, vagas, local, datas, funções, valor/dia      (AUSENTE, Fase 3)
  ├── candidaturas/{uid}  status                                                  (AUSENTE)
  └── alocacoes/{uid}     contrato, check-in/out, evidências, nota                (AUSENTE)
```

Regra que já vale (CLAUDE.md): estados, cálculos e lançamentos financeiros de `fretes` e `servicos` nunca se misturam. A identidade, as organizações, as notificações, o chat e a Torre são compartilhados.

### 3.2 Fretes: dois modos de publicação

| Modo | Para quem | Como funciona | Situação |
|---|---|---|---|
| **Rápido** (atual) | Quem quer resolver sem negociar | O servidor calcula o preço → pagamento antecipado → despacho automático aos motoristas compatíveis → primeiro aceite → coleta e entrega com PIN | EXISTENTE (preservar sem mudanças) |
| **Mural** (novo) | Transportadoras e embarcadoras que negociam | Publicar com valor informado ou "a combinar" → motoristas compatíveis veem → "Tenho interesse" ou proposta → a empresa escolhe → contratação | AUSENTE (Fase 2). Publicação gratuita com cota, conforme decisão comercial já registrada; a forma de pagamento do mural precisa de decisão própria |

**Motorista só vê frete compatível:** o servidor já filtra por categoria e capacidade (etapa 0.3). O mural usa a mesma regra.

**Transportadora com frota:**
- `organizacoes/{id}/veiculos` (AUSENTE) permite cadastrar veículos disponíveis e indicar o motorista vinculado.
- **Decisão pendente:** se a transportadora pode ver o mural como "motorista da frota".

### 3.3 Serviços operacionais

Publicação em passos:
1. **O quê:** funções (as 6 existentes), operação (galpão, rota, separação, itinerante) e esforço.
2. **Quantos e quando:** pessoas, datas, horário e duração.
3. **Onde:** endereço exato, visível só a quem for selecionado.
4. **Condições:** valor por dia por pessoa, transporte, alimentação e requisitos.
5. **Revisão:** total estimado = pessoas × dias × valor + taxa da plataforma. A taxa vem de configuração, nunca do navegador.

A partir daí: candidaturas → seleção → contrato → check-in e check-out → validação → nota fiscal → pagamento.

### 3.4 O que cada um vê

| Quem | Vê | Não vê |
|---|---|---|
| Motorista | Fretes compatíveis com a categoria e a capacidade; depois do aceite, endereço e contato pelo chat | Fretes de outras categorias; dados pessoais do cliente antes do aceite |
| Prestador | Serviços na distância, nas funções e nos dias configurados; local aproximado; depois da seleção, endereço exato | Outros candidatos; dados da empresa além do necessário |
| Membro da empresa | Fretes, serviços, propostas, candidaturas e contratos **da própria organização**, conforme o papel | Dados de outras organizações (regra já testada na etapa 1.5) |
| Torre | Tudo, com auditoria | — |

### 3.5 Financeiro separado

| | Fretes | Serviços |
|---|---|---|
| Hoje | Antecipado pelo Mercado Pago; comissão atual; liquidação ao motorista (EXISTENTE, sem mudança) | AUSENTE |
| Proposta | Modo rápido igual ao atual. Modo mural: decisão comercial à parte (cobrar a publicação acima da cota, ou cobrar só ao contratar) | Valor do prestador separado da taxa da plataforma (taxa padrão proposta de 15%, promocional de 10%, configurável); garantia antes do serviço (crédito pré-pago ou outro modelo aprovado); pagamento depois da validação e da nota fiscal |
| Lançamentos | `fretes/{id}` e as coleções atuais | Coleções próprias (`servicos_*`), sem reaproveitar campos de frete |

Nada disso muda as regras atuais sem aprovação específica (CLAUDE.md, "Pagamentos").

---

## 4. Funil completo

### 4.1 Da página ao cadastro
Os fluxos estão em `descoberta-comercial.md` §2.3 (empresa, motorista, prestador e empresa prestadora). Um acréscimo: a **transportadora** entra por `/fretes` → "Criar conta da empresa" → `/empresa/nova` com "contratante" e Fretes marcados → depois "Cadastrar veículos" (AUSENTE, Fase 2).

### 4.2 Cadastros progressivos
Campos e situação em `descoberta-comercial.md` §4. Comparado à Fretebras, não pedimos CPF do responsável nem "é sócio?" no primeiro passo (o servidor não usa esses dados hoje). Se o jurídico exigir, entram na verificação da Torre.

### 4.3 Fretes, do anúncio ao fim

**Modo rápido (EXISTENTE):**
1. publicar (cotação do servidor);
2. pagar (Mercado Pago);
3. `disponivel` → despacho;
4. `aceito`;
5. coleta com PIN;
6. em trânsito com GPS;
7. entrega com PIN e comprovante;
8. `entregue` → liquidação;
9. avaliação (AUSENTE).

**Modo mural (PROPOSTA):**
1. publicar;
2. aparece no feed dos compatíveis;
3. "Tenho interesse" ou proposta;
4. a empresa compara e escolhe;
5. confirmar a contratação;
6. daqui em diante, mesmas etapas de execução com PIN;
7. avaliação nos dois sentidos.

### 4.4 Serviços, do anúncio ao fim (PROPOSTA)
1. publicar (§3.3);
2. garantia do pagamento;
3. aparece no feed dos prestadores compatíveis;
4. "Quero participar";
5. a empresa escolhe;
6. aceite do contrato pelos dois lados;
7. lembrete na véspera;
8. check-in com localização e foto;
9. execução com evidências;
10. check-out;
11. a empresa valida ou abre divergência;
12. o prestador envia a nota fiscal;
13. pagamento;
14. avaliação;
15. encerramento.

---

## 5. Matriz de botões da área logada

Complementa a matriz pública (`descoberta-comercial.md` §5) e a de `ux-arquitetura.md` §6. Sucesso e erro seguem o padrão: o botão mostra "Salvando…"; em caso de sucesso, aviso verde e próxima tela; em caso de erro, mensagem do servidor na tela e os dados preservados.

| Botão | Tela | Ação | Permissão | Dados | Próxima etapa | Situação |
|---|---|---|---|---|---|---|
| Publicar frete | Painel da empresa | Abrir a publicação | dono, gestor, operador + módulo Fretes | `orgId` | `/cliente?org=<id>` | EXISTENTE |
| Publicar no mural | Painel da empresa | Abrir a publicação do mural | Mesma | Rota, carga, veículos, valor ou "a combinar" | Lista "Minhas oportunidades" | AUSENTE (Fase 2) |
| Cadastrar veículo | Frota da empresa | Gravar veículo | dono, gestor | Categoria, placa, capacidade, motorista | Lista da frota | AUSENTE (Fase 2) |
| Tenho interesse | Detalhe do frete (motorista) | Registrar interesse | Motorista aprovado e compatível | — | "Interesse enviado" | AUSENTE (Fase 2) |
| Enviar proposta | Detalhe do frete (motorista) | Gravar proposta | Mesma | Valor e mensagem | "Proposta enviada" | AUSENTE (Fase 2) |
| Aceitar frete | Oferta (motorista) | Aceitar no modo rápido | Motorista aprovado e compatível | — | Viagem ativa | EXISTENTE |
| Escolher motorista | Propostas (empresa) | Contratar | dono, gestor, operador | Proposta | Acompanhamento | AUSENTE (Fase 2) |
| Solicitar ajudantes | Painel da empresa | Abrir a publicação de serviço | dono, gestor, operador + módulo Serviços | — | Passos do §3.3 | EM BREVE (Fase 3) |
| Quero participar | Detalhe do serviço | Candidatar-se | Prestador verificado e compatível | — | "Candidatura enviada" | AUSENTE (Fase 3) |
| Selecionar | Candidatos (empresa) | Escolher o prestador | dono, gestor, operador | Candidatura | Contrato | AUSENTE (Fase 3) |
| Aceitar contrato | Contrato | Registrar o aceite | Empresa e prestador | Versão do contrato | Agenda | AUSENTE (Fase 3) |
| Fazer check-in / check-out | Serviço do dia | Registrar localização e foto | Prestador alocado | Localização e foto | Execução / validação | AUSENTE (Fase 3) |
| Validar serviço | Serviço concluído (empresa) | Aprovar ou abrir divergência | dono, gestor, operador | Motivo, se houver divergência | Nota fiscal e pagamento | AUSENTE (Fase 3) |
| Enviar nota fiscal | Serviço validado (prestador) | Enviar arquivo | Prestador alocado | Arquivo | Pagamento | AUSENTE (Fase 3) |
| Ficar online | Feed do motorista | Disponibilidade | Motorista aprovado | — | Recebe ofertas | EXISTENTE |
| Falar com o suporte | Ajuda | Triagem e canal humano | Qualquer conta | Módulo, operação, problema | Resposta ou canal | AUSENTE (UX-6) |

---

## 6. Mapa de telas (mobile-first)

| Área | Telas | Navegação inferior |
|---|---|---|
| Público | Home, `/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, `/ajuda`, páginas legais | Cabeçalho com menu (sem barra inferior) |
| Entrada | `/entrar`, cadastro curto, `/inicio` (atividades e ativação) | — |
| Empresa | Painel, publicar frete, publicar serviço, minhas oportunidades, candidatos e propostas, equipe, frota, dados, financeiro | Início · Oportunidades · Equipe · Mais |
| Motorista | Feed de fretes com filtros, detalhe, viagem ativa, histórico, perfil | Fretes · Viagem · Ganhos · Perfil |
| Prestador | Feed de serviços com filtros, detalhe, agenda, serviço do dia (check-in), perfil | Serviços · Agenda · Ganhos · Perfil |
| Comum | Notificações, chat da operação, suporte | Sino no cabeçalho |
| Torre | Fila de cadastros (EXISTENTE), fretes, serviços, exceções, suporte, configurações (canal de suporte, taxas) | Abas do `/admin` |

Visual: cores, tipografia, componentes e animações conforme `ux-arquitetura.md` §7 e `descoberta-comercial.md` §6. Azul-marinho `#08294F`, amarelo `#FECE02` só na ação principal, branco e a logo oficial.

---

## 7. Arquitetura técnica

| Tipo | Itens |
|---|---|
| **Reutilizar sem mudança** | `ContaProvider`, `RotaProtegida`, `conta.ts`, telas da empresa, `PerfilPrestador`, `EnvioDocumentos`, `FilaCadastros`, `ChatFrete`, serviços de GPS e viagem, Functions de despacho, PIN, evidências e pagamento, `dispositivos` e push, PWA |
| **Adaptar** | `Home.tsx` (substituída na COM-2); `AppRoutes.tsx` (rotas públicas novas, sob demanda); `NovaEmpresa` (passos, CAD-1); `DriverCadastro` (passos sem mudar o que grava, CAD-2); `platformLinks.ts` (o suporte sai do código na UX-6) |
| **Criar** | `src/ui` (UX-2); `src/publico` (páginas, seções, consentimento); `src/lib/consentimento.ts`; Fase 2: `src/features/fretes/mural` + `propostas` + Functions `enviarPropostaFrete`, `escolherPropostaFrete` + `veiculos` da organização; Fase 3: `src/features/servicos` + coleção `servicos` (com `candidaturas` e `alocacoes`) + Functions de publicar, candidatar, selecionar, check-in, validar e nota fiscal |
| **Regras novas** | Cada coleção nova só é gravada pelo servidor; leitura por membro ativo da organização, pelo interessado ou pela Torre (padrão da 1.1) |
| **Exports das Functions** | Cada Function nova muda `functions-exports.test.ts` (hoje 46) de forma consciente; o deploy usa `--force` |

**Dependências entre partes:**
- Fase 2 depende da projeção pública do frete sem dados pessoais (achado antigo: o motorista ainda vê o telefone do cliente).
- Fase 3 depende das decisões financeiras de Serviços e do contrato (J7).
- As páginas públicas não dependem de backend novo.

---

## 8. Plano de execução em PRs

| # | PR | Entrega | Depende de |
|---|---|---|---|
| 1 | **UX-2** | Tema e componentes `src/ui`, logo | Aprovação do tema |
| 2 | **COM-1** | Consentimento de cookies e AdSense condicionado | UX-2 |
| 3 | **COM-2** | Layout público e nova Home | COM-1 |
| 4 | COM-3 | `/fretes` e `/fretes/motoristas` | COM-2 |
| 5 | COM-4 | `/servicos` e `/servicos/prestadores` | COM-2 |
| 6 | COM-5 | `/empresas`, `/ajuda`, páginas legais | Textos do jurídico |
| 7 | CAD-1 e CAD-2 | Cadastros em passos | UX-2 |
| 8 | F2.1 | Projeção pública do frete sem dados pessoais e filtros no feed | — |
| 9 | F2.2 | Mural, interesse e propostas | F2.1 e decisão comercial do mural |
| 10 | F2.3 | Frota da transportadora | F2.2 |
| 11 | S3.1–S3.5 | Serviços: publicação → feed → candidatura → contrato → check-in → validação → nota → pagamento | Decisões financeiras e jurídicas |
| 12 | UX-6 | Suporte configurável pela Torre | — |

**Primeira entrega recomendada:** UX-2 + COM-1 + COM-2, em três PRs empilhados. Elas trazem o visual novo, resolvem o risco de LGPD do AdSense e a Home nova, sem tocar em backend, pagamentos ou nas rotas protegidas.

---

## 9. Critérios de aceite e testes

| Frente | Critério | Teste |
|---|---|---|
| Todas | Nenhum erro novo de TypeScript; build; todas as suítes verdes; rotas protegidas e 7 redirecionamentos intactos | CI atual |
| Páginas públicas | Todo botão leva a uma rota existente ou aparece como "Em breve", sem link | Teste que percorre a matriz e confere cada destino contra `AppRoutes` |
| Cookies | Nenhum script opcional antes da escolha | Teste de tela e Playwright sem requisição ao AdSense |
| Visual | Contraste AA, 320 px sem rolagem lateral, `prefers-reduced-motion` respeitado | Playwright (já existe para 320 e 360 px) |
| Desempenho | Home no pacote principal sem crescer mais de ~10% | Comparação do build |
| Fase 2 | O motorista não recebe telefone nem nome do cliente antes do aceite; proposta só de motorista compatível | Regras e Functions no emulador |
| Fase 3 | O prestador só vê serviços compatíveis; o endereço exato só depois da seleção; taxa calculada no servidor | Regras e Functions no emulador |

---

## 10. Riscos e decisões pendentes

| # | Tema | Recomendação |
|---|---|---|
| R1 | Copiar a cara da Fretebras ou da PX | Usar só os padrões funcionais (filtros, passos, acordeão); textos, imagens e cores próprios |
| R2 | Expor dados pessoais no feed | A F2.1 vem antes de qualquer feed público ou mural |
| R3 | Prometer o que não existe | Selo "Em breve" e textos revisados contra esta matriz |
| D-M1 | Modo mural: cobrar acima da cota gratuita, ou só ao contratar | Decidir antes da F2.2 |
| D-M2 | Feed público (sem login) como fonte de aquisição, como faz a Fretebras | Sim, depois da F2.1, só com rota, carga e veículo; sem preço nem contato |
| D-M3 | Transportadora vê o mural pelos motoristas da frota | Decidir antes da F2.3 |
| D-M4 | Garantia de pagamento em Serviços (crédito pré-pago ou outro) | Decisão comercial e jurídica antes da S3 |
| D-M5 | Pedir CPF do responsável e "é sócio?" no cadastro da empresa | Só se o jurídico exigir |
| — | D-C1 a D-C9 de `descoberta-comercial.md` | Continuam valendo |
