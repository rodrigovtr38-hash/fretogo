// =========================================================
// NOME DO ARQUIVO: functions/modulos/contrato-digital.js
// CONT-1: contrato digital das contratações por período (ajudante e motorista
// sem veículo). Regras em functions/lib/contrato-digital.js; PDF em
// functions/lib/contrato-pdf.js.
//
// - gerarContratoDigital: a empresa gera (ou regera, se faltar) a versão 1.
//   A seleção já gera sozinha; esta função cobre a falha da geração automática.
// - lerContratoDigital: profissional, membro ativo da empresa ou Torre. Devolve
//   as versões, as assinaturas e o PDF pedido, conferindo a integridade (hash).
// - assinarContratoDigital: "Li, concordo e assino digitalmente", da empresa
//   (versão 1) ou do profissional (versão 1 ou aditivo). Também recusa.
//   A assinatura do profissional confirma a contratação e reserva a agenda
//   (limite de 10 contratos ativos, sem conflito de horário).
// - proporAditivoContrato: a empresa propõe mudança de valor, período,
//   jornada, local ou atividades; vira versão nova, assinada pela empresa ao
//   propor e pelo profissional ao aceitar. A versão anterior continua valendo
//   até o aceite.
//
// Arquivos: contratos/{vagaId}/{uid}/contrato-v{n}-{hash12}.pdf, gravados pelo
// Admin SDK, sem link público. Versões em candidaturas/{id}/contrato_versoes,
// fechadas ao app (as regras negam por padrão).
// Sem valores cobrados: o FRETOGO não cobra nem retém nada aqui (fase E5).
// =========================================================

const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const contratos = require('../lib/contratos');
const cd = require('../lib/contrato-digital');
const { gerarPdfContrato } = require('../lib/contrato-pdf');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

const PERFIL_DO_TIPO = Object.freeze({ ajudante: 'prestadores', motorista: 'motoristas_sem_veiculo' });

