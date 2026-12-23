// =========================================================
// NOME DO ARQUIVO: functions/modulos/fretes-frota.js
// Fase E3 (T6): "Fretes para minha frota" (modalidade M3: transportadora ou
// empresa com frota própria atuando como prestadora no mercado de Fretes).
//
// listarFretesParaFrota {organizacaoId}
//   Qualquer membro ativo de empresa com prestaFrete. Devolve os fretes abertos
//   (pagos, disponíveis, sem reembolso, oferta não vencida, mesmo ambiente
//   QA/produção) que algum veículo aprovado e em uso da frota atende, com o
//   resumo sem contato, documento ou PIN do cliente.
//
// atenderFreteComFrota {organizacaoId, freteId, veiculoId, motoristaUid}
//   Dono, gestor ou operador (operacoes.publicar), empresa aprovada pela Torre,
//   não suspensa, com prestaFrete. Escolhe o veículo e o motorista vinculado; o
//   servidor confere tudo de novo DENTRO da transação (as mesmas condições do
//   aceite do transportador autônomo em alterarStatusOperacionalMotorista) e
//   grava o aceite com os mesmos campos, mais `frota`.
//
// O que NÃO muda: preço, comissão, pagamento, despacho, PIN, GPS, liquidação.
// A viagem é executada pelo motorista designado no app atual (/motorista), por
// isso ele precisa ter o cadastro de motorista aprovado (motoristas_cadastros).
// Quem recebe o repasse de um frete atendido pela frota ainda é decisão do
// responsável (docs/modelo-comercial-fretogo.md, CM8): o frete leva
// `frota.repasse = 'a_definir'` para a Torre conferir antes de pagar.
// =========================================================

const regras = require('../lib/cadastro-regras');
const fretesFrota = require('../lib/fretes-frota');
const { gerarPin } = require('../lib/regras-operacionais');
const { capacidadesDaOrganizacao } = require('../lib/capacidades');

