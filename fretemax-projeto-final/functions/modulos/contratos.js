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
const presenca = require('../lib/presenca');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

const PERFIL_DO_TIPO = Object.freeze({ ajudante: 'prestadores', motorista: 'motoristas_sem_veiculo' });

module.exports = function criarModuloContratos({ functions, admin, db, FieldValue, runtimeOpts, isAdminAuth, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall(async (data, context) => {
    try {
      return await handler(data || {}, context);
    } catch (erro) {
      if (erro instanceof contratos.ErroContrato || erro instanceof presenca.ErroPresenca) throw new HttpsError('invalid-argument', erro.message, { campo: erro.campo });
      throw erro;
    }
  });
  const bucket = () => admin.storage().bucket();
  const vagas = () => db.collection('vagas');
  const candidaturas = () => db.collection('candidaturas');
  const organizacoes = () => db.collection('organizacoes');
  const reputacao = () => db.collection('reputacao');
  // CONT-2b: índice dos trajetos em andamento (sem coordenada), para a limpeza agendada.
  const deslocamentoAtivoRef = (candidaturaId, dia) => db.collection(presenca.COLECAO_DESLOCAMENTOS_ATIVOS).doc(presenca.idDeslocamentoAtivo(candidaturaId, dia));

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
  // CONT-2: entrada exige localização precisa dentro do raio, foto e o PIN do
  // dia gerado pela empresa (uso único). Saída exige localização precisa; a
  // distância é registrada e a empresa vê o alerta se estiver fora do raio.
  const pinRefDe = (candidaturaRef, dia) => candidaturaRef.collection('presenca_pins').doc(dia);
  // O raio usa só o ponto de chegada marcado pela empresa (privado/local.ponto).
  const localDaVaga = async (transaction, vagaId) => {
    const ref = vagas().doc(vagaId).collection('privado').doc('local');
    const snap = await (transaction ? transaction.get(ref) : ref.get());
    const ponto = snap.exists && snap.data().ponto;
    return ponto && Number.isFinite(ponto.lat) && Number.isFinite(ponto.lng) ? ponto : null;
  };

  // CONT-2: a empresa marca (ou corrige) o ponto de chegada da vaga.
  const definirPontoChegada = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const resultado = await db.runTransaction(async transaction => {
      const vagaSnap = await lerVaga(transaction, vagaId);
      const vaga = vagaSnap.data();
      await exigirEmpresaDaVaga(transaction, vaga, uid);
      if (!['aberta', 'preenchida', 'em_execucao'].includes(vaga.status)) throw new HttpsError('failed-precondition', 'Esta vaga já foi encerrada.');
      const ref = vagas().doc(vagaId).collection('privado').doc('local');
      const localSnap = await transaction.get(ref);
      const referencia = vaga.localAproximado && Number.isFinite(vaga.localAproximado.lat) ? vaga.localAproximado : null;
      const ponto = presenca.validarPontoChegada(data.ponto, { referencia, distanciaMetros: contratos.distanciaMetros });
      const anterior = localSnap.exists ? localSnap.data().ponto || null : null;
      const registro = { ...ponto, definidoPor: uid, definidoEmMs: Date.now() };
      transaction.set(ref, { ponto: registro, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
      auditar(transaction, { tipo: anterior ? 'ponto_chegada_alterado' : 'ponto_chegada_definido', vagaId, organizacaoId: vaga.organizacaoId, uid, origem: ponto.origem, ...(anterior ? { distanciaDoAnteriorMetros: contratos.distanciaMetros(anterior, ponto) } : {}) });
      return registro;
    });
    return { success: true, ponto: resultado };
  });
  const distanciaAte = (posicao, local) => (posicao && local ? contratos.distanciaMetros(posicao, local) : null);

  const registrarPresenca = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const tipo = data.tipo;
    if (!contratos.TIPOS_PRESENCA.includes(tipo)) throw new HttpsError('invalid-argument', 'Registro deve ser entrada ou saída.');
    const posicao = contratos.validarPosicao(data.posicao);
    const foto = contratos.validarFoto(data.foto);
    if (tipo === 'entrada' && !foto) throw new HttpsError('invalid-argument', 'Tire a foto de chegada no local para registrar a entrada.', { campo: 'foto' });
    const agora = Date.now();
    const { data: dia, hora } = contratos.momentoLocal(agora);
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    const presencaRef = candidaturaRef.collection('presencas').doc(dia);

    // Confere antes de gravar a foto, para não deixar arquivo solto.
    const [vagaSnap0, cand0, reg0, local0] = await Promise.all([lerVaga(null, vagaId), candidaturaRef.get(), presencaRef.get(), localDaVaga(null, vagaId)]);
    // CONT-1: dias e horário são os do contrato em vigor (podem ter mudado por aditivo).
    const motivo0 = contratos.motivoPresencaRecusada({
      tipo, vaga: cd.vagaComTermos(vagaSnap0.data(), cand0.exists ? cand0.data() : null), candidatura: cand0.exists ? cand0.data() : null, registroDoDia: reg0.exists ? reg0.data() : null, agora,
    });
    if (motivo0) throw new HttpsError('failed-precondition', motivo0);
    const motivoLocal0 = presenca.motivoPosicaoRecusada({ tipo, posicao, distanciaMetros: distanciaAte(posicao, local0) });
    if (motivoLocal0) throw new HttpsError('failed-precondition', motivoLocal0, { campo: 'posicao' });
    if (tipo === 'entrada') {
      const pin0 = await pinRefDe(candidaturaRef, dia).get();
      const conferido0 = presenca.conferirPin(pin0.exists ? pin0.data() : null, data.pin, { dia, agora });
      // Erro que não conta tentativa já sai aqui; o que conta é conferido na transação.
      if (conferido0.motivo && !conferido0.contarTentativa) throw new HttpsError('failed-precondition', conferido0.motivo, { campo: 'pin' });
    }

    let caminhoFoto = null;
    if (foto) {
      caminhoFoto = `contratos/${vagaId}/${uid}/${dia}_${tipo}.${foto.extensao}`;
      await bucket().file(caminhoFoto).save(foto.buffer, {
        resumable: false,
        contentType: foto.contentType,
        metadata: { cacheControl: 'private, no-store', metadata: { enviadoPor: uid, vagaId, tipo } },
      });
    }
    const descartarFoto = () => (caminhoFoto ? bucket().file(caminhoFoto).delete().catch(() => undefined) : Promise.resolve());

    const resultado = await db.runTransaction(async transaction => {
      const pinRef = pinRefDe(candidaturaRef, dia);
      const [vagaSnap, candSnap, regSnap, local, pinSnap] = await Promise.all([
        lerVaga(transaction, vagaId),
        transaction.get(candidaturaRef),
        transaction.get(presencaRef),
        localDaVaga(transaction, vagaId),
        tipo === 'entrada' ? transaction.get(pinRef) : Promise.resolve(null),
      ]);
      const vaga = vagaSnap.data();
      const candidatura = candSnap.exists ? candSnap.data() : null;
      const registroDoDia = regSnap.exists ? regSnap.data() : null;
      const motivo = contratos.motivoPresencaRecusada({ tipo, vaga: cd.vagaComTermos(vaga, candidatura), candidatura, registroDoDia, agora });
      if (motivo) throw new HttpsError('failed-precondition', motivo);
      const distancia = distanciaAte(posicao, local);
      const motivoLocal = presenca.motivoPosicaoRecusada({ tipo, posicao, distanciaMetros: distancia });
      if (motivoLocal) throw new HttpsError('failed-precondition', motivoLocal, { campo: 'posicao' });

      if (tipo === 'entrada') {
        const registroPin = pinSnap && pinSnap.exists ? pinSnap.data() : null;
        const conferido = presenca.conferirPin(registroPin, data.pin, { dia, agora });
        if (conferido.motivo) {
          if (conferido.contarTentativa) {
            // O erro conta para o limite: grava a tentativa e recusa sem registrar a entrada.
            transaction.update(pinRef, { tentativas: (registroPin.tentativas || 0) + 1 });
            auditar(transaction, { tipo: 'presenca_pin_incorreto', vagaId, organizacaoId: vaga.organizacaoId, uid, dia, tentativa: (registroPin.tentativas || 0) + 1 });
          }
          return { recusa: conferido.motivo };
        }
        transaction.update(pinRef, { usadoEmMs: agora });
      }

      const registro = {
        em: FieldValue.serverTimestamp(),
        hora,
        posicao,
        distanciaMetros: distancia,
        foraDoRaio: presenca.foraDoRaio(distancia),
        foto: caminhoFoto,
        ...(tipo === 'entrada' ? { pinConferido: true } : {}),
      };
      const gravacao = {
        data: dia,
        vagaId,
        organizacaoId: vaga.organizacaoId,
        profissionalUid: uid,
        [tipo]: registro,
        atualizadoEm: FieldValue.serverTimestamp(),
      };
      // Chegou: o acompanhamento do deslocamento termina e a posição dele é apagada.
      if (tipo === 'entrada' && registroDoDia && registroDoDia.deslocamento) {
        gravacao.deslocamento = { ...registroDoDia.deslocamento, ativo: false, posicao: null, distanciaMetros: null, encerradoPor: 'chegada', encerradoEmMs: agora };
        transaction.delete(deslocamentoAtivoRef(candidaturaRef.id, dia));
      }
      transaction.set(presencaRef, gravacao, { merge: true });
      const resumoPresenca = contratos.resumoDepoisDoRegistro(candidatura.presenca, tipo, dia);
      transaction.update(candidaturaRef, { presenca: resumoPresenca, atualizadoEm: FieldValue.serverTimestamp() });
      auditar(transaction, { tipo: `presenca_${tipo}`, vagaId, organizacaoId: vaga.organizacaoId, uid, dia, comFoto: Boolean(caminhoFoto), comLocal: true, distanciaMetros: distancia, ...(tipo === 'entrada' ? { pinConferido: true } : {}) });
      return { dia, hora, distanciaMetros: distancia, foraDoRaio: registro.foraDoRaio, presenca: resumoPresenca };
    }).catch(async erro => {
      // A transação recusou: a foto já gravada não serve para nada.
      await descartarFoto();
      throw erro;
    });
    if (resultado.recusa) {
      await descartarFoto();
      throw new HttpsError('failed-precondition', resultado.recusa, { campo: 'pin' });
    }
    return { success: true, ...resultado };
  });

  // CONT-2: PIN de entrada do dia, individual por contratado. Gerar de novo
  // substitui o anterior. O PIN só volta nesta resposta; o banco guarda o hash.
  const gerarPinPresenca = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const profissionalUid = exigirId(data.uid, 'uid');
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, profissionalUid));
    const agora = Date.now();
    const { data: dia } = contratos.momentoLocal(agora);
    const pin = presenca.gerarPin();
    const registro = presenca.novoRegistroDePin({ pin, dia, agora, geradoPor: uid });
    await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap, regSnap] = await Promise.all([
        lerVaga(transaction, vagaId),
        transaction.get(candidaturaRef),
        transaction.get(candidaturaRef.collection('presencas').doc(dia)),
      ]);
      const vaga = vagaSnap.data();
      await exigirEmpresaDaVaga(transaction, vaga, uid);
      const candidatura = candSnap.exists ? candSnap.data() : null;
      if (!candidatura || candidatura.status !== 'confirmada') throw new HttpsError('failed-precondition', 'O PIN só é gerado para quem tem contrato assinado.');
      if (vaga.status === 'cancelada') throw new HttpsError('failed-precondition', 'Este serviço foi cancelado.');
      if (!contratos.ehDiaDeTrabalho(cd.vagaComTermos(vaga, candidatura), dia)) throw new HttpsError('failed-precondition', 'Hoje não é um dia de trabalho deste contrato.');
      if (regSnap.exists && regSnap.data().entrada) throw new HttpsError('failed-precondition', 'A entrada de hoje já foi registrada.');
      transaction.set(pinRefDe(candidaturaRef, dia), registro);
      auditar(transaction, { tipo: 'presenca_pin_gerado', vagaId, organizacaoId: vaga.organizacaoId, profissionalUid, uid, dia });
    });
    return { success: true, pin, dia, expiraEmMs: registro.expiraEmMs, validadeMinutos: presenca.PIN_VALIDADE_MS / 60000 };
  });

  // CONT-2: "Estou a caminho". Só no dia de trabalho e antes da entrada; a
  // posição fica no registro do dia (a empresa da vaga lê) e é apagada na
  // chegada ou quando a pessoa para. Expira sozinho depois do prazo.
  const deslocamentoPresenca = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const vagaId = exigirId(data.vagaId, 'vagaId');
    const acao = data.acao;
    if (!presenca.ACOES_DESLOCAMENTO.includes(acao)) throw new HttpsError('invalid-argument', 'Ação inválida.');
    const posicao = acao === 'parar' ? null : contratos.validarPosicao(data.posicao);
    const agora = Date.now();
    const { data: dia } = contratos.momentoLocal(agora);
    const candidaturaRef = candidaturas().doc(contratacoes.idCandidatura(vagaId, uid));
    const presencaRef = candidaturaRef.collection('presencas').doc(dia);
    const efeito = await db.runTransaction(async transaction => {
      const [vagaSnap, candSnap, regSnap, local] = await Promise.all([
        lerVaga(transaction, vagaId),
        transaction.get(candidaturaRef),
        transaction.get(presencaRef),
        localDaVaga(transaction, vagaId),
      ]);
      const vaga = vagaSnap.data();
      const candidatura = candSnap.exists ? candSnap.data() : null;
      if (!candidatura || candidatura.status !== 'confirmada') throw new HttpsError('failed-precondition', 'Só quem tem contrato assinado compartilha o deslocamento.');
      if (vaga.status === 'cancelada') throw new HttpsError('failed-precondition', 'Este serviço foi cancelado.');
      if (!contratos.ehDiaDeTrabalho(cd.vagaComTermos(vaga, candidatura), dia)) throw new HttpsError('failed-precondition', 'Hoje não é um dia de trabalho deste contrato.');
      const registroDoDia = regSnap.exists ? regSnap.data() : null;
      const atual = registroDoDia && registroDoDia.deslocamento;
      const motivo = presenca.motivoDeslocamentoRecusado({ acao, deslocamento: atual, registroDoDia, agora });
      if (motivo) throw new HttpsError('failed-precondition', motivo);
      if (acao === 'atualizar' && presenca.atualizacaoCedoDemais(atual, agora)) return { ignorado: true, deslocamento: atual };

      const jaAtivo = Boolean(atual && atual.ativo && agora <= atual.expiraEmMs);
      let deslocamento;
      if (acao === 'parar') {
        deslocamento = { ...atual, ativo: false, posicao: null, distanciaMetros: null, encerradoPor: 'profissional', encerradoEmMs: agora };
      } else {
        deslocamento = {
          ativo: true,
          iniciadoEmMs: acao === 'iniciar' && !jaAtivo ? agora : atual.iniciadoEmMs,
          expiraEmMs: acao === 'iniciar' && !jaAtivo ? agora + presenca.DESLOCAMENTO_DURACAO_MS : atual.expiraEmMs,
          atualizadoEmMs: agora,
          posicao,
          distanciaMetros: distanciaAte(posicao, local),
          encerradoPor: null,
          encerradoEmMs: null,
        };
      }
      transaction.set(presencaRef, {
        data: dia, vagaId, organizacaoId: vaga.organizacaoId, profissionalUid: uid, deslocamento, atualizadoEm: FieldValue.serverTimestamp(),
      }, { merge: true });
      if (acao === 'parar') transaction.delete(deslocamentoAtivoRef(candidaturaRef.id, dia));
      else if (acao === 'iniciar') {
        transaction.set(deslocamentoAtivoRef(candidaturaRef.id, dia), {
          candidaturaId: candidaturaRef.id, dia, vagaId, uid, expiraEmMs: deslocamento.expiraEmMs, atualizadoEm: FieldValue.serverTimestamp(),
        });
      }
      if (acao !== 'atualizar') auditar(transaction, { tipo: `deslocamento_${acao}`, vagaId, organizacaoId: vaga.organizacaoId, uid, dia });
      // Aviso à empresa só quando o acompanhamento começa (não a cada atualização nem ao repetir).
      const avisarEmpresa = acao === 'iniciar' && !jaAtivo;
      return { deslocamento, avisarEmpresa, publicadoPor: vaga.publicadoPor, titulo: vaga.titulo, nome: (candidatura.perfil && candidatura.perfil.nome) || 'O profissional' };
    });
    if (efeito.avisarEmpresa && regras.idValido(efeito.publicadoPor)) {
      await avisar(efeito.publicadoPor, 'A caminho do serviço', `${efeito.nome} está a caminho de "${efeito.titulo}".`, { tipo: 'deslocamento_iniciado', vagaId, uid });
    }
    return { success: true, ignorado: Boolean(efeito.ignorado), deslocamento: efeito.deslocamento };
  });

  // CONT-2b: apaga a posição dos trajetos vencidos sem depender de a pessoa
  // voltar ao app. Fica só o mínimo para auditoria: início, prazo, última
  // atualização, quem encerrou e quando. Entrada e saída não são tocadas.
  async function limparTrajetosVencidos(agora = Date.now()) {
    const vencidos = await db.collection(presenca.COLECAO_DESLOCAMENTOS_ATIVOS)
      .where('expiraEmMs', '<=', agora).limit(presenca.DESLOCAMENTO_LIMPEZA_LOTE).get();
    const resumo = { verificados: vencidos.size, limpos: 0, falhas: 0 };
    for (const docIndice of vencidos.docs) {
      try {
        const limpo = await db.runTransaction(async transaction => {
          const indiceSnap = await transaction.get(docIndice.ref);
          if (!indiceSnap.exists) return false;
          const indice = indiceSnap.data();
          // Recomeçou depois de vencer: o índice ganhou prazo novo.
          if (Number(indice.expiraEmMs) > agora) return false;
          const presencaRef = candidaturas().doc(indice.candidaturaId).collection('presencas').doc(indice.dia);
          const regSnap = await transaction.get(presencaRef);
          const deslocamento = regSnap.exists ? regSnap.data().deslocamento : null;
          const encerrado = presenca.deslocamentoEncerradoPorPrazo(deslocamento, agora);
          if (encerrado) {
            transaction.update(presencaRef, { deslocamento: encerrado, atualizadoEm: FieldValue.serverTimestamp() });
            auditar(transaction, { tipo: 'deslocamento_expirado', vagaId: indice.vagaId || null, uid: indice.uid || null, dia: indice.dia });
          }
          transaction.delete(docIndice.ref);
          return Boolean(encerrado);
        });
        if (limpo) resumo.limpos += 1;
      } catch (erro) {
        // Um registro com problema não impede os outros; o índice fica para a próxima rodada.
        resumo.falhas += 1;
        console.error('[LIMPEZA TRAJETO] falha', docIndice.id, erro && erro.message);
      }
    }
    if (resumo.verificados) console.log(`[LIMPEZA TRAJETO] ${resumo.limpos} limpo(s) de ${resumo.verificados}; falhas: ${resumo.falhas}.`);
    return resumo;
  }

  const limparDeslocamentosVencidos = functions.runWith(runtimeOpts).pubsub.schedule('every 15 minutes')
    .onRun(async () => { await limparTrajetosVencidos(); return null; });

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

  return { registrarPresenca, gerarPinPresenca, definirPontoChegada, deslocamentoPresenca, limparDeslocamentosVencidos, lerFotoPresenca, concluirContratacao, avaliarContratacao, resumoReputacao };
};
