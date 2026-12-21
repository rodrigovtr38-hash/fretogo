// =========================================================
// Etapa 1.1: regras puras do cadastro único (functions/lib/cadastro-regras.js).
// Sem emulador e sem rede.
// =========================================================

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);
const r = require(path.resolve(__dirname, '../../functions/lib/cadastro-regras.js'));

// Documentos sintéticos com dígitos verificadores válidos (não pertencem a ninguém).
const CPF_VALIDO = '52998224725';
const CNPJ_VALIDO = '11222333000181';

const perfilBase = () => ({
  funcoes: ['carga_descarga'],
  regiao: { cidade: 'Campinas', uf: 'sp', lat: -22.9, lng: -47.06 },
  raioKm: 30,
  disponibilidade: { seg: [{ inicio: '08:00', fim: '17:00' }] },
  preferencias: { transporte: 'publico', alimentacao: 'indiferente' },
});

describe('documentos', () => {
  it('valida CPF e CNPJ pelos dígitos verificadores', () => {
    expect(r.cpfValido(CPF_VALIDO)).toBe(true);
    expect(r.cpfValido('529.982.247-25')).toBe(true);
    expect(r.cpfValido('52998224724')).toBe(false);
    expect(r.cpfValido('11111111111')).toBe(false);
    expect(r.cnpjValido(CNPJ_VALIDO)).toBe(true);
    expect(r.cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(r.cnpjValido('11222333000182')).toBe(false);
    expect(r.cnpjValido('00000000000000')).toBe(false);
  });

  it('organização aceita CNPJ ou CPF (autônomo), nunca outro tipo', () => {
    expect(r.validarDocumentoOrganizacao('CNPJ', '11.222.333/0001-81')).toBe(CNPJ_VALIDO);
    expect(r.validarDocumentoOrganizacao('CPF', CPF_VALIDO)).toBe(CPF_VALIDO);
    expect(() => r.validarDocumentoOrganizacao('RG', '123')).toThrow(r.ErroValidacao);
    expect(() => r.validarDocumentoOrganizacao('CNPJ', CPF_VALIDO)).toThrow(r.ErroValidacao);
  });

  it('telefone exige DDD e aceita o prefixo 55', () => {
    expect(r.validarTelefone('(11) 98888-7777')).toBe('11988887777');
    expect(r.validarTelefone('+55 11 98888-7777')).toBe('11988887777');
    expect(() => r.validarTelefone('98888-7777')).toThrow(r.ErroValidacao);
  });
});

describe('validarDadosOrganizacao', () => {
  const criacao = () => ({
    razaoSocial: 'Empresa Teste Ltda',
    tipoDocumento: 'CNPJ',
    documento: CNPJ_VALIDO,
    telefone: '11988887777',
    papeis: { contratante: true },
    modulos: { fretes: true, servicos: true },
  });

  it('a mesma conta pode ser contratante e prestadora, com Fretes e Serviços', () => {
    const d = r.validarDadosOrganizacao({ ...criacao(), papeis: { contratante: true, prestadora: true } }, { criacao: true });
    expect(d.papeis).toEqual({ contratante: true, prestadora: true });
    expect(d.modulos).toEqual({ fretes: true, servicos: true });
  });

  it('exige ao menos um papel e um módulo', () => {
    expect(() => r.validarDadosOrganizacao({ ...criacao(), papeis: {} }, { criacao: true })).toThrow(/contratante/);
    expect(() => r.validarDadosOrganizacao({ ...criacao(), modulos: { fretes: false } }, { criacao: true })).toThrow(/Fretes/);
  });

  it('rejeita campos administrativos vindos do cliente', () => {
    for (const campo of ['verificacao', 'criadoPor', 'status', 'membros']) {
      expect(() => r.validarDadosOrganizacao({ ...criacao(), [campo]: 'x' }, { criacao: true })).toThrow(r.ErroValidacao);
    }
  });

  it('o documento não muda depois de criado', () => {
    expect(() => r.validarDadosOrganizacao({ documento: CNPJ_VALIDO })).toThrow(/não permitido/);
    expect(r.validarDadosOrganizacao({ nomeFantasia: 'Nova' })).toEqual({ nomeFantasia: 'Nova' });
  });
});

describe('validarPerfilPrestador', () => {
  it('aceita autônomo sem CPF e sem CNPJ', () => {
    const p = r.validarPerfilPrestador(perfilBase());
    expect(p.vinculo).toEqual({ tipo: 'autonomo' });
    expect(p.cpf).toBeNull();
    expect(p.regiao.uf).toBe('SP');
    expect(p.disponibilidade.ter).toEqual([]);
  });

  it('valida raio, funções, preferências, horários e CPF', () => {
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), raioKm: 0 })).toThrow(/Raio/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), raioKm: 201 })).toThrow(/Raio/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), funcoes: ['astronauta'] })).toThrow(/Função/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), preferencias: { transporte: 'jato', alimentacao: 'propria' } })).toThrow(/transporte/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), disponibilidade: { seg: [{ inicio: '18:00', fim: '08:00' }] } })).toThrow(/Horário/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), disponibilidade: {} })).toThrow(/disponibilidade/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), cpf: '12345678900' })).toThrow(/CPF/);
    expect(r.validarPerfilPrestador({ ...perfilBase(), cpf: CPF_VALIDO }).cpf).toBe(CPF_VALIDO);
  });

  it('rejeita status de verificação e coordenadas fora do Brasil', () => {
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), verificacao: { status: 'aprovada' } })).toThrow(/não permitido/);
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), regiao: { cidade: 'Lisboa', uf: 'SP', lat: 38.7, lng: -9.1 } })).toThrow(/Brasil/);
  });

  it('vínculo com organização exige id válido', () => {
    expect(() => r.validarPerfilPrestador({ ...perfilBase(), vinculo: { tipo: 'organizacao' } })).toThrow(/vínculo/);
    expect(r.validarPerfilPrestador({ ...perfilBase(), vinculo: { tipo: 'organizacao', organizacaoId: 'org_1' } }).vinculo)
      .toEqual({ tipo: 'organizacao', organizacaoId: 'org_1' });
  });
});