module.exports = function criarModuloFretesFrota({ functions, db, FieldValue, runtimeOpts, limitesPesoKg, enviarPush }) {
  const HttpsError = functions.https.HttpsError;
  const onCall = handler => functions.runWith(runtimeOpts).https.onCall((data, context) => handler(data || {}, context));

  const organizacoes = () => db.collection('organizacoes');
  const fretes = () => db.collection('fretes');

  function exigirLogin(context) {
    if (!context.auth || !context.auth.uid) throw new HttpsError('unauthenticated', 'Faça login para continuar.');
    return context.auth.uid;
  }

  function exigirId(valor, campo) {
    if (!regras.idValido(valor)) throw new HttpsError('invalid-argument', `Identificador inválido: ${campo}.`);
    return valor;
  }

  const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
  const nomeDaOrganizacao = org => texto(org.nomeFantasia, 160) || texto(org.razaoSocial, 160) || 'Empresa';

  /** Membro ativo de empresa com prestaFrete e não suspensa. */
  function conferirEmpresa(orgSnap, membroSnap) {
    if (!orgSnap.exists || !membroSnap.exists || membroSnap.data().status !== 'ativo') {
      throw new HttpsError('permission-denied', 'Você não tem acesso a esta organização.');
    }
    const org = orgSnap.data();
    if (org.verificacao?.status === 'suspensa') throw new HttpsError('failed-precondition', 'Esta empresa está suspensa. Fale com o suporte.');
    if (capacidadesDaOrganizacao(org).prestaFrete !== true) {
      throw new HttpsError('failed-precondition', 'Ative "Oferecer minha frota para fretes" nas configurações da empresa.');
    }
    return org;
  }

  // -------------------------------------------------------
  // Lista de fretes compatíveis com a frota
  // -------------------------------------------------------
  const listarFretesParaFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const [orgSnap, membroSnap] = await Promise.all([
      organizacoes().doc(orgId).get(),
      organizacoes().doc(orgId).collection('membros').doc(uid).get(),
    ]);
    conferirEmpresa(orgSnap, membroSnap);

    const veiculosSnap = await organizacoes().doc(orgId).collection('veiculos').where('status', '==', 'aprovado').limit(300).get();
    const veiculos = veiculosSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(v => v.ativo !== false);
    if (veiculos.length === 0) return { fretes: [], veiculosAprovados: 0 };

    // Só o filtro de status na consulta (sem índice composto); o resto em memória.
    const snap = await fretes().where('status', 'in', fretesFrota.STATUS_FRETE_ABERTO).limit(300).get();
    const agora = Date.now();
    const lista = [];
    for (const doc of snap.docs) {
      const frete = doc.data();
      if (fretesFrota.ehQA(frete)) continue; // empresa da frota só atende produção
      if (frete.organizacaoId === orgId) continue; // a empresa não atende o próprio frete
      if (fretesFrota.motivoFreteIndisponivel(frete, agora)) continue;
      const servem = veiculos.filter(v => fretesFrota.motivoVeiculoIncompativel(frete, v, limitesPesoKg) === null).map(v => v.id);
      if (servem.length === 0) continue;
      lista.push({ ...fretesFrota.resumoFreteParaFrota(doc.id, frete), veiculosCompativeis: servem });
    }
    lista.sort((a, b) => (b.valorTransportador || 0) - (a.valorTransportador || 0));
    return { fretes: lista.slice(0, 100), veiculosAprovados: veiculos.length };
  });

  // -------------------------------------------------------
  // Atender o frete com um veículo e um motorista da frota
  // -------------------------------------------------------
  const atenderFreteComFrota = onCall(async (data, context) => {
    const uid = exigirLogin(context);
    const orgId = exigirId(data.organizacaoId, 'organizacaoId');
    const freteId = exigirId(data.freteId, 'freteId');
    const veiculoId = exigirId(data.veiculoId, 'veiculoId');
    const motoristaUid = exigirId(data.motoristaUid, 'motoristaUid');

    const orgRef = organizacoes().doc(orgId);
    const freteRef = fretes().doc(freteId);
    const secretsRef = freteRef.collection('secrets').doc('pins');
    const cadastroRef = db.collection('motoristas_cadastros').doc(motoristaUid);
    const onlineRef = db.collection('motoristas_online').doc(motoristaUid);

    const resultado = await db.runTransaction(async transaction => {
      const [orgSnap, membroSnap, freteSnap, veiculoSnap, vinculoSnap, cadastroSnap, secretsSnap] = await Promise.all([
        transaction.get(orgRef),
        transaction.get(orgRef.collection('membros').doc(uid)),
        transaction.get(freteRef),
        transaction.get(orgRef.collection('veiculos').doc(veiculoId)),
        transaction.get(orgRef.collection('motoristas').doc(motoristaUid)),
        transaction.get(cadastroRef),
        transaction.get(secretsRef),
      ]);
      const org = conferirEmpresa(orgSnap, membroSnap);
      if (!regras.temPermissao(membroSnap.data().papel, 'operacoes.publicar')) {
        throw new HttpsError('permission-denied', 'Seu papel nesta organização não permite aceitar fretes.');
      }
      if (org.verificacao?.status !== 'aprovada') {
        throw new HttpsError('failed-precondition', 'A empresa precisa estar aprovada pela Torre para atender fretes.');
      }
      if (!freteSnap.exists) throw new HttpsError('not-found', 'Frete não encontrado.');
      const frete = freteSnap.data();

      // Idempotente: a mesma empresa repetindo o mesmo pedido.
      if (frete.status === 'aceito' && frete.frota?.organizacaoId === orgId && frete.motoristaId === motoristaUid) {
        return { idempotente: true, frete };
      }
      if (frete.organizacaoId === orgId) throw new HttpsError('failed-precondition', 'A empresa não pode atender um frete que ela mesma publicou.');
      if (frete.clienteId === motoristaUid) throw new HttpsError('failed-precondition', 'O motorista não pode atender um frete que ele mesmo publicou.');
      if (fretesFrota.ehQA(frete)) throw new HttpsError('permission-denied', 'Frete de teste (QA) não pode ser atendido pela frota.');
      const indisponivel = fretesFrota.motivoFreteIndisponivel(frete);
      if (indisponivel) {
        const codigo = frete.motoristaId || !fretesFrota.STATUS_FRETE_ABERTO.includes(frete.status) ? 'already-exists' : 'failed-precondition';
        throw new HttpsError(codigo, indisponivel);
      }

      const veiculo = veiculoSnap.exists ? veiculoSnap.data() : null;
      const veiculoRuim = fretesFrota.motivoVeiculoIncompativel(frete, veiculo, limitesPesoKg);
      if (veiculoRuim) throw new HttpsError('failed-precondition', veiculoRuim);

      const vinculo = vinculoSnap.exists ? vinculoSnap.data() : null;
      const motoristaRuim = fretesFrota.motivoMotoristaInapto(vinculo, veiculo);
      if (motoristaRuim) throw new HttpsError('failed-precondition', motoristaRuim);

      // A viagem roda no app atual do motorista (PIN, GPS, entrega): ele precisa
      // do cadastro de motorista aprovado, sem outra viagem ativa e no mesmo ambiente.
      const cadastro = cadastroSnap.exists ? cadastroSnap.data() : null;
      if (!cadastro || cadastro.status !== 'aprovado') {
        throw new HttpsError('failed-precondition', 'Para fazer a viagem pelo app, o motorista precisa ter o cadastro de motorista aprovado.');
      }
      if (fretesFrota.ehQA(cadastro)) throw new HttpsError('permission-denied', 'Motorista de teste (QA) não atende frete de produção.');
      const viagemAtiva = cadastro.activeTripId || cadastro.currentTripId || cadastro.freteAtualId || null;
      if (viagemAtiva && viagemAtiva !== freteId) throw new HttpsError('failed-precondition', 'Este motorista já está em outra viagem.');

      const agora = FieldValue.serverTimestamp();
      const placa = Array.isArray(veiculo.placas) && veiculo.placas[0] ? String(veiculo.placas[0]) : '';
      const nomeVeiculo = texto(veiculo.identificacao, 120) || texto(veiculo.modelo, 120) || String(veiculo.categoria);
      const nomeMotorista = texto(vinculo.nome, 160) || texto(cadastro.nome, 160) || 'Motorista';
      const telefone = texto(cadastro.whatsapp || cadastro.telefone, 40);
      const avaliacao = Number.isFinite(Number(cadastro.avaliacao)) ? Number(cadastro.avaliacao) : 5;
      const foto = texto(cadastro.fotoSelfie, 1000);

      // Mesmos campos do aceite do transportador autônomo; veículo e placa vêm da frota.
      transaction.update(freteRef, {
        status: 'aceito',
        dispatchStatus: 'encerrado',
        motoristaId: motoristaUid,
        motoristaNome: nomeMotorista,
        motoristaTelefone: telefone,
        motoristaZap: telefone,
        motoristaVeiculo: nomeVeiculo,
        motoristaPlaca: placa,
        motoristaFoto: foto,
        motoristaAvaliacao: avaliacao,
        veiculo: String(frete.veiculo || frete.categoria || veiculo.categoria),
        placa,
        foto,
        avaliacao,
        motoristaAtualDestaque: null,
        reservadoEm: null,
        reservaExpiraEm: null,
        ofertaExpiraEm: null,
        aceitoEm: agora,
        atualizadoEm: agora,
        frota: {
          organizacaoId: orgId,
          organizacaoNome: nomeDaOrganizacao(org),
          veiculoId,
          placa,
          categoriaVeiculo: veiculo.categoria,
          cnhExigida: veiculo.cnhExigida || null,
          motoristaUid,
          designadoPor: uid,
          designadoEm: agora,
          // CM8: quem recebe o repasse ainda não foi decidido; a Torre confere.
          repasse: 'a_definir',
        },
      });

      const estadoMotorista = {
        state: 'aceitou',
        disponivel: false,
        freteAtualId: freteId,
        activeTripId: freteId,
        currentTripId: freteId,
        atualizadoEm: agora,
      };
      transaction.set(cadastroRef, estadoMotorista, { merge: true });
      // O radar só é atualizado se o motorista estiver nele (a frota não o põe online).
      if (cadastro.online === true) transaction.set(onlineRef, estadoMotorista, { merge: true });

      const secrets = secretsSnap.exists ? secretsSnap.data() : {};
      if (!secrets.pinColeta) transaction.set(secretsRef, { pinColeta: gerarPin(), atualizadoEm: agora }, { merge: true });

      transaction.set(freteRef.collection('chat').doc(), {
        texto: `🔔 [Torre Operacional]: Frete aceito pela frota de ${nomeDaOrganizacao(org)}. Motorista e veículo designados; deslocamento para coleta liberado.`,
        nome: 'Torre de Controle (Operação)',
        tipoUsuario: 'admin',
        createdAt: agora,
      });
      transaction.set(db.collection('auditoria_cadastro').doc(), {
        tipo: 'frete_atendido_frota', organizacaoId: orgId, freteId, veiculoId, motoristaUid, uid, criadoEm: agora,
      });
      return { idempotente: false, frete };
    });

    if (!resultado.idempotente && typeof enviarPush === 'function') {
      const destino = resultado.frete.cidadeDestinoFormatada || resultado.frete.cidadeDestino || 'destino';
      await Promise.resolve(enviarPush(motoristaUid, 'motorista', 'Nova viagem pela frota', `Você foi designado para um frete até ${destino}. Abra o app para iniciar.`, { freteId, tipo: 'frete_frota' })).catch(() => false);
    }
    return { success: true, freteId, novoStatus: 'aceito', idempotente: resultado.idempotente };
  });

  return { listarFretesParaFrota, atenderFreteComFrota };
};
