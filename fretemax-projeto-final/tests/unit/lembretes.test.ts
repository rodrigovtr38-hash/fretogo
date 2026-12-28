// =========================================================
// NOME DO ARQUIVO: tests/unit/lembretes.test.ts
// CONT-3: regras puras dos lembretes (functions/lib/lembretes.js):
// quais avisos são devidos em cada momento, preferências e silêncio.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);
const l = require(path.resolve(__dirname, '../../functions/lib/lembretes.js'));

// Instante em São Paulo (UTC-3, sem horário de verão).
const sp = (data: string, hora: string) => Date.parse(`${data}T${hora}:00-03:00`);
const tipos = (itens: any[]) => itens.map(i => `${i.tipo}:${i.para}${i.dia ? `:${i.dia}` : ''}`).sort();

const confirmada = (termos: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  status: 'confirmada', vagaId: 'v1', profissionalUid: 'p1', perfil: { nome: 'Ana' }, vaga: { titulo: 'Descarga' },
  contratoDigital: { status: 'assinado', versao: 1, termos: { diasDaSemana: null, dias: 1, ...termos } },
  ...extra,
});

describe('lembretes devidos (CONT-3)', () => {
  const doisDias = confirmada({ inicio: '2027-01-04', fim: '2027-01-05', horario: { inicio: '07:00', fim: '16:00' } });

  it('véspera do primeiro dia só a partir das 18h; ponto de chegada nas 24 h antes', () => {
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-03', '17:59') }))).toEqual(['ponto_pendente:empresa']);
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-03', '18:00') }))).toEqual(['inicio_amanha:profissional:2027-01-04', 'ponto_pendente:empresa']);
    // Mais de 24 h antes: nada.
    expect(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-03', '06:59') })).toEqual([]);
    const ponto = l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-03', '20:00') }).find((i: any) => i.tipo === 'ponto_pendente');
    expect(ponto).toMatchObject({ exige: 'sem_ponto', porVaga: true, categoria: 'pendencias' });
  });

  it('turno: 2 h antes avisa o profissional; PIN para a empresa de 1 h antes a 1 h depois; cada dia com a própria chave', () => {
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-04', '05:00') }))).toEqual(['ponto_pendente:empresa', 'turno_em_breve:profissional:2027-01-04']);
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-04', '06:30') }))).toEqual(['pin_pendente:empresa:2027-01-04', 'ponto_pendente:empresa', 'turno_em_breve:profissional:2027-01-04']);
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-04', '07:30') }))).toEqual(['pin_pendente:empresa:2027-01-04']);
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-05', '06:00') }))).toEqual(['pin_pendente:empresa:2027-01-05', 'turno_em_breve:profissional:2027-01-05']);
    const turno = l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-05', '06:00') }).find((i: any) => i.tipo === 'turno_em_breve');
    expect(turno).toMatchObject({ chave: '2027-01-05', exige: 'sem_entrada', categoria: 'lembretes' });
  });

  it('saída pendente: de 1 h a 12 h depois do fim do turno, inclusive no turno que vira a noite', () => {
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-04', '16:59') }))).toEqual([]);
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-04', '17:00') }))).toEqual(['saida_pendente:profissional:2027-01-04']);
    expect(tipos(l.lembretesDevidos({ candidatura: doisDias, agora: sp('2027-01-05', '03:59') }))).toEqual(['saida_pendente:profissional:2027-01-04']);
    const noite = confirmada({ inicio: '2027-01-04', fim: '2027-01-04', horario: { inicio: '22:00', fim: '06:00' } });
    // Termina às 06:00 do dia 5: o aviso é do dia 4, às 07:00 do dia 5.
    expect(tipos(l.lembretesDevidos({ candidatura: noite, agora: sp('2027-01-05', '06:30') }))).toEqual([]);
    expect(tipos(l.lembretesDevidos({ candidatura: noite, agora: sp('2027-01-05', '07:00') }))).toEqual(['saida_pendente:profissional:2027-01-04']);
    // 20:30: o turno das 22:00 está a menos de 2 h; o PIN da empresa só a partir das 21:00.
    expect(tipos(l.lembretesDevidos({ candidatura: noite, agora: sp('2027-01-04', '20:30') }))).toEqual(['ponto_pendente:empresa', 'turno_em_breve:profissional:2027-01-04']);
    expect(tipos(l.lembretesDevidos({ candidatura: noite, agora: sp('2027-01-04', '21:00') }))).toEqual(['pin_pendente:empresa:2027-01-04', 'ponto_pendente:empresa', 'turno_em_breve:profissional:2027-01-04']);
  });

  it('dias da semana do contrato: fora deles, nenhum lembrete de turno', () => {
    // 2027-01-04 é segunda; contrato só às quartas.
    const quartas = confirmada({ inicio: '2027-01-04', fim: '2027-01-10', diasDaSemana: ['qua'], horario: { inicio: '07:00', fim: '16:00' } });
    expect(l.lembretesDevidos({ candidatura: quartas, agora: sp('2027-01-04', '06:00') })).toEqual([]);
    expect(tipos(l.lembretesDevidos({ candidatura: quartas, agora: sp('2027-01-06', '06:00') }))).toContain('turno_em_breve:profissional:2027-01-06');
  });

  it('contrato antigo sem termos usa a vaga gravada na candidatura; cancelado e concluído não recebem nada', () => {
    const antigo = { status: 'confirmada', vaga: { titulo: 'X', inicio: '2027-01-04', fim: '2027-01-04', turno: { inicio: '07:00', fim: '16:00' }, diasDaSemana: ['seg'] } };
    expect(tipos(l.lembretesDevidos({ candidatura: antigo, agora: sp('2027-01-04', '06:00') }))).toContain('turno_em_breve:profissional:2027-01-04');
    for (const status of ['concluida', 'cancelada', 'desistiu', 'enviada', 'recusada']) {
      expect(l.lembretesDevidos({ candidatura: { ...doisDias, status }, agora: sp('2027-01-04', '06:30') })).toEqual([]);
    }
  });

  it('assinatura: profissional nas 12 h finais do prazo; empresa 12 h depois de gerado', () => {
    const agora = sp('2027-01-03', '10:00');
    const aguardandoProf = { status: 'selecionada', vaga: { titulo: 'X' }, contratoDigital: { status: 'aguardando_profissional', versao: 2, expiraEm: agora + 11 * 3600_000 } };
    const [p] = l.lembretesDevidos({ candidatura: aguardandoProf, agora });
    expect(p).toMatchObject({ tipo: 'assinatura_profissional', para: 'profissional', chave: 'v2', categoria: 'assinaturas' });
    expect(p.corpo).toMatch(/até 03\/01 às 21:00/);
    expect(l.lembretesDevidos({ candidatura: { ...aguardandoProf, contratoDigital: { ...aguardandoProf.contratoDigital, expiraEm: agora + 13 * 3600_000 } }, agora })).toEqual([]);
    expect(l.lembretesDevidos({ candidatura: { ...aguardandoProf, contratoDigital: { ...aguardandoProf.contratoDigital, expiraEm: agora - 1 } }, agora })).toEqual([]);
    const aguardandoEmpresa = { status: 'selecionada', vaga: { titulo: 'X' }, contratoDigital: { status: 'aguardando_empresa', versao: 1, geradoEm: { toMillis: () => agora - 12 * 3600_000 } } };
    expect(tipos(l.lembretesDevidos({ candidatura: aguardandoEmpresa, agora }))).toEqual(['assinatura_empresa:empresa']);
    expect(l.lembretesDevidos({ candidatura: aguardandoEmpresa, agora: agora - 60_000 })).toEqual([]);
  });
});

describe('preferências e silêncio (CONT-3)', () => {
  it('padrão: tudo ligado, sem silêncio; campos inválidos voltam ao padrão', () => {
    expect(l.preferenciasDe(undefined)).toEqual({ lembretes: true, assinaturas: true, pendencias: true, silencio: { ativo: false, inicio: '22:00', fim: '07:00' } });
    expect(l.preferenciasDe({ lembretes: false, silencio: { ativo: true, inicio: '25:00', fim: '06:30' } }))
      .toEqual({ lembretes: false, assinaturas: true, pendencias: true, silencio: { ativo: true, inicio: '22:00', fim: '06:30' } });
  });

  it('validação recusa campo desconhecido, horário errado e silêncio de duração zero', () => {
    const ok = { lembretes: true, assinaturas: false, pendencias: true, silencio: { ativo: true, inicio: '22:00', fim: '07:00' } };
    expect(l.validarPreferencias(ok)).toEqual(ok);
    expect(() => l.validarPreferencias({ ...ok, marketing: true })).toThrow(/não permitido/);
    expect(() => l.validarPreferencias({ ...ok, lembretes: 'sim' })).toThrow(/ligar ou desligar/);
    expect(() => l.validarPreferencias({ ...ok, silencio: { ativo: true, inicio: '7h', fim: '08:00' } })).toThrow(/formato/);
    expect(() => l.validarPreferencias({ ...ok, silencio: { ativo: true, inicio: '08:00', fim: '08:00' } })).toThrow(/diferentes/);
    expect(() => l.validarPreferencias({ ...ok, silencio: { ativo: true, inicio: '22:00', fim: '07:00', x: 1 } })).toThrow(/não permitido/);
    expect(() => l.validarPreferencias(null)).toThrow(l.ErroLembretes);
  });

  it('silêncio que vira a noite e silêncio no mesmo dia', () => {
    const noite = { silencio: { ativo: true, inicio: '22:00', fim: '07:00' } };
    expect(l.emSilencio(noite, '23:30')).toBe(true);
    expect(l.emSilencio(noite, '06:59')).toBe(true);
    expect(l.emSilencio(noite, '07:00')).toBe(false);
    expect(l.emSilencio(noite, '21:59')).toBe(false);
    const almoco = { silencio: { ativo: true, inicio: '12:00', fim: '13:30' } };
    expect(l.emSilencio(almoco, '12:45')).toBe(true);
    expect(l.emSilencio(almoco, '13:30')).toBe(false);
    expect(l.emSilencio({ silencio: { ...noite.silencio, ativo: false } }, '23:30')).toBe(false);
  });

  it('id do "já enviado" é estável e sem caracteres especiais', () => {
    expect(l.idEnviado({ destinatario: 'u1', tipo: 'turno_em_breve', referencia: 'v1_p1', chave: '2027-01-04' })).toBe('u1_turno_em_breve_v1_p1_2027-01-04');
    expect(l.idEnviado({ destinatario: 'u/1', tipo: 't', referencia: 'a b', chave: 'c' })).toBe('u-1_t_a-b_c');
  });
});
