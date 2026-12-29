# FRETOGO: plano mestre

**Retomar o trabalho**: ler `CLAUDE.md`, depois `FRETOGO_PLANO_UNICO.md` (diagnóstico e plano consolidados de 26/12/2026), `FRETOGO_CURRENT_STATUS.md` (último passo concluído e o próximo exato), conferir o GitHub (PRs abertos e CI) e continuar dali.

## 1. Produto
Um PWA, uma conta por pessoa, dois ambientes (Empresa e Profissional) e quatro formas de contratar, sobre dois motores:
- **Frete** (preço por viagem, proposta ou aceite, PIN e GPS): transportador com veículo (M1) e frota da empresa (M3).
- **Contratação por período** (vaga, candidatura, seleção, presença, conclusão): motorista sem veículo (M2) e ajudantes.
Infraestrutura comum: identidade, organizações, documentos, Torre, notificações, suporte, avaliações, componentes visuais. Regras comerciais e lançamentos financeiros separados por mercado.
Mapa completo: `FRETOGO_PRODUCT_MAP.md` · telas: `FRETOGO_SCREEN_MAP.md` · dados: `FRETOGO_DATA_ARCHITECTURE.md` · integrações: `FRETOGO_INTEGRATIONS.md` · comercial: `FRETOGO_COMMERCIAL_MODEL.md` · testes: `FRETOGO_TEST_PLAN.md`.

## 2. Diagnóstico em uma página (E0)
- **Funciona em produção** (`main`, 32 Functions): frete rápido com pagamento antecipado, despacho, aceite, PIN, GPS, chat, comprovante, liquidação manual, Torre, cadastro de motorista.
- **Pronto em PRs, fora do ar** (#1 a #25): segurança das regras e das Functions, correções financeiras A1–A5, cadastro único, empresa e equipe, perfil do prestador, documentos privados, fila da Torre, frete ligado à empresa, push por aparelho, PWA único, design system, cookies, Home e 6 páginas públicas.
- **Não existe**: motorista sem veículo, frota e veículos, vagas, candidaturas, contratos, check-in, avaliações, mural com propostas, financeiro separado por mercado, central de notificações, suporte com atendimento humano.
- **Riscos abertos**: feed do motorista mostra o telefone do cliente (F2.1); preço de referência não compara com o piso da ANTT; taxa de Fretes descontada do motorista; regras do Firestore e índices dependem de publicação manual.

## 3. Fases

| Fase | Entrega | Tarefas (`plano-implementacao.md` e `andamento.md`) | Pronto quando |
|---|---|---|---|
| **E0** Diagnóstico | Estado real do código e das integrações | Missões 01–03, `auditoria-0.4.md`, `andamento.md` | ✅ Feito |
| **E1** Projeto da experiência | Mapa do produto, telas, dados, protótipo | Este PR (#26) + `ux-arquitetura.md`, `consolidacao-mercados.md`, modalidades (#25) | Aprovado pelo responsável |
| **E2** Contas e permissões | Capacidades da empresa, atividades da pessoa, menus adaptativos, cadastro em passos | T2, CAD-1, CAD-2 | Empresa antiga igual; nova escolhe capacidades; menu muda sozinho |
| **E3** Ambiente empresa | Vagas de motorista e ajudante, frota, motoristas vinculados, candidatos, seleção | T3, T4, T5, T6, T9 | Ciclo até a seleção no emulador |
|  | Andamento E3 (23/12/2026): **concluída**. T3 (PR #30), T4 frota (PR #31), T5 vagas de motorista sem veículo (PR #32), T6 fretes para a frota (PR #33) e T9 vagas de ajudante com "Publicar oportunidade" nas três modalidades (PR #34). Segue a E4. Conferência da visão completa e incompatibilidades I1 a I7: `arquitetura-mercados.md`, seção 5 |  |  |
| **E4** Ambiente profissional | `/profissional`, CNH, veículos, preferências em passos, feeds separados, candidaturas, contratos, check-in, avaliações; motorista da frota executa o frete com a CNH conferida (I1) | T4, T5, T6b, CAD-3, F2.1, F2.2 | Cada atividade vê só o seu feed; endereço só após seleção |
| **E5** Pagamentos ⚠ | Oferta única, taxas por modalidade (A: Fretes; B: contratos por período com taxa por fora), piso ANTT (I4, CM9), repasse do frete da frota (I2, CM8), liberação, cancelamento, estorno, extrato separado | T7, T8 | Testado com Mercado Pago de teste; fretes antigos intactos |
| **E5-0** Especificação (só documento) | Modelos comerciais, feeds, Torre (ADMIN-1 a 6), escala, PWA/Play Store: `E5-0-especificacao.md` | CONT-4 | Aprovação do responsável antes da E5-1 |
| **E6** Experiência | Telas antigas no tema novo (UX-3 a UX-7), notificações, suporte, desempenho | UX-3..UX-7 | Lighthouse e acessibilidade; nenhuma tela no tema escuro antigo |
| **E7** Homologação e lançamento | Contas simuladas, 23 cenários, aparelhos reais, merges e publicação | T10, `integracao.md` | Critério final abaixo |

Em paralelo, a cargo do responsável: merges na ordem de `integracao.md`, publicação das regras, domínios autorizados, variáveis da Vercel, restrição da chave do Maps e as respostas do Google Cloud.

## 4. Autonomia e pontos de aprovação
Depois da aprovação deste mapa, o agente segue as fases sem pedir licença para decisões técnicas (registra cada uma em `FRETOGO_CURRENT_STATUS.md`). **Para e pede aprovação antes de**: mesclar PR, alterar produção, migração irreversível, apagar dados, mudar regra financeira real (taxas, liberação, créditos), mexer em credenciais ou cobrança do Google Cloud, mudar configuração crítica de segurança, qualquer ação com dinheiro real.

## 5. Critério final
Contas empresa e profissional funcionando; menus adaptativos; feeds separados; cadastros completos; publicação, candidatura, seleção, contrato e execução integrados; pagamentos testados em ambiente seguro; documentos e permissões validados; site e app ligados; PWA instalável e aprovado em celular real; testes automáticos e ponta a ponta passando; nenhum problema crítico ou alto aberto; build e preview válidos; documentação atualizada. O build passar não basta.
