# Homologação real (projeto `fretogo-homologacao`)

O roteiro `fretemax-projeto-final/scripts/homologacao-real.mjs` testa a homologação de verdade, sem emulador:

- usa contas fictícias `*-hml@exemplo.test`;
- passa pelas mesmas portas do aplicativo: Authentication, as 98 Functions publicadas e o Firestore com as regras publicadas;
- não usa acesso de administrador nem grava no banco por fora das regras;
- só aceita esse projeto.

```bash
NODE_USE_ENV_PROXY=1 HML_SENHA_ARQUIVO=<arquivo fora do repositório> node scripts/homologacao-real.mjs fase-a <pasta>
NODE_USE_ENV_PROXY=1 HML_SENHA_ARQUIVO=<arquivo fora do repositório> node scripts/homologacao-real.mjs fase-b <pasta>
```

- **Fase A:** contas, autenticação, recuperação de senha, cadastro único, empresa, perfis dos profissionais, documentos no Storage privado, pedidos à Torre e as recusas de segurança.
- **Fase B:** aprovações pela fila da Torre; vagas de ajudante e de motorista sem veículo; candidatura, seleção e contrato PDF assinado pelas duas partes; presença com ponto, PIN, foto e GPS; saída, conclusão, avaliação e extrato.
  - Exige a permissão `admin` na conta fictícia `torre-hml@exemplo.test`, dada só na homologação por `bash homologacao-gcloud.sh --torre-teste --aplicar` no Cloud Shell.
- **Fretes:** a cotação depende do Google Maps no servidor. Sem `GOOGLE_MAPS_API_KEY_HOMOLOGACAO`, o servidor recusa ("Serviço de rotas indisponível") e o ciclo fica **bloqueado**.

## Fase A, 2026-12-31 22:31 UTC: 30 aprovadas, 0 reprovadas, 2 bloqueadas
| Ciclo | Verificação | Situação | Evidência |
|---|---|---|---|
| Autenticação | conta torre | aprovado | já existia; login por e-mail ok |
| Autenticação | conta empresa | aprovado | já existia; login por e-mail ok |
| Autenticação | conta transportador | aprovado | já existia; login por e-mail ok |
| Autenticação | conta motorista | aprovado | já existia; login por e-mail ok |
| Autenticação | conta ajudante | aprovado | já existia; login por e-mail ok |
| Autenticação | senha errada é recusada | aprovado | INVALID_LOGIN_CREDENTIALS |
| Autenticação | recuperação de senha (envio do e-mail) | aprovado | pedido aceito para ajudante-hml@exemplo.test |
| Segurança | Function sem login | aprovado | UNAUTHENTICATED: Entre na conta para continuar. |
| Cadastro | primeiro cadastro sem aceitar os termos | aprovado | FAILED_PRECONDITION: É preciso aceitar os termos de uso e a política de privacidade. |
| Cadastro | cadastro único: torre | aprovado | ok |
| Cadastro | cadastro único: empresa | aprovado | ok |
| Cadastro | cadastro único: transportador | aprovado | ok |
| Cadastro | cadastro único: motorista | aprovado | ok |
| Cadastro | cadastro único: ajudante | aprovado | ok |
| Segurança | ajudante não lê o cadastro da empresa | aprovado | HTTP 403 |
| Segurança | cada um lê o próprio cadastro | aprovado | HTTP 200 |
| Empresa | criar empresa com as quatro capacidades | aprovado | já criada numa rodada anterior |
| Empresa | mesmo CNPJ não cria outra empresa | aprovado | ALREADY_EXISTS: Este documento já tem uma organização na plataforma. Peça a um responsável por ela para adicionar você. |
| Empresa | enviar documento (Storage privado) | aprovado | arquivo guardado; o app recebe só o caminho |
| Empresa | pedir verificação à Torre | aprovado | Já existe uma verificação em análise. |
| Ajudante | perfil: funções, região, raio e disponibilidade | aprovado | ok |
| Ajudante | enviar documento | aprovado | ok |
| Ajudante | pedir verificação à Torre | aprovado | ALREADY_EXISTS: Já existe uma verificação em análise. |
| Segurança | ajudante não abre o painel da Torre | aprovado | PERMISSION_DENIED: Só a Torre de Controle vê o painel. |
| Segurança | ajudante não publica vaga da empresa (vaga completa) | aprovado | PERMISSION_DENIED: Você não tem acesso a esta organização. |
| Motorista sem veículo | enviar foto da CNH | aprovado | ok |
| Motorista sem veículo | perfil com CNH E, experiência e região | aprovado | ok |
| Transportador | cadastro com veículo (fica pendente) | aprovado | já existia |
| Fretes | cotação da viagem (distância pelo Maps) | bloqueado | FAILED_PRECONDITION: Serviço de rotas indisponível. Erro de configuração no servidor. |
| Ajudante | feed de vagas abertas (regras do Firestore) | aprovado | HTTP 200, 0 vaga(s) |
| Segurança | feed sem filtro de atividade é recusado | aprovado | HTTP 403 |
| Torre | conta da Torre com permissão admin | bloqueado | uid (uid da conta fictícia): falta conceder admin (só na homologação) |

