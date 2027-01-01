// =========================================================
// scripts/homologacao-gcloud.sh com um gcloud falso (só registra as chamadas).
// Prova: a simulação não muda nada; --aplicar só cria (nunca apaga, nunca cria
// chave da conta de publicação); recusa outro projeto; a federação fica presa
// ao repositório, ao fluxo e ao ambiente de homologação.
// =========================================================
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const SCRIPT = path.resolve(__dirname, '../../scripts/homologacao-gcloud.sh');

// gcloud falso: "describe" falha para o que não existe; o resto responde vazio.
const FALSO = `#!/usr/bin/env bash
echo "$*" >> "$REGISTRO"
case "$*" in
  "projects describe fretogo-homologacao --format=value(projectNumber)") echo "\${NUMERO_FALSO:-1019790136177}";;
  *"get-iam-policy"*) echo '{"bindings":[]}';;
  "services list --enabled"*) echo "iam.googleapis.com";;
  *" describe "*) [[ -n "$TUDO_EXISTE" ]] && exit 0 || exit 1;;
esac
exit 0
`;

let dir: string;
let registro: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-gcloud-'));
  registro = path.join(dir, 'chamadas.txt');
  fs.writeFileSync(path.join(dir, 'gcloud'), FALSO, { mode: 0o755 });
  fs.writeFileSync(registro, '');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const rodar = (args: string[], extra: Record<string, string> = {}) => {
  const r = spawnSync('bash', [SCRIPT, ...args], {
    env: { PATH: `${dir}:${process.env.PATH ?? ''}`, REGISTRO: registro, ...extra },
    encoding: 'utf8',
  });
  return { ...r, chamadas: fs.readFileSync(registro, 'utf8').trim().split('\n') };
};
const MUDA = /\b(create|create-oidc|enable|add-iam-policy-binding)\b/;
const PERIGOSO = /\b(delete|remove-iam-policy-binding|set-iam-policy|disable|undelete|service-accounts keys create|update)\b/;

