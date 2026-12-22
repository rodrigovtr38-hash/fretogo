# FRETOGO: estado atual

Atualizar ao fim de cada etapa: o que foi feito, arquivos, testes, decisões, pendências e o próximo passo exato.

## Última atualização: 22/12/2026, fase E2 concluída (T2, CAD-1 e CAD-2)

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
1. **Aprovar o mapa (E1)**. Sem isso, nada estrutural começa.
2. **Decisões comerciais** CM1 a CM7 (`modelo-comercial-fretogo.md`), principalmente CM1: taxa de Fretes por fora.
3. **Grupo 1 de merges**: resultado dos dois scripts de leitura (`auditar-categorias-motoristas.mjs` e `permissoes-admin.mjs consultar`) para liberar os PRs #3 e #4.
4. **Google Cloud**: as cinco respostas de `FRETOGO_INTEGRATIONS.md` (APIs ativas, restrições, cotas, faturamento, contestação).
5. **Homologação**: criar o projeto Firebase de homologação e a credencial de teste do Mercado Pago (`FRETOGO_TEST_PLAN.md`), quando chegar a fase E5.

## Próximo passo exato
Fase E3, tarefa T3: modelo de dados e regras (sem telas), branch nova a partir de `claude/cad2-atividades`.
- Coleções novas, só o servidor grava: `organizacoes/{id}/veiculos`, `organizacoes/{id}/motoristas` (vínculo), `vagas` (+ `vagas/{id}/privado/local`), `candidaturas`.
- Regras do Firestore: membro ativo lê a frota e os motoristas da própria empresa; vaga aberta é lida por profissional com a atividade certa, sem endereço exato (o endereço fica em `privado/local`, lido só pela empresa e pelo selecionado); candidatura lida só pelo candidato e pela empresa da vaga. Nada lê dado de outra empresa.
- Regras puras em `functions/lib/contratacoes.js` (estados da vaga e da candidatura, sem valores nem taxas).
- Testes de regras (permitido e negado, isolamento entre empresas) e unitários dos estados.
- As regras só valem depois de publicadas pelo responsável.
