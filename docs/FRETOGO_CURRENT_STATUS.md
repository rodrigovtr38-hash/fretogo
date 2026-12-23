# FRETOGO: estado atual

Atualizar ao fim de cada etapa: o que foi feito, arquivos, testes, decisões, pendências e o próximo passo exato.

## Última atualização: 23/12/2026, fase E3 (T6 concluída)

**T6 (PR #33, empilhado sobre o #32)**: "Fretes para minha frota" (empresa com frota própria no mercado de Fretes) e conferência da arquitetura contra a visão completa (`arquitetura-mercados.md`, seção 5: incompatibilidades I1 a I7 e correções propostas).
- Servidor:
  - `functions/lib/fretes-frota.js`: frete aberto (as mesmas condições do aceite atual: disponível, pago, sem reembolso, sem motorista, oferta válida), veículo compatível (aprovado, em uso, tabela do aceite `regras-operacionais.js` e capacidade cadastrada), motorista apto (vínculo ativo, CNH declarada que atende a exigida e não vencida) e o resumo do frete sem contato, documento nem PIN do cliente.
  - `functions/modulos/fretes-frota.js` (2 Functions novas, exports de 57 para 59): `listarFretesParaFrota` (qualquer membro ativo de empresa com `prestaFrete`; ignora QA, fretes da própria empresa e incompatíveis) e `atenderFreteComFrota` (dono, gestor e operador; empresa aprovada pela Torre e não suspensa). O aceite roda numa transação e grava os **mesmos campos** do aceite do autônomo (`alterarStatusOperacionalMotorista`), com veículo e placa da frota, mais `frota` (empresa, veículo, motorista, quem designou, `repasse: 'a_definir'`). Idempotente; quem aceita primeiro leva (frota ou autônomo).
  - A viagem segue no app atual do motorista (`/motorista`: PIN, GPS, entrega), por isso ele precisa ter o cadastro de motorista aprovado (`motoristas_cadastros`, incompatibilidade I1, correção na E4). Preço, comissão, pagamento, despacho e liquidação não mudaram.
  - Regras: membro ativo da empresa da frota lê o frete que atende (`frete.frota.organizacaoId`); os PINs continuam fechados.
- Tela: `/empresa/:orgId/fretes-frota` (lista com rota, categoria, peso, distância, carga, coleta e valor do transportador; escolher veículo compatível e motorista com CNH válida para ele; aceitar com confirmação; estados vazio, erro, empresa não aprovada, financeiro só consulta). Painel e `/inicio`: "Fretes para minha frota" deixou de ser "Em breve".
- Testes: integração 6 novos (106/106), unitários 7 novos (349/349), regras 1 novo (79/79), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: desligar a conferência da CNH do motorista faz 1 teste unitário e 1 de integração falharem.
- Limitações: quem recebe o repasse do frete da frota é a decisão CM8 (até lá a Torre confere antes de pagar); o motorista da frota ainda precisa do cadastro de transportador (I1, E4); sem proposta nem contraoferta (mural, fase 2); sem piso ANTT (I4, CM9). As 2 Functions e a regra nova só chegam à produção depois do merge e da publicação manual das regras.

**T5 (PR #32, empilhado sobre o #31)**: motorista sem veículo, vagas de motorista, feed exclusivo, candidaturas e seleção. Sem valores nem taxas (fase E5).
- Servidor:
  - `functions/lib/vagas-motorista.js`: validação do perfil (CNH com B, C, D ou E, validade, EAR, experiência, as 7 categorias já dirigidas, região, distância, dias), validação da vaga (título, veículo da frota ou descrito, cidade/UF, endereço, datas até 1 ano, horário, 1 a 50 motoristas, experiência mínima, EAR) e `motivoDeInelegibilidade` (cadastro aprovado, CNH conferida pela Torre, CNH válida até o fim da vaga, categoria que atende a exigida, EAR, experiência).
  - `functions/modulos/vagas.js` (6 Functions novas, exports de 51 para 57): `salvarPerfilMotoristaSemVeiculo`, `publicarVagaMotorista`, `cancelarVagaMotorista`, `candidatarVagaMotorista`, `decidirCandidaturaMotorista`, `responderCandidaturaMotorista`.
  - Cadastro em `motoristas_sem_veiculo/{uid}` (regras: só a pessoa e a Torre leem; ninguém grava pelo app) e atividade `usuarios.atividades.motoristaSemVeiculo`. A foto da CNH (tipo de documento novo `cnh`) vai para a fila de `verificacoes` (`alvo.tipo = 'motoristaSemVeiculo'`); `decidirVerificacao` aprova ou recusa e só a aprovação marca `cnh.conferida`. Mudar categoria, validade ou EAR, ou reenviar depois de recusa, exige foto nova e volta para análise; mudar região, dias ou experiência, não.
  - Vaga: CNH exigida e exame toxicológico calculados pelo servidor (`habilitacao.js`, o mesmo da T4). Veículo da frota só se aprovado e em uso, com os dados técnicos copiados da frota. Endereço e contato só em `vagas/{id}/privado/local`.
  - Publicar, selecionar, recusar e cancelar: dono, gestor e operador (`operacoes.publicar`), empresa não suspensa, com `contrataMotorista`. Financeiro só consulta.
  - Candidatura `{vagaId}_{uid}`: uma por pessoa por vaga; quem é da equipe da empresa não se candidata; a empresa vê só o resumo (nome, CNH, EAR, experiência, região, apresentação), nunca CPF nem documentos. Seleção até a quantidade; ao completar, a vaga fica "Preenchida"; desistência de selecionado reabre. Cancelar a vaga encerra as candidaturas ativas. Avisos por push (melhor esforço).
  - Modalidades separadas: `motoristas_cadastros` (transportador) e a frota da T4 (`organizacoes/{id}/motoristas`, `frotasIds`) não são tocados; o feed só mostra vagas com `atividadeExigida == 'motoristaSemVeiculo'`.
- Telas: `/perfil/motorista-sem-veiculo` (cadastro, foto da CNH, situação, motivo da recusa), `/vagas/motorista` (feed com filtro por estado e "só as que posso", motivo quando não pode, "Tenho interesse", minhas candidaturas, confirmar, desistir com confirmação, endereço depois da seleção) e `/empresa/:orgId/vagas` (publicar com prévia da CNH, vagas, candidatos, selecionar, não selecionar, cancelar com confirmação). Painel: "Contratar motorista" deixou de ser "Em breve". `/inicio`: grupo "Motorista sem veículo" e "Motorista para dirigir veículo de empresa" passou a levar ao cadastro. Torre: "Motorista sem veículo" na mesma fila de análise.
- Testes: integração 11 novos (100/100), unitários 15 novos (342/342), regras 2 novos (78/78), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: desligar a conferência da categoria da CNH faz 1 teste unitário e 1 de integração falharem.
- Limitações: sem valores, pagamento e taxa (E5, depende de CM1 a CM7); EAR e D × C dependem do jurídico; sem filtro por distância real (só estado e o raio declarado); push só se houver aparelho registrado; sem contrato, check-in ou avaliação (E4). As 6 Functions e as regras novas só chegam à produção depois do merge e da publicação manual das regras.

**T4 (PR #31, empilhado sobre o #30)**: frota da empresa, veículos e motoristas vinculados.
- Servidor:
  - `functions/lib/habilitacao.js`: CNH exigida calculada pelo veículo (moto → A; articulado → E, ou C se o reboque tiver menos de 6.000 kg informados; PBT acima de 3.500 kg → C; senão B). Quem atende quem: E atende B, C, D, E; C atende B, C; D atende B, D (D × C depende do jurídico). Exame toxicológico para C, D e E.
  - `functions/lib/frota.js`: as 7 categorias com composições e eixos permitidos, placas por composição, carrocerias, validação completa do veículo (o navegador nunca define CNH nem status).
  - `functions/modulos/frota.js` (5 Functions novas, exports de 46 para 51): `salvarVeiculoFrota`, `alterarVeiculoFrota`, `vincularMotoristaFrota`, `alterarVinculoMotoristaFrota`, `responderVinculoFrota`. Exigem `prestaFrete`; cadastro e vínculos só por dono e gestor (`org.editar`).
  - Análise pela Torre: o veículo usa a fila de `verificacoes` (`alvo.tipo = 'veiculo'`) com o CRLV enviado por `enviarDocumentoVerificacao`; `decidirVerificacao` passou a aprovar e recusar veículo. Veículo novo, ou com placa, PBT, capacidade, eixos, carroceria ou RNTRC alterados, volta para `pendente` e exige CRLV novo.
  - `frota_placas/{placa}`: índice do servidor; a mesma placa não fica ativa em duas empresas.
  - Motorista vinculado: convite pelo e-mail de uma conta já registrada; o motorista aceita na própria conta informando categoria e validade da CNH (declarada, ainda não conferida). Pode estar em várias frotas (`usuarios/{uid}.frotasIds`), sem conta duplicada. `motoristas_cadastros` não é tocado.
- Telas: `/empresa/:orgId/frota` (lista, cadastro com prévia da CNH, CRLV, editar, tirar de uso com confirmação), `/empresa/:orgId/motoristas` (convidar, suspender, reativar, desvincular com confirmação, "pode dirigir"), `/perfil/frotas` (aceitar com CNH, recusar, atualizar CNH, sair). Painel: "Minha frota" e "Motoristas da frota" deixaram de ser "Em breve". `/inicio` mostra "Motorista de frota" para quem tem convite ou vínculo. Torre: veículos na mesma fila de análise.
- Regras: `frota_placas` fechado para todos.
- Testes: integração 10 novos (89/89), unitários 18 novos (327/327), regras 1 novo (76/76), Functions 59/59, PWA 11/11, build ok, type-check sem erro novo. Controle negativo: mudar o limite de PBT da CNH B faz 2 testes falharem.
- Limitações: CNH declarada (a conferência pela Torre entra com o cadastro de motorista sem veículo, T5); a hierarquia D × C depende do jurídico; o convite usa o push do perfil de motorista (se houver aparelho); ainda não há "Fretes para minha frota" (T6). As 5 Functions e a regra nova só chegam à produção depois do merge e da publicação manual das regras.

**T3 (PR #30, empilhado sobre o #29)**: modelo de dados e regras de leitura de frota, vagas e candidaturas. Sem telas e sem Cloud Function nova.
- `functions/lib/contratacoes.js`: tipos de vaga (`motorista` exige a atividade `motoristaSemVeiculo` e a capacidade `contrataMotorista`; `ajudante` exige `prestador` e `contrataAjudante`), estados e transições da vaga e da candidatura, id fixo da candidatura `{vagaId}_{uid}`. Sem valores nem taxas (fase E5).
- `firestore.rules` (só leitura; o app não grava nada disso):
  - `organizacoes/{id}/veiculos`: membro ativo da empresa e Torre.
  - `organizacoes/{id}/motoristas/{uid}`: empresa, o próprio motorista e Torre.
  - `vagas/{id}`: a empresa vê as suas (inclusive rascunho); o profissional vê só as **abertas da própria atividade** (ajudante não vê vaga de motorista e vice-versa). Sem endereço exato.
  - `vagas/{id}/privado/local`: endereço e contato, só empresa e candidato **selecionado ou confirmado**.
  - `candidaturas/{id}`: o candidato vê a sua; a empresa da vaga vê todas; outro candidato não vê.
- Testes: 7 de regras (permitido, negado, isolamento entre empresas, consultas do feed) e 5 unitários. Regras 75/75, unitários 309/309, type-check sem erro novo. Controle negativo: tirar a exigência de atividade do feed faz 2 testes falharem.
- **As regras novas só valem depois de publicadas pelo responsável**, junto com as dos grupos anteriores (`docs/integracao.md`).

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
1. **Revisar e mesclar** os PRs empilhados, na ordem de `docs/integracao.md` (nada foi mesclado).
2. **Decisões comerciais** CM1 a CM9 (`modelo-comercial-fretogo.md`), principalmente CM1 (taxa de Fretes por fora) e CM8 (repasse do frete atendido pela frota).
3. **Grupo 1 de merges**: resultado dos dois scripts de leitura (`auditar-categorias-motoristas.mjs` e `permissoes-admin.mjs consultar`) para liberar os PRs #3 e #4.
4. **Google Cloud**: as cinco respostas de `FRETOGO_INTEGRATIONS.md` (APIs ativas, restrições, cotas, faturamento, contestação).
5. **Homologação**: criar o projeto Firebase de homologação e a credencial de teste do Mercado Pago (`FRETOGO_TEST_PLAN.md`), quando chegar a fase E5.

## Próximo passo exato
Fase E3, tarefa T9: vagas de ajudante e "Publicar oportunidade". Branch nova a partir de `claude/e3-t6-fretes-frota`.
- Vagas de ajudante reaproveitando `vagas`/`candidaturas` (tipo `ajudante`, `atividadeExigida = prestador`, capacidade `contrataAjudante`) e o perfil do prestador da etapa 1.4: publicar (funções, quantidade, datas, turno, local protegido), feed do ajudante filtrado por região, função e dias, candidatura e seleção. Sem valores nem taxas (E5).
- Tela "Publicar oportunidade" com a escolha entre as três modalidades (frete, motorista, ajudantes), levando às rotas existentes (I6).
- Depois da T9 a E3 fecha; segue a E4 (contrato, check-in, conclusão, avaliação; T6b para o motorista da frota executar com a CNH conferida).
