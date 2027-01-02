// =========================================================
// NOME DO ARQUIVO: src/services/repassesService.ts
// E5-3a: implementação real das operações do repasse manual, pelas Cloud
// Functions de functions/modulos/repasses.js (que conferem quem pode o quê).
// =========================================================

import { getFunctions, httpsCallable } from 'firebase/functions';

import { app } from '../firebase';
import type { DadosPagamentoLidos, PaginaRepasses, ServicosRepasses } from '../context/repassesContexto';

const chamar = async <T>(nome: string, dados: Record<string, unknown>) => (await httpsCallable(getFunctions(app), nome)(dados)).data as T;

export const servicosRepassesFirebase: ServicosRepasses = {
  async lerMeusDados() {
    const r = await chamar<{ existe: boolean; dados?: DadosPagamentoLidos }>('lerDadosPagamento', {});
    return r.existe && r.dados ? r.dados : null;
  },
  async salvarMeusDados(dados) {
    await chamar('salvarDadosPagamento', { ...dados });
  },
  async listar(filtro) {
    const r = await chamar<PaginaRepasses>('listarRepasses', { ...filtro });
    return { itens: r.itens || [], resumo: r.resumo || null, proximoCursor: r.proximoCursor || null };
  },
  async decidirDia(repasseId, acao, motivo) {
    const r = await chamar<{ estado: string }>('decidirDiaRepasse', { repasseId, acao, ...(motivo ? { motivo } : {}) });
    return r.estado;
  },
  async lerChaveDoRepasse(repasseId, motivo) {
    const r = await chamar<{ dados: DadosPagamentoLidos }>('lerDadosPagamento', { repasseId, motivo });
    return r.dados;
  },
  async registrarPix(repasseId, registro) {
    await chamar('registrarRepasseManual', { repasseId, ...registro });
  },
  async conferirPix(repasseId, decisao, motivo) {
    await chamar('conferirRepasseManual', { repasseId, decisao, ...(motivo ? { motivo } : {}) });
  },
  async lerComprovante(repasseId, tentativa) {
    return chamar('lerComprovanteRepasse', { repasseId, ...(tentativa ? { tentativa } : {}) });
  },
  async simularPagamentoEmpresa(vagaId, uid) {
    return chamar('simularPagamentoEmpresa', { vagaId, uid });
  },
};
