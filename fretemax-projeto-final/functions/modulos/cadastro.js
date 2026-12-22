// =========================================================
// NOME DO ARQUIVO: functions/modulos/cadastro.js
// Etapa 1.1: Cloud Functions do cadastro único (usuários, organizações,
// membros, prestadores e verificações). Modelo: docs/modelo-dados-1.1.md.
//
// O servidor é o ÚNICO escritor destas coleções: as regras do Firestore negam
// gravação de clientes. Status de verificação, papéis e vínculos nunca vêm do
// navegador. motoristas_cadastros continua sendo a fonte da aprovação do
// motorista: até a etapa 1.3 era só lido aqui; na etapa 1.4 a Torre passa a
// decidir o cadastro por decidirCadastroMotorista (só status, motivo e
// histórico; documentos e demais campos ficam intactos).
//
// Documentos (etapa 1.4): o arquivo é recebido por enviarDocumentoVerificacao
// e gravado pelo Admin SDK em verificacoes/{uid}/ no bucket padrão. O app não
// fala com o Storage para esses documentos e nenhuma URL de download é gerada
// ou gravada: o Firestore guarda só o caminho interno, e só a Torre lê o
// conteúdo, por lerDocumentoVerificacao (com registro de auditoria).
// =========================================================

const regras = require('../lib/cadastro-regras');
const { capacidadesDaOrganizacao, mesclarCapacidadesLegadas } = require('../lib/capacidades');

const LIMITE_ORGANIZACOES_POR_USUARIO = 20;
// verificacao.status (feminino, do cadastro) → atividades.prestador.status.
const STATUS_ATIVIDADE_POR_VERIFICACAO = Object.freeze({
  pendente: 'pendente', aprovada: 'aprovado', recusada: 'recusado', suspensa: 'suspenso',
});

