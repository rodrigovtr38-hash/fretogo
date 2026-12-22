// =========================================================
// NOME DO ARQUIVO: functions/lib/capacidades.js
// Fase E2 (tarefa T2): o que a empresa faz na plataforma, sem Firebase.
// Usado por functions/lib/cadastro-regras.js, functions/lib/fretes-organizacao.js
// e functions/modulos/cadastro.js. Cópia no app: src/lib/capacidades.ts
// (tests/unit/capacidades.test.ts compara as duas).
//
// Cinco capacidades, ligadas ao mesmo tempo se a empresa quiser:
//   contrataFrete      contratar transportador com veículo próprio (modalidade M1)
//   contrataMotorista  contratar motorista para dirigir o veículo da empresa (M2)
//   contrataAjudante   contratar ajudantes e equipes (Serviços)
//   prestaFrete        oferecer a própria frota para fretes de outras empresas (M3)
//   prestaServico      atender outras empresas com equipe de serviços operacionais
//
// Empresas criadas antes da E2 não têm o campo `capacidades`. Elas são lidas a
// partir de `papeis` e `modulos`, sem migração, de modo que nada muda para elas:
//   contrataFrete    = modulos.fretes (era o único critério para publicar frete)
//   contrataAjudante = papeis.contratante e modulos.servicos
//   prestaServico    = papeis.prestadora (era o critério do vínculo do prestador)
//   contrataMotorista e prestaFrete = falso (não existiam)
// Quem grava `capacidades` também grava `papeis` e `modulos` derivados, para
// que leituras antigas continuem coerentes.
// =========================================================

const CAPACIDADES = Object.freeze(['contrataFrete', 'contrataMotorista', 'contrataAjudante', 'prestaFrete', 'prestaServico']);

/** As três que dá para tirar de papeis × modulos (empresas antigas). */
const CAPACIDADES_LEGADAS = Object.freeze(['contrataFrete', 'contrataAjudante', 'prestaServico']);

function capacidadesLegadas(papeis, modulos) {
  const p = papeis && typeof papeis === 'object' ? papeis : {};
  const m = modulos && typeof modulos === 'object' ? modulos : {};
  return {
    contrataFrete: m.fretes === true,
    contrataMotorista: false,
    contrataAjudante: p.contratante === true && m.servicos === true,
    prestaFrete: false,
    prestaServico: p.prestadora === true,
  };
}

/** Capacidades de um documento de organizacoes/{id} (dados não confiáveis). */
function capacidadesDaOrganizacao(org) {
  if (!org || typeof org !== 'object') return capacidadesLegadas(null, null);
  const c = org.capacidades;
  if (c && typeof c === 'object' && !Array.isArray(c)) {
    const resultado = {};
    for (const chave of CAPACIDADES) resultado[chave] = c[chave] === true;
    return resultado;
  }
  return capacidadesLegadas(org.papeis, org.modulos);
}

/** papeis e modulos que correspondem às capacidades (gravados junto). */
function papeisEModulos(capacidades) {
  const c = capacidades || {};
  return {
    papeis: {
      contratante: c.contrataFrete === true || c.contrataMotorista === true || c.contrataAjudante === true,
      prestadora: c.prestaFrete === true || c.prestaServico === true,
    },
    modulos: {
      fretes: c.contrataFrete === true || c.prestaFrete === true,
      servicos: c.contrataMotorista === true || c.contrataAjudante === true || c.prestaServico === true,
    },
  };
}

/**
 * Edição vinda de um app antigo, que ainda manda papeis e modulos: atualiza só
 * as capacidades que esses campos descrevem e mantém as novas como estavam.
 */
function mesclarCapacidadesLegadas(atuais, papeis, modulos) {
  const base = { ...capacidadesLegadas(null, null), ...(atuais || {}) };
  const legadas = capacidadesLegadas(papeis, modulos);
  for (const chave of CAPACIDADES_LEGADAS) base[chave] = legadas[chave];
  return base;
}

module.exports = {
  CAPACIDADES,
  CAPACIDADES_LEGADAS,
  capacidadesLegadas,
  capacidadesDaOrganizacao,
  papeisEModulos,
  mesclarCapacidadesLegadas,
};