describe('documentos de verificação', () => {
  it('só caminhos internos na pasta do próprio usuário, nunca URLs', () => {
    expect(r.validarDocumentosVerificacao([{ tipo: 'cartao_cnpj', caminho: 'verificacoes/u1/cnpj.pdf' }], 'u1'))
      .toEqual([{ tipo: 'cartao_cnpj', caminho: 'verificacoes/u1/cnpj.pdf' }]);
    const invalidos = [
      'https://exemplo.test/arquivo.pdf',
      'verificacoes/u2/arquivo.pdf',
      'verificacoes/u1/../u2/arquivo.pdf',
      'pods/frete/foto.jpg',
    ];
    for (const caminho of invalidos) {
      expect(() => r.validarDocumentosVerificacao([{ tipo: 'outro', caminho }], 'u1')).toThrow(r.ErroValidacao);
    }
    expect(() => r.validarDocumentosVerificacao([], 'u1')).toThrow();
  });
});

describe('matriz de permissões', () => {
  it('separa dono, gestor, operador e financeiro', () => {
    expect(r.temPermissao('dono', 'membros.gerir_lideranca')).toBe(true);
    expect(r.temPermissao('gestor', 'membros.gerir_lideranca')).toBe(false);
    expect(r.temPermissao('gestor', 'org.editar')).toBe(true);
    expect(r.temPermissao('operador', 'operacoes.publicar')).toBe(true);
    expect(r.temPermissao('operador', 'financeiro.ver')).toBe(false);
    expect(r.temPermissao('financeiro', 'financeiro.ver')).toBe(true);
    expect(r.temPermissao('financeiro', 'operacoes.publicar')).toBe(false);
    expect(r.temPermissao('inexistente', 'org.ver')).toBe(false);
  });

  it('gestor só gere a equipe; dono gere todos; operador e financeiro não gerem', () => {
    expect(r.podeGerirMembro('dono', 'gestor', 'dono')).toBe(true);
    expect(r.podeGerirMembro('gestor', 'operador', 'financeiro')).toBe(true);
    expect(r.podeGerirMembro('gestor', null, 'gestor')).toBe(false);
    expect(r.podeGerirMembro('gestor', 'dono', null)).toBe(false);
    expect(r.podeGerirMembro('gestor', 'operador', 'dono')).toBe(false);
    expect(r.podeGerirMembro('operador', null, 'operador')).toBe(false);
    expect(r.podeGerirMembro('financeiro', 'operador', null)).toBe(false);
    expect(r.podeGerirMembro('dono', null, 'superadmin')).toBe(false);
  });
});

describe('etapa 1.4: arquivo de documento enviado ao servidor', () => {
  const b64 = (b: Buffer) => b.toString('base64');
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  const PDF = Buffer.from('%PDF-1.7\n1');

  it('aceita JPG, PNG e PDF com a assinatura certa', () => {
    expect(r.validarArquivoDocumento({ tipo: 'outro', contentType: 'image/jpeg', conteudoBase64: b64(JPEG) })).toMatchObject({ extensao: 'jpg' });
    expect(r.validarArquivoDocumento({ tipo: 'certificado', contentType: 'image/png', conteudoBase64: b64(PNG) })).toMatchObject({ extensao: 'png' });
    expect(r.validarArquivoDocumento({ tipo: 'cartao_cnpj', contentType: 'application/pdf', conteudoBase64: b64(PDF) })).toMatchObject({ extensao: 'pdf' });
  });

  it('recusa formato trocado, tipo desconhecido, vazio, corrompido e acima de 4 MB', () => {
    const falha = (e: any) => expect(() => r.validarArquivoDocumento(e)).toThrow(r.ErroValidacao);
    falha({ tipo: 'outro', contentType: 'image/jpeg', conteudoBase64: b64(PDF) });
    falha({ tipo: 'outro', contentType: 'image/svg+xml', conteudoBase64: b64(JPEG) });
    falha({ tipo: 'selfie', contentType: 'image/jpeg', conteudoBase64: b64(JPEG) });
    falha({ tipo: 'outro', contentType: 'image/jpeg', conteudoBase64: '' });
    falha({ tipo: 'outro', contentType: 'image/jpeg', conteudoBase64: 'não é base64!' });
    falha({ tipo: 'outro', contentType: 'image/jpeg', conteudoBase64: b64(Buffer.concat([JPEG, Buffer.alloc(r.TAMANHO_MAXIMO_DOCUMENTO)])) });
    falha(null);
  });

  it('decisões da Torre sobre motorista usam os status que o app já conhece', () => {
    expect(r.DECISOES_MOTORISTA).toEqual(['aprovado', 'rejeitado']);
  });
});
