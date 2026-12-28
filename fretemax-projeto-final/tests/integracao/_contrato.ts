// =========================================================
// CONT-1: auxiliar dos testes de integração. Desde o contrato digital,
// "confirmar" a contratação é a empresa assinar a versão 1 e o profissional
// assinar em seguida (functions/modulos/contrato-digital.js).
// =========================================================

type Ctx = (uid: string, token?: Record<string, unknown>) => any;

/** Lê a versão em assinatura e assina pelas duas partes (empresa e profissional). */
export async function assinarPelasDuasPartes(fns: any, ctx: Ctx, vagaId: string, profissionalUid: string, empresaUid: string) {
  const lido = await fns.lerContratoDigital.run({ vagaId, uid: profissionalUid }, ctx(empresaUid));
  const { versao, hash } = lido.contrato;
  await fns.assinarContratoDigital.run({ vagaId, uid: profissionalUid, versao, hash, aceite: true }, ctx(empresaUid));
  await fns.assinarContratoDigital.run({ vagaId, versao, hash, aceite: true }, ctx(profissionalUid));
  return { versao, hash };
}

/** Os termos de um contrato que vale de `inicio` a `fim`, todos os dias, o dia inteiro. */
export const termosDiaInteiro = (inicio: string, fim: string, dias: number) => ({
  inicio, fim, diasDaSemana: null, horario: { inicio: '00:00', fim: '23:59' }, dias,
});

// CONT-2: JPEG mínimo (só o cabeçalho confere) e uma posição precisa a ~45 m do
// ponto das vagas dos testes (Campinas, -22.9071, -47.0632).
export const FOTO_TESTE = { contentType: 'image/jpeg', conteudoBase64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]).toString('base64') };
export const POSICAO_NO_LOCAL = { lat: -22.9075, lng: -47.0632, precisao: 15 };

/** A empresa gera o PIN do dia e o profissional registra a entrada (foto, posição e PIN). */
export async function registrarEntrada(fns: any, ctx: Ctx, vagaId: string, profissionalUid: string, empresaUid: string, extra: Record<string, unknown> = {}) {
  const { pin } = await fns.gerarPinPresenca.run({ vagaId, uid: profissionalUid }, ctx(empresaUid));
  return fns.registrarPresenca.run({ vagaId, tipo: 'entrada', posicao: POSICAO_NO_LOCAL, foto: FOTO_TESTE, pin, ...extra }, ctx(profissionalUid));
}

/** Entrada e saída de hoje, com as evidências exigidas. */
export async function registrarDiaCompleto(fns: any, ctx: Ctx, vagaId: string, profissionalUid: string, empresaUid: string) {
  await registrarEntrada(fns, ctx, vagaId, profissionalUid, empresaUid);
  return fns.registrarPresenca.run({ vagaId, tipo: 'saida', posicao: POSICAO_NO_LOCAL }, ctx(profissionalUid));
}