module.exports = function criarModuloCadastro({ functions, db, admin, FieldValue, isAdminAuth, runtimeOpts, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof regras.ErroValidacao) {
        throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      }
      throw erro;
    }
  });

  const col = {
    usuarios: () => db.collection('usuarios'),
    organizacoes: () => db.collection('organizacoes'),
    documentos: () => db.collection('organizacoes_documentos'),
    prestadores: () => db.collection('prestadores'),
    verificacoes: () => db.collection('verificacoes'),
    auditoria: () => db.collection('auditoria_cadastro'),
    motoristasLegado: () => db.collection('motoristas_cadastros'),
  };
  const membroRef = (orgId, uid) => col.organizacoes().doc(orgId).collection('membros').doc(uid);
  // Bucket padrão do projeto (FIREBASE_CONFIG). Só o servidor grava e lê aqui.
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
    transaction.set(col.auditoria().doc(), { ...registro, criadoEm: FieldValue.serverTimestamp() });
  }

  async function exigirUsuarioRegistrado(transaction, uid) {
    const snap = await transaction.get(col.usuarios().doc(uid));
    if (!snap.exists) throw new HttpsError('failed-precondition', 'Complete seu cadastro (registrarUsuario) antes de continuar.');
    return snap;
  }

  /** Vínculo ativo de `uid` na organização, com a permissão exigida. */
  async function exigirMembro(transaction, orgId, uid, permissao) {
    const [orgSnap, membroSnap] = await Promise.all([
      transaction.get(col.organizacoes().doc(orgId)),
      transaction.get(membroRef(orgId, uid)),
    ]);
    // Mesma resposta para "não existe" e "não é membro": não revela empresas alheias.
    if (!orgSnap.exists || !membroSnap.exists || membroSnap.data().status !== 'ativo') {
      throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    }
    const membro = membroSnap.data();
    if (permissao && !regras.temPermissao(membro.papel, permissao)) {
      throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite esta ação.');
    }
    return { orgSnap, membro };
  }

  // -------------------------------------------------------
  // usuarios/{uid}
  // -------------------------------------------------------
  const registrarUsuario = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const nome = regras.texto(data.nome, 120, 'nome', { obrigatorio: true });
    const telefone = regras.validarTelefone(data.telefone);
    const usuarioRef = col.usuarios().doc(uid);

    return db.runTransaction(async transaction => {
      const [usuarioSnap, motoristaSnap] = await Promise.all([
        transaction.get(usuarioRef),
        transaction.get(col.motoristasLegado().doc(uid)),
      ]);
      const novo = !usuarioSnap.exists;
      const atual = usuarioSnap.exists ? usuarioSnap.data() : {};

      if (novo && data.aceiteTermos !== true) {
        throw new HttpsError('failed-precondition', 'É preciso aceitar os termos de uso e a política de privacidade.');
      }

      const agora = FieldValue.serverTimestamp();
      const atualizacao = {
        uid,
        email: context.auth.token?.email ? String(context.auth.token.email).toLowerCase() : null,
        nome,
        telefone,
        atualizadoEm: agora,
      };
      if (novo) {
        atualizacao.criadoEm = agora;
        atualizacao.organizacoesIds = [];
        atualizacao.atividades = {};
      }
      const versaoAtual = atual.consentimentos?.termosUso?.versao;
      if (data.aceiteTermos === true && versaoAtual !== regras.VERSAO_TERMOS) {
        atualizacao.consentimentos = {
          termosUso: { versao: regras.VERSAO_TERMOS, aceitoEm: agora },
          privacidade: { versao: regras.VERSAO_TERMOS, aceitoEm: agora },
        };
      }
      // Motorista legado: só aponta para motoristas_cadastros (status continua lá).
      if (motoristaSnap.exists) {
        atualizacao.atividades = {
          ...(atual.atividades || {}),
          motorista: { habilitada: true, fonte: 'motoristas_cadastros' },
        };
      }

      transaction.set(usuarioRef, atualizacao, { merge: true });
      if (novo) auditar(transaction, { tipo: 'usuario_registrado', uid, motoristaLegado: motoristaSnap.exists });

      return {
        success: true,
        novo,
        motoristaLegado: motoristaSnap.exists,
        versaoTermos: regras.VERSAO_TERMOS,
      };
    });
  });

  // -------------------------------------------------------
  // organizacoes/{orgId}
  // -------------------------------------------------------
  const criarOrganizacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const dados = regras.validarDadosOrganizacao(data.organizacao, { criacao: true });
    const chaveDocumento = `${dados.tipoDocumento}_${dados.documento}`;
    const indiceRef = col.documentos().doc(chaveDocumento);
    const orgRef = col.organizacoes().doc();

    return db.runTransaction(async transaction => {
      const usuarioSnap = await exigirUsuarioRegistrado(transaction, uid);
      const indiceSnap = await transaction.get(indiceRef);
      if (indiceSnap.exists) {
        throw new HttpsError('already-exists', 'Este documento já tem uma organização na plataforma. Peça a um responsável por ela para adicionar você.');
      }
      if ((usuarioSnap.data().organizacoesIds || []).length >= LIMITE_ORGANIZACOES_POR_USUARIO) {
        throw new HttpsError('resource-exhausted', 'Limite de organizações por usuário atingido.');
      }

      const agora = FieldValue.serverTimestamp();
      transaction.set(orgRef, {
        ...dados,
        verificacao: { status: 'pendente', motivo: null, atualizadaEm: agora },
        criadoPor: uid,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      transaction.set(indiceRef, { organizacaoId: orgRef.id, criadoEm: agora });
      transaction.set(membroRef(orgRef.id, uid), {
        uid, papel: 'dono', status: 'ativo', adicionadoPor: uid, criadoEm: agora, atualizadoEm: agora,
      });
      transaction.update(col.usuarios().doc(uid), {
        organizacoesIds: FieldValue.arrayUnion(orgRef.id),
        atualizadoEm: agora,
      });
      auditar(transaction, { tipo: 'organizacao_criada', organizacaoId: orgRef.id, uid });
      return { success: true, organizacaoId: orgRef.id };
    });
  });

  const atualizarOrganizacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const dados = regras.validarDadosOrganizacao(data.dados, { criacao: false });
    if (Object.keys(dados).length === 0) throw new HttpsError('invalid-argument', 'Nada para atualizar.');

    return db.runTransaction(async transaction => {
      const { orgSnap } = await exigirMembro(transaction, orgId, uid, 'org.editar');
      if (!dados.capacidades && (dados.papeis || dados.modulos)) {
        // App antigo editando papéis e módulos: as capacidades novas ficam como estavam.
        const atual = orgSnap.data();
        dados.capacidades = mesclarCapacidadesLegadas(
          capacidadesDaOrganizacao(atual),
          dados.papeis || atual.papeis,
          dados.modulos || atual.modulos,
        );
      }
      transaction.update(col.organizacoes().doc(orgId), { ...dados, atualizadoEm: FieldValue.serverTimestamp() });
      auditar(transaction, { tipo: 'organizacao_atualizada', organizacaoId: orgId, uid, campos: Object.keys(dados) });
      return { success: true };
    });
  });

  // -------------------------------------------------------
  // organizacoes/{orgId}/membros/{uid}
  // -------------------------------------------------------
  const adicionarMembroOrganizacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const email = regras.validarEmail(data.email);
    if (!email) throw new HttpsError('invalid-argument', 'Informe o e-mail do usuário.');
    if (!regras.PAPEIS.includes(data.papel)) throw new HttpsError('invalid-argument', 'Papel inválido.');

    let alvoUid;
    try {
      alvoUid = (await admin.auth().getUserByEmail(email)).uid;
    } catch {
      throw new HttpsError('not-found', 'Nenhuma conta com este e-mail. A pessoa precisa criar a conta primeiro.');
    }
    if (alvoUid === uid) throw new HttpsError('invalid-argument', 'Você já faz parte desta organização.');

    return db.runTransaction(async transaction => {
      const { membro: ator } = await exigirMembro(transaction, orgId, uid, 'membros.ver');
      if (!regras.podeGerirMembro(ator.papel, null, data.papel)) {
        throw new HttpsError('permission-denied', 'Seu papel não permite adicionar este tipo de membro.');
      }
      const [alvoUsuarioSnap, alvoMembroSnap] = await Promise.all([
        transaction.get(col.usuarios().doc(alvoUid)),
        transaction.get(membroRef(orgId, alvoUid)),
      ]);
      if (!alvoUsuarioSnap.exists) {
        throw new HttpsError('failed-precondition', 'A pessoa precisa concluir o cadastro antes de ser adicionada.');
      }
      if (alvoMembroSnap.exists) throw new HttpsError('already-exists', 'Esta pessoa já está vinculada à organização.');

      const agora = FieldValue.serverTimestamp();
      transaction.set(membroRef(orgId, alvoUid), {
        uid: alvoUid, papel: data.papel, status: 'ativo', adicionadoPor: uid, criadoEm: agora, atualizadoEm: agora,
      });
      transaction.update(col.usuarios().doc(alvoUid), { organizacoesIds: FieldValue.arrayUnion(orgId), atualizadoEm: agora });
      auditar(transaction, { tipo: 'membro_adicionado', organizacaoId: orgId, uid, alvoUid, papel: data.papel });
      return { success: true, uid: alvoUid };
    });
  });

  const ACOES_MEMBRO = ['alterar_papel', 'suspender', 'reativar', 'remover'];

  const alterarMembroOrganizacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const alvoUid = exigirId(data.uid, 'uid');
    const acao = data.acao;
    if (!ACOES_MEMBRO.includes(acao)) throw new HttpsError('invalid-argument', 'Ação inválida.');
    if (acao === 'alterar_papel' && !regras.PAPEIS.includes(data.papel)) throw new HttpsError('invalid-argument', 'Papel inválido.');
    if (alvoUid === uid) throw new HttpsError('permission-denied', 'Ninguém altera o próprio vínculo.');

    return db.runTransaction(async transaction => {
      const { membro: ator } = await exigirMembro(transaction, orgId, uid, 'membros.ver');
      const alvoRef = membroRef(orgId, alvoUid);
      const [alvoSnap, donosSnap, prestadorSnap] = await Promise.all([
        transaction.get(alvoRef),
        transaction.get(col.organizacoes().doc(orgId).collection('membros').where('papel', '==', 'dono').where('status', '==', 'ativo')),
        transaction.get(col.prestadores().doc(alvoUid)),
      ]);
      if (!alvoSnap.exists) throw new HttpsError('not-found', 'Membro não encontrado.');
      const alvo = alvoSnap.data();
      const papelNovo = acao === 'alterar_papel' ? data.papel : null;

      if (!regras.podeGerirMembro(ator.papel, alvo.papel, papelNovo)) {
        throw new HttpsError('permission-denied', 'Seu papel não permite gerir este membro.');
      }
      const deixaDeSerDonoAtivo = alvo.papel === 'dono' && alvo.status === 'ativo' &&
        (acao === 'remover' || acao === 'suspender' || (acao === 'alterar_papel' && papelNovo !== 'dono'));
      if (deixaDeSerDonoAtivo && donosSnap.size <= 1) {
        throw new HttpsError('failed-precondition', 'A organização precisa ter ao menos um dono ativo.');
      }

      const agora = FieldValue.serverTimestamp();
      if (acao === 'remover') {
        transaction.delete(alvoRef);
        transaction.set(col.usuarios().doc(alvoUid), { organizacoesIds: FieldValue.arrayRemove(orgId), atualizadoEm: agora }, { merge: true });
        // Prestador vinculado a esta empresa volta a ser autônomo.
        if (prestadorSnap.exists && prestadorSnap.data().vinculo?.organizacaoId === orgId) {
          transaction.update(col.prestadores().doc(alvoUid), { vinculo: { tipo: 'autonomo' }, atualizadoEm: agora });
        }
      } else {
        const mudanca = { atualizadoEm: agora };
        if (acao === 'alterar_papel') mudanca.papel = papelNovo;
        if (acao === 'suspender') mudanca.status = 'suspenso';
        if (acao === 'reativar') mudanca.status = 'ativo';
        transaction.update(alvoRef, mudanca);
      }
      auditar(transaction, { tipo: 'membro_alterado', organizacaoId: orgId, uid, alvoUid, acao, papelAnterior: alvo.papel, papelNovo });
      return { success: true };
    });
  });

  // Etapa 1.3: equipe da organização com nome e e-mail. As regras do
  // Firestore não deixam o app ler usuarios/{uid} de outra pessoa; aqui o
  // servidor confere a permissão membros.ver e devolve só o necessário.
  const listarMembrosOrganizacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');

    const membrosSnap = await db.runTransaction(async transaction => {
      await exigirMembro(transaction, orgId, uid, 'membros.ver');
      return transaction.get(col.organizacoes().doc(orgId).collection('membros').limit(200));
    });
    const usuarios = membrosSnap.empty
      ? []
      : await db.getAll(...membrosSnap.docs.map(d => col.usuarios().doc(d.id)));
    const porUid = new Map(usuarios.filter(u => u.exists).map(u => [u.id, u.data()]));
    const ordem = papel => { const i = regras.PAPEIS.indexOf(papel); return i < 0 ? regras.PAPEIS.length : i; };

    const membros = membrosSnap.docs.map(d => {
      const membro = d.data();
      const usuario = porUid.get(d.id) || {};
      return {
        uid: d.id,
        nome: typeof usuario.nome === 'string' ? usuario.nome : null,
        email: typeof usuario.email === 'string' ? usuario.email : null,
        papel: membro.papel,
        status: membro.status,
      };
    }).sort((a, b) => ordem(a.papel) - ordem(b.papel) || String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
    return { success: true, membros };
  });

  // -------------------------------------------------------
  // prestadores/{uid}
  // -------------------------------------------------------
  const salvarPerfilPrestador = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const perfil = regras.validarPerfilPrestador(data.perfil);
    const prestadorRef = col.prestadores().doc(uid);

    return db.runTransaction(async transaction => {
      const usuarioSnap = await exigirUsuarioRegistrado(transaction, uid);
      const prestadorSnap = await transaction.get(prestadorRef);

      if (perfil.vinculo.tipo === 'organizacao') {
        const orgId = perfil.vinculo.organizacaoId;
        const { orgSnap } = await exigirMembro(transaction, orgId, uid, null);
        if (capacidadesDaOrganizacao(orgSnap.data()).prestaServico !== true) {
          throw new HttpsError('failed-precondition', 'A organização do vínculo não está marcada como empresa prestadora.');
        }
      }

      const atual = prestadorSnap.exists ? prestadorSnap.data() : null;
      const statusAnterior = atual?.verificacao?.status || null;
      let status = statusAnterior || 'pendente';
      // Trocar o CPF de um perfil já aprovado exige nova verificação.
      if (atual && atual.cpf !== perfil.cpf && status === 'aprovada') status = 'pendente';

      const agora = FieldValue.serverTimestamp();
      const verificacao = status === statusAnterior
        ? atual.verificacao
        : { status, motivo: null, atualizadaEm: agora };
      transaction.set(prestadorRef, {
        uid,
        ...perfil,
        verificacao,
        criadoEm: atual?.criadoEm || agora,
        atualizadoEm: agora,
      });
      const atividades = { ...(usuarioSnap.data().atividades || {}) };
      atividades.prestador = { habilitada: true, status: STATUS_ATIVIDADE_POR_VERIFICACAO[status] };
      transaction.update(col.usuarios().doc(uid), { atividades, atualizadoEm: agora });
      if (!atual) auditar(transaction, { tipo: 'prestador_habilitado', uid });
      return { success: true, verificacao: status };
    });
  });

  // -------------------------------------------------------
  // verificacoes/{id}
  // -------------------------------------------------------
  const solicitarVerificacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const alvo = data.alvo || {};
    if (alvo.tipo !== 'organizacao' && alvo.tipo !== 'prestador') throw new HttpsError('invalid-argument', 'Alvo da verificação inválido.');
    const alvoId = exigirId(alvo.id, 'alvo.id');
    const documentos = regras.validarDocumentosVerificacao(data.documentos, uid);
    const alvoChave = `${alvo.tipo}_${alvoId}`;
    // Cada caminho precisa ser um arquivo que o servidor recebeu
    // (enviarDocumentoVerificacao). Enviar documento não aprova nada.
    const existem = await Promise.all(documentos.map(d => bucket().file(d.caminho).exists().then(([ok]) => ok)));
    if (existem.some(ok => !ok)) {
      throw new HttpsError('failed-precondition', 'Algum documento não foi encontrado. Envie o arquivo novamente.');
    }

    return db.runTransaction(async transaction => {
      let alvoSnap;
      if (alvo.tipo === 'organizacao') {
        ({ orgSnap: alvoSnap } = await exigirMembro(transaction, alvoId, uid, 'verificacao.solicitar'));
      } else {
        if (alvoId !== uid) throw new HttpsError('permission-denied', 'Só o próprio prestador pede a verificação do perfil.');
        alvoSnap = await transaction.get(col.prestadores().doc(uid));
        if (!alvoSnap.exists) throw new HttpsError('failed-precondition', 'Crie o perfil de prestador antes.');
      }
      const statusAtual = alvoSnap.data().verificacao?.status;
      // Aprovado não volta para pendente por pedido do cliente; suspenso só a Torre reabre.
      if (statusAtual === 'aprovada' || statusAtual === 'suspensa') {
        throw new HttpsError('failed-precondition', statusAtual === 'aprovada'
          ? 'Este cadastro já está aprovado.'
          : 'Cadastro suspenso: fale com o suporte.');
      }
      const pendentes = await transaction.get(
        col.verificacoes().where('alvoChave', '==', alvoChave).where('status', '==', 'pendente').limit(1),
      );
      if (!pendentes.empty) throw new HttpsError('already-exists', 'Já existe uma verificação em análise.');

      const agora = FieldValue.serverTimestamp();
      const verificacaoRef = col.verificacoes().doc();
      transaction.set(verificacaoRef, {
        alvo: { tipo: alvo.tipo, id: alvoId },
        alvoChave,
        solicitadoPor: uid,
        documentos,
        status: 'pendente',
        decididoPor: null,
        decididoEm: null,
        motivo: null,
        criadoEm: agora,
      });
      const alvoRef = alvo.tipo === 'organizacao' ? col.organizacoes().doc(alvoId) : col.prestadores().doc(alvoId);
      // pedidoEm marca "em análise" para o app (some quando a Torre decide).
      transaction.update(alvoRef, { 'verificacao.status': 'pendente', 'verificacao.atualizadaEm': agora, 'verificacao.pedidoEm': agora });
      auditar(transaction, { tipo: 'verificacao_solicitada', verificacaoId: verificacaoRef.id, alvoChave, uid });
      return { success: true, verificacaoId: verificacaoRef.id };
    });
  });

  const decidirVerificacao = onCall(async (data, context) => {
    if (!isAdminAuth(context.auth)) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
    const verificacaoId = exigirId(data.verificacaoId, 'verificacaoId');
    const decisao = data.decisao;
    if (decisao !== 'aprovada' && decisao !== 'recusada') throw new HttpsError('invalid-argument', 'Decisão deve ser aprovada ou recusada.');
    const motivo = regras.texto(data.motivo, 500, 'motivo', { obrigatorio: decisao === 'recusada' });

    return db.runTransaction(async transaction => {
      const verificacaoRef = col.verificacoes().doc(verificacaoId);
      const verificacaoSnap = await transaction.get(verificacaoRef);
      if (!verificacaoSnap.exists) throw new HttpsError('not-found', 'Verificação não encontrada.');
      const verificacao = verificacaoSnap.data();
      if (verificacao.status !== 'pendente') throw new HttpsError('failed-precondition', 'Esta verificação já foi decidida.');

      const { tipo, id } = verificacao.alvo;
      // Fase E3 (T4): veículo da frota (organizacoes/{orgId}/veiculos/{id}).
      // Fase E3 (T5): motorista sem veículo (motoristas_sem_veiculo/{uid}).
      const alvoRef = tipo === 'veiculo'
        ? col.organizacoes().doc(exigirId(verificacao.alvo.organizacaoId, 'alvo.organizacaoId')).collection('veiculos').doc(id)
        : tipo === 'motoristaSemVeiculo' ? db.collection('motoristas_sem_veiculo').doc(id)
          : tipo === 'organizacao' ? col.organizacoes().doc(id) : col.prestadores().doc(id);
      const comAtividade = tipo === 'prestador' || tipo === 'motoristaSemVeiculo';
      const [alvoSnap, usuarioSnap] = await Promise.all([
        transaction.get(alvoRef),
        comAtividade ? transaction.get(col.usuarios().doc(id)) : Promise.resolve(null),
      ]);
      if (!alvoSnap.exists) throw new HttpsError('not-found', 'O cadastro verificado não existe mais.');

      const agora = FieldValue.serverTimestamp();
      transaction.update(verificacaoRef, { status: decisao, decididoPor: context.auth.uid, decididoEm: agora, motivo });
      if (tipo === 'veiculo') {
        // O veículo usa o status no masculino (pendente, aprovado, recusado).
        transaction.update(alvoRef, {
          status: decisao === 'aprovada' ? 'aprovado' : 'recusado',
          verificacao: { status: decisao, verificacaoId, motivo, atualizadaEm: agora },
          atualizadoEm: agora,
        });
      } else if (tipo === 'motoristaSemVeiculo') {
        // Aprovar é a Torre dizer que conferiu a CNH (categoria, validade e EAR).
        transaction.update(alvoRef, {
          verificacao: { status: decisao, verificacaoId, motivo, atualizadaEm: agora },
          'cnh.conferida': decisao === 'aprovada',
          atualizadoEm: agora,
        });
      } else {
        transaction.update(alvoRef, { verificacao: { status: decisao, motivo, atualizadaEm: agora } });
      }
      if (comAtividade && usuarioSnap?.exists) {
        const atividades = { ...(usuarioSnap.data().atividades || {}) };
        atividades[tipo] = { habilitada: true, status: STATUS_ATIVIDADE_POR_VERIFICACAO[decisao] };
        transaction.update(col.usuarios().doc(id), { atividades, atualizadoEm: agora });
      }
      auditar(transaction, { tipo: 'verificacao_decidida', verificacaoId, alvoChave: verificacao.alvoChave, decisao, uid: context.auth.uid });
      return { success: true, status: decisao };
    });
  });

  // -------------------------------------------------------
  // Etapa 1.4: arquivos de documentos (Storage, só pelo servidor)
  // -------------------------------------------------------
  const enviarDocumentoVerificacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const arquivo = regras.validarArquivoDocumento(data);
    const usuarioSnap = await col.usuarios().doc(uid).get();
    if (!usuarioSnap.exists) throw new HttpsError('failed-precondition', 'Complete seu cadastro antes de enviar documentos.');

    const prefixo = `verificacoes/${uid}/`;
    const [existentes] = await bucket().getFiles({ prefix: prefixo, maxResults: regras.LIMITE_ARQUIVOS_POR_USUARIO + 1, autoPaginate: false });
    if (existentes.length >= regras.LIMITE_ARQUIVOS_POR_USUARIO) {
      throw new HttpsError('resource-exhausted', 'Limite de documentos enviados atingido. Fale com o suporte.');
    }

    const caminho = `${prefixo}${arquivo.tipo}_${col.auditoria().doc().id}.${arquivo.extensao}`;
    // Sem makePublic e sem token de download: o arquivo só é lido pelo servidor.
    await bucket().file(caminho).save(arquivo.buffer, {
      resumable: false,
      contentType: arquivo.contentType,
      metadata: { cacheControl: 'private, no-store', metadata: { enviadoPor: uid, tipoDocumento: arquivo.tipo } },
    });
    await col.auditoria().add({ tipo: 'documento_enviado', uid, caminho, tipoDocumento: arquivo.tipo, bytes: arquivo.buffer.length, criadoEm: FieldValue.serverTimestamp() });
    return { success: true, caminho, tipo: arquivo.tipo };
  });

  const lerDocumentoVerificacao = onCall(async (data, context) => {
    if (!isAdminAuth(context.auth)) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
    const verificacaoId = exigirId(data.verificacaoId, 'verificacaoId');
    const indice = Number(data.indice);
    const verificacaoSnap = await col.verificacoes().doc(verificacaoId).get();
    if (!verificacaoSnap.exists) throw new HttpsError('not-found', 'Verificação não encontrada.');
    const documentos = verificacaoSnap.data().documentos || [];
    if (!Number.isInteger(indice) || indice < 0 || indice >= documentos.length) throw new HttpsError('invalid-argument', 'Documento inválido.');
    const { caminho, tipo } = documentos[indice];

    const arquivo = bucket().file(caminho);
    const [existe] = await arquivo.exists();
    if (!existe) throw new HttpsError('not-found', 'Arquivo não encontrado no armazenamento.');
    const [[metadados], [conteudo]] = await Promise.all([arquivo.getMetadata(), arquivo.download()]);
    await col.auditoria().add({ tipo: 'documento_consultado', uid: context.auth.uid, verificacaoId, indice, caminho, criadoEm: FieldValue.serverTimestamp() });
    return { success: true, tipo, contentType: metadados.contentType || 'application/octet-stream', conteudoBase64: conteudo.toString('base64') };
  });

  // -------------------------------------------------------
  // Etapa 1.4: Torre decide o cadastro legado do motorista (decisão D5)
  // -------------------------------------------------------
  const decidirCadastroMotorista = onCall(async (data, context) => {
    if (!isAdminAuth(context.auth)) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
    const motoristaId = exigirId(data.uid, 'uid');
    const decisao = data.decisao;
    if (!regras.DECISOES_MOTORISTA.includes(decisao)) throw new HttpsError('invalid-argument', 'Decisão deve ser aprovado ou rejeitado.');
    const motivo = regras.texto(data.motivo, 500, 'motivo', { obrigatorio: decisao === 'rejeitado' });
    const ref = col.motoristasLegado().doc(motoristaId);

    const resultado = await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      if (!snap.exists) throw new HttpsError('not-found', 'Cadastro de motorista não encontrado.');
      const statusAnterior = snap.data().status || null;
      if (statusAnterior !== 'pendente') throw new HttpsError('failed-precondition', 'Este cadastro não está aguardando análise.');

      // Só status, motivo e histórico: CNH, documento, selfie, categoria e o
      // restante do cadastro legado não são tocados.
      transaction.update(ref, {
        status: decisao,
        motivoDecisao: motivo,
        decididoPor: context.auth.uid,
        decididoEm: FieldValue.serverTimestamp(),
        historicoDecisoes: FieldValue.arrayUnion({
          status: decisao, motivo, por: context.auth.uid, em: admin.firestore.Timestamp.now(),
        }),
      });
      auditar(transaction, { tipo: 'motorista_decidido', alvoUid: motoristaId, decisao, motivo, statusAnterior, uid: context.auth.uid });
      return { success: true, status: decisao };
    });

    if (typeof enviarPush === 'function') {
      const aprovado = decisao === 'aprovado';
      await Promise.resolve(enviarPush(
        motoristaId,
        'motorista',
        aprovado ? 'Cadastro aprovado' : 'Cadastro não aprovado',
        aprovado ? 'Você já pode encontrar fretes no FRETOGO.' : 'Abra o app para ver o motivo.',
        { tipo: 'cadastro_motorista', status: decisao },
      )).catch(() => false);
    }
    return resultado;
  });

  return {
    registrarUsuario,
    criarOrganizacao,
    atualizarOrganizacao,
    adicionarMembroOrganizacao,
    alterarMembroOrganizacao,
    listarMembrosOrganizacao,
    salvarPerfilPrestador,
    solicitarVerificacao,
    decidirVerificacao,
    enviarDocumentoVerificacao,
    lerDocumentoVerificacao,
    decidirCadastroMotorista,
  };
};
