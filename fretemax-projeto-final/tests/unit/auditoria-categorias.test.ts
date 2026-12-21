import { describe, expect, it } from 'vitest';

describe('script de auditoria das categorias dos motoristas (só leitura)', async () => {
  const { classificar, lerArgumentos, rotuloSeguro } = await import('../../scripts/auditar-categorias-motoristas.mjs');

  it('conta só os aprovados fora da tabela do servidor, sem alterar os dados', () => {
    const cadastros = [
      { id: 'm1', status: 'aprovado', categoria: 'Truck ' },
      { id: 'm2', status: 'aprovado', categoria: 'utilitário' },
      { id: 'm3', status: 'aprovado', categoria: 'carreta_ls' },
      { id: 'm4', status: 'aprovado', categoria: '' },
      { id: 'm5', status: 'aprovado', categoria: 'van' },
      { id: 'm6', status: 'aprovado' },
      { id: 'm7', status: 'pendente', categoria: 'van' },
      { id: 'm8', status: 'rejeitado', categoria: 'moto' },
      { id: 'm9' },
    ];
    const copia = JSON.stringify(cadastros);
    const r = classificar(cadastros);
    expect(r.total).toBe(9);
    expect(r.porStatus).toEqual({ aprovado: 6, pendente: 1, rejeitado: 1, '(sem status)': 1 });
    expect(r.aprovadosPorCategoria).toEqual({ truck: 1, utilitario: 1, carreta_ls: 1, '(vazia)': 2, '(fora da tabela)': 1 });
    expect(r.bloqueados).toEqual([
      { id: 'm4', categoria: '(vazia)' },
      { id: 'm5', categoria: '(fora da tabela)' },
      { id: 'm6', categoria: '(vazia)' },
    ]);
    expect(JSON.stringify(cadastros)).toBe(copia);
  });

  it('aceita as sete categorias e os nomes antigos equivalentes', () => {
    const nomes = ['moto', 'carro', 'carro_pequeno', 'utilitarios', 'utilitario', 'toco', 'truck', 'carreta', 'carreta_ls', 'bitrem', 'bi_trem_cegonha'];
    const r = classificar(nomes.map((categoria, i) => ({ id: `m${i}`, status: 'aprovado', categoria })));
    expect(r.bloqueados).toEqual([]);
  });

  it('nunca imprime texto livre que pareça dado pessoal', () => {
    expect(rotuloSeguro('truck')).toBe('truck');
    expect(rotuloSeguro('')).toBe('(vazia)');
    expect(rotuloSeguro('van')).toBe('(fora da tabela)');
    expect(rotuloSeguro('joao 11999998888')).toBe('(fora da tabela)');
    expect(rotuloSeguro('fulano@exemplo.com')).toBe('(fora da tabela)');
    const r = classificar([{ id: 'm1', status: 'aprovado', categoria: '123.456.789-00' }]);
    expect(r.bloqueados).toEqual([{ id: 'm1', categoria: '(fora da tabela)' }]);
    expect(JSON.stringify(r)).not.toContain('123.456');
  });

  it('recusa --confirmar e exige o projeto', () => {
    expect(() => lerArgumentos(['--projeto', 'demo-fretogo', '--confirmar'])).toThrow(/só de leitura/);
    expect(() => lerArgumentos([])).toThrow(/--projeto/);
    expect(() => lerArgumentos(['--projeto', 'outro-projeto'])).toThrow(/Projeto desconhecido/);
    expect(lerArgumentos(['--projeto', 'fretemax-4b257'])).toEqual({ projeto: 'fretemax-4b257', listar: false });
    expect(lerArgumentos(['--projeto', 'demo-fretogo', '--listar'])).toEqual({ projeto: 'demo-fretogo', listar: true });
  });
});
