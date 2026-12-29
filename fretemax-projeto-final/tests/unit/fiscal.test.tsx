// @vitest-environment jsdom
// =========================================================
// CONT-4: documento fiscal.
// - Cópia das regras (src/lib/fiscal.ts × functions/lib/fiscal.js).
// - Componente DocumentoFiscal: o profissional envia o PDF e vê a recusa; a
//   empresa confere ou recusa com motivo; quem não pode conferir só consulta.
// O servidor de verdade: tests/integracao/fiscal.test.ts.
// =========================================================

import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRequire } from 'module';
import path from 'path';

import * as app from '../../src/lib/fiscal';
import { lerItemContrato, situacaoDoContrato } from '../../src/lib/contrato';
import { ContratosContexto } from '../../src/context/contratosContexto';
import DocumentoFiscal from '../../src/components/contratos/DocumentoFiscal';

const require = createRequire(import.meta.url);
const servidor = require(path.resolve(__dirname, '../../functions/lib/fiscal.js'));

afterEach(cleanup);

describe('cópia das regras fiscais (app × servidor)', () => {
  it('mesmos tipos, estados, limites e aviso', () => {
    expect(app.TIPOS_DOCUMENTO).toEqual(servidor.TIPOS_DOCUMENTO);
    expect(app.TIPOS_POR_MODALIDADE).toEqual(servidor.TIPOS_POR_MODALIDADE);
    expect([...app.ESTADOS_DOCUMENTO]).toEqual([...servidor.ESTADOS_DOCUMENTO]);
    expect(app.TAMANHO_MAXIMO_BYTES).toBe(servidor.TAMANHO_MAXIMO_BYTES);
    expect([app.MOTIVO_MIN, app.MOTIVO_MAX, app.NUMERO_MAX]).toEqual([servidor.MOTIVO_MIN, servidor.MOTIVO_MAX, servidor.NUMERO_MAX]);
    expect(app.AVISO_CONFERENCIA).toBe(servidor.AVISO_CONFERENCIA);
  });

  it('mesma situação fiscal em todos os casos', () => {
    const casos = [
      null, {}, { status: 'confirmada' }, { status: 'concluida' }, { status: 'concluida', documentoFiscal: null },
      ...['em_conferencia', 'conferido', 'recusado', 'inventado'].map(s => ({ status: 'concluida', documentoFiscal: { status: s } })),
      { status: 'confirmada', documentoFiscal: { status: 'conferido' } },
    ];
    for (const c of casos) expect(app.situacaoFiscal(c as any), JSON.stringify(c)).toBe(servidor.situacaoFiscal(c));
  });
});

describe('regras do servidor (puras)', () => {
  const pdf = Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
  it('não exige MEI nem CNPJ: os tipos são NFS-e, RPA ou outro, nas duas modalidades', () => {
    for (const m of ['ajudante', 'motorista']) expect(servidor.TIPOS_POR_MODALIDADE[m]).toEqual(['nfse', 'rpa', 'outro']);
    expect(Object.keys(servidor.TIPOS_POR_MODALIDADE)).not.toContain('transportador');
    expect(() => servidor.validarEnvio({ tipo: 'nfse', arquivo: pdf }, 'transportador')).toThrow(/não usa documento fiscal/);
  });
  it('valida PDF, tipo, número e campos desconhecidos', () => {
    expect(servidor.validarEnvio({ tipo: 'rpa', arquivo: pdf, numero: ' 12/A ' }, 'ajudante')).toMatchObject({ tipo: 'rpa', numero: '12/A' });
    expect(() => servidor.validarEnvio({ tipo: 'rpa', arquivo: Buffer.from('oi').toString('base64') }, 'ajudante')).toThrow(/PDF/);
    expect(() => servidor.validarEnvio({ tipo: 'rpa', arquivo: pdf, numero: '<script>' }, 'ajudante')).toThrow(/Número/);
    expect(() => servidor.validarEnvio({ tipo: 'rpa', arquivo: pdf, tributo: 1 }, 'ajudante')).toThrow(/não reconhecido/);
  });
  it('decisão: conferir sem motivo; recusar exige motivo; versão antiga é recusada', () => {
    expect(servidor.validarDecisao({ decisao: 'conferir' })).toEqual({ decisao: 'conferir', motivo: null });
    expect(() => servidor.validarDecisao({ decisao: 'recusar', motivo: 'ok' })).toThrow(/motivo/);
    expect(() => servidor.validarDecisao({ decisao: 'aprovar_pagamento' })).toThrow(/Decisão inválida/);
    const cand = { status: 'concluida', documentoFiscal: { status: 'em_conferencia', versao: 2 } };
    expect(servidor.motivoDecisaoRecusada(cand, 1)).toMatch(/outro documento/);
    expect(servidor.motivoDecisaoRecusada(cand, 2)).toBeNull();
  });
  it('nome do arquivo segue o padrão guardado na exclusão de conta', () => {
    const c = servidor.caminhoDoDocumento('v1', 'u1', 3, 'a'.repeat(64));
    expect(c).toBe(`contratos/v1/u1/fiscal-v3-${'a'.repeat(12)}.pdf`);
    expect(servidor.PADRAO_ARQUIVO_FISCAL.test(c)).toBe(true);
  });
});

describe('histórico mostra a pendência fiscal', () => {
  const base = { vagaId: 'v1', profissionalUid: 'u', organizacaoId: 'o', status: 'concluida', vaga: { titulo: 'T', inicio: '2027-01-01', fim: '2027-01-02' } };
  it('concluído sem documento: "Documento fiscal pendente"; conferido: sem aviso', () => {
    const pend = lerItemContrato(base)!;
    expect(pend.fiscal).toBe('aguardando_envio');
    expect(situacaoDoContrato(pend, 'profissional')).toMatch(/Documento fiscal pendente\.$/);
    const ok = lerItemContrato({ ...base, documentoFiscal: { status: 'conferido' } })!;
    expect(situacaoDoContrato(ok, 'empresa')).not.toMatch(/Documento/);
    expect(lerItemContrato({ ...base, status: 'confirmada' })!.fiscal).toBe('nao_se_aplica');
  });
});

