// Etapa 1.5: regras puras dos aparelhos de notificação e da publicação pela empresa.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const d = require('../../functions/lib/dispositivos.js');
const fo = require('../../functions/lib/fretes-organizacao.js');

describe('dispositivos', () => {
  it('valida token e perfil', () => {
    expect(d.validarToken('  abc ')).toBe('abc');
    for (const ruim of ['', '   ', 'a b', 123, null, 'x'.repeat(5000)]) expect(() => d.validarToken(ruim)).toThrow(d.ErroDispositivo);
    expect(d.validarPerfil('cliente')).toBe('cliente');
    expect(() => d.validarPerfil('admin')).toThrow(d.ErroDispositivo);
  });

  it('o id do documento é o hash do token, nunca o próprio token', () => {
    const id = d.idDoDispositivo('token-x');
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(id).not.toContain('token-x');
    expect(d.idDoDispositivo('token-x')).toBe(id);
  });

  it('perfis: acumula na mesma conta e recomeça em outra conta', () => {
    expect(d.perfisAposRegistro(null, 'u1', 'cliente')).toEqual(['cliente']);
    expect(d.perfisAposRegistro({ uid: 'u1', perfis: ['cliente'] }, 'u1', 'motorista')).toEqual(['cliente', 'motorista']);
    expect(d.perfisAposRegistro({ uid: 'u1', perfis: ['cliente'] }, 'u1', 'cliente')).toEqual(['cliente']);
    expect(d.perfisAposRegistro({ uid: 'u1', perfis: ['cliente', 'motorista'] }, 'u2', 'cliente')).toEqual(['cliente']);
  });

  it('acima do limite, saem os aparelhos mais antigos', () => {
    const lista = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, atualizadoEmMs: i }));
    expect(d.excedentes(lista).sort()).toEqual(['d0', 'd1']);
    expect(d.excedentes(lista.slice(0, 10))).toEqual([]);
  });

  it('tokens para envio: filtra por perfil, inclui o antigo e não repete', () => {
    const aparelhos = [
      { id: 'a', token: 't1', perfis: ['cliente'] },
      { id: 'b', token: 't2', perfis: ['motorista'] },
      { id: 'c', token: 't1', perfis: ['cliente'] },
    ];
    expect(d.tokensParaEnvio(aparelhos, 'cliente', 't1')).toEqual([{ token: 't1', dispositivoId: 'a' }]);
    expect(d.tokensParaEnvio(aparelhos, 'cliente', 't9')).toEqual([
      { token: 't1', dispositivoId: 'a' },
      { token: 't9', dispositivoId: null },
    ]);
    expect(d.tokensParaEnvio([], 'motorista', null)).toEqual([]);
  });

  it('só erros de token inválido apagam o aparelho', () => {
    expect(d.tokenMorto('messaging/registration-token-not-registered')).toBe(true);
    expect(d.tokenMorto('messaging/internal-error')).toBe(false);
    expect(d.tokenMorto(undefined)).toBe(false);
  });
});

describe('fretes-organizacao', () => {
  const org = { modulos: { fretes: true }, verificacao: { status: 'pendente' }, nomeFantasia: 'X', razaoSocial: 'X Ltda', documento: '11.222.333/0001-81' };
  const membro = (papel: string, status = 'ativo') => ({ papel, status });

  it('quem pode publicar', () => {
    expect(fo.motivoParaNaoPublicar(org, membro('dono'))).toBeNull();
    expect(fo.motivoParaNaoPublicar(org, membro('gestor'))).toBeNull();
    expect(fo.motivoParaNaoPublicar(org, membro('operador'))).toBeNull();
    expect(fo.motivoParaNaoPublicar(org, membro('financeiro'))).toBe('papel_sem_permissao');
    expect(fo.motivoParaNaoPublicar(org, membro('dono', 'suspenso'))).toBe('vinculo_inativo');
    expect(fo.motivoParaNaoPublicar(org, membro('dono', 'removido'))).toBe('vinculo_inativo');
    expect(fo.motivoParaNaoPublicar(null, membro('dono'))).toBe('sem_vinculo');
    expect(fo.motivoParaNaoPublicar(org, null)).toBe('sem_vinculo');
    expect(fo.motivoParaNaoPublicar({ ...org, modulos: { servicos: true } }, membro('dono'))).toBe('sem_modulo_fretes');
    expect(fo.motivoParaNaoPublicar({ ...org, verificacao: { status: 'suspensa' } }, membro('dono'))).toBe('organizacao_suspensa');
  });

  it('cada motivo tem código e mensagem', () => {
    for (const [, r] of Object.entries<any>(fo.RECUSAS)) {
      expect(['permission-denied', 'failed-precondition']).toContain(r.codigo);
      expect(r.mensagem.length).toBeGreaterThan(5);
    }
  });

  it('dados oficiais: nome fantasia, documento só com dígitos, sem telefone quando não há', () => {
    const dados = fo.dadosOficiaisDoFrete('org1', org, 'u1');
    expect(dados).toMatchObject({ organizacaoId: 'org1', publicadoPor: 'u1', tipoConta: 'b2b', empresaNome: 'X', empresaDocumento: '11222333000181' });
    expect(dados).not.toHaveProperty('clienteZap');
    expect(fo.dadosOficiaisDoFrete('org1', { razaoSocial: 'Só Razão' }, 'u1').empresaNome).toBe('Só Razão');
  });
});

describe('script de auditoria dos fretes antigos (só leitura)', async () => {
  const { classificar, lerArgumentos } = await import('../../scripts/auditar-fretes-organizacao.mjs');

  it('classifica sem alterar nada e recusa --confirmar', () => {
    const vinculos = new Map([['u1', new Set(['org_a'])], ['u2', new Set(['org_a', 'org_b'])]]);
    const fretes = [
      { id: 'f1', clienteId: 'u1', organizacaoId: 'org_a' },
      { id: 'f2', clienteId: 'u1' },
      { id: 'f3', clienteId: 'u2' },
      { id: 'f4', clienteId: 'u3' },
    ];
    const copia = JSON.stringify(fretes);
    const r = classificar(fretes, vinculos);
    expect(r).toMatchObject({ total: 4, comEmpresa: 1, antigos: 3, antigosSemEmpresa: 1 });
    expect(r.antigosDeUmaEmpresa).toEqual([{ freteId: 'f2', organizacaoId: 'org_a' }]);
    expect(r.antigosDeVariasEmpresas).toEqual([{ freteId: 'f3', organizacoes: 2 }]);
    expect(JSON.stringify(fretes)).toBe(copia);
    expect(() => lerArgumentos(['--projeto', 'demo-fretogo', '--confirmar'])).toThrow(/só de leitura/);
    expect(lerArgumentos(['--projeto', 'demo-fretogo', '--listar'])).toEqual({ projeto: 'demo-fretogo', listar: true });
  });
});
