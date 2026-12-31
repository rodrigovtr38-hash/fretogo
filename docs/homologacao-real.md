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

## Ainda não testado em ambiente real
- **Telas no preview:** fechadas pela proteção da Vercel; é preciso um link "Share" de 24 h, gerado pelo responsável.
- **Celular:** Android e iPhone.
- **Avisos:** notificações push.
- **Mapa no navegador.**
- **Pagamentos:** Mercado Pago em modo de teste.
- **Fretes:** o ciclo completo (Maps).
