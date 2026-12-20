// =========================================================
// Teste de regressão: o arquivo functions/index.js carrega sem erro
// e mantém exatamente as Cloud Functions exportadas: as 32 originais
// (fretes, despacho, Torre) e as 8 do cadastro único (etapa 1.1).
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

const EXPORTS_ESPERADOS = [...EXPORTS_ORIGINAIS, ...EXPORTS_CADASTRO].sort();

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

  it('exporta exatamente as 44 funções (32 originais + 12 do cadastro)', () => {
    expect(EXPORTS_ORIGINAIS).toHaveLength(32);
    expect(Object.keys(modulo).sort()).toEqual(EXPORTS_ESPERADOS);
  });

  it('as 32 funções originais continuam exportadas', () => {
    for (const nome of EXPORTS_ORIGINAIS) expect(modulo[nome], nome).toBeTruthy();
  });
});
