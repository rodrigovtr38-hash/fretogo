// =========================================================
// Teste de regressão: o arquivo functions/index.js carrega sem erro
// e mantém exatamente as Cloud Functions exportadas: as 32 originais
// (fretes, despacho, Torre), as 12 do cadastro único (etapas 1.1 a 1.4)
// as 2 dos aparelhos de notificação (etapa 1.5) e as 5 da frota (fase E3, T4).
// Remover ou renomear uma função quebraria o app e o deploy, porque o
// deploy.yml usa --force e apagaria em produção a função que sumir do código.
// Não chama nenhuma função e não acessa serviços externos.
// =========================================================

import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const EXPORTS_ORIGINAIS = [
  'alterarStatusOperacionalMotorista',
  'aprovarExcecaoPinTorreAdmin',
  'askFTI',
  'ativarModoRetorno',
  'atualizarDisponibilidadeMotorista',
  'atualizarFreteB2B',
  'avancarDispatchParaProximoMotorista',
  'bypassPinEtapaAdmin',
  'calcularRotaB2B',
  'cancelarFreteB2B',
  'criarFreteB2B',
  'despertadorAgendamentos',
  'getCoords',
  'getDistance',
  'iniciarDespachoAutomatico',
  'liquidarViagemMotorista',
  'notificarEntregaConcluida',
  'recalcularAutoBid',
  'registrarEvidenciaFrete',
  'registrarInteracaoFrete',
  'reprecificarFreteB2B',
  'republicarFreteB2B',
  'resetBloqueioPinAdmin',
  'resetContadorRetorno',
  'solicitarExcecaoSemPin',
  'validarPinDaEtapa',
  'watchdogLiberacaoAgendados',
  'watchdogLimpezaFretesExpirados',
  'watchdogOfertasExpiradas',
  'watchdogPresencaMotoristas',
  'watchdogReservasExpiradas',
  'workerNotificacoes',
];

// Etapa 1.1: functions/modulos/cadastro.js
const EXPORTS_CADASTRO = [
  'adicionarMembroOrganizacao',
  'alterarMembroOrganizacao',
  'atualizarOrganizacao',
  'criarOrganizacao',
  'decidirCadastroMotorista', // etapa 1.4
  'decidirVerificacao',
  'enviarDocumentoVerificacao', // etapa 1.4
  'lerDocumentoVerificacao', // etapa 1.4
  'listarMembrosOrganizacao', // etapa 1.3
  'registrarUsuario',
  'salvarPerfilPrestador',
  'solicitarVerificacao',
];

// Etapa 1.5: functions/modulos/dispositivos.js
const EXPORTS_DISPOSITIVOS = [
  'registrarDispositivo',
  'removerDispositivo',
];

// Fase E3 (T4): functions/modulos/frota.js. Só acrescenta; nenhuma função antiga sai.
const EXPORTS_FROTA = [
  'alterarVeiculoFrota',
  'alterarVinculoMotoristaFrota',
  'responderVinculoFrota',
  'salvarVeiculoFrota',
  'vincularMotoristaFrota',
];

// Fase E3 (T5): motorista sem veículo, vagas e candidaturas (functions/modulos/vagas.js).
const EXPORTS_VAGAS = [
  'cancelarVagaMotorista',
  'candidatarVagaMotorista',
  'decidirCandidaturaMotorista',
  'publicarVagaMotorista',
  'responderCandidaturaMotorista',
  'salvarPerfilMotoristaSemVeiculo',
];

// Fase E3 (T6): fretes para a frota da empresa (functions/modulos/fretes-frota.js).
const EXPORTS_FRETES_FROTA = [
  'atenderFreteComFrota',
  'listarFretesParaFrota',
];

// Fase E3 (T9): vagas de ajudante (functions/modulos/vagas-ajudante.js).
const EXPORTS_VAGAS_AJUDANTE = [
  'cancelarVagaAjudante',
  'candidatarVagaAjudante',
  'decidirCandidaturaAjudante',
  'publicarVagaAjudante',
  'responderCandidaturaAjudante',
];

