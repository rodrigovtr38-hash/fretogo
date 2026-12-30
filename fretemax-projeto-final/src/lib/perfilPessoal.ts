// =========================================================
// NOME DO ARQUIVO: src/lib/perfilPessoal.ts
// UX-4c: foto de perfil e contato de emergência da conta. Cópia das regras
// de functions/lib/perfil-pessoal.js (comparada em tests/unit/ux-4c.test.tsx).
// Sem Firebase.
// =========================================================

export const VERSAO_CONSENTIMENTO_EMERGENCIA = 'emergencia-2026-12';
export const TEXTO_CONSENTIMENTO_EMERGENCIA =
  'Autorizo o FRETOGO a guardar este contato e a usá-lo só em caso de emergência comigo durante um trabalho. '
  + 'A pessoa indicada sabe disso e concorda.';
export const RELACOES_EMERGENCIA = ['familiar', 'conjuge', 'amigo', 'outro'] as const;
export type RelacaoEmergencia = typeof RELACOES_EMERGENCIA[number];
export const NOME_RELACAO: Record<RelacaoEmergencia, string> = {
  familiar: 'Familiar', conjuge: 'Cônjuge ou companheiro(a)', amigo: 'Amigo(a)', outro: 'Outra pessoa',
};

export interface ContatoEmergencia { nome: string; telefone: string; relacao: RelacaoEmergencia | '' }

/** Problemas que impedem salvar (a mesma conferência do servidor, em frases simples). */
export function problemasDoContato(c: ContatoEmergencia, consentimento: boolean): string[] {
  const p: string[] = [];
  const nome = c.nome.trim();
  if (nome.length < 2 || nome.length > 80) p.push('Informe o nome do contato.');
  const d = c.telefone.replace(/\D/g, '');
  const nacional = d.length >= 12 && d.startsWith('55') ? d.slice(2) : d;
  if (nacional.length < 10 || nacional.length > 11) p.push('Telefone do contato: informe DDD e número.');
  if (!(RELACOES_EMERGENCIA as readonly string[]).includes(c.relacao)) p.push('Diga quem é a pessoa.');
  if (!consentimento) p.push('Confirme que o contato sabe e concorda.');
  return p;
}

/** Iniciais para o lugar da foto (nome vazio = "?"). */
export function iniciais(nome: string | null | undefined): string {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

/** Telefone para leitura: (11) 98888-7777. */
export function telefoneLegivel(telefone: string): string {
  const d = telefone.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return telefone;
}
