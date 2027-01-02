// =========================================================
// NOME DO ARQUIVO: functions/modulos/conta.js
// Fase E4 (E4-2): exclusão de conta (LGPD), com decisão da Torre.
//
//   solicitarExclusaoConta     a pessoa pede (frase de confirmação "EXCLUIR")
//   cancelarExclusaoConta      a pessoa desiste enquanto está pendente
//   listarSolicitacoesExclusao Torre: pedidos pendentes, com os impedimentos atuais
//   decidirExclusaoConta       Torre: executar (apaga e anonimiza) ou recusar (motivo)
//
// solicitacoes_exclusao/{uid}: a pessoa e a Torre leem; só o servidor grava.
// Regras puras e o que é apagado, anonimizado ou guardado:
// functions/lib/exclusao-conta.js. Cada passo fica em auditoria_cadastro.
// =========================================================

const regras = require('../lib/cadastro-regras');
const exclusao = require('../lib/exclusao-conta');

// Verificações que são da empresa (documentos da organização e CRLV dos
// veículos): os arquivos continuam, porque pertencem à empresa, não à pessoa.
const ALVOS_DA_EMPRESA = Object.freeze(['organizacao', 'veiculo']);

module.exports = function criarModuloConta({ functions, admin, db, FieldValue, isAdminAuth, runtimeOpts }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => handler(data || {}, context));

  const col = {
    solicitacoes: () => db.collection('solicitacoes_exclusao'),
    usuarios: () => db.collection('usuarios'),
    auditoria: () => db.collection('auditoria_cadastro'),
  };
  const bucket = () => admin.storage().bucket();

  function exigirLogin(context) {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    return context.auth.uid;
  }
  function exigirTorre(context) {
    if (!isAdminAuth(context.auth)) throw new HttpsError('permission-denied', 'Ação restrita à Torre.');
    return context.auth.uid;
  }
  const auditar = registro => col.auditoria().add({ ...registro, criadoEm: FieldValue.serverTimestamp() });

  /** Lê o que pode impedir a exclusão (fretes, contratos, empresas sem outro dono). */
  async function lerImpedimentos(uid) {
    const [comoCliente, comoMotorista, candidaturas, usuarioSnap] = await Promise.all([
      db.collection('fretes').where('clienteId', '==', uid).limit(500).get(),
      db.collection('fretes').where('motoristaId', '==', uid).limit(500).get(),
      db.collection('candidaturas').where('profissionalUid', '==', uid).limit(500).get(),
      col.usuarios().doc(uid).get(),
    ]);
    const orgIds = usuarioSnap.exists ? (usuarioSnap.data().organizacoesIds || []) : [];
    const organizacoes = [];
    for (const orgId of orgIds) {
      const meu = await db.collection('organizacoes').doc(orgId).collection('membros').doc(uid).get();
      if (!meu.exists || meu.data().papel !== 'dono' || meu.data().status !== 'ativo') continue;
      const donos = await db.collection('organizacoes').doc(orgId).collection('membros')
        .where('papel', '==', 'dono').where('status', '==', 'ativo').get();
      organizacoes.push({ id: orgId, donosAtivos: donos.docs.map(d => d.id) });
    }
    return {
      usuarioSnap,
      candidaturas: candidaturas.docs,
      impedimentos: exclusao.impedimentosDaExclusao(uid, {
        fretes: [...comoCliente.docs, ...comoMotorista.docs].map(d => d.data()),
        candidaturas: candidaturas.docs.map(d => d.data()),
        organizacoes,
      }),
    };
  }

  // -------------------------------------------------------
  // A pessoa
  // -------------------------------------------------------
  const solicitarExclusaoConta = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    if (!exclusao.confirmacaoValida(data.confirmacao)) {
      throw new HttpsError('invalid-argument', `Para confirmar, escreva ${exclusao.FRASE_CONFIRMACAO}.`);
    }
    const motivo = exclusao.textoCurto(data.motivo, 300);
    const { impedimentos } = await lerImpedimentos(uid);
    const ref = col.solicitacoes().doc(uid);
    await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      if (snap.exists && snap.data().status === 'pendente') {
        throw new HttpsError('already-exists', 'Já existe um pedido de exclusão em análise.');
      }
      const agora = FieldValue.serverTimestamp();
      transaction.set(ref, {
        uid,
        status: 'pendente',
        motivo,
        impedimentos,
        criadoEm: agora,
        atualizadoEm: agora,
        decididoPor: null,
        decididoEm: null,
        motivoDecisao: null,
        historico: FieldValue.arrayUnion({ status: 'pendente', em: new Date().toISOString() }),
      }, { merge: true });
    });
    await auditar({ tipo: 'exclusao_solicitada', uid, impedimentos: impedimentos.map(i => i.codigo) });
    return { success: true, impedimentos };
  });

  const cancelarExclusaoConta = onCall(async (_data, context) => {
    const uid = exigirLogin(context);
    const ref = col.solicitacoes().doc(uid);
    await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      if (!snap.exists || snap.data().status !== 'pendente') {
        throw new HttpsError('failed-precondition', 'Não há pedido de exclusão em análise.');
      }
      transaction.update(ref, {
        status: 'cancelada',
        atualizadoEm: FieldValue.serverTimestamp(),
        historico: FieldValue.arrayUnion({ status: 'cancelada', em: new Date().toISOString() }),
      });
    });
    await auditar({ tipo: 'exclusao_cancelada', uid });
    return { success: true };
  });

  // -------------------------------------------------------
  // Torre
  // -------------------------------------------------------
  const listarSolicitacoesExclusao = onCall(async (_data, context) => {
    exigirTorre(context);
    const snap = await col.solicitacoes().where('status', '==', 'pendente').limit(50).get();
    const pedidos = [];
    for (const d of snap.docs) {
      const s = d.data();
      const { usuarioSnap, impedimentos } = await lerImpedimentos(d.id);
      const u = usuarioSnap.exists ? usuarioSnap.data() : {};
      const legado = await db.collection('motoristas_cadastros').doc(d.id).get();
      pedidos.push({
        uid: d.id,
        nome: u.nome || null,
        email: u.email || null,
        motivo: s.motivo || null,
        criadoEm: s.criadoEm && typeof s.criadoEm.toMillis === 'function' ? s.criadoEm.toMillis() : null,
        impedimentos,
        motoristaLegado: legado.exists,
      });
    }
    pedidos.sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
    return { pedidos };
  });

  /** Apaga e anonimiza. Só depois de conferir que não há impedimento. */
  async function executar(uid, torreUid, candidaturas) {
    const agora = FieldValue.serverTimestamp();
    const resumo = { candidaturas: 0, presencas: 0, vinculos: 0, frotas: 0, aparelhos: 0, arquivos: 0, arquivosDaEmpresaMantidos: 0, contratosMantidos: 0, documentosFiscaisMantidos: 0 };

    // 1) Arquivos no Storage: documentos pessoais e fotos de presença.
    const verificacoes = await db.collection('verificacoes').where('solicitadoPor', '==', uid).get();
    const daEmpresa = new Set();
    for (const v of verificacoes.docs) {
      const dados = v.data();
      if (ALVOS_DA_EMPRESA.includes(dados.alvo?.tipo)) (dados.documentos || []).forEach(doc => doc?.caminho && daEmpresa.add(doc.caminho));
    }
    const [arquivosPessoais] = await bucket().getFiles({ prefix: `verificacoes/${uid}/` });
    for (const arquivo of arquivosPessoais) {
      if (daEmpresa.has(arquivo.name)) { resumo.arquivosDaEmpresaMantidos += 1; continue; }
      await arquivo.delete().catch(() => undefined);
      resumo.arquivos += 1;
    }
    for (const c of candidaturas) {
      const vagaId = c.data().vagaId;
      if (!regras.idValido(vagaId)) continue;
      const [fotos] = await bucket().getFiles({ prefix: `contratos/${vagaId}/${uid}/` });
      for (const f of fotos) {
        // CONT-1: o PDF do contrato assinado é registro contratual e fica guardado
        // (como fretes e pagamentos); só as fotos de presença são apagadas.
        if (/\/contrato-v\d+-[0-9a-f]{12}\.pdf$/.test(f.name)) { resumo.contratosMantidos += 1; continue; }
        // CONT-4: o documento fiscal também é registro e fica guardado.
        if (/\/fiscal-v\d+-[0-9a-f]{12}\.pdf$/.test(f.name)) { resumo.documentosFiscaisMantidos += 1; continue; }
        await f.delete().catch(() => undefined);
        resumo.arquivos += 1;
      }
    }

    // UX-4c: foto de perfil.
    const [fotosPerfil] = await bucket().getFiles({ prefix: `perfis/${uid}/` });
    for (const f of fotosPerfil) { await f.delete().catch(() => undefined); resumo.arquivos += 1; }

    // 2) Firestore, em lotes (cada lote até 400 operações).
    let lote = db.batch();
    let operacoes = 0;
    const gravar = async fn => {
      fn(lote);
      operacoes += 1;
      if (operacoes >= 400) { await lote.commit(); lote = db.batch(); operacoes = 0; }
    };

    for (const v of verificacoes.docs) {
      if (ALVOS_DA_EMPRESA.includes(v.data().alvo?.tipo)) continue;
      await gravar(b => b.update(v.ref, { documentos: [], documentosApagadosEm: agora }));
    }
    for (const c of candidaturas) {
      await gravar(b => b.update(c.ref, { perfil: { nome: exclusao.NOME_ANONIMO }, profissionalExcluido: true, atualizadoEm: agora }));
      resumo.candidaturas += 1;
      const presencas = await c.ref.collection('presencas').get();
      for (const p of presencas.docs) {
        const dados = p.data();
        const limpo = {};
        for (const tipo of ['entrada', 'saida']) {
          if (dados[tipo]) limpo[tipo] = { ...dados[tipo], foto: null, posicao: null };
        }
        // CONT-2: posição do "Estou a caminho".
        if (dados.deslocamento) limpo.deslocamento = { ...dados.deslocamento, ativo: false, posicao: null, distanciaMetros: null };
        await gravar(b => b.update(p.ref, { ...limpo, atualizadoEm: agora }));
        resumo.presencas += 1;
      }
    }
    const usuarioSnap = await col.usuarios().doc(uid).get();
    const usuario = usuarioSnap.exists ? usuarioSnap.data() : {};
    for (const orgId of usuario.organizacoesIds || []) {
      if (!regras.idValido(orgId)) continue;
      const ref = db.collection('organizacoes').doc(orgId).collection('membros').doc(uid);
      if ((await ref.get()).exists) { await gravar(b => b.update(ref, { status: 'removido', atualizadoEm: agora })); resumo.vinculos += 1; }
    }
    for (const orgId of usuario.frotasIds || []) {
      if (!regras.idValido(orgId)) continue;
      const ref = db.collection('organizacoes').doc(orgId).collection('motoristas').doc(uid);
      if ((await ref.get()).exists) {
        await gravar(b => b.update(ref, { status: 'removido', nome: exclusao.NOME_ANONIMO, email: null, atualizadoEm: agora }));
        resumo.frotas += 1;
      }
    }
    // CONT-2b: índice de trajetos em andamento (as posições já foram apagadas acima).
    const trajetos = await db.collection('deslocamentos_ativos').where('uid', '==', uid).get();
    for (const t of trajetos.docs) await gravar(b => b.delete(t.ref));
    // CONT-3: registros de lembretes já enviados.
    const lembretesEnviados = await db.collection('lembretes_enviados').where('uid', '==', uid).get();
    for (const l of lembretesEnviados.docs) await gravar(b => b.delete(l.ref));
    const aparelhos = await db.collection('dispositivos').where('uid', '==', uid).get();
    for (const a of aparelhos.docs) { await gravar(b => b.delete(a.ref)); resumo.aparelhos += 1; }
    await gravar(b => b.delete(db.collection('prestadores').doc(uid)));
    // UX-4c: contato de emergência (dado de terceiro).
    await gravar(b => b.delete(db.collection('contatos_emergencia').doc(uid)));
    // E5-3a: chave Pix. A cópia gravada em cada repasse já criado fica (registro financeiro).
    await gravar(b => b.delete(db.collection('dados_pagamento').doc(uid)));
    await gravar(b => b.delete(db.collection('motoristas_sem_veiculo').doc(uid)));
    await gravar(b => b.set(col.usuarios().doc(uid), exclusao.usuarioAnonimizado(agora), { merge: true }));
    if (operacoes > 0) await lote.commit();

    // 3) Conta de login (sem ela, ninguém entra mais com esta identidade).
    await admin.auth().deleteUser(uid).catch(erro => {
      if (erro && erro.code === 'auth/user-not-found') return;
      throw erro;
    });

    const legado = await db.collection('motoristas_cadastros').doc(uid).get();
    return { ...resumo, retido: legado.exists ? ['motoristas_cadastros'] : [], porTorre: torreUid };
  }

  const decidirExclusaoConta = onCall(async (data, context) => {
    const torreUid = exigirTorre(context);
    const uid = data.uid;
    if (!regras.idValido(uid)) throw new HttpsError('invalid-argument', 'Identificador inválido: uid.');
    if (uid === torreUid) throw new HttpsError('failed-precondition', 'A Torre não decide o próprio pedido de exclusão.');
    const ref = col.solicitacoes().doc(uid);
    const snap = await ref.get();
    const motivoRecusa = exclusao.motivoDecisaoRecusada(snap.exists ? snap.data() : null, data.decisao);
    if (motivoRecusa) throw new HttpsError('failed-precondition', motivoRecusa);

    if (data.decisao === 'recusar') {
      const motivo = exclusao.textoCurto(data.motivo, 500);
      if (!motivo) throw new HttpsError('invalid-argument', 'Explique o motivo da recusa.');
      await ref.update({
        status: 'recusada', motivoDecisao: motivo, decididoPor: torreUid, decididoEm: FieldValue.serverTimestamp(),
        atualizadoEm: FieldValue.serverTimestamp(),
        historico: FieldValue.arrayUnion({ status: 'recusada', em: new Date().toISOString(), por: torreUid }),
      });
      await auditar({ tipo: 'exclusao_recusada', uid, decididoPor: torreUid });
      return { success: true, status: 'recusada' };
    }

    const { impedimentos, candidaturas } = await lerImpedimentos(uid);
    if (impedimentos.length) {
      await ref.update({ impedimentos, atualizadoEm: FieldValue.serverTimestamp() });
      throw new HttpsError('failed-precondition', impedimentos.map(i => i.mensagem).join(' '), { impedimentos });
    }
    const resumo = await executar(uid, torreUid, candidaturas);
    await ref.update({
      status: 'concluida', motivo: null, decididoPor: torreUid, decididoEm: FieldValue.serverTimestamp(),
      atualizadoEm: FieldValue.serverTimestamp(), impedimentos: [], resumo,
      historico: FieldValue.arrayUnion({ status: 'concluida', em: new Date().toISOString(), por: torreUid }),
    });
    await auditar({ tipo: 'exclusao_executada', uid, decididoPor: torreUid, resumo });
    return { success: true, status: 'concluida', resumo };
  });

  return { solicitarExclusaoConta, cancelarExclusaoConta, listarSolicitacoesExclusao, decidirExclusaoConta };
};
