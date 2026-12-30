// =========================================================
// NOME DO ARQUIVO: functions/modulos/vagas-ajudante.js
// Fase E3 (T9): vagas de ajudante (mercado de Serviços), de ponta a ponta até
// a seleção. Só o servidor grava; as regras do Firestore liberam a leitura.
//
// Cadastro do ajudante: o perfil de prestador da etapa 1.4 (prestadores/{uid},
// salvarPerfilPrestador, verificação pela Torre). Nada novo no cadastro.
//
// Vagas: vagas/{vagaId} (tipo 'ajudante', atividadeExigida 'prestador')
//   - Publicar exige capacidade contrataAjudante e papel com operacoes.publicar.
//   - Endereço exato, contato e coordenada exata em vagas/{id}/privado/local
//     (só a empresa e o selecionado leem). No público, local com 2 casas.
//   - Remuneração por diária só informativa: sem taxa, cobrança ou pagamento
//     (fase E5, decisões CM3 a CM5).
//
// Candidaturas: candidaturas/{vagaId}_{uid}, os mesmos estados da T5
//   (functions/lib/contratacoes.js). Só candidata quem passa em
//   motivoDeInelegibilidadeAjudante (cadastro aprovado, função, raio, turno).
//
// Não toca nas vagas de motorista (functions/modulos/vagas.js), em
// motoristas_cadastros nem na frota: as modalidades não se misturam.
// =========================================================

const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const financeiroServicos = require('../lib/financeiro-servicos');
const ajudante = require('../lib/vagas-ajudante');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

const CANDIDATURA_ATIVA = Object.freeze(['enviada', 'selecionada', 'confirmada']);
const TIPO = 'ajudante';
const ATIVIDADE = contratacoes.TIPOS_VAGA.ajudante.atividadeExigida;
const CAPACIDADE = contratacoes.TIPOS_VAGA.ajudante.capacidade;