// Fase E4 (E4-1): "Meu contrato" (functions/modulos/contratos.js).
const EXPORTS_CONTRATOS = [
  'avaliarContratacao',
  // Fase E4 (E4-2): exclusão de conta (LGPD)
  'solicitarExclusaoConta',
  'cancelarExclusaoConta',
  'listarSolicitacoesExclusao',
  'decidirExclusaoConta',
  'concluirContratacao',
  'lerFotoPresenca',
  'registrarPresenca',
  // FEED-2: resumo da reputação (média e quantidade)
  'resumoReputacao',
  // CONT-1: contrato digital (PDF com hash, assinaturas, aditivo)
  'gerarContratoDigital',
  'lerContratoDigital',
  'assinarContratoDigital',
  'proporAditivoContrato',
  // CONT-2: presença comprovada (PIN de entrada e "Estou a caminho")
  'gerarPinPresenca',
  'deslocamentoPresenca',
  'limparDeslocamentosVencidos',
  'salvarPreferenciasNotificacao',
  'lembretesContratos',
  'definirPontoChegada',
  // CONT-4: documento fiscal (envio, leitura auditada, conferência manual)
  'enviarDocumentoFiscal',
  'lerDocumentoFiscal',
  'conferirDocumentoFiscal',
  // E5-1: extrato da contratação por período (só leitura, sem cobrança)
  'lerExtratoContrato',
  // ADMIN-1: limpeza dos fretes de teste pela Torre (nunca apaga frete real)
  'limparFretesQA',
  // E5-2: livro financeiro dos dois mercados (registro por acréscimo, leitura e lista)
  'espelharFinanceiroServicos',
  'lerFinanceiro',
  'listarFinanceiro',
  // ADMIN-2: painel da Torre calculado pelo servidor.
  'painelTorre',
  // ADMIN-2b: resumos diários (gerência pela Torre e tarefa das 00:20).
  'resumosTorre',
  'resumirTorreDiario',
  // UX-4c: foto de perfil e contato de emergência.
  'salvarFotoPerfil',
  'lerFotoPerfil',
  'salvarContatoEmergencia',
  'lerContatoEmergencia',
  // E5-3a: repasse manual por diária
  'salvarDadosPagamento',
  'lerDadosPagamento',
  'decidirDiaRepasse',
  'registrarRepasseManual',
  'conferirRepasseManual',
  'lerComprovanteRepasse',
  'listarRepasses',
  'espelharRepassesServicos',
  'liberarRepassesVencidos',
  'simularPagamentoEmpresa',
];

const EXPORTS_ESPERADOS = [...EXPORTS_ORIGINAIS, ...EXPORTS_CADASTRO, ...EXPORTS_DISPOSITIVOS, ...EXPORTS_FROTA, ...EXPORTS_VAGAS, ...EXPORTS_FRETES_FROTA, ...EXPORTS_VAGAS_AJUDANTE, ...EXPORTS_CONTRATOS].sort();

describe('Cloud Functions: contrato de exports', () => {
  let modulo: Record<string, unknown>;

  beforeAll(() => {
    // Projeto fictício: impede qualquer associação a um projeto real.
    process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-fretogo';
    const require = createRequire(import.meta.url);
    modulo = require(path.resolve(__dirname, '../../functions/index.js'));
  });

  it('carrega functions/index.js sem lançar erro', () => {
    expect(modulo).toBeTruthy();
  });

  it('exporta exatamente as 108 funções (32 originais + 12 do cadastro + 2 dos aparelhos + 5 da frota + 6 das vagas + 2 dos fretes da frota + 5 das vagas de ajudante + 4 dos contratos + 4 da exclusão de conta + 1 da reputação + 4 do contrato digital + 3 da presença comprovada + 1 da limpeza do trajeto + 2 dos lembretes + 3 do documento fiscal + 1 do extrato + 1 da limpeza de testes + 3 do livro financeiro + 1 do painel da Torre + 2 dos resumos da Torre + 4 do perfil pessoal + 10 do repasse manual)', () => {
    expect(EXPORTS_ORIGINAIS).toHaveLength(32);
    expect(Object.keys(modulo).sort()).toEqual(EXPORTS_ESPERADOS);
  });

  it('as 32 funções originais continuam exportadas', () => {
    for (const nome of EXPORTS_ORIGINAIS) expect(modulo[nome], nome).toBeTruthy();
  });
});
