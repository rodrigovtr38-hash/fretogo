# FRETOGO: modalidades de transporte e serviços

Legenda: **CONFIRMADO** (visto no código ou em fonte pública), **PROPOSTA** (recomendação, ainda não aprovada), **NÃO CONFIRMADO**, **DEPENDE DE NEGOCIAÇÃO**, **DEPENDE DE VALIDAÇÃO JURÍDICA**.

## 1. A ideia em uma frase

Uma conta, quatro formas de contratar, **dois motores**:

| O que a empresa quer | Quem trabalha | Quem tem o veículo | Como se conecta | Motor |
|---|---|---|---|---|
| **M1. Contratar um frete** | Transportador autônomo, agregado ou transportadora | O transportador | Proposta (mural) ou aceite direto (modo rápido, o fluxo atual) | **Frete** |
| **M3. Buscar fretes para a própria frota** | A transportadora e seus motoristas | A transportadora | Proposta ou aceite, no mesmo mural da M1 | **Frete** |
| **M2. Contratar motorista para dirigir o caminhão da empresa** | Motorista profissional sem veículo | A empresa contratante | Vaga → candidatura → seleção | **Contratação por período** |
| **Serviços. Contratar ajudantes e equipes** | Ajudante, equipe ou empresa prestadora | — | Vaga → candidatura → seleção | **Contratação por período** |

Posição crítica (PROPOSTA):
- **A M3 não é um mercado novo.** É o lado prestador da M1, com várias placas e motoristas. Ela usa o mesmo feed, as mesmas propostas e o mesmo pagamento da M1; muda só quem responde (uma organização, que escolhe qual veículo e qual motorista vai).
- **A M2 se parece mais com o ajudante do que com o frete.** Não tem carga com preço por viagem nem piso da ANTT (o caminhão é da empresa); tem diária, jornada, presença, conclusão e avaliação. Por isso usa o motor de contratação por período, com regras e taxa próprias, e nunca o cálculo do frete.
- Assim o código tem dois motores bem testados em vez de quatro fluxos parecidos.

## 2. O que já existe (CONFIRMADO no código)

- **M1, modo rápido**: publicação em `/cliente` (`criarFreteB2B`), preço de referência do servidor (`calcularReferenciaFretoGo`, `functions/index.js`), pagamento antecipado pelo Mercado Pago (`api/pagamento.js`), despacho, aceite (`alterarStatusOperacionalMotorista`), PIN de coleta e entrega, GPS, chat, comprovante e liquidação manual pela Torre.
- **Categorias**: 7 comerciais (moto, carro, utilitários, toco, truck, carreta, bitrem) e nomes antigos equivalentes (`functions/lib/regras-operacionais.js`).
- **Motorista**: cadastro em `motoristas_cadastros`, aprovado pela Torre, com **um** veículo implícito (categoria e placa no próprio cadastro). Não existe cadastro de vários veículos.
- **Empresa**: `organizacoes/{id}` com `papeis: {contratante, prestadora}` e `modulos: {fretes, servicos}`; membros com papéis dono, gestor, operador e financeiro (PRs #5 e #8).
- **Prestador**: `prestadores/{uid}` com funções, região, distância, dias, transporte e alimentação (PR #9).
- **AUSENTE**: mural com propostas, vaga de motorista sem veículo, frota da empresa, motoristas vinculados a uma transportadora, todo o motor de contratação por período.

## 3. Fluxos

### M1. Frete com veículo do transportador
1. Empresa publica: origem, destino, data, carga (tipo, peso, volume), veículo exigido (categoria, carroceria, eixos mínimos), valor que paga ao transportador.
2. Servidor confere o piso (seção 4 de `classificacao-antt.md`) e mostra **Valor do transportador + Taxa FRETOGO = Total**.
3. Pagamento antecipado (fluxo atual).
4. Feed mostra o frete só a quem tem veículo compatível e cadastro aprovado.
5. Modo rápido: o primeiro compatível aceita (como hoje). Modo mural (PROPOSTA, Fase 2): o transportador diz "Tenho interesse" ou faz contraproposta; a empresa escolhe.
6. Execução: PIN, GPS, chat, comprovante (o que já existe).
7. Conclusão: a empresa confirma a entrega ou o prazo de confirmação vence (PROPOSTA: 48 h, igual à prática observada na PX para avaliação).
8. Repasse ao transportador (hoje manual pela Torre).

### M3. Frota da empresa buscando fretes
Igual à M1, com três diferenças:
- quem responde é a organização (papel com permissão `operacoes.publicar` ou um novo `frota.operar`, PROPOSTA);
- na proposta, a transportadora escolhe **qual veículo** e **qual motorista vinculado** vai;
- o repasse vai para a conta da organização (CNPJ), não para a pessoa.
Cadastrar veículos e motoristas **não custa nada**; a taxa só existe numa operação contratada, e é paga pelo contratante do frete.

### M2. Motorista sem veículo
1. Empresa publica a vaga: caminhão disponibilizado (categoria, eixos, combinação, placa opcional), **CNH exigida** (calculada a partir do caminhão, seção 3 de `cadastro-veiculos-e-cnh.md`), cursos exigidos (MOPP etc.), experiência, local de início, rota ou base, período, forma de remuneração (diária, viagem, turno ou contrato), valor e quantidade de motoristas.
2. Servidor mostra **Remuneração do motorista + Taxa FRETOGO = Total** e reserva o valor (pagamento antecipado).
3. Feed de vagas mostra a vaga só a quem tem CNH igual ou superior, documentos válidos e região compatível.
4. Motorista se candidata; empresa seleciona (ou convida quem já trabalhou com ela).
5. Contrato gerado com os termos da vaga; candidatura + seleção valem como aceite (DEPENDE DE VALIDAÇÃO JURÍDICA, J7).
6. Check-in (local e hora), execução, check-out.
7. Empresa avalia e confirma; ou o prazo vence.
8. Repasse ao motorista; nota fiscal do prestador (DEPENDE DE VALIDAÇÃO JURÍDICA/CONTÁBIL, C1).
Nada de cadastro de caminhão nesta modalidade.

### Serviços (ajudantes e equipes)
Mesmo motor da M2, trocando "caminhão e CNH" por "funções, EPI e quantidade de pessoas". A empresa prestadora (ex.: RR Operações) responde com a sua equipe.

## 4. Quem é contratante e quem é prestador em cada operação (PROPOSTA)

Toda operação grava os dois lados, explicitamente:
```
contratante: { orgId, publicadoPor }
prestador:   { tipo: 'pessoa' | 'organizacao', id, veiculoId?, motoristaUid? }
modalidade:  'frete' | 'motorista' | 'servico'
```
Assim a mesma empresa pode ser contratante numa operação e prestadora em outra, sem conta duplicada, e o financeiro sabe para quem vai cada valor.

## 5. Perfis do profissional (PROPOSTA)

Uma pessoa pode ter várias **atividades** ao mesmo tempo (`usuarios/{uid}.atividades`, já existe):

| Atividade | Precisa de | Vê no feed |
|---|---|---|
| Transportador com veículo | Cadastro de motorista aprovado + ao menos 1 veículo aprovado | Fretes compatíveis com os veículos |
| Motorista sem veículo | CNH C, D ou E com EAR, toxicológico válido | Vagas de motorista compatíveis com a CNH |
| Motorista de transportadora | Vínculo ativo com uma organização prestadora | Viagens atribuídas pela transportadora |
| Ajudante | Perfil de prestador | Vagas de serviço |

Feeds separados: **Fretes** e **Vagas** (motorista e serviços) nunca se misturam numa lista.
