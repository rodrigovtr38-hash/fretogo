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
