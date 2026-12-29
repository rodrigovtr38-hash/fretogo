// =========================================================
// CONT-1: regras puras do contrato digital (functions/lib/contrato-digital.js)
// e o PDF (functions/lib/contrato-pdf.js), sem Firebase.
// =========================================================
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const req = createRequire(path.resolve(__dirname, '../../functions/index.js'));
const cd = req('./lib/contrato-digital');
const { gerarPdfContrato, quebrar, paraWinAnsi } = req('./lib/contrato-pdf');

const VAGA = {
  tipo: 'ajudante', titulo: 'Descarga no CD', descricao: 'Descarga e conferência.', organizacaoId: 'org1',
  funcoes: ['carga_descarga'], cidade: 'Campinas', uf: 'SP', quantidade: 2,
  inicio: '2027-01-04', fim: '2027-01-10', diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex'],
  turno: { inicio: '07:00', fim: '16:00' }, alimentacao: 'nao_fornecida', transporte: 'vale_transporte',
  epis: ['bota', 'luva'], episFornecidos: true, requisitos: 'Experiência.',
  remuneracao: { valorDiaria: 150, porProfissional: 750, totalEstimado: 1500, cobranca: 'nenhuma' },
};
const dados = (extra: Record<string, unknown> = {}) => cd.montarDadosDoContrato({
  vaga: VAGA,
  organizacao: { razaoSocial: 'Empresa Fictícia Ltda', documento: '11222333000181', tipoDocumento: 'cnpj' },
  privado: { endereco: 'Rua Fictícia, 100' },
  profissional: { uid: 'aj1', nome: 'Pessoa Teste', cpf: '52998224725' },
  numero: cd.numeroDoContrato('v1', 'aj1', '2027'), versao: 1, geradoEm: '2027-01-01T10:00:00-03:00',
  termos: cd.termosDaVaga(VAGA),
  ...extra,
});