module.exports = function criarModuloContratoDigital({ functions, admin, db, FieldValue, runtimeOpts, isAdminAuth, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof cd.ErroContratoDigital) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });
  const bucket = () => admin.storage().bucket();
  const vagas = () => db.collection('vagas');
  const candidaturas = () => db.collection('candidaturas');
  const organizacoes = () => db.collection('organizacoes');
  const versoesDe = ref => ref.collection('contrato_versoes');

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
  /** Data e hora do servidor no fuso de São Paulo, como texto ISO com fuso. */
  function agoraIso(ms) {
    const { data, hora } = contratos.momentoLocal(ms);
    return `${data}T${hora}:00-03:00`;
  }

  async function lerVaga(transaction, vagaId) {
    const ref = vagas().doc(vagaId);
    const snap = await (transaction ? transaction.get(ref) : ref.get());
    if (!snap.exists || !contratacoes.TIPOS_VAGA[snap.data().tipo]) throw new HttpsError('not-found', 'Vaga não encontrada.');
    return snap;
  }

  /** Membro ativo; com `publicar`, exige também operacoes.publicar e a capacidade da modalidade. */
  async function exigirEmpresa(transaction, vaga, uid, { publicar }) {
    const orgRef = organizacoes().doc(vaga.organizacaoId);
    const [orgSnap, membroSnap] = await Promise.all([
      transaction ? transaction.get(orgRef) : orgRef.get(),
      transaction ? transaction.get(orgRef.collection('membros').doc(uid)) : orgRef.collection('membros').doc(uid).get(),
    ]);
    if (!orgSnap.exists || !membroSnap.exists || membroSnap.data().status !== 'ativo') {
      throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    }
    if (publicar) {
      if (!regras.temPermissao(membroSnap.data().papel, 'operacoes.publicar')) {
        throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite assinar nem alterar contratos.');
      }
      if (capacidadesDaOrganizacao(orgSnap.data())[contratacoes.TIPOS_VAGA[vaga.tipo].capacidade] !== true) {
        throw new HttpsError('failed-precondition', 'Esta modalidade não está ativa nas configurações da empresa.');
      }
    }
    return orgSnap;
  }

  /** Grava o PDF e devolve caminho e hash. O nome leva o hash: duas gerações nunca se sobrescrevem. */
  async function gravarPdf(vagaId, uid, versao, dados) {
    const pdf = gerarPdfContrato(cd.documentoDoContrato(dados));
    const hash = cd.hashDe(pdf);
    const caminho = `contratos/${vagaId}/${uid}/contrato-v${versao}-${hash.slice(0, 12)}.pdf`;
    await bucket().file(caminho).save(pdf, {
      resumable: false,
      contentType: 'application/pdf',
      metadata: { cacheControl: 'private, no-store', metadata: { vagaId, versao: String(versao), sha256: hash } },
    });
    return { caminho, hash, bytes: pdf.length };
  }

  /** Baixa o PDF de uma versão e confere o hash gravado. */
  async function lerPdfConferido(versaoDoc) {
    const [conteudo] = await bucket().file(versaoDoc.caminhoPdf).download();
    return { conteudo, integro: cd.hashDe(conteudo) === versaoDoc.hash };
  }

  /** Termos dos contratos confirmados da pessoa (menos `ignorarId`), para agenda e limite. */
  async function contratosAtivos(transaction, uid, ignorarId) {
    const q = candidaturas().where('profissionalUid', '==', uid).where('status', '==', 'confirmada');
    const snap = await (transaction ? transaction.get(q) : q.get());
    const docs = snap.docs.filter(d => d.id !== ignorarId);
    const resultado = [];
    for (const d of docs) {
      const c = d.data();
      let termos = c.contratoDigital && c.contratoDigital.termos;
      if (!termos) {
        // Contratos de antes do contrato digital: termos da própria vaga.
        const v = await (transaction ? transaction.get(vagas().doc(c.vagaId)) : vagas().doc(c.vagaId).get());
        if (!v.exists) continue;
        termos = cd.termosDaVaga(v.data());
      }
      resultado.push({ id: d.id, termos, titulo: (c.vaga && c.vaga.titulo) || null });
    }
    return resultado;
  }

  // -------------------------------------------------------
  // Geração da versão 1 (chamada pela seleção e por gerarContratoDigital)
  // -------------------------------------------------------
  async function gerarPrimeiraVersao(vagaId, uid) {
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    const [vagaSnap, candSnap, privadoSnap, usuarioSnap] = await Promise.all([
      lerVaga(null, vagaId),
      candidaturaRef.get(),
      vagas().doc(vagaId).collection('privado').doc('local').get(),
      db.collection('usuarios').doc(uid).get(),
    ]);
    const vaga = vagaSnap.data();
    if (!candSnap.exists || candSnap.data().status !== 'selecionada') throw new HttpsError('failed-precondition', 'O contrato é gerado para quem foi selecionado.');
    if (candSnap.data().contratoDigital) return candSnap.data().contratoDigital;
    const [orgSnap, perfilSnap] = await Promise.all([
      organizacoes().doc(vaga.organizacaoId).get(),
      db.collection(PERFIL_DO_TIPO[vaga.tipo]).doc(uid).get(),
    ]);
    const agora = Date.now();
    const termos = cd.termosDaVaga(vaga);
    const numero = cd.numeroDoContrato(vagaId, uid, contratos.momentoLocal(agora).data.slice(0, 4));
    const dados = cd.montarDadosDoContrato({
      vaga,
      organizacao: orgSnap.exists ? orgSnap.data() : {},
      privado: privadoSnap.exists ? privadoSnap.data() : null,
      profissional: {
        uid,
        nome: (usuarioSnap.exists && usuarioSnap.data().nome) || (candSnap.data().perfil && candSnap.data().perfil.nome) || null,
        cpf: (perfilSnap.exists && perfilSnap.data().cpf) || null,
      },
      numero, versao: 1, geradoEm: agoraIso(agora), termos,
    });
    const arquivo = await gravarPdf(vagaId, uid, 1, dados);
    try {
      return await db.runTransaction(async transaction => {
        const atual = await transaction.get(candidaturaRef);
        if (!atual.exists || atual.data().status !== 'selecionada') throw new HttpsError('failed-precondition', 'O contrato é gerado para quem foi selecionado.');
        if (atual.data().contratoDigital) throw Object.assign(new Error('ja-gerado'), { jaGerado: atual.data().contratoDigital });
        const resumo = {
          numero, versao: 1, status: 'aguardando_empresa', hash: arquivo.hash, termos,
          aditivoPendente: null, expiraEm: null, geradoEm: FieldValue.serverTimestamp(),
        };
        transaction.set(versoesDe(candidaturaRef).doc('v1'), {
          versao: 1, numero, dados, hash: arquivo.hash, caminhoPdf: arquivo.caminho, bytes: arquivo.bytes,
          termos, situacao: 'em_assinatura', assinaturas: { empresa: null, profissional: null }, criadoEm: FieldValue.serverTimestamp(),
        });
        transaction.update(candidaturaRef, { contratoDigital: resumo, atualizadoEm: FieldValue.serverTimestamp() });
        auditar(transaction, { tipo: 'contrato_gerado', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, versao: 1, hash: arquivo.hash });
        return resumo;
      });
    } catch (erro) {
      await bucket().file(arquivo.caminho).delete().catch(() => undefined);
      if (erro.jaGerado) return erro.jaGerado;
      throw erro;
    }
  }

  const gerarContratoDigital = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const vaga = (await lerVaga(null, vagaId)).data();
    await exigirEmpresa(null, vaga, uid, { publicar: true });
    const contrato = await gerarPrimeiraVersao(vagaId, profissionalUid);
    return { success: true, numero: contrato.numero, versao: contrato.versao, status: contrato.status };
  });

  // -------------------------------------------------------
  // Leitura
  // -------------------------------------------------------
  const lerContratoDigital = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = data.uid === undefined || data.uid === null ? uid : exigirId(data.uid, 'uid');
    const vaga = (await lerVaga(null, vagaId)).data();
    const torre = isAdminAuth(context.auth);
    if (uid !== profissionalUid && !torre) await exigirEmpresa(null, vaga, uid, { publicar: false });
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const candSnap = await candidaturaRef.get();
    if (!candSnap.exists) throw new HttpsError('not-found', 'Contratação não encontrada.');
    const contrato = candSnap.data().contratoDigital || null;
    if (!contrato) return { success: true, contrato: null, versoes: [], pdf: null };

    const versoesSnap = await versoesDe(candidaturaRef).get();
    const versoes = versoesSnap.docs.map(d => d.data()).sort((a, b) => a.versao - b.versao);
    const assinatura = a => (a ? {
      papel: a.papel, nome: a.nome || null, em: a.emMs || null, hash: a.hash, termo: a.termo,
      // IP e navegador só para a Torre (evidência guardada, não exibida às partes).
      ...(torre ? { autenticacao: a.autenticacao || null, origem: a.origem || null } : {}),
    } : null);
    const pedida = Number.isInteger(data.versao) ? data.versao : versoes[versoes.length - 1].versao;
    const alvo = versoes.find(v => v.versao === pedida);
    if (!alvo) throw new HttpsError('not-found', 'Versão não encontrada.');
    const { conteudo, integro } = await lerPdfConferido(alvo);
    return {
      success: true,
      contrato: {
        numero: contrato.numero, versao: contrato.versao, status: contrato.status, hash: contrato.hash,
        expiraEm: contrato.expiraEm || null, aditivoPendente: contrato.aditivoPendente ? { versao: contrato.aditivoPendente.versao, hash: contrato.aditivoPendente.hash } : null,
        termos: contrato.termos, termoAceite: cd.TERMO_ACEITE,
      },
      versoes: versoes.map(v => ({
        versao: v.versao, hash: v.hash, situacao: v.situacao, dados: v.dados,
        assinaturas: { empresa: assinatura(v.assinaturas && v.assinaturas.empresa), profissional: assinatura(v.assinaturas && v.assinaturas.profissional) },
      })),
      pdf: { versao: alvo.versao, conteudoBase64: conteudo.toString('base64'), integro },
    };
  });

  // -------------------------------------------------------
  // Assinatura (e recusa)
  // -------------------------------------------------------
  function registroDeAssinatura(context, papel, versao, hash, nome) {
    const token = (context.auth && context.auth.token) || {};
    const req = context.rawRequest;
    const agente = req && typeof req.get === 'function' ? String(req.get('user-agent') || '').slice(0, 200) : null;
    return {
      uid: context.auth.uid,
      papel,
      nome: nome || null,
      versao,
      hash,
      termo: cd.TERMO_ACEITE,
      em: FieldValue.serverTimestamp(),
      emMs: Date.now(),
      autenticacao: {
        provedor: (token.firebase && token.firebase.sign_in_provider) || null,
        autenticadoEm: Number.isFinite(token.auth_time) ? token.auth_time : null,
        email: token.email || null,
      },
      origem: { ip: (req && req.ip) || null, agente },
    };
  }

  const assinarContratoDigital = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const decisao = data.decisao === undefined ? 'assinar' : data.decisao;
    if (!['assinar', 'recusar'].includes(decisao)) throw new HttpsError('invalid-argument', 'Decisão deve ser assinar ou recusar.');
    if (decisao === 'assinar' && data.aceite !== true) throw new HttpsError('invalid-argument', 'Para assinar, marque que leu e concorda com o contrato.');
    const versao = Number(data.versao);
    if (!Number.isInteger(versao) || versao < 1) throw new HttpsError('invalid-argument', 'Versão inválida.');
    if (typeof data.hash !== 'string' || !/^[0-9a-f]{64}$/.test(data.hash)) throw new HttpsError('invalid-argument', 'Código do documento inválido.');
    const daEmpresa = data.uid !== undefined && data.uid !== null && data.uid !== uid;
    const profissionalUid = daEmpresa ? exigirId(data.uid, 'uid') : uid;
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const versaoRef = versoesDe(candidaturaRef).doc(`v${versao}`);

    // Integridade antes de tudo: o arquivo guardado precisa ser o que a pessoa leu.
    const versaoSnap0 = await versaoRef.get();
    if (!versaoSnap0.exists) throw new HttpsError('not-found', 'Versão do contrato não encontrada.');
    if (versaoSnap0.data().hash !== data.hash) throw new HttpsError('failed-precondition', 'Esta não é a versão em assinatura. Abra o contrato de novo.');
    if (decisao === 'assinar') {
      const { integro } = await lerPdfConferido(versaoSnap0.data());
      if (!integro) {
        await db.collection('auditoria_cadastro').add({ tipo: 'contrato_documento_alterado', vagaId, profissionalUid, versao, uid, criadoEm: FieldValue.serverTimestamp() });
        throw new HttpsError('failed-precondition', 'O arquivo do contrato não confere com o original e não pode ser assinado. O suporte foi avisado.');
      }
    }

    const nomeUsuario = (await db.collection('usuarios').doc(uid).get()).data()?.nome || null;
    const resultado = await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap, versaoSnap] = await Promise.all([lerVaga(transaction, vagaId), transaction.get(candidaturaRef), transaction.get(versaoRef)]);
      const vaga = vagaSnap.data();
      if (daEmpresa) await exigirEmpresa(transaction, vaga, uid, { publicar: true });
      if (!candSnap.exists || !candSnap.data().contratoDigital) throw new HttpsError('failed-precondition', 'Ainda não há contrato para esta contratação.');
      const candidatura = candSnap.data();
      const contrato = candidatura.contratoDigital;
      const v = versaoSnap.data();
      if (v.hash !== data.hash) throw new HttpsError('failed-precondition', 'Esta não é a versão em assinatura. Abra o contrato de novo.');
      const agora = FieldValue.serverTimestamp();
      const agoraMs = Date.now();
      const ehAditivo = Boolean(contrato.aditivoPendente && contrato.aditivoPendente.versao === versao);

      // --- Empresa: só a versão 1 (no aditivo ela assina ao propor).
      if (daEmpresa) {
        if (ehAditivo || versao !== 1 || contrato.status !== 'aguardando_empresa' || candidatura.status !== 'selecionada') {
          throw new HttpsError('failed-precondition', 'Este contrato não está aguardando a assinatura da empresa.');
        }
        if (decisao === 'recusar') throw new HttpsError('failed-precondition', 'Para não seguir com este profissional, cancele a seleção pela vaga.');
        const expiraEm = cd.prazoParaAssinar(agoraMs, contrato.termos);
        transaction.update(versaoRef, { 'assinaturas.empresa': registroDeAssinatura(context, 'empresa', versao, v.hash, nomeUsuario) });
        transaction.update(candidaturaRef, { 'contratoDigital.status': 'aguardando_profissional', 'contratoDigital.expiraEm': expiraEm, atualizadoEm: agora });
        auditar(transaction, { tipo: 'contrato_assinado_empresa', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid, versao, hash: v.hash, uid });
        return { evento: 'empresa', titulo: vaga.titulo, expiraEm };
      }

      // --- Profissional: aditivo
      if (ehAditivo) {
        if (candidatura.status !== 'confirmada') throw new HttpsError('failed-precondition', 'Este contrato não está mais ativo.');
        if (decisao === 'recusar') {
          transaction.update(versaoRef, { situacao: 'recusada', recusadaEm: agora });
          transaction.update(candidaturaRef, { 'contratoDigital.aditivoPendente': null, atualizadoEm: agora });
          auditar(transaction, { tipo: 'aditivo_recusado', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, versao });
          return { evento: 'aditivo_recusado' };
        }
        const motivoAgenda = cd.motivoAgendaRecusada(v.termos, await contratosAtivos(transaction, uid, candidaturaRef.id));
        if (motivoAgenda) throw new HttpsError('failed-precondition', motivoAgenda);
        transaction.update(versaoSnap.ref, { situacao: 'assinada', 'assinaturas.profissional': registroDeAssinatura(context, 'profissional', versao, v.hash, nomeUsuario) });
        transaction.update(versoesDe(candidaturaRef).doc(`v${contrato.versao}`), { situacao: 'substituida' });
        transaction.update(candidaturaRef, {
          'contratoDigital.versao': versao, 'contratoDigital.hash': v.hash, 'contratoDigital.termos': v.termos,
          'contratoDigital.aditivoPendente': null, atualizadoEm: agora,
        });
        auditar(transaction, { tipo: 'aditivo_assinado', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, versao, hash: v.hash });
        return { evento: 'aditivo_assinado' };
      }

      // --- Profissional: versão 1
      if (versao !== contrato.versao || contrato.status !== 'aguardando_profissional' || candidatura.status !== 'selecionada') {
        throw new HttpsError('failed-precondition', contrato.status === 'aguardando_empresa'
          ? 'A empresa ainda não assinou este contrato.'
          : 'Este contrato não está aguardando a sua assinatura.');
      }
      const liberarVaga = () => transaction.update(vagaSnap.ref, {
        selecionados: Math.max(0, (vaga.selecionados || 0) - 1),
        ...(vaga.status === 'preenchida' ? { status: 'aberta' } : {}),
        atualizadoEm: agora,
      });
      if (contrato.expiraEm && agoraMs > contrato.expiraEm) {
        transaction.update(versaoRef, { situacao: 'expirada' });
        transaction.update(candidaturaRef, { status: 'cancelada', statusAnterior: 'selecionada', 'contratoDigital.status': 'expirado', atualizadoEm: agora });
        liberarVaga();
        auditar(transaction, { tipo: 'contrato_expirado', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, versao });
        return { evento: 'expirado' };
      }
      if (decisao === 'recusar') {
        transaction.update(versaoRef, { situacao: 'recusada', recusadaEm: agora });
        transaction.update(candidaturaRef, { status: 'desistiu', statusAnterior: 'selecionada', 'contratoDigital.status': 'recusado', atualizadoEm: agora });
        liberarVaga();
        auditar(transaction, { tipo: 'contrato_recusado', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, versao });
        return { evento: 'recusado' };
      }
      if (vaga.status === 'cancelada') throw new HttpsError('failed-precondition', 'Este serviço foi cancelado pela empresa.');
      const motivoAgenda = cd.motivoAgendaRecusada(contrato.termos, await contratosAtivos(transaction, uid, candidaturaRef.id));
      if (motivoAgenda) throw new HttpsError('failed-precondition', motivoAgenda);
      transaction.update(versaoRef, { situacao: 'assinada', 'assinaturas.profissional': registroDeAssinatura(context, 'profissional', versao, v.hash, nomeUsuario) });
      transaction.update(candidaturaRef, { status: 'confirmada', confirmadaEm: agora, 'contratoDigital.status': 'assinado', atualizadoEm: agora });
      auditar(transaction, { tipo: 'contrato_assinado_profissional', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, versao, hash: v.hash });
      return { evento: 'confirmado' };
    });

    if (resultado.evento === 'expirado') throw new HttpsError('deadline-exceeded', 'O prazo para assinar este contrato terminou. A vaga voltou a receber candidaturas.');
    if (resultado.evento === 'empresa') {
      await avisar(profissionalUid, 'Contrato para assinar', `A empresa assinou o contrato de "${resultado.titulo}". Leia e assine para confirmar.`, { tipo: 'contrato_para_assinar', vagaId });
    }
    return { success: true, evento: resultado.evento };
  });

  // -------------------------------------------------------
  // Aditivo
  // -------------------------------------------------------
  const proporAditivoContrato = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const { uid: _ignorado, vagaId: _v, ...proposta } = data;
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const vaga = (await lerVaga(null, vagaId)).data();
    await exigirEmpresa(null, vaga, uid, { publicar: true });
    const candSnap = await candidaturaRef.get();
    const contrato = candSnap.exists && candSnap.data().contratoDigital;
    if (!contrato || candSnap.data().status !== 'confirmada' || contrato.status !== 'assinado') throw new HttpsError('failed-precondition', 'Aditivo só em contrato assinado e em andamento.');
    if (contrato.aditivoPendente) throw new HttpsError('failed-precondition', 'Já existe um aditivo aguardando o profissional.');
    const atualSnap = await versoesDe(candidaturaRef).doc(`v${contrato.versao}`).get();
    const atual = atualSnap.data();
    const agora = Date.now();
    const mudanca = cd.validarAditivo(proposta, {
      termos: contrato.termos,
      valorDiaria: atual.dados.remuneracao ? atual.dados.remuneracao.valorDiaria : null,
      endereco: atual.dados.local.endereco,
      funcoes: atual.dados.servico.funcoes,
    }, { tipo: vaga.tipo, hoje: contratos.momentoLocal(agora).data, ultimoDiaTrabalhado: candSnap.data().presenca && candSnap.data().presenca.ultimoDia });
    const versao = contrato.versao + 1;
    const dados = cd.montarDadosDoContrato({
      vaga: { ...vaga, funcoes: mudanca.funcoes || vaga.funcoes },
      organizacao: { razaoSocial: atual.dados.contratante.nome, documento: atual.dados.contratante.documento, tipoDocumento: atual.dados.contratante.tipoDocumento },
      privado: null,
      endereco: mudanca.endereco,
      profissional: atual.dados.profissional,
      numero: contrato.numero, versao, geradoEm: agoraIso(agora), termos: mudanca.termos,
      valorDiaria: mudanca.valorDiaria,
      funcoes: mudanca.funcoes || undefined,
      aditivo: { versaoAnterior: contrato.versao, diferencas: mudanca.diferencas, justificativa: mudanca.justificativa },
    });
    const arquivo = await gravarPdf(vagaId, profissionalUid, versao, dados);
    const nomeUsuario = (await db.collection('usuarios').doc(uid).get()).data()?.nome || null;
    try {
      await db.runTransaction(async transaction => {
        const c = (await transaction.get(candidaturaRef)).data();
        if (c.status !== 'confirmada' || c.contratoDigital.versao !== contrato.versao || c.contratoDigital.aditivoPendente) {
          throw new HttpsError('aborted', 'O contrato mudou enquanto o aditivo era preparado. Tente de novo.');
        }
        transaction.set(versoesDe(candidaturaRef).doc(`v${versao}`), {
          versao, numero: contrato.numero, dados, hash: arquivo.hash, caminhoPdf: arquivo.caminho, bytes: arquivo.bytes,
          termos: mudanca.termos, situacao: 'em_assinatura', aditivoDe: contrato.versao, diferencas: mudanca.diferencas, justificativa: mudanca.justificativa,
          // Propor é assinar pela empresa: a mesma declaração e as mesmas evidências.
          assinaturas: { empresa: registroDeAssinatura(context, 'empresa', versao, arquivo.hash, nomeUsuario), profissional: null },
          criadoEm: FieldValue.serverTimestamp(),
        });
        transaction.update(candidaturaRef, { 'contratoDigital.aditivoPendente': { versao, hash: arquivo.hash, propostoPor: uid }, atualizadoEm: FieldValue.serverTimestamp() });
        auditar(transaction, { tipo: 'aditivo_proposto', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid, versao, hash: arquivo.hash, campos: mudanca.diferencas.map(d => d.campo), uid });
      });
    } catch (erro) {
      await bucket().file(arquivo.caminho).delete().catch(() => undefined);
      throw erro;
    }
    await avisar(profissionalUid, 'Aditivo ao contrato', `A empresa propôs mudanças no contrato de "${vaga.titulo}". Leia e responda no FRETOGO.`, { tipo: 'aditivo_proposto', vagaId });
    return { success: true, versao, diferencas: mudanca.diferencas };
  });

  return {
    funcoes: { gerarContratoDigital, lerContratoDigital, assinarContratoDigital, proporAditivoContrato },
    gerarPrimeiraVersao,
    /** Para as candidaturas: a vaga choca com um contrato confirmado? (null ou motivo) */
    async conflitoNaAgenda(transaction, uid, vaga) {
      const ativos = await contratosAtivos(transaction, uid, null);
      const termos = cd.termosDaVaga(vaga);
      for (const a of ativos) {
        const data = cd.conflitoDeAgenda(termos, a.termos);
        if (data) return `Você já tem um contrato confirmado em ${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)} nesse horário.`;
      }
      return null;
    },
  };
};
