// =========================================================
// NOME DO ARQUIVO: functions/modulos/contratos.js
// Fase E4 (E4-1): "Meu contrato" das contratações por período, para os dois
// tipos de vaga (motorista sem veículo e ajudante). Regras em
// functions/lib/contratos.js.
//
// - registrarPresenca: entrada e saída do dia, com hora do servidor,
//   localização e foto opcionais (a foto vai para o Storage pelo Admin SDK,
//   sem link público, como os documentos da etapa 1.4).
// - lerFotoPresenca: o próprio profissional, a empresa da vaga ou a Torre.
// - concluirContratacao: a empresa encerra o serviço de um contratado.
// - avaliarContratacao: depois de concluída, cada lado avalia o outro uma vez.
//
// Não mexe em vagas, valores, taxas nem pagamento.
// =========================================================

const regras = require('../lib/cadastro-regras');
const contratacoes = require('../lib/contratacoes');
const contratos = require('../lib/contratos');
const cd = require('../lib/contrato-digital');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

const PERFIL_DO_TIPO = Object.freeze({ ajudante: 'prestadores', motorista: 'motoristas_sem_veiculo' });

module.exports = function criarModuloContratos({ functions, admin, db, FieldValue, runtimeOpts, isAdminAuth, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof contratos.ErroContrato) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });
  const bucket = () => admin.storage().bucket();
  const vagas = () => db.collection('vagas');
  const candidaturas = () => db.collection('candidaturas');
  const organizacoes = () => db.collection('organizacoes');
  const reputacao = () => db.collection('reputacao');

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

  /** Lê a vaga dentro de uma transação ou, sem ela (`null`), direto. */
  async function lerVaga(transaction, vagaId) {
    const ref = vagas().doc(vagaId);
    const snap = await (transaction ? transaction.get(ref) : ref.get());
    if (!snap.exists || !contratacoes.TIPOS_VAGA[snap.data().tipo]) throw new HttpsError('not-found', 'Vaga não encontrada.');
    return snap;
  }

  /** Membro ativo com operacoes.publicar numa empresa com a capacidade do tipo da vaga. */
  async function exigirEmpresaDaVaga(transaction, vaga, uid) {
    const [orgSnap, membroSnap] = await Promise.all([
      transaction.get(organizacoes().doc(vaga.organizacaoId)),
      transaction.get(organizacoes().doc(vaga.organizacaoId).collection('membros').doc(uid)),
    ]);
    if (!orgSnap.exists || !membroSnap.exists || membroSnap.data().status !== 'ativo') {
      throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    }
    if (!regras.temPermissao(membroSnap.data().papel, 'operacoes.publicar')) {
      throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite encerrar nem avaliar contratações.');
    }
    const capacidade = contratacoes.TIPOS_VAGA[vaga.tipo].capacidade;
    if (capacidadesDaOrganizacao(orgSnap.data())[capacidade] !== true) {
      throw new HttpsError('failed-precondition', 'Esta modalidade não está ativa nas configurações da empresa.');
    }
    return orgSnap;
  }

  // -------------------------------------------------------
  // Presença (profissional)
  // -------------------------------------------------------
  const registrarPresenca = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const tipo = data.tipo;
    if (!contratos.TIPOS_PRESENCA.includes(tipo)) throw new HttpsError('invalid-argument', 'Registro deve ser entrada ou saída.');
    const posicao = contratos.validarPosicao(data.posicao);
    const foto = contratos.validarFoto(data.foto);
    const agora = Date.now();
    const { data: dia, hora } = contratos.momentoLocal(agora);
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    const presencaRef = candidaturaRef.collection('presencas').doc(dia);

    // Confere antes de gravar a foto, para não deixar arquivo solto.
    const [vagaSnap0, cand0, reg0] = await Promise.all([lerVaga(null, vagaId), candidaturaRef.get(), presencaRef.get()]);
    // CONT-1: dias e horário são os do contrato em vigor (podem ter mudado por aditivo).
    const motivo0 = contratos.motivoPresencaRecusada({
      tipo, vaga: cd.vagaComTermos(vagaSnap0.data(), cand0.exists ? cand0.data() : null), candidatura: cand0.exists ? cand0.data() : null, registroDoDia: reg0.exists ? reg0.data() : null, agora,
    });
    if (motivo0) throw new HttpsError('failed-precondition', motivo0);

    let caminhoFoto = null;
    if (foto) {
      caminhoFoto = `contratos/${vagaId}/${uid}/${dia}_${tipo}.${foto.extensao}`;
      await bucket().file(caminhoFoto).save(foto.buffer, {
        resumable: false,
        contentType: foto.contentType,
        metadata: { cacheControl: 'private, no-store', metadata: { enviadoPor: uid, vagaId, tipo } },
      });
    }

    const resultado = await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap, regSnap, localSnap] = await Promise.all([
        lerVaga(transaction, vagaId),
        transaction.get(candidaturaRef),
        transaction.get(presencaRef),
        transaction.get(vagas().doc(vagaId).collection('privado').doc('local')),
      ]);
      const vaga = vagaSnap.data();
      const candidatura = candSnap.exists ? candSnap.data() : null;
      const motivo = contratos.motivoPresencaRecusada({ tipo, vaga: cd.vagaComTermos(vaga, candidatura), candidatura, registroDoDia: regSnap.exists ? regSnap.data() : null, agora });
      if (motivo) throw new HttpsError('failed-precondition', motivo);

      const localServico = localSnap.exists && localSnap.data().local;
      const distancia = posicao && localServico && Number.isFinite(localServico.lat)
        ? contratos.distanciaMetros(posicao, localServico)
        : null;
      const registro = {
        em: FieldValue.serverTimestamp(),
        hora,
        posicao: posicao || null,
        distanciaMetros: distancia,
        foto: caminhoFoto,
      };
      transaction.set(presencaRef, {
        data: dia,
        vagaId,
        organizacaoId: vaga.organizacaoId,
        profissionalUid: uid,
        [tipo]: registro,
        atualizadoEm: FieldValue.serverTimestamp(),
      }, { merge: true });
      const presenca = contratos.resumoDepoisDoRegistro(candidatura.presenca, tipo, dia);
      transaction.update(candidaturaRef, { presenca, atualizadoEm: FieldValue.serverTimestamp() });
      auditar(transaction, { tipo: `presenca_${tipo}`, vagaId, organizacaoId: vaga.organizacaoId, uid, dia, comFoto: Boolean(caminhoFoto), comLocal: Boolean(posicao) });
      return { dia, hora, distanciaMetros: distancia, presenca };
    }).catch(async erro => {
      // A transação recusou: a foto já gravada não serve para nada.
      if (caminhoFoto) await bucket().file(caminhoFoto).delete().catch(() => undefined);
      throw erro;
    });
    return { success: true, ...resultado };
  });

  const lerFotoPresenca = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const tipo = data.tipo;
    if (!contratos.TIPOS_PRESENCA.includes(tipo)) throw new HttpsError('invalid-argument', 'Registro deve ser entrada ou saída.');
    if (typeof data.data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.data)) throw new HttpsError('invalid-argument', 'Data inválida.');

    const vagaSnap = await lerVaga(null, vagaId);
    const vaga = vagaSnap.data();
    if (uid !== profissionalUid && !isAdminAuth(context.auth)) {
      const membro = await organizacoes().doc(vaga.organizacaoId).collection('membros').doc(uid).get();
      if (!membro.exists || membro.data().status !== 'ativo') throw new HttpsError('permission-denied', 'Você não tem acesso a esta foto.');
    }
    const regSnap = await candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid)).collection('presencas').doc(data.data).get();
    const caminho = regSnap.exists && regSnap.data()[tipo] && regSnap.data()[tipo].foto;
    if (!caminho) throw new HttpsError('not-found', 'Este registro não tem foto.');
    const arquivo = bucket().file(caminho);
    const [[conteudo], [metadados]] = await Promise.all([arquivo.download(), arquivo.getMetadata()]);
    return { success: true, contentType: metadados.contentType || 'image/jpeg', conteudoBase64: conteudo.toString('base64') };
  });

  // -------------------------------------------------------
  // Conclusão e avaliação
  // -------------------------------------------------------
  const concluirContratacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const titulo = await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap] = await Promise.all([lerVaga(transaction, vagaId), transaction.get(candidaturaRef)]);
      const vaga = vagaSnap.data();
      await exigirEmpresaDaVaga(transaction, vaga, uid);
      // CONT-1: todos os dias do contrato com entrada e saída, ou exceção justificada.
      const candidatura = candSnap.exists ? candSnap.data() : null;
      const termos = cd.termosEmVigor(vaga, candidatura);
      const motivo = cd.motivoConclusaoRecusada(candidatura, termos, data.excecao);
      if (motivo) throw new HttpsError('failed-precondition', motivo);
      const completos = candidatura.presenca.completos;
      const excecao = completos < termos.dias
        ? { justificativa: String(data.excecao.justificativa).trim(), diasPrevistos: termos.dias, diasComprovados: completos, autorizadaPor: uid }
        : null;
      const agora = FieldValue.serverTimestamp();
      transaction.update(candidaturaRef, { status: 'concluida', concluidaPor: uid, concluidaEm: agora, excecaoConclusao: excecao, atualizadoEm: agora });
      auditar(transaction, { tipo: excecao ? 'contratacao_concluida_com_excecao' : 'contratacao_concluida', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid, uid, ...(excecao ? { excecao } : {}) });
      return { titulo: vaga.titulo, excecao };
    });
    await avisar(profissionalUid, 'Serviço concluído',
      titulo.excecao
        ? `A empresa encerrou "${titulo.titulo}" com ${titulo.excecao.diasComprovados} de ${titulo.excecao.diasPrevistos} dia(s). Motivo: ${titulo.excecao.justificativa}`
        : `A empresa encerrou "${titulo.titulo}". Avalie como foi.`,
      { tipo: 'contratacao_concluida', vagaId });
    return { success: true };
  });

  const avaliarContratacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const avaliacao = contratos.validarAvaliacao(data);
    // Sem `uid`: o profissional avalia a empresa. Com `uid`: a empresa avalia o profissional.
    const daEmpresa = data.uid !== undefined && data.uid !== null && data.uid !== uid;
    const profissionalUid = daEmpresa ? exigirId(data.uid, 'uid') : uid;
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap] = await Promise.all([lerVaga(transaction, vagaId), transaction.get(candidaturaRef)]);
      const vaga = vagaSnap.data();
      if (daEmpresa) await exigirEmpresaDaVaga(transaction, vaga, uid);
      if (!candSnap.exists) throw new HttpsError('not-found', 'Contratação não encontrada.');
      const candidatura = candSnap.data();
      if (candidatura.status !== 'concluida') throw new HttpsError('failed-precondition', 'A avaliação abre depois que a empresa conclui o serviço.');
      const campo = daEmpresa ? 'avaliacaoDaEmpresa' : 'avaliacaoDoProfissional';
      if (candidatura[campo]) throw new HttpsError('already-exists', 'Você já avaliou esta contratação.');

      // Reputação agregada (só o servidor lê e grava).
      const chave = daEmpresa ? `${PERFIL_DO_TIPO[vaga.tipo]}_${profissionalUid}` : `organizacoes_${vaga.organizacaoId}`;
      const repRef = reputacao().doc(chave);
      const repSnap = await transaction.get(repRef);
      const atual = repSnap.exists ? repSnap.data() : { soma: 0, quantidade: 0 };
      const agora = FieldValue.serverTimestamp();
      transaction.set(repRef, { soma: atual.soma + avaliacao.nota, quantidade: atual.quantidade + 1, atualizadoEm: agora }, { merge: true });
      transaction.update(candidaturaRef, { [campo]: { ...avaliacao, por: uid, em: agora }, atualizadoEm: agora });
      auditar(transaction, { tipo: 'contratacao_avaliada', lado: daEmpresa ? 'empresa' : 'profissional', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid, uid, nota: avaliacao.nota });
    });
    return { success: true };
  });

  // FEED-2: resumo da reputação (média e quantidade; nunca comentários nem
  // quem avaliou). Empresas: qualquer pessoa logada vê, como no detalhe da
  // vaga. Profissionais: só a empresa da vaga, e só de quem se candidatou a ela.
  const MAX_RESUMOS = 30;
  const resumo = snap => {
    if (!snap.exists) return null;
    const { soma, quantidade } = snap.data();
    if (!Number.isFinite(soma) || !Number.isInteger(quantidade) || quantidade < 1) return null;
    return { media: Math.round((soma / quantidade) * 10) / 10, quantidade };
  };
  const listaDeIds = (valor, campo) => {
    if (!Array.isArray(valor) || valor.length === 0 || valor.length > MAX_RESUMOS) {
      throw new HttpsError('invalid-argument', `Informe de 1 a ${MAX_RESUMOS} itens em ${campo}.`);
    }
    return [...new Set(valor.map(v => exigirId(v, campo)))];
  };

  const resumoReputacao = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    if (data.organizacoes !== undefined) {
      const ids = listaDeIds(data.organizacoes, 'organizacoes');
      const snaps = await db.getAll(...ids.map(id => reputacao().doc(`organizacoes_${id}`)));
      return { organizacoes: Object.fromEntries(ids.map((id, i) => [id, resumo(snaps[i])])) };
    }
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const uids = listaDeIds(data.profissionais, 'profissionais');
    return db.runTransaction(async transaction => {
      const vaga = (await lerVaga(transaction, vagaId)).data();
      await exigirEmpresaDaVaga(transaction, vaga, uid);
      const cands = await Promise.all(uids.map(u => transaction.get(candidaturas().doc(contratacoes.idCandidatura(vagaId, u)))));
      if (cands.some(c => !c.exists)) throw new HttpsError('permission-denied', 'Só a reputação de quem se candidatou a esta vaga.');
      const snaps = await Promise.all(uids.map(u => transaction.get(reputacao().doc(`${PERFIL_DO_TIPO[vaga.tipo]}_${u}`))));
      return { profissionais: Object.fromEntries(uids.map((u, i) => [u, resumo(snaps[i])])) };
    });
  });

  return { registrarPresenca, lerFotoPresenca, concluirContratacao, avaliarContratacao, resumoReputacao };
};