describe('contrato digital: termos e documento', () => {
  it('termos vêm da vaga e contam só os dias de trabalho', () => {
    const t = cd.termosDaVaga(VAGA);
    expect(t).toEqual({ inicio: '2027-01-04', fim: '2027-01-10', diasDaSemana: ['seg', 'ter', 'qua', 'qui', 'sex'], horario: { inicio: '07:00', fim: '16:00' }, dias: 5 });
    expect(cd.datasDeTrabalho(t)).toEqual(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
    // O contrato em vigor manda sobre a vaga (aditivo muda os termos, não a vaga).
    const cand = { contratoDigital: { termos: { ...t, fim: '2027-01-11', dias: 6 } } };
    expect(cd.termosEmVigor(VAGA, cand).dias).toBe(6);
    expect(cd.vagaComTermos(VAGA, cand)).toMatchObject({ inicio: '2027-01-04', fim: '2027-01-11', turno: { inicio: '07:00', fim: '16:00' } });
    expect(cd.termosEmVigor(VAGA, {}).dias).toBe(5);
  });

  it('número estável e único por vaga e pessoa', () => {
    expect(cd.numeroDoContrato('v1', 'aj1', '2027')).toBe(cd.numeroDoContrato('v1', 'aj1', '2027'));
    expect(cd.numeroDoContrato('v1', 'aj1', '2027')).not.toBe(cd.numeroDoContrato('v1', 'aj2', '2027'));
    expect(cd.numeroDoContrato('v1', 'aj1', '2027')).toMatch(/^FG-2027-[0-9A-F]{8}$/);
  });

  it('documento tem todas as cláusulas pedidas, com valores e marmita, sem promessa de cobrança', () => {
    const d = dados();
    expect(d.remuneracao).toEqual({ valorDiaria: 150, totalPrevisto: 750 });
    const doc = cd.documentoDoContrato(d);
    const texto = JSON.stringify(doc);
    for (const trecho of ['Empresa Fictícia Ltda', '11.222.333/0001-81', '529.982.247-25', '04/01/2027', '10/01/2027', '07:00 às 16:00',
      'CNPJ 11.222.333/0001-81', 'R$ 150,00', 'R$ 750,00', 'marmita', 'bota, luva', 'Rua Fictícia, 100', 'Carga e descarga', 'validação jurídica']) {
      expect(texto).toContain(trecho);
    }
    expect(doc.secoes.length).toBeGreaterThanOrEqual(14);
    expect(texto).not.toMatch(/taxa do FRETOGO de \d/);
  });

  it('PDF válido, com acentos, determinístico; muda de hash quando o conteúdo muda', () => {
    const a = gerarPdfContrato(cd.documentoDoContrato(dados()));
    const b = gerarPdfContrato(cd.documentoDoContrato(dados()));
    expect(a.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
    expect(a.subarray(-6).toString('latin1')).toContain('%%EOF');
    expect(cd.hashDe(a)).toBe(cd.hashDe(b));
    const c = gerarPdfContrato(cd.documentoDoContrato(dados({ valorDiaria: 151 })));
    expect(cd.hashDe(c)).not.toBe(cd.hashDe(a));
    // Caracteres fora do WinAnsi viram '?', sem quebrar o arquivo.
    expect(paraWinAnsi('ok ✓')).not.toContain('✓');
    expect(quebrar('palavra '.repeat(40), 11, 200).length).toBeGreaterThan(1);
  });

  it('prazo de assinatura: 48 h, nunca depois do início e nunca menos de 2 h', () => {
    const agora = Date.parse('2027-01-01T10:00:00-03:00');
    expect(cd.prazoParaAssinar(agora, cd.termosDaVaga(VAGA))).toBe(agora + cd.PRAZO_ASSINATURA_MS);
    const amanha = { ...cd.termosDaVaga(VAGA), inicio: '2027-01-02', horario: { inicio: '07:00', fim: '16:00' } };
    expect(cd.prazoParaAssinar(agora, amanha)).toBe(Date.parse('2027-01-02T07:00:00-03:00'));
    const jaComecou = { ...amanha, inicio: '2027-01-01', horario: { inicio: '06:00', fim: '16:00' } };
    expect(cd.prazoParaAssinar(agora, jaComecou)).toBe(agora + 2 * 3600 * 1000);
  });
});

describe('contrato digital: agenda', () => {
  const t = (inicio: string, fim: string, h1: string, h2: string, dias: string[] | null = null) =>
    ({ inicio, fim, diasDaSemana: dias, horario: { inicio: h1, fim: h2 }, dias: 1 });
  it('conflito por data e horário, inclusive jornada que vira a noite', () => {
    expect(cd.conflitoDeAgenda(t('2027-01-04', '2027-01-08', '07:00', '16:00'), t('2027-01-08', '2027-01-09', '15:00', '20:00'))).toBe('2027-01-08');
    expect(cd.conflitoDeAgenda(t('2027-01-04', '2027-01-08', '07:00', '16:00'), t('2027-01-04', '2027-01-08', '18:00', '07:00'))).toBeNull();
    expect(cd.conflitoDeAgenda(t('2027-01-04', '2027-01-04', '22:00', '06:00'), t('2027-01-05', '2027-01-05', '05:00', '10:00'))).toBe('2027-01-05');
    expect(cd.conflitoDeAgenda(t('2027-01-04', '2027-01-08', '07:00', '16:00'), t('2027-01-11', '2027-01-15', '07:00', '16:00'))).toBeNull();
    // Mesmo período, dias da semana diferentes: sem conflito.
    expect(cd.conflitoDeAgenda(t('2027-01-04', '2027-01-10', '07:00', '16:00', ['seg', 'qua']), t('2027-01-04', '2027-01-10', '07:00', '16:00', ['ter', 'qui']))).toBeNull();
  });
  it('limite de 10 contratos ativos e mensagem de conflito', () => {
    const novo = t('2027-02-01', '2027-02-01', '07:00', '16:00');
    const dez = Array.from({ length: 10 }, (_, i) => ({ termos: t(`2027-03-${String(10 + i).padStart(2, '0')}`, `2027-03-${String(10 + i).padStart(2, '0')}`, '07:00', '16:00'), titulo: null }));
    expect(cd.motivoAgendaRecusada(novo, dez)).toMatch(/10 contratos ativos/);
    expect(cd.motivoAgendaRecusada(novo, dez.slice(0, 9))).toBeNull();
    expect(cd.motivoAgendaRecusada(novo, [{ termos: novo, titulo: 'Outro' }])).toMatch(/01\/02\/2027.*Outro/);
  });
});

describe('contrato digital: aditivo e conclusão', () => {
  const atual = { termos: cd.termosDaVaga(VAGA), valorDiaria: 150, endereco: 'Rua Fictícia, 100', funcoes: ['carga_descarga'] };
  const ctx = { tipo: 'ajudante', hoje: '2027-01-05', ultimoDiaTrabalhado: '2027-01-04' };
  it('aditivo pede justificativa, recusa campo desconhecido, nada mudou e data no passado', () => {
    expect(() => cd.validarAditivo({ valorDiaria: 180 }, atual, ctx)).toThrow(/motivo do aditivo/);
    expect(() => cd.validarAditivo({ taxa: 1, justificativa: 'Algum motivo aqui.' }, atual, ctx)).toThrow(cd.ErroContratoDigital);
    expect(() => cd.validarAditivo({ valorDiaria: 150, justificativa: 'Algum motivo aqui.' }, atual, ctx)).toThrow(/Nada mudou/);
    expect(() => cd.validarAditivo({ fim: '2027-01-03', justificativa: 'Algum motivo aqui.' }, atual, ctx)).toThrow();
    // Motorista não tem diária no contrato.
    // E5-1: motorista só muda a diária se o contrato tiver diária registrada.
    expect(() => cd.validarAditivo({ valorDiaria: 180, justificativa: 'Algum motivo aqui.' }, { ...atual, valorDiaria: null }, { ...ctx, tipo: 'motorista' })).toThrow(/não é registrado/);
    expect(cd.validarAditivo({ valorDiaria: 180, justificativa: 'Algum motivo aqui.' }, atual, { ...ctx, tipo: 'motorista' }).valorDiaria).toBe(180);
    const m = cd.validarAditivo({ valorDiaria: 180, fim: '2027-01-11', justificativa: 'Mais um dia e reajuste.' }, atual, ctx);
    expect(m.diferencas.map((d: any) => d.campo)).toEqual(['valorDiaria', 'fim']);
    expect(m.termos.dias).toBe(6);
    expect(m.valorDiaria).toBe(180);
  });
  it('conclusão: todos os dias, ou exceção justificada', () => {
    const termos = { ...cd.termosDaVaga(VAGA) };
    const c = (completos: number, status = 'confirmada') => ({ status, presenca: { dias: completos, completos } });
    expect(cd.motivoConclusaoRecusada(null, termos)).toMatch(/não encontrada/);
    expect(cd.motivoConclusaoRecusada(c(5, 'selecionada'), termos)).toMatch(/confirmou o serviço/);
    expect(cd.motivoConclusaoRecusada(c(0), termos)).toMatch(/nenhum dia/);
    expect(cd.motivoConclusaoRecusada(c(3), termos)).toMatch(/Faltam 2 de 5/);
    expect(cd.motivoConclusaoRecusada(c(3), termos, { justificativa: 'curta' })).toMatch(/justificativa/);
    expect(cd.motivoConclusaoRecusada(c(3), termos, { justificativa: 'Chuva forte suspendeu dois dias.' })).toBeNull();
    expect(cd.motivoConclusaoRecusada(c(5), termos)).toBeNull();
    expect(cd.motivoConclusaoRecusada(c(5, 'concluida'), termos)).toMatch(/já foi concluída/);
  });
});