module.exports = function criarModuloVagasAjudante({ functions, db, FieldValue, runtimeOpts, enviarPush, contratoDigital }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof ajudante.ErroVagaAjudante) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });

  const usuarios = () => db.collection('usuarios');
  const prestadores = () => db.collection('prestadores');
  const vagas = () => db.collection('vagas');
  const candidaturas = () => db.collection('candidaturas');
  const organizacoes = () => db.collection('organizacoes');

  function exigirLogin(context) {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    return context.auth.uid;
  }

  function exigirId(valor, campo) {
    if (!regras.idValido(valor)) throw new HttpsError('invalid-argument', `Identificador inválido: ${campo}.`);
    return valor;
  }

  function auditar(transaction, registro) {
    transaction.set(db.collection('auditoria_cadastro').doc(), { ...registro, criadoEm: FieldValue.serverTimestamp() });
  }

  function avisar(uid, titulo, corpo, dados) {
    if (typeof enviarPush !== 'function') return Promise.resolve();
    return Promise.resolve(enviarPush(uid, 'prestador', titulo, corpo, dados)).catch(() => false);
  }

  const nomeDaOrganizacao = org => (typeof org.nomeFantasia === 'string' && org.nomeFantasia.trim()) || org.razaoSocial || 'Empresa';

  async function exigirMembroPublicador(transaction, orgId, uid) {
    const membroSnap = await transaction.get(organizacoes().doc(orgId).collection('membros').doc(uid));
    if (!membroSnap.exists || membroSnap.data().status !== 'ativo') throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    if (!regras.temPermissao(membroSnap.data().papel, 'operacoes.publicar')) {
      throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite publicar nem selecionar.');
    }
  }

  /** Membro ativo com operacoes.publicar numa empresa com contrataAjudante, não suspensa. */
  async function exigirPublicador(transaction, orgId, uid) {
    const orgSnap = await transaction.get(organizacoes().doc(orgId));
    await exigirMembroPublicador(transaction, orgId, uid);
    if (!orgSnap.exists) throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    const org = orgSnap.data();
    if (org.verificacao?.status === 'suspensa') throw new HttpsError('failed-precondition', 'Esta empresa está suspensa. Fale com o suporte.');
    if (capacidadesDaOrganizacao(org)[CAPACIDADE] !== true) {
      throw new HttpsError('failed-precondition', 'Ative "Contratar ajudantes" nas configurações da empresa.');
    }
    return org;
  }

  async function lerVagaDeAjudante(transaction, vagaId) {
    const snap = await transaction.get(vagas().doc(vagaId));
    if (!snap.exists || snap.data().tipo !== TIPO) throw new HttpsError('not-found', 'Vaga não encontrada.');
    return snap;
  }

  // -------------------------------------------------------
  // Vagas (empresa)
  // -------------------------------------------------------
  const publicarVagaAjudante = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const vaga = ajudante.validarVagaAjudante(data.vaga);
    const vagaRef = vagas().doc();
    await db.runTransaction(async transaction => {
      const org = await exigirPublicador(transaction, orgId, uid);
      const agora = FieldValue.serverTimestamp();
      const { privado, ...publico } = vaga;
      transaction.set(vagaRef, {
        ...publico,
        tipo: TIPO,
        atividadeExigida: ATIVIDADE,
        organizacaoId: orgId,
        organizacaoNome: nomeDaOrganizacao(org),
        status: 'aberta',
        politicaServicos: financeiroServicos.politicaVigente().versao,
        candidatos: 0,
        selecionados: 0,
        publicadoPor: uid,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      transaction.set(vagaRef.collection('privado').doc('local'), { ...privado, organizacaoId: orgId, atualizadoEm: agora });
      auditar(transaction, { tipo: 'vaga_ajudante_publicada', vagaId: vagaRef.id, organizacaoId: orgId, uid });
    });
    return { success: true, vagaId: vagaRef.id, dias: vaga.dias, remuneracao: vaga.remuneracao };
  });

  const cancelarVagaAjudante = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const avisados = await db.runTransaction(async transaction => {
      const vagaSnap = await lerVagaDeAjudante(transaction, vagaId);
      const vaga = vagaSnap.data();
      // Cancelar não depende da capacidade continuar ativa.
      await exigirMembroPublicador(transaction, vaga.organizacaoId, uid).catch(() => {
        throw new HttpsError('permission-denied', 'Você não pode cancelar esta vaga.');
      });
      if (!contratacoes.podeMudarVaga(vaga.status, 'cancelada')) throw new HttpsError('failed-precondition', 'Esta vaga não pode mais ser cancelada.');
      const ativas = await transaction.get(candidaturas().where('vagaId', '==', vagaId).where('status', 'in', CANDIDATURA_ATIVA));
      const agora = FieldValue.serverTimestamp();
      transaction.update(vagaSnap.ref, { status: 'cancelada', canceladaPor: uid, atualizadoEm: agora });
      ativas.docs.forEach(c => transaction.update(c.ref, { status: 'cancelada', statusAnterior: c.data().status, ...(c.data().contratoDigital ? { 'contratoDigital.status': 'cancelado' } : {}), atualizadoEm: agora }));
      auditar(transaction, { tipo: 'vaga_ajudante_cancelada', vagaId, organizacaoId: vaga.organizacaoId, uid });
      return ativas.docs.map(c => c.data().profissionalUid);
    });
    await Promise.all(avisados.map(alvo => avisar(alvo, 'Serviço cancelado', 'Um serviço de ajudante em que você estava foi cancelado pela empresa.', { tipo: 'vaga_cancelada', vagaId })));
    return { success: true };
  });

  // -------------------------------------------------------
  // Candidaturas
  // -------------------------------------------------------
  const candidatarVagaAjudante = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    await db.runTransaction(async transaction => {
      const [vagaSnap, perfilSnap, usuarioSnap, existente] = await Promise.all([
        lerVagaDeAjudante(transaction, vagaId),
        transaction.get(prestadores().doc(uid)),
        transaction.get(usuarios().doc(uid)),
        transaction.get(candidaturaRef),
      ]);
      const vaga = vagaSnap.data();
      if (existente.exists) {
        throw new HttpsError('already-exists', CANDIDATURA_ATIVA.includes(existente.data().status)
          ? 'Você já se candidatou a este serviço.'
          : 'Você já participou deste serviço e não pode se candidatar de novo.');
      }
      if (vaga.status !== 'aberta') throw new HttpsError('failed-precondition', 'Este serviço não está mais recebendo candidaturas.');
      const membroSnap = await transaction.get(organizacoes().doc(vaga.organizacaoId).collection('membros').doc(uid));
      if (membroSnap.exists && membroSnap.data().status === 'ativo') {
        throw new HttpsError('failed-precondition', 'Quem é da equipe da empresa não se candidata aos serviços dela.');
      }
      const perfil = perfilSnap.exists ? perfilSnap.data() : null;
      const motivo = ajudante.motivoDeInelegibilidadeAjudante(perfil, vaga);
      if (motivo) throw new HttpsError('failed-precondition', motivo);
      // CONT-1: não se candidata a algo que choca com um contrato já confirmado.
      if (contratoDigital) {
        const conflito = await contratoDigital.conflitoNaAgenda(transaction, uid, vaga);
        if (conflito) throw new HttpsError('failed-precondition', conflito);
      }

      const agora = FieldValue.serverTimestamp();
      transaction.set(candidaturaRef, {
        vagaId,
        organizacaoId: vaga.organizacaoId,
        profissionalUid: uid,
        tipo: TIPO,
        status: 'enviada',
        // Resumo para a empresa decidir. Nunca CPF nem documentos.
        perfil: {
          nome: (usuarioSnap.exists && usuarioSnap.data().nome) || null,
          funcoes: perfil.funcoes.filter(f => vaga.funcoes.includes(f)),
          cidade: perfil.regiao?.cidade || null,
          uf: perfil.regiao?.uf || null,
          distanciaKm: ajudante.distanciaKm(perfil.regiao, vaga.localAproximado),
          transporte: perfil.preferencias?.transporte || null,
          locomocao: Array.isArray(perfil.preferencias?.locomocao) ? perfil.preferencias.locomocao : null,
          alimentacao: perfil.preferencias?.alimentacao || null,
          porEmpresa: perfil.vinculo?.tipo === 'organizacao',
        },
        vaga: {
          titulo: vaga.titulo, organizacaoNome: vaga.organizacaoNome, cidade: vaga.cidade, uf: vaga.uf,
          inicio: vaga.inicio, fim: vaga.fim, turno: vaga.turno, diasDaSemana: vaga.diasDaSemana,
          valorDiaria: vaga.remuneracao?.valorDiaria ?? null,
        },
        criadoEm: agora,
        atualizadoEm: agora,
      });
      transaction.update(vagaSnap.ref, { candidatos: FieldValue.increment(1), atualizadoEm: agora });
    });
    return { success: true, candidaturaId: candidaturaRef.id };
  });

  const decidirCandidaturaAjudante = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const candidatoUid = exigirId(data.uid, 'uid');
    const decisao = data.decisao;
    if (decisao !== 'selecionar' && decisao !== 'recusar') throw new HttpsError('invalid-argument', 'Decisão deve ser selecionar ou recusar.');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, candidatoUid));

    const titulo = await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap, perfilSnap] = await Promise.all([
        lerVagaDeAjudante(transaction, vagaId),
        transaction.get(candidaturaRef),
        transaction.get(prestadores().doc(candidatoUid)),
      ]);
      const vaga = vagaSnap.data();
      await exigirPublicador(transaction, vaga.organizacaoId, uid);
      if (!candSnap.exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
      const atual = candSnap.data().status;
      const para = decisao === 'selecionar' ? 'selecionada' : 'recusada';
      if (!contratacoes.podeMudarCandidatura(atual, para)) throw new HttpsError('failed-precondition', 'Esta candidatura já foi decidida.');

      const agora = FieldValue.serverTimestamp();
      if (decisao === 'selecionar') {
        if (vaga.status !== 'aberta') throw new HttpsError('failed-precondition', 'O serviço não está aberto para seleção.');
        if ((vaga.selecionados || 0) >= vaga.quantidade) throw new HttpsError('failed-precondition', 'O serviço já tem todos os ajudantes selecionados.');
        // Confere de novo: o cadastro pode ter sido suspenso ou mudado.
        const motivo = ajudante.motivoDeInelegibilidadeAjudante(perfilSnap.exists ? perfilSnap.data() : null, vaga);
        if (motivo) throw new HttpsError('failed-precondition', `Este ajudante não pode mais ser selecionado: ${motivo}`);
        const selecionados = (vaga.selecionados || 0) + 1;
        transaction.update(vagaSnap.ref, {
          selecionados,
          ...(selecionados >= vaga.quantidade ? { status: 'preenchida' } : {}),
          atualizadoEm: agora,
        });
      }
      transaction.update(candidaturaRef, { status: para, decididoPor: uid, decididoEm: agora, atualizadoEm: agora });
      auditar(transaction, { tipo: `candidatura_ajudante_${para}`, vagaId, organizacaoId: vaga.organizacaoId, candidatoUid, uid });
      return vaga.titulo;
    });
    // CONT-1: a seleção gera o contrato (versão 1). Se falhar, a empresa gera de novo pela tela.
    if (decisao === 'selecionar' && contratoDigital) {
      await contratoDigital.gerarPrimeiraVersao(vagaId, candidatoUid).catch(erro => console.error('Contrato não gerado na seleção:', erro.message));
    }
    await avisar(candidatoUid,
      decisao === 'selecionar' ? 'Você foi selecionado' : 'Candidatura não selecionada',
      decisao === 'selecionar' ? `A empresa escolheu você para "${titulo}". O contrato digital vai para a empresa assinar e depois para você.` : `A empresa não seguiu com a sua candidatura para "${titulo}".`,
      { tipo: 'candidatura_decidida', vagaId });
    return { success: true };
  });

  const responderCandidaturaAjudante = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const resposta = data.resposta;
    if (resposta !== 'confirmar' && resposta !== 'desistir') throw new HttpsError('invalid-argument', 'Resposta deve ser confirmar ou desistir.');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap] = await Promise.all([lerVagaDeAjudante(transaction, vagaId), transaction.get(candidaturaRef)]);
      if (!candSnap.exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
      const atual = candSnap.data().status;
      // CONT-1: seleção e candidatura não são contrato. Confirmar é assinar o contrato digital.
      if (resposta === 'confirmar' && contratoDigital) {
        throw new HttpsError('failed-precondition', 'Para confirmar, leia e assine o contrato digital em "Meu contrato".');
      }
      const para = resposta === 'confirmar' ? 'confirmada' : 'desistiu';
      if (!contratacoes.podeMudarCandidatura(atual, para)) {
        throw new HttpsError('failed-precondition', resposta === 'confirmar' ? 'Só confirma quem foi selecionado.' : 'Esta candidatura já foi encerrada.');
      }
      // E4-1: depois do primeiro dia registrado, desistir é com a empresa.
      if (para === 'desistiu' && candSnap.data().presenca && candSnap.data().presenca.dias > 0) {
        throw new HttpsError('failed-precondition', 'Você já começou este serviço. Para encerrar, fale com a empresa.');
      }
      const agora = FieldValue.serverTimestamp();
      // E4-2: o estado anterior separa "contrato cancelado" de candidatura que nunca virou contrato.
      const cd0 = candSnap.data().contratoDigital;
      transaction.update(candidaturaRef, {
        status: para,
        ...(para === 'desistiu' ? { statusAnterior: atual } : {}),
        // Desistir antes de assinar é recusar o contrato; depois, cancelá-lo.
        ...(para === 'desistiu' && cd0 ? { 'contratoDigital.status': cd0.status === 'assinado' ? 'cancelado' : 'recusado' } : {}),
        atualizadoEm: agora,
      });
      if (para === 'desistiu' && contratacoes.CANDIDATURA_COM_ENDERECO.includes(atual)) {
        const vaga = vagaSnap.data();
        // Um selecionado a menos: a vaga volta a receber candidaturas.
        transaction.update(vagaSnap.ref, {
          selecionados: Math.max(0, (vaga.selecionados || 0) - 1),
          ...(vaga.status === 'preenchida' ? { status: 'aberta' } : {}),
          atualizadoEm: agora,
        });
      }
    });
    return { success: true };
  });

  return {
    publicarVagaAjudante,
    cancelarVagaAjudante,
    candidatarVagaAjudante,
    decidirCandidaturaAjudante,
    responderCandidaturaAjudante,
  };
};
