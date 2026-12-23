# FRETOGO: dados, permissões e arquivos

## 1. Coleções que existem (regras em `fretemax-projeto-final/firestore.rules`)

| Coleção | Para que serve | Quem grava |
|---|---|---|
| `fretes` (+ `secrets` com PINs) | Frete, preço, pagamento, despacho, viagem. Desde a T6, frete aceito pela frota leva `frota` {organizacaoId, organizacaoNome, veiculoId, placa, categoriaVeiculo, cnhExigida, motoristaUid, designadoPor, designadoEm, repasse: 'a_definir'}; membro ativo dessa empresa lê o frete (não os PINs) | Functions e `/api` (e campos limitados pelo app) |
| `ofertas`, `motoristas_online` | Despacho e presença | Functions e motorista |
| `chat` | Conversa do frete | Participantes |
| `motoristas_cadastros` | Cadastro e aprovação do motorista (fonte da aprovação) | Motorista (sem status) e Torre |
| `usuarios`, `organizacoes` (+ `membros`), `organizacoes_documentos`, `prestadores`, `verificacoes` | Cadastro único (1.1 a 1.4) | Só Functions |
| `auditoria_cadastro`, `auditoria_pagamentos`, `dispositivos` | Auditoria e push | Só servidor; fechadas ao app |
| `analytics_demand` | Demanda | — |
| `clientes` | Antiga; sem regra | — (conflito conhecido) |

## 2. Coleções novas (PROPOSTA, cada uma com regras "só servidor grava" e testes)

| Coleção | Campos principais | Etapa |
|---|---|---|
| `veiculos/{id}` | dono {pessoa\|organizacao}, categoria (7), composicao, eixos, carroceria, pbtKg, capacidadeKg, placas, rntrc, documentos (caminhos), status | T4 |
| `habilitacoes/{uid}` | cnhCategoria, ear, validade, toxicologicoValidade, cursos[], status | T4 |
| `organizacoes/{id}/motoristas/{uid}` | vínculo, veiculosPermitidos, status | T4 |
| `vagas/{id}` | tipo (motorista\|servico), contratante {orgId, publicadoPor}, local (área aproximada + endereço privado em subcoleção), período, turno, remuneração {forma, valor, bonus}, quantidade, requisitos (cnh, cursos, funções, esforço, EPI), comodidades, status | T5 |
| `vagas/{id}/privado/local` | Endereço exato e contato (liberado só ao selecionado) | T5 |
| `candidaturas/{id}` | vagaId, profissionalUid, status (enviada, selecionada, recusada, desistiu), compatibilidade | T5 |
| `contratos/{id}` | vagaId, contratante, prestador {tipo, id}, termos (cópia), valores {profissional, taxa, total}, status | T5 |
| `contratos/{id}/presencas/{dia}` | checkIn/checkOut (hora, local), foto (caminho), confirmação da empresa | T5 |
| `avaliacoes/{id}` | de, para, modalidade, contratoId ou freteId, nota, comentário | T5 |
| `propostas_frete/{id}` | freteId, prestador {tipo, id, veiculoId, motoristaUid}, valor, status | T6 |
| `lancamentos_fretes`, `lancamentos_contratacoes` | Débito, taxa, repasse, estorno, separados por mercado | T8 |
| `config/policies/*` | Tabelas de taxa por modalidade, versão | T8 |

