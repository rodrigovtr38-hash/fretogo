# E5-0: especificação comercial, feeds, Torre, escala e PWA

> Só documentação. Nada aqui foi aplicado no código, nas regras ou na cobrança.
> Legenda: **CONFIRMADO** (no código ou em fonte oficial lida) · **PROPOSTA** (recomendação, aguarda decisão) · **NÃO CONFIRMADO** (citado, sem fonte lida nesta etapa) · **A VERIFICAR** (depende de painel, conta ou jurídico).
> Data das consultas: 29/12/2026. Esta etapa reúne os pedidos de E5, E5-0, Torre de Controle e PWA/Play Store, sem desfazer nada do que já foi entregue.

## 0. Decisão de condução

1. Nada do que já existe é refeito. Cadastro único, os três feeds, contrato digital, presença, agenda, documento fiscal e a Torre atual continuam e são **evoluídos**.
2. **Dois modelos comerciais, não três**:
   - **Serviços** (ajudante e motorista sem veículo): uma regra de cobrança para as duas modalidades. Cada uma tem a própria oferta e o próprio feed.
   - **Fretes** (transportador, agregado, frota): outra regra, com outro feed.
3. **Um site, uma PWA e uma conta empresarial.** O site tem várias páginas de entrada, uma por público.
4. A ordem até o lançamento:
   1. E5-0 (este documento);
   2. E5 (lançamentos financeiros e Mercado Pago de teste);
   3. ADMIN-1 a ADMIN-6 (Torre);
   4. UX-4 (feed do transportador);
   5. E6;
   6. E7.

## 1. O que já existe (CONFIRMADO no código)

