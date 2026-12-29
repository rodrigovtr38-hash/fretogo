// =========================================================
// NOME DO ARQUIVO: functions/modulos/vagas.js
// Fase E3 (tarefa T5): motorista sem veículo (modalidade M2), de ponta a ponta
// até a seleção. Só o servidor grava; as regras do Firestore liberam a leitura.
//
// Perfil: motoristas_sem_veiculo/{uid}
//   - salvarPerfilMotoristaSemVeiculo grava o perfil, marca a atividade
//     usuarios/{uid}.atividades.motoristaSemVeiculo e abre um pedido em
//     verificacoes (alvo tipo 'motoristaSemVeiculo') com a foto da CNH.
//   - Só a Torre aprova (decidirVerificacao, functions/modulos/cadastro.js):
//     aprovar marca cnh.conferida = true. Mudar a CNH volta tudo para análise.
//
// Vagas: vagas/{vagaId} (tipo 'motorista', atividadeExigida 'motoristaSemVeiculo')
//   - Publicar exige capacidade contrataMotorista e papel com operacoes.publicar.
//   - O veículo vem da frota aprovada da empresa ou é descrito; a CNH exigida é
//     calculada aqui. Endereço e contato ficam em vagas/{id}/privado/local, que
//     só a empresa e o selecionado leem.
//
// Candidaturas: candidaturas/{vagaId}_{uid}
//   - Só candidata quem passa em motivoDeInelegibilidade (cadastro aprovado,
//     CNH conferida, válida e compatível, experiência).
//   - A empresa seleciona ou recusa; o motorista confirma ou desiste.
//   - Selecionar até a quantidade da vaga a deixa 'preenchida'; desistência de
//     um selecionado a reabre.
//
// Sem valores, taxas ou pagamento (fase E5). Não toca em motoristas_cadastros
// nem em organizacoes/{id}/motoristas (frota da T4): são modalidades separadas.
// =========================================================

const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const financeiroServicos = require('../lib/financeiro-servicos');
const vagasRegras = require('../lib/vagas-motorista');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

const STATUS_ATIVIDADE = Object.freeze({ pendente: 'pendente', aprovada: 'aprovado', recusada: 'recusado', suspensa: 'suspenso' });
const CANDIDATURA_ATIVA = Object.freeze(['enviada', 'selecionada', 'confirmada']);
const TIPO = 'motorista';
const ATIVIDADE = contratacoes.TIPOS_VAGA.motorista.atividadeExigida;
const CAPACIDADE = contratacoes.TIPOS_VAGA.motorista.capacidade;