Defeitos encontrados no próprio roteiro e corrigidos antes deste resultado:
- **Termos:** o teste "cadastro sem aceitar os termos" só vale no primeiro cadastro (o servidor exige o aceite só ali). Ganhou uma conta própria, que nunca conclui o cadastro.
- **Vaga:** o teste "ajudante não publica vaga da empresa" era recusado por dado incompleto, o que não prova a permissão. Agora manda uma vaga completa, e a recusa é `PERMISSION_DENIED`.

## Fase B, 2026-12-31 23:06 UTC: 47 aprovadas, 0 reprovadas, 1 bloqueada
Os cinco logins também passaram (fora da tabela).

| Ciclo | Verificação | Situação | Evidência |
|---|---|---|---|
| Torre | conta da Torre com permissão admin | aprovado | admin: true |
| Torre | painel do servidor | aprovado | ok |
| Torre | fila de verificações | aprovado | HTTP 200, 0 pendente(s) |
| Segurança | empresa não decide verificação | aprovado | PERMISSION_DENIED: Ação restrita à Torre. |
| Transportador | Torre aprova o cadastro com veículo | aprovado | status aprovado (Este cadastro não está aguardando análise.) |
| Ajudante | atualizar disponibilidade (dia inteiro) | aprovado | ok |
| Ajudante | empresa publica vaga de ajudante | aprovado | ok |
| Segurança | motorista sem veículo não se candidata a vaga de ajudante | aprovado | FAILED_PRECONDITION: Faça o cadastro de prestador para encontrar serviços. |
| Ajudante | candidatura | aprovado | ok |
| Ajudante | empresa seleciona (gera o contrato v1) | aprovado | ok |
| Ajudante | contrato em PDF gerado | aprovado | versão 1, hash 049f45613dd8 |
| Segurança | assinatura com hash diferente é recusada | aprovado | FAILED_PRECONDITION: Esta não é a versão em assinatura. Abra o contrato de novo. |
| Ajudante | empresa assina | aprovado | ok |
| Ajudante | ajudante assina (contrato confirmado) | aprovado | ok |
| Ajudante | empresa marca o ponto de chegada | aprovado | ok |
| Ajudante | empresa gera o PIN do dia | aprovado | PIN gerado (não registrado no relatório) |
| Segurança | entrada longe do local é recusada | aprovado | FAILED_PRECONDITION: Você está a 11,2 km do local do serviço. A entrada só é registrada a até 300 m. |
| Segurança | saída sem entrada é recusada | aprovado | FAILED_PRECONDITION: Registre a entrada antes da saída. |
| Segurança | PIN errado é recusado | aprovado | FAILED_PRECONDITION: PIN incorreto. Restam 4 tentativa(s). |
| Ajudante | entrada com foto, GPS e PIN | aprovado | ok |
| Segurança | entrada repetida é recusada | aprovado | FAILED_PRECONDITION: A entrada de hoje já foi registrada. |
| Ajudante | saída com GPS | aprovado | ok |
| Ajudante | empresa conclui | aprovado | ok |
| Ajudante | ajudante avalia a empresa | aprovado | ok |
| Ajudante | empresa avalia o ajudante | aprovado | ok |
| Financeiro | extrato do ajudante (só o valor dele) | aprovado | {"disponivel":true,"diariaCentavos":15000,"diasPrevistos":1,"diasCompletos":1,"previstoProfissionalCentavos":15000,"realizadoProfissionalCentavos":15000,"situacaoPagamento":"sem_cobranca","aviso":"Valores previstos. Nesta fase o FRETOGO não cobra nem paga: o p… |
| Financeiro | extrato da empresa (taxa proposta, cobrança desligada) | aprovado | {"disponivel":true,"diariaCentavos":15000,"diasPrevistos":1,"diasCompletos":1,"previstoProfissionalCentavos":15000,"realizadoProfissionalCentavos":15000,"situacaoPagamento":"sem_cobranca","aviso":"Valores previstos. Nesta fase o FRETOGO não cobra nem paga: o p… |
| Motorista sem veículo | empresa publica vaga de motorista (2027-01-05) | aprovado | ok |
| Segurança | ajudante não se candidata a vaga de motorista | aprovado | FAILED_PRECONDITION: Faça o cadastro de motorista para dirigir veículo de empresa. |
| Segurança | agenda recusa candidatura que choca com contrato confirmado | aprovado | FAILED_PRECONDITION: Você já tem um contrato confirmado em 05/01/2027 nesse horário ("Motorista de carreta (homologação 2026-12-31)", 06:00 às 18:00). Este serviço é das 06:00 às 18:00. |
| Motorista sem veículo | empresa cancela a vaga que chocou | aprovado | ok |
| Motorista sem veículo | empresa publica vaga de motorista (2027-01-08) | aprovado | ok |
| Segurança | agenda recusa candidatura que choca com contrato confirmado | aprovado | FAILED_PRECONDITION: Você já tem um contrato confirmado em 08/01/2027 nesse horário ("Motorista de carreta (homologação 2026-12-31)", 06:00 às 18:00). Este serviço é das 06:00 às 18:00. |
| Motorista sem veículo | empresa cancela a vaga que chocou | aprovado | ok |
| Motorista sem veículo | empresa publica vaga de motorista (2027-01-11) | aprovado | ok |
| Motorista sem veículo | candidatura (CNH E aprovada) | aprovado | ok |
| Motorista sem veículo | empresa seleciona | aprovado | ok |
| Motorista sem veículo | contrato em PDF gerado | aprovado | versão 1 |
| Segurança | profissional não assina antes da empresa | aprovado | FAILED_PRECONDITION: A empresa ainda não assinou este contrato. |
| Motorista sem veículo | empresa assina | aprovado | ok |
| Motorista sem veículo | motorista assina (contrato confirmado) | aprovado | ok |
| Financeiro | extrato do motorista sem veículo | aprovado | {"disponivel":false,"motivo":"Esta contratação não tem diária registrada no FRETOGO."} |
| Fretes | cotação, publicação, oferta, aceite, PIN, entrega | bloqueado | FAILED_PRECONDITION: Serviço de rotas indisponível. Erro de configuração no servidor. |

Extrato do contrato concluído (ajudante), pelos dois lados:
- **Profissional:** diária e total de R$ 150,00; `situacaoPagamento: sem_cobranca`; nenhum campo de taxa.
- **Empresa:** a mesma diária; taxa `servicos-v1` em estado **proposta**, 15% (R$ 22,50), total de R$ 172,50, com o aviso "Taxa FRETOGO proposta, ainda não cobrada". Nada é cobrado nem pago.

Defeitos encontrados no roteiro, corrigidos e repetidos (o servidor estava certo nos três):
1. **Turno fora da disponibilidade:** a vaga de teste tinha turno de 24 h e o ajudante, disponibilidade das 06h às 18h. A recusa foi correta. O ajudante agora atualiza a disponibilidade pelo perfil.
2. **Recusas pelo motivo errado:** três recusas passavam por falta de contrato. Agora a recusa só conta com a mensagem esperada (distância, PIN incorreto, entrada repetida).
3. **Segunda rodada:** a agenda recusa, corretamente, uma vaga que choca com contrato confirmado. O roteiro confere essa recusa, cancela a vaga e tenta datas livres.

## Fase B, segunda rodada (2026-12-31 23:51 UTC): 51 aprovadas, 0 reprovadas, 1 bloqueada
Novidade: o **motorista sem veículo** completou o ciclo inteiro numa vaga de hoje com diária de R$ 200,00. Contrato, assinaturas, ponto de chegada, PIN, entrada com foto, GPS e PIN, saída, conclusão, avaliações e extrato.

| Verificação | Situação | Evidência |
|---|---|---|
| conta motorista | aprovado | já existia; login por e-mail ok |
| motorista sem veículo não se candidata a vaga de ajudante | aprovado | FAILED_PRECONDITION: Faça o cadastro de prestador para encontrar serviços. |
| empresa publica vaga de motorista (2026-12-31) | aprovado | ok |
| ajudante não se candidata a vaga de motorista | aprovado | FAILED_PRECONDITION: Faça o cadastro de motorista para dirigir veículo de empresa. |
| candidatura (CNH E aprovada) | aprovado | ok |
| empresa seleciona | aprovado | ok |
| contrato em PDF gerado | aprovado | versão 1 |
| empresa assina | aprovado | ok |
| motorista assina (contrato confirmado) | aprovado | ok |
| empresa marca o ponto de chegada | aprovado | ok |
| empresa gera o PIN do dia | aprovado | ok |
| motorista: entrada sem foto é recusada | aprovado | INVALID_ARGUMENT: Tire a foto de chegada no local para registrar a entrada. |
| motorista: conclusão antes da saída é recusada | aprovado | FAILED_PRECONDITION: Ainda não há nenhum dia com entrada e saída. Se o serviço não aconteceu, cancele a vaga. |
| entrada com foto, GPS e PIN | aprovado | ok |
| saída com GPS | aprovado | ok |
| empresa conclui | aprovado | ok |
| empresa avalia o motorista | aprovado | ok |
| motorista avalia a empresa | aprovado | ok |
| extrato do motorista sem veículo (profissional) | aprovado | {"success":true,"papel":"profissional","origemDiaria":"contrato","status":"concluida","extrato":{"disponivel":true,"diariaCentavos":20000,"diasPrevistos":1,"diasCompletos":1,"previstoProfissionalCenta… |
| extrato do motorista sem veículo (empresa) | aprovado | {"success":true,"papel":"empresa","origemDiaria":"contrato","status":"concluida","extrato":{"disponivel":true,"diariaCentavos":20000,"diasPrevistos":1,"diasCompletos":1,"previstoProfissionalCentavos":… |

Extrato do motorista: ele vê R$ 200,00. A empresa vê a taxa proposta de 15% (R$ 30,00), total de R$ 230,00, e `sem_cobranca`. As Functions foram publicadas com a cotação já preparada para a Routes API (run 53057352061: 98 de 98, nenhuma apagada). A cotação segue bloqueada **só** pela falta da chave do servidor.

## Fase B, terceira rodada com o repasse manual (2027-01-02 01:40 UTC): 72 aprovadas, 0 reprovadas, 1 bloqueada

Publicação antes da rodada: "Deploy homologação" 53228813556 (`2eaafda`, alvo `functions,firestore`, sem exclusão): 108 Functions publicadas, nenhuma apagada.

Achado e corrigido nesta rodada (PR #64): às 22h16 de Brasília a vaga para **hoje** era recusada ("A data de início já passou") porque o servidor usava a data em UTC. Na primeira tentativa da noite a publicação das vagas falhou por isso; depois da correção, passou.

Ciclo do repasse manual, no servidor real, com o motorista sem veículo fictício (dia de R$ 200; taxa de 15% só calculada):

| Verificação | Resultado |
|---|---|
| Empresa não simula o próprio pagamento | recusado (só a Torre) |
| Torre simula o pagamento da empresa (só homologação) | total 23000 centavos, 1 dia criado |
| Dia trabalhado vira um pagamento | `aguardando_confirmacao`, 20000 centavos |
| Profissional não vê a taxa | campos sem taxa |
| Motorista não aprova o próprio dia | recusado |
| Empresa não lê a chave Pix | recusado |
| Empresa aprova o dia | ok |
| Sem chave Pix o dia espera | `aguardando_dados_pagamento` |
| Motorista cadastra a chave Pix | ok |
| Dia entra na fila da Torre | `pronto_para_repasse`, chave mascarada |
| Fila não mostra a chave inteira | ok |
| Torre lê a chave com motivo (auditado) | ok |
| Pix com valor diferente do devido | recusado |
| Motorista não registra Pix | recusado |
| Torre registra o Pix fictício com comprovante | ok |
| Segundo registro do mesmo dia | recusado ("aguardando conferência") |
| Profissional não vê "pago" antes da conferência | "O Pix foi registrado e está em conferência." |
| Torre confere e marca pago | ok |
| Profissional vê pago e abre o comprovante | ok, PDF |
| Dia pago não é pago de novo | recusado |

Nenhum dinheiro foi transferido: o Pix é fictício e o pagamento da empresa é simulado. As telas ainda não foram validadas no preview (depende do link de compartilhamento).

Bloqueado: Fretes, porque a cotação depende da chave do Maps no servidor (`GOOGLE_MAPS_API_KEY_HOMOLOGACAO` ainda vazia).

## Ainda não testado em ambiente real
- **Telas no preview:** fechadas pela proteção da Vercel; é preciso um link "Share" de 24 h, gerado pelo responsável.
- **Celular:** Android e iPhone.
- **Avisos:** notificações push.
- **Mapa no navegador.**
- **Pagamentos:** Mercado Pago em modo de teste.
- **Fretes:** o ciclo completo (Maps).
