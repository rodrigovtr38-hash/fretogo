// =========================================================
// Teste de regressão: o arquivo functions/index.js carrega sem erro
// e mantém exatamente as 32 Cloud Functions exportadas hoje.
// Remover ou renomear uma função quebraria o app e o deploy.
// Não chama nenhuma função e não acessa serviços externos.
// =========================================================

import { describe, it, expect, beforeAll } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const EXPORTS_ESPERADOS = [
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
].sort();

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

  it('exporta exatamente as 32 funções atuais', () => {
    expect(Object.keys(modulo).sort()).toEqual(EXPORTS_ESPERADOS);
  });
});