module.exports = function criarModuloVagas({ functions, db, admin, FieldValue, runtimeOpts, enviarPush, contratoDigital }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof regras.ErroValidacao || erro instanceof vagasRegras.ErroVaga) {
        throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      }
      throw erro;
    }
  });

  const usuarios = () => db.collection('usuarios');
  const perfis = () => db.collection('motoristas_sem_veiculo');
  const vagas = () => db.collection('vagas');
  const candidaturas = () => db.collection('candidaturas');
  const verificacoes = () => db.collection('verificacoes');
  const organizacoes = () => db.collection('organizacoes');
  const bucket = () => admin.storage().bucket();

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
    return Promise.resolve(enviarPush(uid, 'motorista', titulo, corpo, dados)).catch(() => false);
  }

  function nomeDaOrganizacao(org) {
    return (typeof org.nomeFantasia === 'string' && org.nomeFantasia.trim()) || org.razaoSocial || 'Empresa';
  }

  /** Membro ativo com operacoes.publicar numa empresa com contrataMotorista. */
  async function exigirPublicador(transaction, orgId, uid) {
    const [orgSnap, membroSnap] = await Promise.all([
      transaction.get(organizacoes().doc(orgId)),
      transaction.get(organizacoes().doc(orgId).collection('membros').doc(uid)),
    ]);
    if (!orgSnap.exists || !membroSnap.exists || membroSnap.data().status !== 'ativo') {
      throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    }
    if (!regras.temPermissao(membroSnap.data().papel, 'operacoes.publicar')) {
      throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite publicar nem selecionar.');
    }
    const org = orgSnap.data();
    if (org.verificacao?.status === 'suspensa') throw new HttpsError('failed-precondition', 'Esta empresa está suspensa. Fale com o suporte.');
    if (capacidadesDaOrganizacao(org)[CAPACIDADE] !== true) {
      throw new HttpsError('failed-precondition', 'Ative "Contratar motorista" nas configurações da empresa.');
    }
    return org;
  }

  async function lerVagaDeMotorista(transaction, vagaId) {
    const snap = await transaction.get(vagas().doc(vagaId));
    if (!snap.exists || snap.data().tipo !== TIPO) throw new HttpsError('not-found', 'Vaga não encontrada.');
    return snap;
  }

  // -------------------------------------------------------
  // Perfil do motorista sem veículo
  // -------------------------------------------------------
  const salvarPerfilMotoristaSemVeiculo = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const perfil = vagasRegras.validarPerfilMotoristaSemVeiculo(data.perfil);
    const documentos = data.documentos === undefined || data.documentos === null || (Array.isArray(data.documentos) && data.documentos.length === 0)
      ? []
      : regras.validarDocumentosVerificacao(data.documentos, uid);
    if (documentos.some(d => d.tipo !== 'cnh' && d.tipo !== 'outro')) {
      throw new HttpsError('invalid-argument', 'Envie a foto da CNH (ou outro documento de apoio).');
    }
    const existem = await Promise.all(documentos.map(d => bucket().file(d.caminho).exists().then(([ok]) => ok)));
    if (existem.some(ok => !ok)) throw new HttpsError('failed-precondition', 'Algum documento não foi encontrado. Envie o arquivo novamente.');

    const perfilRef = perfis().doc(uid);
    const alvoChave = `${ATIVIDADE}_${uid}`;
    const resultado = await db.runTransaction(async transaction => {
      const [usuarioSnap, atualSnap, pendentes] = await Promise.all([
        transaction.get(usuarios().doc(uid)),
        transaction.get(perfilRef),
        transaction.get(verificacoes().where('alvoChave', '==', alvoChave).where('status', '==', 'pendente').limit(1)),
      ]);
      if (!usuarioSnap.exists) throw new HttpsError('failed-precondition', 'Complete seu cadastro (registrarUsuario) antes de continuar.');
      const atual = atualSnap.exists ? atualSnap.data() : null;
      if (atual?.verificacao?.status === 'suspensa') throw new HttpsError('failed-precondition', 'Cadastro suspenso: fale com o suporte.');

      const mudouCnh = !atual || vagasRegras.mudouCnh(atual, perfil);
      const recusado = atual?.verificacao?.status === 'recusada';
      // CNH nova (ou cadastro recusado) precisa de foto para a Torre conferir.
      if ((mudouCnh || recusado) && !documentos.some(d => d.tipo === 'cnh')) {
        throw new HttpsError('invalid-argument', atual ? 'Mudou a CNH: envie a foto atualizada para nova conferência.' : 'Envie a foto da CNH.');
      }
      const novaAnalise = mudouCnh || recusado || documentos.length > 0;

      const agora = FieldValue.serverTimestamp();
      let verificacaoId = atual?.verificacao?.verificacaoId || null;
      if (novaAnalise) {
        if (!pendentes.empty) {
          const pedido = pendentes.docs[0];
          const juntos = [...(pedido.data().documentos || []), ...documentos]
            .filter((d, i, todos) => todos.findIndex(x => x.caminho === d.caminho) === i)
            .slice(-10);
          transaction.update(pedido.ref, { documentos: juntos, atualizadoEm: agora });
          verificacaoId = pedido.id;
        } else {
          const pedidoRef = verificacoes().doc();
          transaction.set(pedidoRef, {
            alvo: { tipo: ATIVIDADE, id: uid },
            alvoChave,
            solicitadoPor: uid,
            documentos,
            status: 'pendente',
            decididoPor: null,
            decididoEm: null,
            motivo: null,
            criadoEm: agora,
          });
          verificacaoId = pedidoRef.id;
        }
      }

      const status = novaAnalise ? 'pendente' : (atual?.verificacao?.status || 'pendente');
      const usuario = usuarioSnap.data();
      transaction.set(perfilRef, {
        uid,
        nome: usuario.nome || null,
        ...perfil,
        // Conferência da CNH só pela Torre; continua valendo se a CNH não mudou.
        cnh: { ...perfil.cnh, conferida: novaAnalise ? false : atual?.cnh?.conferida === true },
        verificacao: novaAnalise
          ? { status: 'pendente', verificacaoId, motivo: null, atualizadaEm: agora }
          : atual.verificacao,
        criadoEm: atual?.criadoEm || agora,
        atualizadoEm: agora,
      });
      const atividades = { ...(usuario.atividades || {}) };
      atividades[ATIVIDADE] = { habilitada: true, status: STATUS_ATIVIDADE[status] || 'pendente' };
      transaction.update(usuarios().doc(uid), { atividades, atualizadoEm: agora });
      if (!atual) auditar(transaction, { tipo: 'motorista_sem_veiculo_habilitado', uid });
      return { status, verificacaoId };
    });
    return { success: true, ...resultado };
  });

  // -------------------------------------------------------
  // Vagas (empresa)
  // -------------------------------------------------------
  const publicarVagaMotorista = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const vaga = vagasRegras.validarVagaMotorista(data.vaga);
    const vagaRef = vagas().doc();

    const resultado = await db.runTransaction(async transaction => {
      const org = await exigirPublicador(transaction, orgId, uid);
      let veiculo;
      if (vaga.veiculo.veiculoId) {
        const vSnap = await transaction.get(organizacoes().doc(orgId).collection('veiculos').doc(exigirId(vaga.veiculo.veiculoId, 'veiculoId')));
        const v = vSnap.exists ? vSnap.data() : null;
        if (!v || v.ativo === false || v.status !== 'aprovado') {
          throw new HttpsError('failed-precondition', 'Escolha um veículo da frota aprovado pela Torre e em uso.');
        }
        veiculo = {
          veiculoId: vSnap.id, categoria: v.categoria, composicao: v.composicao, eixos: v.eixos || null,
          carroceria: v.carroceria || null, pbtKg: v.pbtKg ?? null, pbtAcopladoKg: v.pbtAcopladoKg ?? null,
        };
      } else {
        veiculo = { veiculoId: null, ...vaga.veiculo, eixos: null, carroceria: null };
      }
      const exigencias = vagasRegras.exigenciasDoVeiculo(veiculo);
      const agora = FieldValue.serverTimestamp();
      const { privado, veiculo: _ignorado, ...publico } = vaga;
      transaction.set(vagaRef, {
        ...publico,
        tipo: TIPO,
        atividadeExigida: ATIVIDADE,
        organizacaoId: orgId,
        organizacaoNome: nomeDaOrganizacao(org),
        status: 'aberta',
        politicaServicos: financeiroServicos.politicaVigente().versao,
        veiculo,
        ...exigencias,
        candidatos: 0,
        selecionados: 0,
        publicadoPor: uid,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      transaction.set(vagaRef.collection('privado').doc('local'), { ...privado, organizacaoId: orgId, atualizadoEm: agora });
      auditar(transaction, { tipo: 'vaga_publicada', vagaId: vagaRef.id, organizacaoId: orgId, uid });
      return exigencias;
    });
    return { success: true, vagaId: vagaRef.id, ...resultado };
  });

  const cancelarVagaMotorista = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const avisados = await db.runTransaction(async transaction => {
      const vagaSnap = await lerVagaDeMotorista(transaction, vagaId);
      const vaga = vagaSnap.data();
      // Cancelar não depende da capacidade continuar ativa.
      const membroSnap = await transaction.get(organizacoes().doc(vaga.organizacaoId).collection('membros').doc(uid));
      if (!membroSnap.exists || membroSnap.data().status !== 'ativo' || !regras.temPermissao(membroSnap.data().papel, 'operacoes.publicar')) {
        throw new HttpsError('permission-denied', 'Você não pode cancelar esta vaga.');
      }
      if (!contratacoes.podeMudarVaga(vaga.status, 'cancelada')) throw new HttpsError('failed-precondition', 'Esta vaga não pode mais ser cancelada.');
      const ativas = await transaction.get(candidaturas().where('vagaId', '==', vagaId).where('status', 'in', CANDIDATURA_ATIVA));
      const agora = FieldValue.serverTimestamp();
      transaction.update(vagaSnap.ref, { status: 'cancelada', canceladaPor: uid, atualizadoEm: agora });
      ativas.docs.forEach(c => transaction.update(c.ref, { status: 'cancelada', statusAnterior: c.data().status, ...(c.data().contratoDigital ? { 'contratoDigital.status': 'cancelado' } : {}), atualizadoEm: agora }));
      auditar(transaction, { tipo: 'vaga_cancelada', vagaId, organizacaoId: vaga.organizacaoId, uid });
      return ativas.docs.map(c => c.data().profissionalUid);
    });
    await Promise.all(avisados.map(alvo => avisar(alvo, 'Vaga cancelada', 'Uma vaga de motorista em que você estava foi cancelada pela empresa.', { tipo: 'vaga_cancelada', vagaId })));
    return { success: true };
  });

  // -------------------------------------------------------
  // Candidaturas
  // -------------------------------------------------------
  const candidatarVagaMotorista = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    await db.runTransaction(async transaction => {
      const [vagaSnap, perfilSnap, existente] = await Promise.all([
        lerVagaDeMotorista(transaction, vagaId),
        transaction.get(perfis().doc(uid)),
        transaction.get(candidaturaRef),
      ]);
      const vaga = vagaSnap.data();
      if (existente.exists) {
        throw new HttpsError('already-exists', CANDIDATURA_ATIVA.includes(existente.data().status)
          ? 'Você já se candidatou a esta vaga.'
          : 'Você já participou desta vaga e não pode se candidatar de novo.');
      }
      if (vaga.status !== 'aberta') throw new HttpsError('failed-precondition', 'Esta vaga não está mais recebendo candidaturas.');
      const membroSnap = await transaction.get(organizacoes().doc(vaga.organizacaoId).collection('membros').doc(uid));
      if (membroSnap.exists && membroSnap.data().status === 'ativo') {
        throw new HttpsError('failed-precondition', 'Quem é da equipe da empresa não se candidata às vagas dela.');
      }
      const perfil = perfilSnap.exists ? perfilSnap.data() : null;
      const motivo = vagasRegras.motivoDeInelegibilidade(perfil, vaga);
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
        // Fotografia do que a empresa precisa para decidir. Sem CPF nem documentos.
        perfil: {
          nome: perfil.nome || null,
          cnhCategoria: perfil.cnh.categoria,
          cnhValidade: perfil.cnh.validade,
          ear: perfil.cnh.ear === true,
          experienciaAnos: perfil.experienciaAnos,
          categoriasExperiencia: perfil.categoriasExperiencia,
          cidade: perfil.regiao?.cidade || null,
          uf: perfil.regiao?.uf || null,
          apresentacao: perfil.apresentacao || null,
        },
        vaga: {
          titulo: vaga.titulo, organizacaoNome: vaga.organizacaoNome, cidade: vaga.cidade, uf: vaga.uf,
          inicio: vaga.inicio, fim: vaga.fim, horario: vaga.horario, cnhExigida: vaga.cnhExigida,
        },
        criadoEm: agora,
        atualizadoEm: agora,
      });
      transaction.update(vagaSnap.ref, { candidatos: FieldValue.increment(1), atualizadoEm: agora });
    });
    return { success: true, candidaturaId: candidaturaRef.id };
  });

  const decidirCandidaturaMotorista = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const candidatoUid = exigirId(data.uid, 'uid');
    const decisao = data.decisao;
    if (decisao !== 'selecionar' && decisao !== 'recusar') throw new HttpsError('invalid-argument', 'Decisão deve ser selecionar ou recusar.');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, candidatoUid));

    const vagaTitulo = await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap, perfilSnap] = await Promise.all([
        lerVagaDeMotorista(transaction, vagaId),
        transaction.get(candidaturaRef),
        transaction.get(perfis().doc(candidatoUid)),
      ]);
      const vaga = vagaSnap.data();
      await exigirPublicador(transaction, vaga.organizacaoId, uid);
      if (!candSnap.exists) throw new HttpsError('not-found', 'Candidatura não encontrada.');
      const atual = candSnap.data().status;
      const para = decisao === 'selecionar' ? 'selecionada' : 'recusada';
      if (!contratacoes.podeMudarCandidatura(atual, para)) throw new HttpsError('failed-precondition', 'Esta candidatura já foi decidida.');

      const agora = FieldValue.serverTimestamp();
      if (decisao === 'selecionar') {
        if (vaga.status !== 'aberta') throw new HttpsError('failed-precondition', 'A vaga não está aberta para seleção.');
        if ((vaga.selecionados || 0) >= vaga.quantidade) throw new HttpsError('failed-precondition', 'A vaga já tem todos os motoristas selecionados.');
        // Confere de novo: a CNH pode ter vencido ou mudado depois da candidatura.
        const motivo = vagasRegras.motivoDeInelegibilidade(perfilSnap.exists ? perfilSnap.data() : null, vaga);
        if (motivo) throw new HttpsError('failed-precondition', `Este motorista não pode mais ser selecionado: ${motivo}`);
        const selecionados = (vaga.selecionados || 0) + 1;
        transaction.update(vagaSnap.ref, {
          selecionados,
          ...(selecionados >= vaga.quantidade ? { status: 'preenchida' } : {}),
          atualizadoEm: agora,
        });
      }
      transaction.update(candidaturaRef, { status: para, decididoPor: uid, decididoEm: agora, atualizadoEm: agora });
      auditar(transaction, { tipo: `candidatura_${para}`, vagaId, organizacaoId: vaga.organizacaoId, candidatoUid, uid });
      return vaga.titulo;
    });
    // CONT-1: a seleção gera o contrato (versão 1). Se falhar, a empresa gera de novo pela tela.
    if (decisao === 'selecionar' && contratoDigital) {
      await contratoDigital.gerarPrimeiraVersao(vagaId, candidatoUid).catch(erro => console.error('Contrato não gerado na seleção:', erro.message));
    }
    await avisar(candidatoUid,
      decisao === 'selecionar' ? 'Você foi selecionado' : 'Candidatura não selecionada',
      decisao === 'selecionar' ? `A empresa escolheu você para "${vagaTitulo}". O contrato digital vai para a empresa assinar e depois para você.` : `A empresa não seguiu com a sua candidatura para "${vagaTitulo}".`,
      { tipo: 'candidatura_decidida', vagaId });
    return { success: true };
  });

  const responderCandidaturaMotorista = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const resposta = data.resposta;
    if (resposta !== 'confirmar' && resposta !== 'desistir') throw new HttpsError('invalid-argument', 'Resposta deve ser confirmar ou desistir.');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap] = await Promise.all([lerVagaDeMotorista(transaction, vagaId), transaction.get(candidaturaRef)]);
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
    salvarPerfilMotoristaSemVeiculo,
    publicarVagaMotorista,
    cancelarVagaMotorista,
    candidatarVagaMotorista,
    decidirCandidaturaMotorista,
    responderCandidaturaMotorista,
  };
};
