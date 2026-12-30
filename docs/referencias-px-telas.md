# Telas da PX × FRETOGO: o que temos, o que melhorar e o que falta

Fonte: capturas enviadas pelo responsável em 29/12/2026. São as páginas públicas `ajudantepx.com.br` (Home, `/empresas`, `/ajudantes`, Sobre nós, Blog) e telas do aplicativo na conta de prestador dele (perfil, preferências, minha conta).

As capturas **não** estão no repositório porque mostram dados pessoais (nome, telefone, e-mail, endereço e chave PIX). Nenhum desses dados foi copiado para cá.

A PX é **referência de organização e de fluxo**, não de marca. A FRETOGO usa a própria identidade (azul-marinho `#08294F` e amarelo `#FECE02`), textos próprios e só promete o que já funciona. Nunca usamos logos de clientes, números ou depoimentos que não temos.

Uma diferença de produto importa aqui: a PX não tem o **motorista com veículo** (transportador, agregado). Na FRETOGO ele existe e tem cadastro próprio, com documento do veículo e CNH. Por isso a oferta para ele é outra, mas a página dele segue o mesmo formato das outras.

Legenda: **Tem** = já funciona na FRETOGO (em branch ou main). **Melhorar** = existe, mas fica abaixo da referência. **Falta** = não existe.

## 1. Páginas públicas

| Bloco na PX | FRETOGO hoje | Situação |
|---|---|---|
| Menu: Para empresas, Para profissionais, Sobre, Atendimento, Blog + "Quero contratar" e "Quero ser" | `EstruturaPublica.tsx`: Fretes, Serviços, Empresas, Ajuda + Entrar | **Tem**; falta "Sobre" |
| Hero com foto de pessoa uniformizada + duas chamadas | Hero com ilustração própria em SVG (COM-6) + chamadas | **Melhorar**: foto própria quando houver (nunca de banco de imagens) |
| "Quem já confia" (logos de clientes) | não existe | Só com clientes reais e autorização: **não fazer agora** |
| Vantagens em 3 ou 4 cartões | cartões de benefícios nas páginas de Serviços e Fretes | **Tem** |
| "Contrate em poucas etapas" (1 a 5) | "Como funciona" com etapas reais e selos de disponibilidade | **Tem** |
| Escolha por tipo de serviço (cartões com foto) | categorias com ícones próprios | **Melhorar**: cartões maiores por atividade |
| Perguntas frequentes em lista abrindo e fechando | FAQ por página + `/ajuda` com busca | **Tem** |
| Página do profissional: "Como se tornar" em 3 passos | `/servicos/prestadores` e `/fretes/motoristas` | **Tem**; padronizar os três profissionais no mesmo formato |
| Sobre nós, fundadores, prêmios, ISO | não existe | **Falta** uma página "Sobre" curta; prêmios e certificações só se forem reais |
| Blog | não existe | Fora do escopo do lançamento |
| Rodapé com endereço, contato, termos e privacidade | rodapé com termos, privacidade, cookies e WhatsApp do suporte | **Tem** |

**Um domínio só:** as páginas ficam em rotas de `www.fretogo.com.br` (`/fretes`, `/servicos`, `/empresas`...). Isso mantém um só login, um só PWA e um só endereço para o Google. Subdomínios na Hostinger não são necessários para isso. Se um dia forem criados, é mudança de DNS, que só o responsável faz, depois da homologação (`docs/plano-lancamento-producao.md`).

## 2. Aplicativo: perfil e cadastro do profissional