| Área | Estado |
|---|---|
| Fretes: pagamento antecipado (Checkout Pro), webhook com assinatura, reembolso, correções A1–A5 | Funciona na `main` (PR #11 e anteriores) |
| Taxa de Fretes: 20% para leves e 15% para pesados, sobre `bruto − pedágio`, **descontada do motorista**, em 4 cópias em `functions/index.js` | Funciona; não muda sem aprovação |
| Repasse de Fretes | Manual pela Torre (`liquidarViagemMotorista`) |
| Serviços: vaga com diária informativa (`cobranca: 'nenhuma'`), contrato PDF, presença, conclusão, avaliação, documento fiscal | Em branches (PRs #36 a #51) |
| Taxa de Serviços (15% / 10%) | Só documentada (CD1, CD2); não existe no código |
| Entrada por perfil: `/inicio` lista as atividades (`opcoesDoInicio`), com um menu por área (`menuDaArea`) e rotas separadas | Existe. Quem tem uma única atividade **ainda passa pelo `/inicio`** (falta a entrada direta) |
| PWA única (`id fretogo-app-v2`, `start_url /inicio`, um service worker) | Existe e não muda |

## 2. Referências de mercado

| Plataforma | O que vale para a FRETOGO | Classificação |
|---|---|---|
| **PX** (ajudante e motorista) | A empresa define a diária; uma taxa de agenciamento percentual é **somada** ao valor; créditos pré-pagos válidos por 90 dias; pagamento depois da conclusão, da avaliação (48 h para a confirmação tácita) e do documento fiscal | CONFIRMADO nos termos públicos (lidos em 22/12 e 26/12) |
| PX: aumento automático da diária quando ninguém aceita | Nenhuma fonte pública mostra isso. As diárias diferentes (R$ 130 a R$ 250) são valores escolhidos por cada empresa, para cada operação | NÃO CONFIRMADO; depende da conta autenticada |
| **Fretebras** | O motorista vê fretes do **Brasil inteiro**, com filtros de veículo, carga e raio; a empresa paga assinatura; destaque e motoristas sugeridos | CONFIRMADO (páginas públicas, `consolidacao-mercados.md`) |
| Fretebras: preços (avulso R$ 129,90; planos de R$ 399,90 e R$ 1.199,90) | A página de planos redirecionou para uma página de erro nesta consulta | NÃO CONFIRMADO |
| Uber / 99 | Preço dinâmico por demanda regional e distância até o passageiro | CONFIRMADO em linhas gerais (páginas de ajuda); a fórmula não é pública |
| Lalamove | Preço por distância, veículo e serviços extras; atua em entrega urbana | A fórmula não é pública |
| **ANTT** | Piso = distância × CCD + CC, mais o pedágio; muda com o tipo de carga e os eixos | CONFIRMADO (Lei 13.703/2018). A tabela vigente tem fontes conflitantes: **A VERIFICAR** no site da ANTT antes de usar qualquer número |
| Lei 15.485/2026 (piso vinculante, indenização de até 2× o piso) | Citada por notícia | A VERIFICAR pelo jurídico |

**O que não copiar:**
- preço dinâmico para baixo sobre o trabalhador;
- reduzir em silêncio o valor que o profissional vê;
- assinatura obrigatória no lançamento;
- rota de carro apresentada como rota de caminhão.

## 3. Modelo comercial de Serviços (PROPOSTA)

**Regra:**
- A empresa define a diária do profissional.
- A taxa FRETOGO aparece em linha separada.
- A empresa vê o total antes de publicar.
- O profissional vê o valor cheio. Todos os candidatos veem o mesmo valor, e o contrato assinado fixa esse valor (mudar exige aditivo, que já existe na CONT-1).

**Por diária:**

| Diária | Empresa paga com 15% | Empresa paga com 10% (promoção) | 5 pessoas × 5 dias (valor do profissional) | Total com 15% |
|---|---|---|---|---|
| R$ 130 | R$ 149,50 | R$ 143,00 | R$ 3.250,00 | R$ 3.737,50 |
| R$ 150 | R$ 172,50 | R$ 165,00 | R$ 3.750,00 | R$ 4.312,50 |
| R$ 180 | R$ 207,00 | R$ 198,00 | R$ 4.500,00 | R$ 5.175,00 |
| R$ 200 | R$ 230,00 | R$ 220,00 | R$ 5.000,00 | R$ 5.750,00 |
| R$ 220 | R$ 253,00 | R$ 242,00 | R$ 5.500,00 | R$ 6.325,00 |
| R$ 250 | R$ 287,50 | R$ 275,00 | R$ 6.250,00 | R$ 7.187,50 |

Exemplo grande: 10 pessoas × 22 dias × R$ 200 = R$ 44.000 para os profissionais, R$ 6.600 de taxa (15%) e R$ 50.600 para a empresa.

Os valores não incluem a tarifa do Mercado Pago nem os tributos. Quem absorve a tarifa do meio de pagamento (FRETOGO ou empresa) é a decisão **CM10**, nova.

**Inteligência de preço (PROPOSTA, por fases):**
1. **V1, recomendação.** O servidor compara a diária com as vagas parecidas: mesma atividade, região (geohash de 4 dígitos), turno, esforço e duração. Se a diária estiver no terço de baixo, a empresa vê: "Ofertas parecidas costumam pagar entre R$ X e R$ Y". Ela decide se muda. Até haver dados reais, a faixa vem das próprias vagas e mostra quantas vagas usou; com menos de 10, não aparece.
2. **V2, aumento automático só para cima.** A empresa autoriza um teto antes de publicar. Se a vaga não for preenchida até um prazo, a diária sobe em passos até esse teto. Cada mudança gera uma versão nova da vaga, e todos os candidatos veem a mesma versão. Nunca há redução automática.
3. A FRETOGO **não lucra com a diferença** entre o que a empresa aceitou pagar e o que o profissional recebe. A receita é só a taxa declarada.

**Cobrança:**
- No lançamento, um pagamento por contrato pelo Checkout Pro de teste (reaproveita `api/pagamento.js`).
- Créditos pré-pagos, como na PX, só depois do parecer jurídico (J4, guarda de valores).

## 4. Modelo comercial de Fretes (PROPOSTA)

**Dois produtos separados:**

| | FRETOGO Conecta | FRETOGO Gestão (o fluxo atual) |
|---|---|---|
| O que é | Mural: a empresa publica, os transportadores enviam propostas, a empresa escolhe e o contrato fica entre as partes | Operação acompanhada: pagamento antecipado, despacho, PIN, GPS, fotos, entrega e repasse pela Torre |
| Cobrança | Cadastro gratuito; cota inicial gratuita de publicações (N a definir, CD4); depois, publicação avulsa ou destaque | Taxa por operação concluída |
| Situação | Novo (UX-4) | Existe e é preservado |

**Comparação das taxas (CONFIRMADO para a atual; o resto é PROPOSTA):**

| Valor do frete | Atual, leve (20%) | Atual, pesado (15%) | Regressiva por faixas | Regressiva com percentual único |
|---|---|---|---|---|
| R$ 800 | R$ 160 | R$ 120 | R$ 96 (12,0%) | R$ 96 (12,0%) |
| R$ 2.500 | R$ 500 | R$ 375 | R$ 240 (9,6%) | R$ 200 (8,0%) |
| R$ 10.000 | R$ 2.000 | R$ 1.500 | R$ 690 (6,9%) | R$ 500 (5,0%) |
| R$ 30.000 | R$ 6.000 | R$ 4.500 | R$ 1.490 (5,0%) | R$ 900 (3,0%) |

**Recomendação:**
- Aplicar a regressiva **por faixas**, porque o percentual único cria degraus (um frete de R$ 1.001 pagaria menos taxa que um de R$ 1.000).
- Cobrar a taxa **por fora**, da empresa. O transportador recebe o valor anunciado.
- Só para fretes novos do Gestão; os fretes antigos ficam como estão.
- Plano mensal opcional só depois de haver volume.

Tudo isso depende de CM1 e CM2. Até lá, a taxa atual continua.

**Piso da ANTT:** o servidor calcula o piso com uma tabela **versionada**, que guarda a fonte, a data e a portaria. A tabela só entra depois da conferência do número oficial. A decisão CM9 vale assim: aviso no início, bloqueio depois do jurídico. O piso nunca é substituído por uma média de mercado.

## 5. Feed do transportador (UX-4, PROPOSTA)

**Como é hoje (CONFIRMADO):**
- O `/motorista` escuta em tempo real até 100 fretes `disponivel`/`buscando_motorista` pagos.
- Ordena por `distanciaColetaKm` gravada no frete, não pela posição do motorista.

**Desenho:**
1. **Elegibilidade** (servidor): categoria, peso, carroceria e documentos aprovados. Já existe em parte no aceite (PR #3, `regras-operacionais.js`).
2. **Relevância**: ordem por distância **do caminhão até a coleta**, valor por km carregado, retorno para a cidade-base, nota da empresa e data.
3. O feed é **nacional**, com filtros de origem, destino, raio e veículo. Nenhum frete é escondido só pela distância.
4. Três distâncias separadas na tela:
   - até a coleta (GPS recente ou cidade-base, com "estimada");
   - coleta até a entrega;
   - total.
5. Rotas:
   - O Large Vehicle Routing do Google existe só para clientes aprovados, nos EUA (e Japão em teste), e **não calcula pedágio de caminhão** (CONFIRMADO na documentação do Google). Para o Brasil, usar Routes API comum, rotulada "estimativa", e o pedágio informado pela empresa (como hoje).
   - Fornecedor de rota pesada (por exemplo, HERE ou TomTom): só com custo apresentado e aprovação.

## 6. Páginas públicas (PROPOSTA; o selo de cada recurso segue a COM-7)

Um domínio. As páginas que já existem continuam (`/fretes`, `/fretes/motoristas`, `/servicos`, `/servicos/prestadores`, `/empresas`, `/ajuda`). Proposta de páginas novas:

| Público | Rota proposta | Chamada |
|---|---|---|
| Empresa que contrata ajudantes | `/empresas/ajudantes` | "Publique a diária, receba candidatos e acompanhe a presença" |
| Empresa que contrata motorista sem veículo | `/empresas/motoristas` | "Motorista habilitado para o seu caminhão, com CNH conferida" |
| Ajudante | `/ajudantes` | "Diárias perto de você, com o valor que você recebe na tela" |
| Motorista sem veículo | `/motoristas-sem-veiculo` | "Dirija veículos de empresas, com contrato digital" |
| Transportador | `/fretes/motoristas` (já existe) | "Fretes do Brasil todo para o seu veículo" |

`/motoristas` continua como redirecionamento antigo e não vira página. Nenhuma promessa sem comprovação e nenhum número inventado.

## 7. App: uma instalação, a área certa (PROPOSTA)

- **Entrada automática:**
  - Depois do login, quem tem **uma única atividade** vai direto para ela.
  - Quem tem várias atividades, ou é membro de várias empresas, vê o `/inicio`.
  - Regra pura nova em `src/lib/conta.ts` (`destinoInicial`), com teste.
  - Quando houver `voltar=`, ele tem prioridade.
- **Separação real dos feeds** (já existe; os testes ficam): as regras e as consultas exigem `atividadeExigida`, e o ajudante não lê vaga de motorista. O feed de Fretes exige o cadastro aprovado em `motoristas_cadastros`.
- **"Minhas publicações" da empresa:** uma tela com 4 abas (ajudantes, motoristas, fretes, frota), com filtros de data e situação. Reaproveita as listas que já existem; não cria dados novos.
- **PWA agora, Play Store depois.**
  - A loja usa a mesma PWA em uma Trusted Web Activity (Bubblewrap), com `assetlinks.json` no domínio.
  - Custos e exigências (CONFIRMADO no Google Play Console Help):
    - taxa única de **US$ 25**;
    - conta de organização com **D-U-N-S**, que é gratuito e pode levar até 30 dias;
    - uma conta pessoal nova exige teste fechado com 12 testadores durante 14 dias.
  - A loja **não** resolve a localização com o app fechado; isso exige código nativo, avaliado na E7.

## 8. Torre de Controle (ADMIN-1 a ADMIN-6)

**Auditoria do `src/pages/Admin.tsx` (713 linhas, CONFIRMADO):**

| Achado | Risco | Correção |
|---|---|---|
| Painel calculado no navegador sobre `fretes` com `limit(500)` | Números errados quando houver mais de 500 fretes | Resumos diários gravados pelo servidor |
| `onSnapshot` sobre `motoristas_online` e `motoristas_cadastros` aprovados inteiros | Custo e lentidão em escala | Consulta paginada; tempo real só no mapa de quem está em viagem |
| **"Zerar QA"**: o navegador lê **todos** os fretes e apaga os sem `transactionId`; a regra permite `delete` em `fretes` para Torre e QA | Em produção, um frete real ainda não pago também não tem `transactionId` e seria apagado | **Bloqueante antes da P1**: tirar o botão de produção (só no modo demo) e trocar por uma função do servidor que só apaga `isQA == true` |
| Sem painel de Serviços, sem financeiro separado por mercado, sem papéis internos | A Torre não administra os três mercados | Módulos abaixo |

**Estrutura:** `src/pages/admin/` com um módulo por área, cada um carregado sob demanda. O `Admin.tsx` vira a casca, e `/admin` não muda.

**Áreas:**
1. **Visão geral**, com filtro de período (hoje, 7 dias, 30 dias, mês, personalizado; fuso `America/Sao_Paulo`), modalidade, UF e empresa.
2. **Cadastros e documentos**: reaproveita `FilaCadastros` e `FilaExclusoes`; miniatura primeiro, documento original só quando aberto, sempre auditado.
3. **Serviços**: vagas, candidaturas, contratos a assinar, presença, conclusão e fiscal.
4. **Fretes**: publicados, pagos, aceitos, em trânsito, entregues, ocorrências.
5. **Operação ao vivo** (mapa só de quem está em viagem ou a caminho).
6. **Financeiro**: Fretes e Serviços em visões separadas.
7. **Relatórios** e exportação CSV assíncrona.
8. **Suporte** (E6).
9. **Configurações**: taxas versionadas, papéis e auditoria.

**Indicadores com nome certo** (nunca chamar volume de faturamento):

| Indicador | Origem |
|---|---|
| Volume contratado | Soma dos lançamentos `contratado` |
| Receita FRETOGO | Lançamentos `taxa` reconhecidos |
| Recebido | Pagamentos `aprovado` do Mercado Pago |
| Tarifas do meio de pagamento | `fee_details` do pagamento |
| A pagar | Lançamentos `a_repassar` abertos |
| Repassado | Lançamentos `repasse` executados |
| Reembolsado | Lançamentos `estorno` |

**Papéis internos** (claims novos, sempre conferidos no servidor):
- administrador principal;
- cadastro;
- operação;
- financeiro;
- atendimento;
- auditor (só leitura).

Até a migração, o `admin: true` continua valendo para tudo. Nenhum claim é concedido sem autorização.

## 9. Dados e escala (PROPOSTA)

| Onde | O quê |
|---|---|
| Firestore | Cadastros, vagas, fretes, candidaturas, lançamentos financeiros (`financeiro_fretes/*` e `financeiro_servicos/*`, separados, só gravados pelo servidor, nunca editados: correção = lançamento de ajuste) |
| `resumos_diarios/{AAAA-MM-DD}_{mercado}` | Contadores gravados por função agendada a cada hora (um documento por dia e mercado, sem contador global com gargalo) |
| Cloud Storage | Fotos, PDFs e comprovantes, sem link público (já é assim), com miniatura |
| Consultas | Paginação por cursor, filtro no servidor, geohash nos feeds; nenhum `onSnapshot` sobre coleção nacional |

Custo estimado:
- Hipótese: cada pessoa abre o feed 3 vezes por dia, 20 cartões por página.
- Mil usuários ativos: cerca de 60 mil leituras por dia, dentro da cota gratuita diária de 50 mil a 100 mil.
- 100 mil usuários: cerca de 6 milhões por dia, na ordem de dezenas de reais por dia.
- **A VERIFICAR** com o teste de carga no Firebase de homologação, que é pré-requisito da E7.

## 10. Mercado Pago (CONFIRMADO na documentação; a conta é A VERIFICAR)

- **Split 1:1:**
  - O vendedor conecta a conta por OAuth.
  - A taxa vai em `marketplace_fee` (Checkout Pro) ou em `application_fee` (Checkout Transparente).
  - O Mercado Pago desconta a tarifa dele primeiro.
  - O estorno é dividido entre as duas contas.
  - O dinheiro vai **na hora** para o vendedor: o split **não é custódia** e não retém até o fim do contrato.
- **Para Serviços**, isso significa que um split exigiria que cada profissional tivesse conta Mercado Pago conectada, e o pagamento sairia antes do trabalho. Por isso a E5 começa com o **modelo atual**: recebimento na conta FRETOGO, lançamento "a repassar" e repasse pela Torre depois das condições. Essas condições também dependem do jurídico (J4).
- **Webhook e idempotência:**
  - reaproveita a assinatura `x-signature` (etapa 0.5);
  - adiciona `X-Idempotency-Key` na criação;
  - um lançamento por `payment.id` (`create()` sem repetição).

## 11. Plano da E5 (implementação, depois da aprovação deste documento)

| Etapa | Entrega | Não faz |
|---|---|---|
| E5-1 (feita: `financeiro-servicos.md`) | `functions/lib/financeiro-servicos.js` (cálculo puro: diária × dias × pessoas, taxa pela política versionada gravada na vaga, arredondamento em centavos inteiros) + `config/politicas` + extrato só de leitura para a empresa e o profissional | Não cobra |
| E5-2 (feita: `livro-financeiro.md`) | Lançamentos dos dois mercados (`financeiro_fretes` espelha os campos atuais do frete, sem mudar o cálculo; `financeiro_servicos`), estados: cobrança pendente → recebido → a repassar → repasse autorizado → pago; contestação; estorno | Não paga |
| E5-3 | Checkout de teste do contrato de Serviços, reaproveitando `api/pagamento.js` e `api/webhook.js` com credencial **de teste** (depende do responsável) | Nada real |
| E5-4 | Torre: liberar repasse com dupla confirmação; a condição fiscal só entra depois da decisão contábil (C1) | Não automatiza o PIX |

## 12. Decisões que ficam com você

| # | Decisão | Recomendação |
|---|---|---|
| CM1 / CM2 | Taxa de Fretes por fora e regressiva por faixas | Sim, só para fretes novos do Gestão |
| CM3 | Serviços 15% / 10% promocional | Sim, com a promoção por prazo definido |
| CM4 | Créditos pré-pagos | Depois do jurídico (J4) |
| CM10 (nova) | Quem absorve a tarifa do Mercado Pago | A FRETOGO, dentro da taxa, para o total da empresa ficar previsível |
| CM11 (nova) | Aumento automático da diária (V2) | Só depois de 3 meses de dados da V1 |
| CD4 | Cota gratuita do Conecta | 5 publicações por mês por empresa |
| Painel | Credencial de teste do Mercado Pago, Firebase de homologação, D-U-N-S para a Play Store | — |
| Jurídico e contábil | J2 (piso ANTT), J3 (vínculo), J4 (guarda de valores), C1 (notas), MEI | — |