describe('homologacao-gcloud.sh', () => {
  it('sem --aplicar: confere tudo e não faz nenhuma alteração', () => {
    const r = rodar([]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Simulação: nada foi alterado');
    expect(r.stdout).toContain('[falta] deploy-homologacao@fretogo-homologacao.iam.gserviceaccount.com');
    expect(r.chamadas.filter(c => MUDA.test(c))).toEqual([]);
  });

  it('com --aplicar: só cria e liga; nunca apaga, troca política ou cria chave', () => {
    const r = rodar(['--aplicar']);
    expect(r.status).toBe(0);
    const mudancas = r.chamadas.filter(c => MUDA.test(c));
    expect(mudancas.length).toBeGreaterThan(5);
    for (const c of r.chamadas) expect(c).not.toMatch(PERIGOSO);
    expect(r.chamadas.join('\n')).not.toContain('fretemax');
    // A chave da Vercel só aparece como instrução, não é criada.
    expect(r.stdout).toContain('keys create ~/vercel-api.json');
  });

  it('papéis da conta de publicação: os mínimos, e Usuário da conta de serviço nunca no projeto todo', () => {
    const r = rodar(['--aplicar'], { TUDO_EXISTE: '' });
    const doProjeto = r.chamadas.filter(c => c.startsWith('projects add-iam-policy-binding') && c.includes('deploy-homologacao@'));
    const papeis = doProjeto.map(c => c.match(/--role=(\S+)/)![1]).sort();
    expect(papeis).toEqual(['roles/artifactregistry.admin', 'roles/cloudscheduler.admin', 'roles/firebase.admin', 'roles/serviceusage.serviceUsageConsumer']);
    for (const c of r.chamadas) {
      if (c.includes('roles/iam.serviceAccountUser')) expect(c).toMatch(/^iam service-accounts add-iam-policy-binding /);
      if (c.includes('roles/owner') || c.includes('roles/editor')) throw new Error(c);
    }
    const api = r.chamadas.filter(c => c.startsWith('projects add-iam-policy-binding') && c.includes('vercel-api-homologacao@'));
    expect(api.map(c => c.match(/--role=(\S+)/)![1])).toEqual(['roles/datastore.user']);
  });

  it('federação presa ao repositório, ao dono, ao fluxo e ao ambiente de homologação', () => {
    const r = rodar(['--aplicar']);
    const prov = r.chamadas.find(c => c.includes('providers create-oidc'))!;
    expect(prov).toContain("assertion.repository_owner_id=='277123832'");
    expect(prov).toContain("assertion.repository=='rodrigovtr38-hash/fretogo'");
    expect(prov).toContain("assertion.environment=='homologacao'");
    expect(prov).toContain("assertion.workflow_ref.startsWith('rodrigovtr38-hash/fretogo/.github/workflows/deploy-homologacao.yml@')");
    expect(prov).toContain('--issuer-uri=https://token.actions.githubusercontent.com');
  });

  it('recusa quando o número do projeto não confere (nunca outro projeto)', () => {
    const r = rodar(['--aplicar'], { NUMERO_FALSO: '999999999999' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('não confere');
    expect(r.chamadas.filter(c => MUDA.test(c))).toEqual([]);
  });

  it('o que já existe não é criado de novo', () => {
    const r = rodar(['--aplicar'], { TUDO_EXISTE: '1' });
    expect(r.status).toBe(0);
    expect(r.chamadas.filter(c => /service-accounts create |pools create |create-oidc/.test(c))).toEqual([]);
    const usuario = r.chamadas.filter(c => c.includes('roles/iam.serviceAccountUser')).map(c => c.split(' ')[3]).sort();
    expect(usuario).toEqual(['1019790136177-compute@developer.gserviceaccount.com', 'fretogo-homologacao@appspot.gserviceaccount.com']);
  });

  it('--chaves-maps: simula sem mudar nada e, ao aplicar, cria duas chaves restritas sem apagar nada', () => {
    let r = rodar(['--chaves-maps']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Simulação: nada foi alterado');
    expect(r.chamadas.filter(c => MUDA.test(c))).toEqual([]);
    fs.writeFileSync(registro, '');
    r = rodar(['--chaves-maps', '--aplicar']);
    expect(r.status).toBe(0);
    const criadas = r.chamadas.filter(c => c.startsWith('services api-keys create'));
    expect(criadas).toHaveLength(2);
    const navegador = criadas.find(c => c.includes('navegador'))!;
    expect(navegador).toContain('--allowed-referrers=https://fretogo-git-claude-homologacao-rodrigovtr38-9391s-projects.vercel.app/*');
    const servidor = criadas.find(c => c.includes('servidor'))!;
    expect(servidor).toContain('--api-target=service=routes.googleapis.com');
    expect(servidor).toContain('--api-target=service=geocoding-backend.googleapis.com');
    expect(servidor).not.toContain('maps-backend');
    expect(navegador).toContain('--api-target=service=maps-backend.googleapis.com');
    expect(navegador).not.toContain('routes.googleapis.com');
    expect(navegador).toContain('--api-target=service=places.googleapis.com');
    expect(navegador).toContain('--allowed-referrers=https://fretogo-git-claude-homologacao-rodrigovtr38-9391s-projects.vercel.app/*');
    expect(r.chamadas.some(c => c.includes('services enable places.googleapis.com'))).toBe(true);
    // Nenhuma API legada (Directions, Distance Matrix, Places antigo) é ligada ou liberada.
    for (const c of r.chamadas) expect(c).not.toMatch(/directions-backend|distance-matrix-backend|places-backend/);
    for (const c of r.chamadas) expect(c).not.toMatch(PERIGOSO);
    expect(r.chamadas.some(c => c.includes('get-key-string'))).toBe(false);
  });

  it('recusa opção desconhecida', () => {
    const r = rodar(['--apagar']);
    expect(r.status).toBe(1);
    expect(r.chamadas.filter(c => c)).toEqual([]);
  });

  describe('--torre-teste', () => {
    // curl falso: registra a chamada e responde ao lookup conforme CONTA_FALSA.
    const CURL = `#!/usr/bin/env bash
echo "curl $*" >> "$REGISTRO"
case "$*" in
  *accounts:lookup*) echo "$CONTA_FALSA";;
  *accounts:update*) echo 200;;
esac
exit 0
`;
    const conta = (attrs?: string) => JSON.stringify({ users: [{ localId: 'uidTorreTeste', email: 'torre-hml@exemplo.test', ...(attrs ? { customAttributes: attrs } : {}) }] });
    beforeEach(() => fs.writeFileSync(path.join(dir, 'curl'), CURL, { mode: 0o755 }));
    const atualizacoes = (c: string[]) => c.filter(x => x.includes('accounts:update'));

    it('simula sem alterar nada e procura só a conta fictícia', () => {
      const r = rodar(['--torre-teste'], { CONTA_FALSA: conta() });
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('Simulação: nada foi alterado');
      expect(atualizacoes(r.chamadas)).toEqual([]);
      const lookup = r.chamadas.find(x => x.includes('accounts:lookup'))!;
      expect(lookup).toContain('projects/fretogo-homologacao/');
      expect(lookup).toContain('torre-hml@exemplo.test');
    });

    it('--aplicar: dá admin só a essa conta, só na homologação', () => {
      const r = rodar(['--torre-teste', '--aplicar'], { CONTA_FALSA: conta() });
      expect(r.status).toBe(0);
      const up = atualizacoes(r.chamadas);
      expect(up).toHaveLength(1);
      expect(up[0]).toContain('projects/fretogo-homologacao/accounts:update');
      expect(up[0]).toContain('"localId":"uidTorreTeste"');
      expect(up[0]).toContain('{\\"admin\\":true}');
      expect(up[0]).not.toContain('fretemax-4b257');
    });

    it('não repete quando já tem admin e para quando a conta não existe', () => {
      let r = rodar(['--torre-teste', '--aplicar'], { CONTA_FALSA: conta('{"admin": true}') });
      expect(r.status).toBe(0);
      expect(atualizacoes(r.chamadas)).toEqual([]);
      r = rodar(['--torre-teste', '--aplicar'], { CONTA_FALSA: '{}' });
      expect(r.status).toBe(1);
      expect(atualizacoes(r.chamadas)).toEqual([]);
    });

    it('--qa-teste simula sem alterar e procura só as duas contas fictícias', () => {
      const r = rodar(['--qa-teste'], { CONTA_FALSA: conta() });
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('Simulação: nada foi alterado');
      expect(atualizacoes(r.chamadas)).toEqual([]);
      const lookups = r.chamadas.filter(x => x.includes('accounts:lookup'));
      expect(lookups).toHaveLength(2);
      expect(lookups[0]).toContain('empresa-hml@exemplo.test');
      expect(lookups[1]).toContain('transportador-hml@exemplo.test');
      for (const l of lookups) expect(l).toContain('projects/fretogo-homologacao/');
    });

    it('--qa-teste --aplicar: soma isQA e mantém as permissões que a conta já tem', () => {
      const r = rodar(['--qa-teste', '--aplicar'], { CONTA_FALSA: conta('{"outra": 1}') });
      expect(r.status).toBe(0);
      const up = atualizacoes(r.chamadas);
      expect(up).toHaveLength(2);
      for (const u of up) {
        expect(u).toContain('projects/fretogo-homologacao/accounts:update');
        expect(u).toContain('\\"isQA\\": true');
        expect(u).toContain('\\"outra\\": 1');
        expect(u).not.toContain('admin');
        expect(u).not.toContain('fretemax-4b257');
      }
    });

    it('--qa-teste não repete quando a conta já tem isQA', () => {
      const ja = rodar(['--qa-teste', '--aplicar'], { CONTA_FALSA: conta('{"isQA": true}') });
      expect(ja.status).toBe(0);
      expect(atualizacoes(ja.chamadas)).toEqual([]);
    });
  });
});
