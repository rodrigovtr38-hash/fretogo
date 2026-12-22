# FRETOGO: mapa do produto

Etapa E1 (projeto completo da experiência). Legenda: **EXISTE** (no código dos PRs #1 a #26), **PARCIAL**, **NOVO** (a construir), **PROPOSTA** (aguarda aprovação), **PX** (observado nas telas da PX).

## 1. Uma plataforma, dois ambientes

```
FRETOGO (um PWA, uma conta por pessoa)
├── Ambiente EMPRESA     publica, contrata, administra
│     └── a mesma organização pode também PRESTAR (frota, equipe)
└── Ambiente PROFISSIONAL encontra, se candidata, executa
      ├── Transportador  (tem veículo)        → feed de FRETES
      ├── Motorista      (dirige o da empresa) → feed de VAGAS DE MOTORISTA
      └── Ajudante       (serviço operacional) → feed de VAGAS DE SERVIÇO
```

- Uma pessoa tem **uma** conta (`usuarios/{uid}`, EXISTE) e pode ativar várias atividades. Cada atividade tem cadastro complementar, documentos, preferências e feed próprios.
- Uma empresa é uma **organização** (`organizacoes/{id}`, EXISTE) com membros e papéis. Quem é membro alterna entre "Empresa" e "Profissional" pelo seletor do `/inicio` (EXISTE: o `/inicio` já lista as áreas a que a pessoa tem acesso).
- A transportadora usa o ambiente Empresa para cuidar da frota e dos motoristas **e** para responder a fretes em nome da empresa. Não existe "conta de transportadora" separada.

## 2. Quem vê o quê

| Quem | Vê | Não vê |
|---|---|---|
| Empresa contratante | As próprias publicações, candidaturas, propostas, contratos e operações | Publicações e candidatos de outras empresas |
| Empresa prestadora (frota) | Fretes compatíveis com a frota; as próprias propostas | Propostas de concorrentes |
| Transportador | Fretes compatíveis com os veículos aprovados, a capacidade e a região | Vagas de motorista e de ajudante (outro feed) |
| Motorista sem veículo | Vagas para dirigir, compatíveis com a CNH, cursos e região | Fretes; dados de outros candidatos |
| Ajudante | Vagas de serviço compatíveis com funções, distância, dias e duração | Fretes e vagas de motorista |
| Torre | Tudo, com auditoria | — |

Regras que valem para todos:
- Endereço exato, telefone e nome do contato só aparecem **depois da seleção** (PX faz o mesmo: "localização exata após a seleção"). Hoje o feed do motorista ainda mostra o telefone do cliente: corrigir é a etapa F2.1.
- Candidato nunca vê outros candidatos.
- O profissional vê **o valor dele**, não a taxa da plataforma (PX: "Valor definido pela empresa contratante").

## 3. Análise das telas da PX (20 capturas da conta do responsável)

As imagens **não** foram gravadas no repositório: têm dados pessoais (nome, foto, telefone, e-mail, endereço). Abaixo, só a análise funcional.

### 3.1 Feed de contratos (3 telas)
| O que tem | Como usar no FRETOGO |
|---|---|
| Cabeçalho: saudação, link do perfil, nota média, sino com contador | Cabeçalho do ambiente Profissional, com sino (notificações já existem por push; falta a central) |
| "Contratos" com ordenar, buscar e recolher filtros | Feed com ordenação (data, valor, distância) e busca por cidade |
| Filtros em ícones: dias da semana, início do turno, duração, "hoje ou amanhã", contém bônus, região, atividade, segmento, esforço, "Bora juntos!" | Filtros do feed de vagas: data, turno, duração, região, função, segmento, esforço. "Bora juntos" parece candidatura em dupla: NÃO CONFIRMADO, fora do escopo inicial |
| Cartão: valor/dia em destaque, total, datas e nº de dias, "dorme em casa", cidade e hora, função, tipo de operação (rota, movimentação interna, separação), segmento (logística, construção, e-commerce), atividade | Cartão de vaga do FRETOGO com os mesmos blocos, nas cores da marca |
| Selo "Alta chance de ser selecionado" | Selo de compatibilidade calculado no servidor (perfil completo + distância + histórico). PROPOSTA, fase 2 |
| Total maior que dias × diária (R$ 150/dia, total R$ 157) | Existe **bônus** somado ao contrato. PROPOSTA: campo `bonus` na vaga, opcional |

### 3.2 Detalhe do contrato (3 telas)
| O que tem | Como usar |
|---|---|
| Número do contrato, cidade, nº de dias, compartilhar | Detalhe da vaga com código curto e botão de compartilhar |
| "Valores": valor base por dia, valor final "definido pela empresa", link "Entenda" | Bloco de valores do profissional, sem taxa; "Entenda" abre a explicação |
| Hospedagem ("Dorme em casa"), início e fim com hora, calendário | Mesmos campos na vaga |
| Local com distância e mapa com **círculo aproximado**; endereço exato só após seleção | Mapa com área aproximada (Maps já existe); endereço exato liberado na contratação |
| Empresa: nota e nº de avaliações; diferenciais com ✓/✗ (Wi-Fi, local para refeição, guardar pertences) | Reputação da empresa (NOVO) e lista de comodidades do local |
| Atividades do ajudante por tipo; esforço físico com faixa de peso | Atividades e nível de esforço obrigatórios na publicação |
| Itens de segurança (EPI) que o prestador deve levar | Lista de EPI na publicação |
| Barra fixa: valor/dia, total, dias, "Me candidatar" | Barra fixa com "Tenho interesse" |

### 3.3 Preferências do profissional (5 telas)
| PX | FRETOGO hoje (`/perfil/prestador`) | Ajuste |
|---|---|---|
| Locomoção (múltipla): veículo próprio, aplicativo, ônibus, bicicleta, a pé, outros | `transporte`: próprio, público, fornecido pela empresa | Manter as 3 opções; é suficiente para o filtro |
| Refeição (uma): incluída no contrato, marmita da empresa, tanto faz | `alimentacao`: própria, fornecida, indiferente | EXISTE, equivalente |
| Disponibilidade: seg–sex, fim de semana, feriados, só diurno, só noturno, tanto faz | `dias` (seg a dom) | NOVO: `turnos` (diurno, noturno, qualquer) e `feriados` |
| Distância: 0 a 3.000 km, com ± | `raioKm` | EXISTE |
| Duração: 1–7, 8–15, 16–25, 26–45 dias, tanto faz | — | NOVO: `duracoes` |

Cada preferência é uma tela curta com um botão "Salvar". No FRETOGO hoje é um formulário único: dividir em passos é a etapa CAD-3.

### 3.4 Perfil e conta (4 telas)
| PX | Como usar |
|---|---|
| Nome, nota, nível com pontos, conquistas | Nota média: sim (fase de avaliações). Níveis e pontos: **não** no início (custo de regra e de suporte) |
| "Destaque seu perfil (6/7)": checklist com comprovante de residência, notificações, chave Pix, foto, curso, preferências, telefone secundário | Barra de perfil completo, ligada ao que já existe: documentos, notificações, preferências. Chave Pix só quando houver repasse automático |
| Menu: indique e ganhe, documentos, cursos, configurações, preferências, certificados, suporte, termos, sair | Menu do Perfil: documentos, preferências, certificados, suporte, termos, sair. "Indique e ganhe" e cursos ficam fora |
| Minha conta: foto, telefone, contato de emergência, e-mail, endereço, chave Pix mascarada, excluir conta | Minha conta: telefone, contato de emergência (NOVO), e-mail, endereço; **excluir conta** é obrigação da LGPD e ainda não existe |

### 3.5 Suporte, cursos e loja (5 telas)
| PX | Decisão para o FRETOGO |
|---|---|
| Assistente em chat: encerra por falta de resposta, pergunta "resolvido?", nota em estrelas, campo com microfone | Suporte em duas camadas: ajuda automática (o `/ajuda` já tem busca) e atendimento humano; pesquisa "resolvido?" ao fim. O assistente de IA atual depende da decisão D5 |
| Academia: cursos (NR-06, NR-20, postura, condução), trilhas, vídeo semanal de segurança | Fora do escopo do lançamento. Em vez disso: **certificados enviados pelo profissional** e conferidos pela Torre (já cabe em `verificacoes`) |
| Loja de produtos (bonés, camisetas, energético) com menu inferior Contratos, Meu contrato, Loja, Cursos | Fora do escopo. Menu inferior do FRETOGO: Início, Oportunidades, Meus contratos, Perfil |

### 3.6 O que a PX ensina (resumo)
1. **Feed só com o que importa**: valor, datas, local e tipo de trabalho no cartão; o resto no detalhe.
2. **Privacidade progressiva**: área aproximada antes, endereço exato depois da seleção.
3. **Preferências em telas pequenas**, cada uma com seu "Salvar".
4. **Valor do profissional sem taxa**: a taxa é assunto da empresa.
5. **Reputação dos dois lados**: a empresa também recebe nota.
6. **Perfil completo como incentivo**, não como bloqueio.

## 4. Fluxogramas

### 4.1 Cadastro e ativação de atividades
```mermaid
flowchart TD
  A[Página pública] --> B[Entrar com Google]
  B --> C{Conta existe?}
  C -- não --> D[registrarUsuario: nome, telefone, aceite]
  C -- sim --> E[/inicio]
  D --> E
  E --> F{O que você quer fazer?}
  F --> G[Criar ou entrar numa empresa]
  F --> H[Trabalhar como transportador]
  F --> I[Trabalhar como motorista]
  F --> J[Trabalhar como ajudante]
  G --> G1[Dados da empresa → capacidades → documentos] --> T[Torre confere]
  H --> H1[Dados + CNH → veículo → CRLV e RNTRC] --> T
  I --> I1[Dados + CNH, EAR, toxicológico → preferências] --> T
  J --> J1[Dados → funções → preferências → documentos] --> T
  T --> K[Atividade aprovada: feed liberado]
```
EXISTE: entrada Google, `registrarUsuario`, `/inicio`, empresa, perfil do prestador, cadastro antigo do motorista, Torre. NOVO: veículo, CNH estruturada, ativação por atividade em passos.

### 4.2 Navegação da empresa
```mermaid
flowchart LR
  I[Início da empresa] --> P1[Publicar frete]
  I --> P2[Contratar motorista]
  I --> P3[Solicitar ajudantes]
  I --> O[Oportunidades e candidatos]
  I --> C[Contratos e operações]
  I --> F[Financeiro]
  I --> E[Equipe e permissões]
  I --> D[Documentos]
  I --> FR[Minha frota e motoristas]
  I --> FB[Fretes para minha frota]
  P1 --> PG[Revisar total e pagar] --> O
  P2 --> PG
  P3 --> PG
  O --> S[Selecionar] --> C
  C --> A[Confirmar conclusão e avaliar] --> F
```
Os itens P2, P3, FR e FB só aparecem se a empresa ativou a capacidade correspondente.

### 4.3 Navegação do profissional
```mermaid
flowchart LR
  H[Início] --> FD[Oportunidades]
  FD --> T1[Fretes]:::t
  FD --> T2[Vagas de motorista]:::m
  FD --> T3[Vagas de serviço]:::a
  T1 --> X[Detalhe → Tenho interesse / Proposta]
  T2 --> Y[Detalhe → Me candidatar]
  T3 --> Y
  X --> MC[Meus contratos]
  Y --> MC
  MC --> EX[Execução: PIN e GPS / check-in e check-out] --> AV[Avaliar empresa] --> FI[Financeiro]
  H --> PF[Perfil: dados, documentos, preferências, veículos]
```
As abas de Oportunidades aparecem só para as atividades aprovadas.

## 5. Publicação e contratação

| | Frete (M1 e M3) | Vaga de motorista (M2) | Vaga de serviço |
|---|---|---|---|
| Publica | Origem, destino, data, carga, peso, veículo exigido, valor ao transportador | Caminhão disponibilizado, CNH exigida (calculada), cursos, experiência, local, período, turno, remuneração, nº de motoristas | Funções, atividades, esforço, EPI, local, período, turno, refeição, diária, nº de pessoas, comodidades |
| Profissional responde | Aceite direto (modo rápido, EXISTE) ou proposta (mural, NOVO) | Candidatura | Candidatura |
| Seleção | Primeiro aceite ou escolha da proposta | Empresa escolhe; convite a quem já trabalhou | Igual |
| Execução | PIN, GPS, chat, comprovante (EXISTE) | Check-in e check-out com local e hora | Igual, com foto opcional |
| Conclusão | Entrega com PIN + confirmação | Empresa confirma por dia; prazo tácito | Igual |
| Substituição | Republicar (EXISTE) | Reabrir a vaga para a vaga que faltou | Igual |
| Ocorrência | Exceção sem PIN → Torre (EXISTE) | Falta, atraso, ocorrência → Torre | Igual |

## 6. Contas, papéis e permissões

| Nível | Onde | Papéis |
|---|---|---|
| Plataforma | custom claims | Torre (`admin`), QA (`isQA`) — EXISTE |
| Organização | `organizacoes/{id}/membros/{uid}` | dono, gestor, operador, financeiro — EXISTE |
| Capacidade da empresa | `organizacoes/{id}.capacidades` | contrataFrete, contrataMotorista, contrataAjudante, prestaFrete, prestaServico — PROPOSTA |
| Atividade da pessoa | `usuarios/{uid}.atividades` | motorista, prestador (EXISTE); transportador e motorista sem veículo (NOVO, separados) |

Matriz por papel (PROPOSTA a partir da matriz atual de `functions/lib/cadastro-regras.js`):

| Ação | dono | gestor | operador | financeiro |
|---|---|---|---|---|
| Publicar frete ou vaga | ✓ | ✓ | ✓ | — |
| Selecionar profissional | ✓ | ✓ | ✓ | — |
| Pagar a própria publicação (como hoje: quem publica paga) | ✓ | ✓ | ✓ | — |
| Ver o financeiro da empresa (`financeiro.ver`, EXISTE) | ✓ | — | — | ✓ |
| Cadastrar veículo e motorista vinculado (NOVO) | ✓ | ✓ | — | — |
| Gerir equipe (gestor só operador e financeiro, EXISTE) e capacidades (NOVO) | ✓ | ✓ | — | — |