Campos novos em coleções existentes: `organizacoes.capacidades` (T2, **implementado no PR #27**: `functions/lib/capacidades.js`; sem o campo, lido de `papeis × modulos`), `prestadores.turnos`, `.duracoes`, `.feriados` (CAD-3), `usuarios.contatoEmergencia` (T4). Nada é renomeado nem apagado.

## 3. Estados

- Frete: os estados atuais **não mudam**. Mural acrescenta `aguardando_propostas` (T6, PROPOSTA).
- Vaga: `rascunho → aberta → selecionando → preenchida → em_execucao → concluida` (+ `cancelada`).
- Contrato: `confirmado → em_execucao → aguardando_confirmacao → concluido → pago` (+ `cancelado`, `em_contestacao`).

## 4. Arquivos: preservar, alterar, criar

| Preservar (não mexer sem etapa própria) | Alterar | Criar |
|---|---|---|
| `functions/index.js` (fretes, despacho, PIN, GPS), `api/pagamento.js`, `api/webhook.js`, `api/reembolso.js`, `Cliente.tsx`, `Motorista.tsx`, `DriverActiveTrip.tsx`, `src/pwa/*`, rotas protegidas | `functions/lib/cadastro-regras.js` e `src/lib/permissoesOrganizacao.ts` (capacidades), `functions/modulos/cadastro.js`, `firestore.rules`, `src/pages/empresa/*` (menu por capacidade), `src/pages/perfil/PerfilPrestador.tsx` (passos), `src/pages/Inicio.tsx`, `src/routes/AppRoutes.tsx` | `functions/lib/habilitacao.js`, `functions/lib/contratacoes.js` (estados e valores), `functions/modulos/frota.js`, `functions/modulos/contratacoes.js`, `src/pages/profissional/*`, `src/pages/empresa/vagas/*`, `src/lib/contratacoes.ts` (cópia comparada por teste) |

Cada Function nova muda a lista fixada em `tests/unit/functions-exports.test.ts` (hoje 51); a mudança é consciente, porque o deploy usa `--force`.

## Implementado na T3 (PR #30)
Modelo em `functions/lib/contratacoes.js`; leitura em `firestore.rules` (o app não grava):

| Caminho | Quem lê |
|---|---|
| `organizacoes/{id}/veiculos/{id}` | membro ativo da empresa, Torre |
| `organizacoes/{id}/motoristas/{uid}` | empresa, o próprio motorista, Torre |
| `vagas/{id}` | empresa da vaga (todas); profissional com `usuarios/{uid}.atividades.<atividadeExigida>` (só `status == 'aberta'`) |
| `vagas/{id}/privado/local` | empresa da vaga; candidato `selecionada` ou `confirmada` |
| `candidaturas/{vagaId}_{uid}` | o candidato; membro ativo da empresa da vaga |

Campos obrigatórios gravados pelo servidor: `vagas.organizacaoId`, `.tipo`, `.atividadeExigida`, `.status`; `candidaturas.vagaId`, `.organizacaoId`, `.profissionalUid`, `.status`.

## Implementado na T4 (PR #31)
Tudo gravado só pelas Functions de `functions/modulos/frota.js`.

| Caminho | Campos principais |
|---|---|
| `organizacoes/{id}/veiculos/{veiculoId}` | `categoria` (7), `composicao`, `eixos`, `carroceria`, `pbtKg`, `pbtAcopladoKg`, `capacidadeKg`, `volumeM3`, `placas[]`, `identificacao`, `modelo`, `rntrc`, `cnhExigida` e `exigeToxicologico` (calculados pelo servidor), `status` (`pendente`, `aprovado`, `recusado`), `ativo`, `verificacao {status, verificacaoId, motivo}`, `organizacaoId`, autor e datas |
| `organizacoes/{id}/motoristas/{uid}` | `uid`, `nome`, `email`, `organizacaoNome` (fotografia, porque o motorista não lê a empresa), `status` (`convidado`, `ativo`, `suspenso`, `recusado`, `removido`), `cnh {categoria, validade, declarada, conferida}` |
| `usuarios/{uid}.frotasIds` | empresas que convidaram ou vincularam a pessoa (uma conta, várias frotas) |
| `frota_placas/{placa}` | índice do servidor: `organizacaoId`, `veiculoId` (regras: tudo negado) |
| `verificacoes/{id}` com `alvo {tipo: 'veiculo', id, organizacaoId}` | análise do veículo pela Torre, com o CRLV como caminho interno |

## Implementado na T5 (PR #32)
Tudo gravado só pelas Functions de `functions/modulos/vagas.js`. Sem valores nem taxas (E5).

| Caminho | Campos principais |
|---|---|
| `motoristas_sem_veiculo/{uid}` | `uid`, `nome`, `cnh {categoria, validade, ear, conferida}`, `experienciaAnos`, `categoriasExperiencia[]` (das 7), `regiao {cidade, uf}`, `raioKm`, `dias[]`, `apresentacao`, `verificacao {status, verificacaoId, motivo}` (regras: lê só a pessoa e a Torre) |
| `usuarios/{uid}.atividades.motoristaSemVeiculo` | `{habilitada, status}`; libera o feed de vagas de motorista nas regras |
| `verificacoes/{id}` com `alvo {tipo: 'motoristaSemVeiculo', id: uid}` | conferência da foto da CNH (tipo de documento `cnh`) pela Torre; só a aprovação marca `cnh.conferida` |
| `vagas/{id}` (tipo `motorista`) | `atividadeExigida: 'motoristaSemVeiculo'`, `organizacaoId`, `organizacaoNome`, `status`, `titulo`, `descricao`, `cidade`, `uf`, `inicio`, `fim`, `dias`, `horario`, `quantidade`, `selecionados`, `candidatos`, `experienciaMinimaAnos`, `exigeEar`, `requisitos`, `veiculo {veiculoId, categoria, composicao, eixos, carroceria, pbtKg, pbtAcopladoKg}`, `cnhExigida` e `exigeToxicologico` (servidor), autor e datas |
| `vagas/{id}/privado/local` | `endereco`, `contato` (só empresa e selecionado) |
| `candidaturas/{vagaId}_{uid}` | `vagaId`, `organizacaoId`, `profissionalUid`, `tipo`, `status`, `perfil` (resumo: nome, CNH, EAR, experiência, região, apresentação; nunca CPF nem documento), `vaga` (resumo para a lista do motorista), `decididoPor`, `decididoEm` |

## Implementado na T9 (PR #34)
Tudo gravado só pelas Functions de `functions/modulos/vagas-ajudante.js`. Remuneração só informativa; nenhuma cobrança (E5). Regras sem mudança.

| Coleção | Campos |
|---|---|
| `prestadores/{uid}` (etapa 1.4, sem mudança) | cadastro do ajudante: `funcoes`, `regiao {cidade, uf, lat, lng}`, `raioKm`, `disponibilidade {seg..dom: [{inicio, fim}]}`, `preferencias`, `vinculo`, `verificacao.status` |
| `vagas/{id}` (tipo `ajudante`) | `atividadeExigida: 'prestador'`, `organizacaoId`, `organizacaoNome`, `status`, `titulo`, `descricao`, `funcoes`, `quantidade`, `selecionados`, `candidatos`, `cidade`, `uf`, `localAproximado {lat, lng}` (2 casas), `inicio`, `fim`, `diasDaSemana`, `dias` (dias de trabalho), `turno {inicio, fim}`, `alimentacao` (`fornecida`, `vale_refeicao`, `nao_fornecida`), `transporte` (`fornecido`, `vale_transporte`, `nao_fornecido`), `epis`, `episFornecidos`, `requisitos`, `remuneracao {forma 'diaria', valorDiaria, porProfissional, totalEstimado, cobranca 'nenhuma'}`, autor e datas |
| `vagas/{id}/privado/local` | `endereco`, `contato`, `local {lat, lng}` exato (só empresa e selecionado) |
| `candidaturas/{vagaId}_{uid}` (tipo `ajudante`) | `perfil` (resumo: nome, atividades em comum, cidade, UF, `distanciaKm`, transporte, alimentação, `porEmpresa`; nunca CPF nem documento), `vaga` (resumo com turno, dias e diária), `status`, `decididoPor`, `decididoEm` |
