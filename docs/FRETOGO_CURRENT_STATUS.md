# FRETOGO: estado atual

Atualizar ao fim de cada etapa: o que foi feito, arquivos, testes, decisões, pendências e o próximo passo exato.

## Última atualização: 22/12/2026, fase E1

**Concluído nesta etapa**: mapa completo do produto (PR #26, empilhado sobre o #25): `FRETOGO_MASTER_PLAN.md`, `FRETOGO_PRODUCT_MAP.md` (inclui a análise das 20 telas da PX), `FRETOGO_SCREEN_MAP.md`, `FRETOGO_DATA_ARCHITECTURE.md`, `FRETOGO_INTEGRATIONS.md`, `FRETOGO_COMMERCIAL_MODEL.md`, `FRETOGO_TEST_PLAN.md`, `FRETOGO_CHANGELOG.md`, este arquivo e a seção "Retomar" do `CLAUDE.md`. Os números de tarefa de `plano-implementacao.md` passaram de E1–E10 para T1–T10 (as fases oficiais são E0–E7). Nenhum código alterado.

**Protótipo visual** das telas principais: artifact privado do responsável, https://claude.ai/artifact/W1cFPXeCE6v6ZVeoFfXFPM (6 telas de celular, navegáveis no modo Play). Dados de exemplo, sem ligação com o Firebase.

**Testes**: unitários 287/287 (sem mudança de código).

## Esperando o responsável
1. **Aprovar o mapa (E1)**. Sem isso, nada estrutural começa.
2. **Decisões comerciais** CM1 a CM7 (`modelo-comercial-fretogo.md`), principalmente CM1: taxa de Fretes por fora.
3. **Grupo 1 de merges**: resultado dos dois scripts de leitura (`auditar-categorias-motoristas.mjs` e `permissoes-admin.mjs consultar`) para liberar os PRs #3 e #4.
4. **Google Cloud**: as cinco respostas de `FRETOGO_INTEGRATIONS.md` (APIs ativas, restrições, cotas, faturamento, contestação).
5. **Homologação**: criar o projeto Firebase de homologação e a credencial de teste do Mercado Pago (`FRETOGO_TEST_PLAN.md`), quando chegar a fase E5.

## Próximo passo exato (depois da aprovação do mapa)
Fase E2, tarefa T2: `capacidades` na organização.
- Branch nova a partir de `claude/mapa-produto`.
- Arquivos: `functions/lib/cadastro-regras.js`, `functions/modulos/cadastro.js`, `src/lib/permissoesOrganizacao.ts`, `src/lib/empresa.ts`, `src/pages/empresa/*`, `firestore.rules` (só leitura do campo), testes em `tests/unit/empresa.test.tsx`, `tests/unit/conta.test.ts`, integração.
- Regra: empresa sem `capacidades` é lida a partir de `papeis × modulos`; nenhum dado migrado.
- Pronto quando: empresa antiga continua igual; nova escolhe capacidades; o painel mostra só o que está ativo; cópia servidor × app comparada por teste.