describe('componente DocumentoFiscal', () => {
  const versao = (extra = {}) => ({ versao: 1, tipo: 'nfse', numero: '77', hash: 'h', status: 'em_conferencia', enviadoEm: Date.UTC(2027, 0, 5, 15), decididoEm: null, motivo: null, ...extra });
  const montar = (servicos: Record<string, any>, props: Partial<Parameters<typeof DocumentoFiscal>[0]> = {}) => render(
    <ContratosContexto.Provider value={servicos as any}>
      <DocumentoFiscal vagaId="v1" papel="profissional" tipoVaga="ajudante" {...props} />
    </ContratosContexto.Provider>,
  );

  it('contrato não concluído: nada aparece', async () => {
    const ler = vi.fn().mockResolvedValue({ situacao: 'nao_se_aplica', versoes: [], pdf: null });
    const { container } = montar({ lerDocumentoFiscal: ler });
    await waitFor(() => expect(ler).toHaveBeenCalled());
    await waitFor(() => expect(container.textContent).toBe(''));
  });

  it('profissional: pendência, recusa no aparelho de arquivo que não é PDF, envio real do PDF', async () => {
    const ler = vi.fn().mockResolvedValue({ situacao: 'aguardando_envio', versoes: [], pdf: null });
    const enviar = vi.fn().mockResolvedValue(undefined);
    montar({ lerDocumentoFiscal: ler, enviarDocumentoFiscal: enviar });
    expect(await screen.findByText('Envie o documento fiscal deste contrato.')).toBeTruthy();
    expect(screen.getByText(/não emite notas, não calcula tributos e não libera pagamento/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento fiscal/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/tipo do documento/);
    fireEvent.click(screen.getByLabelText('Recibo de pagamento a autônomo (RPA)'));
    const campo = screen.getByLabelText(/Arquivo PDF/) as HTMLInputElement;
    fireEvent.change(campo, { target: { files: [new File(['oi'], 'foto.jpg', { type: 'image/jpeg' })] } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento fiscal/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/precisa ser um PDF/);
    expect(enviar).not.toHaveBeenCalled();
    const arquivo = new File(['%PDF-1.4'], 'nota.pdf', { type: 'application/pdf' });
    fireEvent.change(campo, { target: { files: [arquivo] } });
    fireEvent.change(screen.getByLabelText(/Número do documento/), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar documento fiscal/ }));
    await waitFor(() => expect(enviar).toHaveBeenCalledWith({ vagaId: 'v1', tipo: 'rpa', numero: '123', arquivo }));
    expect(await screen.findByText(/A empresa foi avisada/)).toBeTruthy();
  });

  it('profissional: recusa mostra o motivo e permite novo envio', async () => {
    montar({ lerDocumentoFiscal: vi.fn().mockResolvedValue({ situacao: 'recusado', versoes: [versao({ status: 'recusado', motivo: 'CNPJ errado.' })], pdf: null }) });
    expect(await screen.findByText(/CNPJ errado\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Enviar documento fiscal/ })).toBeTruthy();
  });

  it('profissional: em conferência não deixa enviar de novo', async () => {
    montar({ lerDocumentoFiscal: vi.fn().mockResolvedValue({ situacao: 'em_conferencia', versoes: [versao()], pdf: null }) });
    expect(await screen.findByText('Documento enviado. A empresa vai conferir.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Enviar documento fiscal/ })).toBeNull();
  });

  it('empresa: confere a versão mostrada e recusa só com motivo', async () => {
    const conferir = vi.fn().mockResolvedValue(undefined);
    const ler = vi.fn().mockResolvedValue({ situacao: 'em_conferencia', versoes: [versao()], pdf: null });
    montar({ lerDocumentoFiscal: ler, conferirDocumentoFiscal: conferir }, { papel: 'empresa', uid: 'u_aj', podeConferir: true });
    expect(await screen.findByText(/nº 77 · versão 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recusar' }));
    const confirmar = screen.getByRole('button', { name: 'Confirmar recusa' }) as HTMLButtonElement;
    expect(confirmar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motivo da recusa/), { target: { value: 'Tomador errado.' } });
    fireEvent.click(confirmar);
    await waitFor(() => expect(conferir).toHaveBeenCalledWith({ vagaId: 'v1', uid: 'u_aj', versao: 1, decisao: 'recusar', motivo: 'Tomador errado.' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como conferido' }));
    await waitFor(() => expect(conferir).toHaveBeenLastCalledWith({ vagaId: 'v1', uid: 'u_aj', versao: 1, decisao: 'conferir' }));
  });

  it('empresa sem permissão só consulta', async () => {
    montar({ lerDocumentoFiscal: vi.fn().mockResolvedValue({ situacao: 'em_conferencia', versoes: [versao()], pdf: null }) }, { papel: 'empresa', uid: 'u', podeConferir: false });
    expect(await screen.findByRole('button', { name: /Ver documento enviado/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Marcar como conferido' })).toBeNull();
  });

  it('falha ao ler não quebra a tela', async () => {
    montar({ lerDocumentoFiscal: vi.fn().mockRejectedValue(new Error('Sem conexão.')) });
    expect((await screen.findByRole('alert')).textContent).toMatch(/Não foi possível concluir agora/);
  });
});
