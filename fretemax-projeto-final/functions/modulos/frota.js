// =========================================================
// NOME DO ARQUIVO: functions/modulos/frota.js
// Fase E3 (tarefa T4): frota da empresa (modalidade M3) e motoristas
// vinculados. Só o servidor grava; as regras do Firestore liberam a leitura
// (firestore.rules, seção "FASE E3").
//
// Veículos: organizacoes/{orgId}/veiculos/{veiculoId}
//   - A empresa precisa da capacidade prestaFrete e o papel precisa de org.editar.
//   - A CNH exigida é calculada aqui (functions/lib/habilitacao.js).
//   - Todo veículo novo, ou com dado técnico alterado, fica 'pendente' e gera um
//     pedido em verificacoes (alvo tipo 'veiculo'). Só a Torre aprova ou recusa,
//     por decidirVerificacao (functions/modulos/cadastro.js), e lê os documentos
//     por lerDocumentoVerificacao (consulta auditada). Nenhuma URL é gravada.
//   - frota_placas/{placa}: índice para a mesma placa não estar ativa em duas
//     frotas (as regras negam tudo ao app).
//
// Motoristas: organizacoes/{orgId}/motoristas/{uid}
//   - A empresa convida pelo e-mail de uma conta já registrada. O motorista
//     aceita (informando a CNH, declarada e ainda não conferida), recusa ou sai.
//   - Uma pessoa pode estar em várias frotas com a mesma conta:
//     usuarios/{uid}.frotasIds lista as empresas.
//   - motoristas_cadastros (cadastro antigo) não é lido nem alterado.
// =========================================================

const regras = require('../lib/cadastro-regras');
const frota = require('../lib/frota');
const { letrasDaCnh } = require('../lib/habilitacao');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

const ACOES_VEICULO = Object.freeze(['inativar', 'reativar']);
const ACOES_VINCULO_EMPRESA = Object.freeze(['suspender', 'reativar', 'remover']);
const RESPOSTAS_VINCULO = Object.freeze(['aceitar', 'recusar', 'sair', 'atualizar_cnh']);
const VINCULO_EM_USO = Object.freeze(['convidado', 'ativo', 'suspenso']);