| Tela da PX | FRETOGO hoje | Situação |
|---|---|---|
| Locomoção: veículo próprio, aplicativo, ônibus, bicicleta, a pé, outros (vários) | `TRANSPORTE_PRESTADOR`: próprio, público, fornecido pela empresa (um) | **Melhorar**: permitir marcar mais de um |
| Refeição: incluída no contrato, marmita da empresa, tanto faz | `ALIMENTACAO_PRESTADOR`: própria, fornecida pela empresa, indiferente | **Tem** |
| Disponibilidade semanal: seg–sex, fim de semana, feriados, diurno, noturno, tanto faz | dias e horários por dia + `preferencias.turno` e `feriados` (FEED-2) | **Tem**, e com mais detalhe |
| Distância do contrato (até X km) | `raioKm` no perfil | **Tem** |
| Duração: curtinho 1–7, curto 8–15, médio 16–25, longo 26–45, tanto faz | `DURACAO_PREFERIDA` com as mesmas faixas (longo = 26+) | **Tem** |
| "Destaque seu perfil (6/7)" com lista de itens | `completudeDoPerfil` (7 itens: atividades, região, dias, preferências, telefone, documento, aprovação) | **Tem** |
| Documentos | envio para a Torre (`EnvioDocumentos.tsx`) | **Tem** |
| Comprovante de residência | tipo `comprovante_endereco` aceito | **Tem** (exigência legal pendente do jurídico) |
| Minha conta: foto, telefone, contato de emergência, e-mail, endereço, chave PIX, excluir conta | `/conta`: dados, avisos, exclusão (LGPD) | **Melhorar**: foto de perfil e contato de emergência. A chave PIX entra só com o repasse (E5-4) |
| Menu do perfil: configurações, preferências, suporte, termos, sair | `/conta` e menu inferior por área | **Tem**; o suporte em chat é da E6 |
| Nível, pontos, conquistas, "indique e ganhe" | não existe | Fora do escopo: depende de decisão comercial |
| Academia e certificados (cursos) | não existe | Fora do escopo |
| Botão flutuante de atendimento | "FTI Online" só nas telas antigas | E6 (suporte automatizado com atendimento humano) |

### Cadastro por profissional (o formato é o mesmo; o conteúdo muda)
- **Ajudante**: o cadastro da PX serve de modelo, e a FRETOGO já cobre atividades, região, raio, dias, preferências, documento e Torre.
- **Motorista sem veículo**: o mesmo formato, com a CNH (foto aprovada pela Torre, categoria, validade e EAR) no lugar das atividades.
- **Motorista com veículo (transportador, agregado)**: o cadastro é diferente e continua o atual (`/motorista`). Ele pede veículo, categoria, CRLV e CNH. A PX não tem esse perfil, então a referência para ele é o mercado de fretes.

## 3. Aplicativo: oportunidades e contrato

| PX | FRETOGO hoje | Situação |
|---|---|---|
| Cartão com diária, total, data, horário, cidade, atividade e duração | `CartaoOportunidade` (UX-3, FEED-1) | **Tem** |
| Filtros de região, turno, duração, segmento e esforço | chips de turno, duração, segmento e esforço (FEED-1) | **Tem** |
| "Combina com você" | destaque por preferência (FEED-2) | **Tem** |
| Detalhe com mapa, distância, nota da empresa, atividades, EPIs e botão de candidatura | `DetalheOportunidade` + nota média (FEED-2); endereço exato só depois da seleção | **Tem** (sem chave do Maps, o mapa mostra um aviso) |
| Meu contrato (assinatura, presença, conclusão) | contrato digital, presença com foto, GPS e PIN, conclusão, avaliação e documento fiscal (CONT-1 a CONT-4) | **Tem** |
| Valores e pagamento | valores e livro financeiro sem cobrança (E5-1, E5-2) | Cobrança e repasse: E5-3 e E5-4 |
| Loja | — | Fora do escopo (decisão do responsável) |

## 4. O que entra no plano a partir daqui
1. **UX-4**: ~~padronizar as páginas dos três profissionais no mesmo formato (hero, vantagens, 3 passos, FAQ), com a oferta própria do motorista com veículo, e criar a página "Sobre"~~ (feito na UX-4a: `/servicos/ajudantes`, `/servicos/motoristas`, `/fretes/motoristas` e `/sobre`). Entrada automática depois do login: feita na UX-4b. Falta: locomoção com várias opções, foto de perfil e contato de emergência em `/conta` (UX-4c).
2. **E6**: suporte com atendimento humano (o botão flutuante).
3. **E5-4**: chave PIX do profissional, junto com o repasse autorizado pela Torre.
4. Fora do lançamento: blog, gamificação, cursos e loja.
