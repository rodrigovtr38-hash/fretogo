# FRETOGO: estado atual

Atualizar ao fim de cada etapa: o que foi feito, arquivos, testes, decisões, pendências e o próximo passo exato.

## Última atualização: 22/12/2026, fase E2 (T2 e CAD-1 concluídas)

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
Fase E2, tarefa CAD-2: atividades do profissional (fecha a E2). Branch nova a partir de `claude/cad1-empresa-passos`.
- No `/inicio`, cada atividade do profissional (transportador com veículo, motorista sem veículo, ajudante) aparece com a situação (ativa, em análise, ativar), como no protótipo.
- "Ativar" leva ao cadastro daquela atividade: transportador e motorista usam o cadastro atual de `/motorista` (preservado, sem refazer nada para quem já tem); ajudante usa `/perfil/prestador`.
- Motorista sem veículo ainda não tem cadastro próprio (depende de T3/T4, CNH): aparece "Em breve", sem link.
- Arquivos: `src/lib/conta.ts` (`opcoesDoInicio`), `src/pages/Inicio.tsx`, testes de `conta.test.ts` e `navegacao.test.tsx`. Sem mudança no servidor.
- Pronto quando: cada pessoa vê as três atividades com a situação certa; motorista antigo entra sem refazer nada; nenhum link para tela inexistente.
Depois da E2: fase E3 começando por T3 (modelo de dados e regras de veículos, vínculo de motoristas, vagas e candidaturas).
