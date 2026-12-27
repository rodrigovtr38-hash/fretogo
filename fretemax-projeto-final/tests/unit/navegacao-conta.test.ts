// Etapa UX-3: menu inferior por atividade, selo FTI só nas telas antigas e
// ordem das opções do /inicio (src/lib/navegacaoConta.ts e src/lib/conta.ts).
import { describe, it, expect } from 'vitest';

import { menuDaArea, mostrarSeloFTI } from '../../src/lib/navegacaoConta';
import { separarGruposDoInicio, type GrupoInicio } from '../../src/lib/conta';

const destinos = (caminho: string) => menuDaArea(caminho)?.itens.map(i => i.para) ?? null;

describe('menu inferior por atividade', () => {
  it('ajudante: só serviços e o perfil de prestador, nunca vagas de motorista', () => {
    for (const c of ['/vagas/ajudante', '/perfil/prestador', '/vagas/ajudante/', '/vagas/ajudante/contrato/v1', '/vagas/ajudante/contratos']) {
      expect(destinos(c)).toEqual(['/inicio', '/vagas/ajudante', '/perfil/prestador']);
    }
  });

  it('motorista sem veículo: só vagas de motorista e o cadastro dele', () => {
    for (const c of ['/vagas/motorista', '/perfil/motorista-sem-veiculo', '/vagas/motorista/contrato/v1', '/vagas/motorista/contratos']) {
      expect(destinos(c)).toEqual(['/inicio', '/vagas/motorista', '/perfil/motorista-sem-veiculo']);
    }
  });

  it('motorista de frota: as frotas em que dirige', () => {
    expect(destinos('/perfil/frotas')).toEqual(['/inicio', '/perfil/frotas']);
  });

  it('empresa: painel, publicar e equipe da própria empresa, em qualquer tela dela', () => {
    const esperado = ['/inicio', '/empresa/org_1', '/empresa/org_1/publicar', '/empresa/org_1/contratos', '/empresa/org_1/equipe'];
    for (const c of ['/empresa/org_1', '/empresa/org_1/frota', '/empresa/org_1/ajudantes', '/empresa/org_1/vagas', '/empresa/org_1/contratos']) {
      expect(destinos(c)).toEqual(esperado);
    }
  });

  it('o identificador da empresa vai codificado no link', () => {
    expect(destinos('/empresa/a%20b')?.[1]).toBe('/empresa/a%20b');
  });

  it('telas sem menu: /inicio, lista de empresas, cadastro de empresa e login', () => {
    for (const c of ['/inicio', '/empresa', '/empresa/nova', '/entrar', '/', '/cliente', '/motorista', '/admin']) {
      expect(menuDaArea(c)).toBeNull();
    }
  });

  it('nenhum menu tem mais de 5 itens e todos começam pelo Início', () => {
    for (const c of ['/vagas/ajudante', '/vagas/motorista', '/perfil/frotas', '/empresa/x']) {
      const itens = menuDaArea(c)!.itens;
      expect(itens.length).toBeLessThanOrEqual(5);
      expect(itens[0].para).toBe('/inicio');
    }
  });
});

describe('selo FTI (não abre nada)', () => {
  it('continua só nas telas antigas', () => {
    for (const c of ['/cliente', '/cliente/', '/motorista', '/admin']) expect(mostrarSeloFTI(c)).toBe(true);
  });

  it('sai das páginas públicas e das áreas novas', () => {
    for (const c of ['/', '/fretes', '/servicos', '/inicio', '/entrar', '/empresa/x', '/vagas/ajudante', '/perfil/prestador', '/motoristas', '/clientes']) {
      expect(mostrarSeloFTI(c)).toBe(false);
    }
  });
});

const grupo = (id: string, acoes = 1): GrupoInicio => ({
  id, titulo: id, descricao: '', aviso: null,
  acoes: Array.from({ length: acoes }, (_, i) => ({ id: `${id}_${i}`, rotulo: 'x', destino: '/inicio', situacao: 'disponivel' as const })),
});

describe('ordem do /inicio', () => {
  it('atividades primeiro; contratar e ativar atividades em "Outras opções"', () => {
    const r = separarGruposDoInicio([grupo('servicos_prestador'), grupo('contratar_frete'), grupo('habilitar'), grupo('torre')]);
    expect(r.principais.map(g => g.id)).toEqual(['servicos_prestador', 'torre']);
    expect(r.outros.map(g => g.id)).toEqual(['contratar_frete', 'habilitar']);
  });

  it('conta nova, sem atividade: tudo aberto', () => {
    const r = separarGruposDoInicio([grupo('contratar_frete'), grupo('habilitar')]);
    expect(r.principais.map(g => g.id)).toEqual(['contratar_frete', 'habilitar']);
    expect(r.outros).toEqual([]);
  });

  it('grupo sem nenhuma ação não aparece', () => {
    const r = separarGruposDoInicio([grupo('empresa:org_1'), grupo('habilitar', 0)]);
    expect(r.principais.map(g => g.id)).toEqual(['empresa:org_1']);
    expect(r.outros).toEqual([]);
  });
});
