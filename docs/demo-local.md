# Ambiente de demonstração local (E4-0)

Ferramenta de validação de cada etapa. Mostra os cinco perfis do FRETOGO funcionando de ponta a ponta, com dados fictícios, sem tocar no Firebase real.

## Por que existe

Os previews da Vercel usam o Firebase de produção (`fretemax-4b257`). Lá estão publicadas as regras de bloqueio total e só as funções já mescladas na `main`. Por isso nenhum preview consegue mostrar os fluxos novos (empresa, frota, motorista sem veículo, ajudante). Aqui tudo roda em emuladores, com as próprias Cloud Functions do repositório.

Recomendação registrada (decisão do responsável): criar um projeto Firebase de homologação e ligá-lo ao ambiente Preview da Vercel. Com isso, os previews passam a mostrar o mesmo que este ambiente.

## Requisitos

- Node 22 e as dependências instaladas: `npm ci` na pasta `fretemax-projeto-final/` e também em `functions/`.
- Java 21 (emuladores do Firebase).
- firebase-tools 15, que já vem nas dependências do projeto. A versão 16 pede Java 25.
- Nenhuma credencial. O projeto usado é `demo-fretogo`, que o Firebase trata como projeto de demonstração e que nunca acessa a nuvem.

## Como rodar

```bash
cd fretemax-projeto-final
npm run demo
```

O comando:
1. sobe os emuladores de Auth (9099), Firestore (8080), Functions (5001) e Storage (9199), conforme `firebase.demo.json`;
2. roda `scripts/demo-semente.mjs`, que apaga os dados dos emuladores e cria tudo de novo chamando as Cloud Functions reais;
3. gera o build de produção em `dist-demo/` e o serve em **http://127.0.0.1:5173**.

Quando aparecer `[demo] Pronto.` e o endereço `Local: http://127.0.0.1:5173/`, abra `/entrar`. Para parar, use `Ctrl+C`: os emuladores são desligados e os dados somem.

### Segurança do modo

- O app só se liga aos emuladores quando há `VITE_USE_EMULATORS=true` **e** o endereço é `localhost` ou `127.0.0.1` (`src/lib/ambienteDemo.ts`, testado em `tests/unit/ambiente-demo.test.ts`).
- Nunca defina `VITE_USE_EMULATORS` na Vercel.
- A semente recusa rodar sem as variáveis dos emuladores ou com um projeto diferente de `demo-fretogo`.
- O `firebase.json` de produção não foi alterado.

## Contas

Todas usam a senha `fretogo-demo`. Na tela `/entrar`, a seção "Demonstração local" tem um botão para cada conta.

| Conta | Perfil | O que já vem pronto |
|---|---|---|
| `empresa-demo@exemplo.test` | Empresa (dona) | Distribuidora Exemplo Ltda (demo), verificada, com as capacidades contrata frete, contrata motorista, contrata ajudante e frota própria. Tem 1 truck aprovado, 1 vaga de motorista e 1 serviço de ajudante, cada um com 1 candidatura. |
| `transportador-demo@exemplo.test` | Transportador com veículo | Cadastro de motorista (truck) aprovado. Há 1 frete disponível e pago. |
| `motorista-demo@exemplo.test` | Motorista sem veículo | CNH categoria E aprovada pela Torre. Candidatura enviada à vaga de carreta. |
| `ajudante-demo@exemplo.test` | Ajudante | Perfil de prestador aprovado, em São Paulo, raio de 30 km, disponível todos os dias das 06h às 18h. Candidatura enviada ao serviço de descarga. |
| `torre-demo@exemplo.test` | Torre de Controle | Claim `admin`. |

## Roteiro de conferência por perfil

Marque cada item. O tour de 27/12/2026 confirmou que todas essas telas abrem com os dados da semente. Os cliques (selecionar candidato, ficar Online, convidar, adicionar pessoa) ainda devem ser conferidos à mão; os mesmos fluxos estão cobertos pelos testes de integração.

**Empresa**
- [ ] `/inicio` mostra a empresa com Publicar frete, Contratar motorista, Solicitar ajudantes, Fretes para minha frota e Área da empresa.
- [ ] `/empresa` lista a empresa com o papel "Dono" e as capacidades.
- [ ] Publicar oportunidade oferece as três escolhas (frete, motorista, ajudantes), cada uma levando ao próprio formulário.
- [ ] Contratar motorista: a vaga aparece com 1 candidatura. "Ver candidatos" mostra o resumo e permite selecionar.
- [ ] Solicitar ajudantes: o serviço aparece com 1 candidatura. "Ver candidatos" permite selecionar.
- [ ] Minha frota: o truck aparece aprovado, com a CNH exigida calculada (C).
- [ ] Motoristas da frota: dá para convidar por e-mail.
- [ ] Minha equipe: a dona aparece. Dá para adicionar uma pessoa que já tenha conta.
- [ ] `/cliente`: "Publicar como" já vem com a empresa, e os dados oficiais aparecem preenchidos.

**Transportador com veículo**
- [ ] `/inicio` mostra "Fretes com meu veículo".
- [ ] `/motorista` abre o painel. Ao ficar Online, o frete compatível aparece. O mapa mostra aviso porque não há chave do Google Maps.

**Motorista sem veículo**
- [ ] `/perfil/motorista-sem-veiculo` mostra "Aprovado" e "CNH E conferida".
- [ ] `/vagas/motorista` mostra a candidatura enviada e a vaga aberta. Um ajudante não vê essa vaga.

**Ajudante**
- [ ] `/perfil/prestador` mostra "Cadastro aprovado" e as atividades.
- [ ] `/vagas/ajudante` mostra a candidatura, o serviço com a distância (cerca de 2 km) e R$ 150,00 por dia. Um motorista não vê esse serviço.

**Torre**
- [ ] `/admin` abre o painel. A aba Frota mostra a fila de cadastros.

## Capturas automáticas

Com o demo rodando, em outro terminal:

```bash
cd fretemax-projeto-final
node scripts/demo-tour.mjs demo-telas
```

O script entra em cada perfil e salva capturas de celular (390×844) de 20 telas em `demo-telas/`, além de `relatorio.txt` com o título de cada tela e os erros de página. A pasta `demo-telas/` está no `.gitignore`. Cada etapa de tela anexa essas capturas ao PR.

## Limitações conhecidas

- Não há Realtime Database emulado. A presença antiga do `/motorista` e do `/cliente` tenta acessar a nuvem e falha sem afetar o restante.
- Não há chave do Google Maps, então os mapas mostram aviso.
- Não há Mercado Pago. O pagamento não é testado aqui: o frete da semente já nasce pago.
- Os dados somem ao parar. Cada `npm run demo` recomeça do zero.
