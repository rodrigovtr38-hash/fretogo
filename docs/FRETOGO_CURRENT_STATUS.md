# FRETOGO: estado atual

Atualizar ao fim de cada etapa: o que foi feito, arquivos, testes, decisões, pendências e o próximo passo exato.

## Última atualização: 22/12/2026, fase E2 (tarefa T2 concluída)

**Concluído nesta etapa (PR #27, empilhado sobre o #26)**: capacidades da empresa.
- A empresa marca o que faz, quantas coisas quiser, na mesma conta: contratar fretes com transportador (`contrataFrete`), contratar motorista para o próprio veículo (`contrataMotorista`), contratar ajudantes (`contrataAjudante`), oferecer a frota para fretes (`prestaFrete`) e prestar serviços com equipe (`prestaServico`).
- Regra pura no servidor: `functions/lib/capacidades.js`; cópia no app: `src/lib/capacidades.ts`; `tests/unit/capacidades.test.ts` compara as duas em todas as combinações.
- Empresa antiga (sem o campo) é lida a partir de `papeis × modulos`, sem migração: publicar frete continua seguindo `modulos.fretes`, o vínculo de prestador continua seguindo `papeis.prestadora`. O app antigo (PWA sem atualizar) continua podendo criar e editar com `papeis`/`modulos`; o servidor grava as capacidades equivalentes e não apaga motorista nem frota ativados pelo app novo.
- Quem grava `capacidades` também grava `papeis` e `modulos` derivados.
- `criarFreteB2B` passa a exigir `contrataFrete` (para empresa antiga, é o mesmo critério de antes). Empresa só com frota não publica frete.
- Formulário da empresa (`FormularioEmpresa.tsx`): seção "O que a empresa vai fazer no FRETOGO", grupos Contratar e Oferecer.
- Painel (`cartoesDoPainel`) e início (`opcoesDoInicio`): só o que a empresa ativou. Novos atalhos, todos "Em breve": Contratar motorista, Minha frota, Fretes para minha frota.
- Selos de capacidades na lista, no painel, em "Minha empresa" e na fila da Torre.
- Nenhuma Cloud Function nova (46 exports), nenhuma regra do Firestore mudou, nada de pagamento.

**Testes**: type-check sem erro novo; build ok; unitários 299/299 (12 novos); Functions 59/59 (1 novo); integração 79/79 (6 novos); regras 68/68; PWA 11/11. Controle negativo: mudar a cópia do app faz 2 testes falharem.

**Mudança visível para empresa antiga**: uma empresa antiga marcada só como prestadora, mas com Fretes ativo, passa a ver "Publicar frete" no painel. O servidor sempre a deixou publicar; agora o painel mostra o mesmo.

## Esperando o responsável
1. **Aprovar o mapa (E1)**. Sem isso, nada estrutural começa.
2. **Decisões comerciais** CM1 a CM7 (`modelo-comercial-fretogo.md`), principalmente CM1: taxa de Fretes por fora.
3. **Grupo 1 de merges**: resultado dos dois scripts de leitura (`auditar-categorias-motoristas.mjs` e `permissoes-admin.mjs consultar`) para liberar os PRs #3 e #4.
4. **Google Cloud**: as cinco respostas de `FRETOGO_INTEGRATIONS.md` (APIs ativas, restrições, cotas, faturamento, contestação).
5. **Homologação**: criar o projeto Firebase de homologação e a credencial de teste do Mercado Pago (`FRETOGO_TEST_PLAN.md`), quando chegar a fase E5.

## Próximo passo exato
Fase E2, tarefa CAD-1: cadastro da empresa em passos (branch nova a partir de `claude/e2-capacidades`).
- Passos: 1. documento e nome; 2. contato e endereço; 3. o que a empresa faz (capacidades); 4. revisar e criar.
- Uma única chamada a `criarOrganizacao` no fim; o rascunho só fica na memória da tela (o CNPJ não é guardado no aparelho).
- `/empresa/nova?atividade=prestaServico` (e as outras capacidades) já marca a opção; os links das páginas públicas para empresa prestadora passam a usar isso.
- Arquivos: `src/pages/empresa/NovaEmpresa.tsx`, `FormularioEmpresa.tsx` (a edição continua numa tela só), `src/publico/conteudo*.ts`, testes em `tests/unit/empresa.test.tsx`.
- Pronto quando: os mesmos dados de hoje são gravados; testes da 1.3 verdes; voltar entre passos sem perder o que foi digitado.
Depois: CAD-2 (atividades do profissional e cadastro em passos), que fecha a E2.