module.exports = function criarModuloFrota({ functions, db, admin, FieldValue, runtimeOpts, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof regras.ErroValidacao || erro instanceof frota.ErroFrota) {
        throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      }
      throw erro;
    }
  });

  const organizacoes = () => db.collection('organizacoes');
  const usuarios = () => db.collection('usuarios');
  const veiculosDe = orgId => organizacoes().doc(orgId).collection('veiculos');
  const motoristaRef = (orgId, uid) => organizacoes().doc(orgId).collection('motoristas').doc(uid);
  const placaRef = placa => db.collection('frota_placas').doc(placa);
  const verificacoes = () => db.collection('verificacoes');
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

  /** Membro ativo com org.editar (dono ou gestor). Mesma resposta para empresa inexistente. */
  async function exigirGestorDaFrota(transaction, orgId, uid, { exigirCapacidade = true } = {}) {
    const [orgSnap, membroSnap] = await Promise.all([
      transaction.get(organizacoes().doc(orgId)),
      transaction.get(organizacoes().doc(orgId).collection('membros').doc(uid)),
    ]);
    if (!orgSnap.exists || !membroSnap.exists || membroSnap.data().status !== 'ativo') {
      throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    }
    if (!regras.temPermissao(membroSnap.data().papel, 'org.editar')) {
      throw new HttpsError('permission-denied', 'Só o dono ou o gestor administra a frota.');
    }
    const org = orgSnap.data();
    if (exigirCapacidade) {
      if (org.verificacao?.status === 'suspensa') throw new HttpsError('failed-precondition', 'Esta empresa está suspensa. Fale com o suporte.');
      if (capacidadesDaOrganizacao(org).prestaFrete !== true) {
        throw new HttpsError('failed-precondition', 'Ative "Minha frota faz fretes" nas configurações da empresa.');
      }
    }
    return org;
  }

  function nomeDaOrganizacao(org) {
    return (typeof org.nomeFantasia === 'string' && org.nomeFantasia.trim()) || org.razaoSocial || 'Empresa';
  }

  function documentosDoVeiculo(lista, uid, { obrigatorio }) {
    if ((lista === undefined || lista === null || (Array.isArray(lista) && lista.length === 0)) && !obrigatorio) return [];
    const documentos = regras.validarDocumentosVerificacao(lista, uid);
    if (documentos.some(d => !frota.DOCUMENTOS_VEICULO.includes(d.tipo))) {
      throw new HttpsError('invalid-argument', 'Documento do veículo: envie CRLV, RNTRC ou outro.');
    }
    return documentos;
  }

  async function exigirArquivos(documentos) {
    const existem = await Promise.all(documentos.map(d => bucket().file(d.caminho).exists().then(([ok]) => ok)));
    if (existem.some(ok => !ok)) throw new HttpsError('failed-precondition', 'Algum documento não foi encontrado. Envie o arquivo novamente.');
  }

  /** Placas livres para este veículo (ninguém mais com a mesma placa ativa). */
  async function exigirPlacasLivres(transaction, placas, orgId, veiculoId) {
    const snaps = await Promise.all(placas.map(p => transaction.get(placaRef(p))));
    snaps.forEach((snap, i) => {
      if (snap.exists && (snap.data().organizacaoId !== orgId || snap.data().veiculoId !== veiculoId)) {
        throw new HttpsError('already-exists', `A placa ${placas[i]} já está cadastrada em uma frota. Se o veículo mudou de dono, fale com o suporte.`);
      }
    });
  }

  // -------------------------------------------------------
  // Veículos
  // -------------------------------------------------------
  const salvarVeiculoFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const editando = data.veiculoId !== undefined && data.veiculoId !== null;
    const veiculoRef = editando ? veiculosDe(orgId).doc(exigirId(data.veiculoId, 'veiculoId')) : veiculosDe(orgId).doc();
    const dados = frota.validarVeiculo(data.veiculo);
    const documentos = documentosDoVeiculo(data.documentos, uid, { obrigatorio: !editando });
    if (!editando && !documentos.some(d => d.tipo === 'crlv')) {
      throw new HttpsError('invalid-argument', 'Envie o CRLV do veículo.');
    }
    await exigirArquivos(documentos);

    return db.runTransaction(async transaction => {
      await exigirGestorDaFrota(transaction, orgId, uid);
      const alvoChave = `veiculo_${orgId}_${veiculoRef.id}`;
      const [atualSnap, pendentes] = await Promise.all([
        transaction.get(veiculoRef),
        transaction.get(verificacoes().where('alvoChave', '==', alvoChave).where('status', '==', 'pendente').limit(1)),
      ]);
      if (editando && !atualSnap.exists) throw new HttpsError('not-found', 'Veículo não encontrado nesta frota.');
      const atual = atualSnap.exists ? atualSnap.data() : null;
      if (atual && atual.ativo === false) throw new HttpsError('failed-precondition', 'Reative o veículo antes de editar.');

      await exigirPlacasLivres(transaction, dados.placas, orgId, veiculoRef.id);
      const novaAnalise = !atual || frota.mudouCampoAnalisado(atual, dados) || documentos.length > 0;
      if (atual && frota.mudouCampoAnalisado(atual, dados) && documentos.length === 0) {
        throw new HttpsError('invalid-argument', 'Mudou um dado do veículo: envie o CRLV atualizado para nova análise.');
      }

      const agora = FieldValue.serverTimestamp();
      let verificacaoId = atual?.verificacao?.verificacaoId || null;
      if (novaAnalise) {
        if (!pendentes.empty) {
          // Já em análise: junta os documentos novos ao mesmo pedido.
          const pedido = pendentes.docs[0];
          const juntos = [...(pedido.data().documentos || []), ...documentos]
            .filter((d, i, todos) => todos.findIndex(x => x.caminho === d.caminho) === i)
            .slice(-10);
          transaction.update(pedido.ref, { documentos: juntos, atualizadoEm: agora });
          verificacaoId = pedido.id;
        } else {
          const pedidoRef = verificacoes().doc();
          transaction.set(pedidoRef, {
            alvo: { tipo: 'veiculo', id: veiculoRef.id, organizacaoId: orgId },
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

      // Placas que saíram deste veículo deixam de ser reservadas.
      for (const antiga of atual?.placas || []) {
        if (!dados.placas.includes(antiga)) transaction.delete(placaRef(antiga));
      }
      for (const placa of dados.placas) {
        transaction.set(placaRef(placa), { organizacaoId: orgId, veiculoId: veiculoRef.id, atualizadoEm: agora });
      }

      const registro = {
        ...dados,
        organizacaoId: orgId,
        ativo: true,
        atualizadoPor: uid,
        atualizadoEm: agora,
      };
      if (novaAnalise) {
        registro.status = 'pendente';
        registro.verificacao = { status: 'pendente', verificacaoId, motivo: null, atualizadaEm: agora };
      }
      if (!atual) {
        registro.criadoPor = uid;
        registro.criadoEm = agora;
        transaction.set(veiculoRef, registro);
      } else {
        transaction.update(veiculoRef, registro);
      }
      auditar(transaction, {
        tipo: atual ? 'veiculo_atualizado' : 'veiculo_cadastrado',
        organizacaoId: orgId, veiculoId: veiculoRef.id, uid, novaAnalise, cnhExigida: dados.cnhExigida,
      });
      return {
        success: true,
        veiculoId: veiculoRef.id,
        status: novaAnalise ? 'pendente' : atual.status,
        cnhExigida: dados.cnhExigida,
      };
    });
  });

  const alterarVeiculoFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const veiculoId = exigirId(data.veiculoId, 'veiculoId');
    if (!ACOES_VEICULO.includes(data.acao)) throw new HttpsError('invalid-argument', 'Ação inválida.');
    const reativar = data.acao === 'reativar';

    return db.runTransaction(async transaction => {
      await exigirGestorDaFrota(transaction, orgId, uid, { exigirCapacidade: reativar });
      const ref = veiculosDe(orgId).doc(veiculoId);
      const snap = await transaction.get(ref);
      if (!snap.exists) throw new HttpsError('not-found', 'Veículo não encontrado nesta frota.');
      const veiculo = snap.data();
      if ((veiculo.ativo !== false) === reativar) {
        throw new HttpsError('failed-precondition', reativar ? 'O veículo já está em uso.' : 'O veículo já está fora de uso.');
      }
      const placas = Array.isArray(veiculo.placas) ? veiculo.placas : [];
      const agora = FieldValue.serverTimestamp();
      if (reativar) {
        await exigirPlacasLivres(transaction, placas, orgId, veiculoId);
        for (const placa of placas) transaction.set(placaRef(placa), { organizacaoId: orgId, veiculoId, atualizadoEm: agora });
      } else {
        const indices = await Promise.all(placas.map(p => transaction.get(placaRef(p))));
        indices.forEach((indice, i) => {
          if (indice.exists && indice.data().organizacaoId === orgId && indice.data().veiculoId === veiculoId) transaction.delete(placaRef(placas[i]));
        });
      }
      transaction.update(ref, { ativo: reativar, atualizadoPor: uid, atualizadoEm: agora });
      auditar(transaction, { tipo: reativar ? 'veiculo_reativado' : 'veiculo_inativado', organizacaoId: orgId, veiculoId, uid });
      return { success: true, ativo: reativar };
    });
  });

  // -------------------------------------------------------
  // Motoristas vinculados
  // -------------------------------------------------------
  const vincularMotoristaFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const email = regras.validarEmail(data.email);
    if (!email) throw new HttpsError('invalid-argument', 'Informe o e-mail do motorista.');
    let alvoUid;
    try {
      alvoUid = (await admin.auth().getUserByEmail(email)).uid;
    } catch {
      throw new HttpsError('not-found', 'Nenhuma conta com este e-mail. O motorista precisa entrar no FRETOGO primeiro.');
    }

    const resultado = await db.runTransaction(async transaction => {
      const org = await exigirGestorDaFrota(transaction, orgId, uid);
      const [usuarioSnap, vinculoSnap] = await Promise.all([
        transaction.get(usuarios().doc(alvoUid)),
        transaction.get(motoristaRef(orgId, alvoUid)),
      ]);
      if (!usuarioSnap.exists) throw new HttpsError('failed-precondition', 'O motorista precisa concluir o cadastro no FRETOGO antes do convite.');
      if (vinculoSnap.exists && VINCULO_EM_USO.includes(vinculoSnap.data().status)) {
        throw new HttpsError('already-exists', 'Este motorista já está na frota ou com convite pendente.');
      }
      const usuario = usuarioSnap.data();
      const agora = FieldValue.serverTimestamp();
      const nomeEmpresa = nomeDaOrganizacao(org);
      transaction.set(motoristaRef(orgId, alvoUid), {
        uid: alvoUid,
        organizacaoId: orgId,
        organizacaoNome: nomeEmpresa,
        nome: typeof usuario.nome === 'string' ? usuario.nome : null,
        email,
        status: 'convidado',
        cnh: null,
        convidadoPor: uid,
        criadoEm: vinculoSnap.exists ? vinculoSnap.data().criadoEm || agora : agora,
        atualizadoEm: agora,
      });
      transaction.update(usuarios().doc(alvoUid), { frotasIds: FieldValue.arrayUnion(orgId), atualizadoEm: agora });
      auditar(transaction, { tipo: 'motorista_frota_convidado', organizacaoId: orgId, uid, alvoUid });
      return { success: true, uid: alvoUid, nomeEmpresa };
    });

    // Aviso no aparelho: melhor esforço, nunca impede o convite.
    if (typeof enviarPush === 'function' && alvoUid !== uid) {
      await Promise.resolve(enviarPush(alvoUid, 'motorista', 'Convite para frota',
        `${resultado.nomeEmpresa} quer você como motorista da frota. Abra o FRETOGO para responder.`,
        { tipo: 'convite_frota', organizacaoId: orgId })).catch(() => false);
    }
    return { success: true, uid: resultado.uid };
  });

  const alterarVinculoMotoristaFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const alvoUid = exigirId(data.uid, 'uid');
    const acao = data.acao;
    if (!ACOES_VINCULO_EMPRESA.includes(acao)) throw new HttpsError('invalid-argument', 'Ação inválida.');

    return db.runTransaction(async transaction => {
      await exigirGestorDaFrota(transaction, orgId, uid, { exigirCapacidade: acao === 'reativar' });
      const ref = motoristaRef(orgId, alvoUid);
      const snap = await transaction.get(ref);
      if (!snap.exists || !VINCULO_EM_USO.includes(snap.data().status)) throw new HttpsError('not-found', 'Motorista não encontrado nesta frota.');
      const status = snap.data().status;
      if (acao === 'suspender' && status !== 'ativo') throw new HttpsError('failed-precondition', 'Só um motorista ativo pode ser suspenso.');
      if (acao === 'reativar' && status !== 'suspenso') throw new HttpsError('failed-precondition', 'Só um motorista suspenso pode ser reativado.');

      const agora = FieldValue.serverTimestamp();
      const novo = { suspender: 'suspenso', reativar: 'ativo', remover: 'removido' }[acao];
      transaction.update(ref, { status: novo, atualizadoEm: agora, alteradoPor: uid });
      if (novo === 'removido') {
        transaction.set(usuarios().doc(alvoUid), { frotasIds: FieldValue.arrayRemove(orgId), atualizadoEm: agora }, { merge: true });
      }
      auditar(transaction, { tipo: 'motorista_frota_alterado', organizacaoId: orgId, uid, alvoUid, acao, statusAnterior: status });
      return { success: true, status: novo };
    });
  });

  /** O próprio motorista responde ao convite, atualiza a CNH declarada ou sai da frota. */
  const responderVinculoFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const resposta = data.resposta;
    if (!RESPOSTAS_VINCULO.includes(resposta)) throw new HttpsError('invalid-argument', 'Resposta inválida.');

    let cnh = null;
    if (resposta === 'aceitar' || resposta === 'atualizar_cnh') {
      const letras = letrasDaCnh(data.cnh?.categoria);
      if (letras.length === 0) throw new HttpsError('invalid-argument', 'Informe a categoria da sua CNH.', { campo: 'cnh.categoria' });
      cnh = { categoria: letras.join(''), validade: frota.validarValidadeCnh(data.cnh?.validade), declarada: true, conferida: false };
    }

    return db.runTransaction(async transaction => {
      const ref = motoristaRef(orgId, uid);
      const snap = await transaction.get(ref);
      if (!snap.exists) throw new HttpsError('not-found', 'Convite não encontrado.');
      const status = snap.data().status;
      const permitido = {
        aceitar: ['convidado'], recusar: ['convidado'], sair: ['ativo', 'suspenso'], atualizar_cnh: ['ativo', 'suspenso'],
      }[resposta];
      if (!permitido.includes(status)) throw new HttpsError('failed-precondition', 'Este vínculo não aceita esta ação agora.');

      const agora = FieldValue.serverTimestamp();
      const mudanca = { atualizadoEm: agora };
      if (cnh) mudanca.cnh = cnh;
      if (resposta === 'aceitar') { mudanca.status = 'ativo'; mudanca.aceitoEm = agora; }
      if (resposta === 'recusar') mudanca.status = 'recusado';
      if (resposta === 'sair') mudanca.status = 'removido';
      transaction.update(ref, mudanca);
      if (resposta === 'recusar' || resposta === 'sair') {
        transaction.set(usuarios().doc(uid), { frotasIds: FieldValue.arrayRemove(orgId), atualizadoEm: agora }, { merge: true });
      }
      auditar(transaction, { tipo: 'motorista_frota_respondeu', organizacaoId: orgId, uid, resposta });
      return { success: true, status: mudanca.status || status };
    });
  });

  return {
    salvarVeiculoFrota,
    alterarVeiculoFrota,
    vincularMotoristaFrota,
    alterarVinculoMotoristaFrota,
    responderVinculoFrota,
  };
};
