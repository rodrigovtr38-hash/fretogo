// =========================================================
// Segurança do fluxo "Deploy homologação" e das travas que ele usa.
// - .github/workflows/deploy-homologacao.yml (texto do fluxo)
// - .github/scripts/homologacao.mjs (regras e linha de comando)
// O deploy.yml (produção) não é testado aqui e não muda.
// =========================================================
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';

const RAIZ = path.resolve(__dirname, '../../..');
const FLUXO = path.join(RAIZ, '.github/workflows/deploy-homologacao.yml');
const TRAVA = path.join(RAIZ, '.github/scripts/homologacao.mjs');
const texto = fs.readFileSync(FLUXO, 'utf8');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let t: any;
beforeAll(async () => { t = await import(TRAVA); });

const PROJETO = 'fretogo-homologacao';
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
const CHAVE = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const credencial = (extra: Record<string, unknown> = {}) => JSON.stringify({
  type: 'service_account',
  project_id: PROJETO,
  private_key_id: 'idsecretodachave0123456789',
  private_key: CHAVE,
  client_email: `deploy@${PROJETO}.iam.gserviceaccount.com`,
  client_id: '109876543210987654321',
  ...extra,
}, null, 2); // com várias linhas, como o arquivo baixado do Google

/** Blocos `run:` do fluxo (o texto de cada comando de terminal). */
function blocosRun(yml: string): string[] {
  const linhas = yml.split('\n');
  const blocos: string[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const m = linhas[i].match(/^(\s*)(?:- )?run:\s*(.*)$/);
    if (!m) continue;
    const recuo = m[1].length;
    if (m[2] && m[2] !== '|') { blocos.push(m[2]); continue; }
    const corpo: string[] = [];
    for (let j = i + 1; j < linhas.length; j++) {
      const l = linhas[j];
      if (l.trim() && (l.length - l.trimStart().length) <= recuo) break;
      corpo.push(l);
    }
    blocos.push(corpo.join('\n'));
  }
  return blocos;
}

describe('fluxo deploy-homologacao.yml: gatilho e permissões', () => {
  it('só roda por botão: nada de push, PR, agenda ou outro fluxo', () => {
    const on = texto.slice(texto.indexOf('\non:'), texto.indexOf('\npermissions:'));
    expect(on).toContain('workflow_dispatch');
    for (const g of ['push:', 'pull_request', 'schedule:', 'workflow_run', 'workflow_call', 'repository_dispatch']) {
      expect(on).not.toContain(g);
    }
  });

  it('pede a confirmação e a exclusão de Functions começa desligada', () => {
    expect(texto).toMatch(/confirmacao:\s*\n\s*description: 'Digite HOMOLOGACAO/);
    expect(texto).toMatch(/permitir_exclusao:[\s\S]*?default: 'nao'/);
  });

  it('token do GitHub só lê, checkouts sem guardar credencial e um deploy por vez', () => {
    expect(texto).toMatch(/\npermissions:\s*\n\s*contents: read\s*\n/);
    expect(texto.match(/persist-credentials: false/g)?.length).toBe(2);
    expect(texto).toMatch(/concurrency:\s*\n\s*group: deploy-homologacao\s*\n\s*cancel-in-progress: false/);
  });

  it('o job só ganha id-token (federação); nenhuma permissão de escrita no repositório', () => {
    const job = texto.slice(texto.indexOf('\njobs:'));
    const bloco = job.slice(job.indexOf('    permissions:'), job.indexOf('    env:'));
    const itens = [...bloco.matchAll(/^\s{6}([\w-]+):\s*(\w+)/gm)].map(m => `${m[1]}=${m[2]}`);
    expect(itens.sort()).toEqual(['contents=read', 'id-token=write']);
    expect(texto).not.toMatch(/:\s*write-all|contents:\s*write/);
  });

  it('actions fixadas por commit (SHA), não por etiqueta móvel', () => {
    const usos = [...texto.matchAll(/uses:\s*(\S+)/g)].map(m => m[1]);
    expect(usos.length).toBeGreaterThan(0);
    for (const u of usos) expect(u).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
  });

  it('as travas vêm da branch principal, num checkout separado', () => {
    expect(texto).toMatch(/ref: \$\{\{ github\.event\.repository\.default_branch \}\}\s*\n\s*path: _controle/);
    expect(texto).toContain('TRAVA: ${{ github.workspace }}/_controle/.github/scripts/homologacao.mjs');
  });
});

describe('fluxo deploy-homologacao.yml: segredos e entradas', () => {
  const runs = blocosRun(texto);

  it('nenhum comando de terminal recebe ${{ }} direto (só variáveis de ambiente)', () => {
    expect(runs.length).toBeGreaterThan(5);
    for (const r of runs) expect(r).not.toContain('${{');
  });

  it('cada segredo aparece uma vez só, como variável de ambiente do passo das credenciais', () => {
    const usos = [...texto.matchAll(/\$\{\{\s*secrets\.(\w+)\s*\}\}/g)].map(m => m[1]);
    expect(usos.sort()).toEqual(['APP_SECRET_HOMOLOGACAO', 'FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO', 'GOOGLE_MAPS_API_KEY_HOMOLOGACAO']);
    expect(texto).toContain('MAPS_H: ${{ secrets.GOOGLE_MAPS_API_KEY_HOMOLOGACAO }}');
    const passo = texto.slice(texto.indexOf('- name: Credenciais temporárias'), texto.indexOf('- name: Conferir que nenhuma Function'));
    expect(passo).toContain('CONTA_JSON: ${{ secrets.FIREBASE_SERVICE_ACCOUNT_HOMOLOGACAO }}');
    expect(passo).toContain('APP_SECRET_H: ${{ secrets.APP_SECRET_HOMOLOGACAO }}');
    expect(passo).toContain('umask 077');
  });

  it('nenhum comando imprime as variáveis secretas', () => {
    for (const r of runs) {
      expect(r).not.toMatch(/\b(echo|printf|cat)\b[^\n]*\$(\{)?(CONTA_JSON|APP_SECRET_H|MAPS_H)\b/);
      expect(r).not.toMatch(/set -x|--debug/);
    }
  });

  it('o projeto vem da variável e o de produção não aparece em nenhum comando', () => {
    expect(texto).toContain('PROJETO: ${{ vars.FIREBASE_PROJETO_HOMOLOGACAO }}');
    for (const r of runs) expect(r).not.toContain('fretemax-4b257');
  });
});

describe('fluxo deploy-homologacao.yml: publicação', () => {
  it('confere projeto, confirmação, regras e índices antes de instalar e publicar', () => {
    const conferir = texto.indexOf('node "$TRAVA" projeto');
    expect(conferir).toBeGreaterThan(0);
    expect(texto.indexOf('node "$TRAVA" indices "$APP"')).toBeGreaterThan(conferir);
    expect(texto.indexOf('npm install -g firebase-tools')).toBeGreaterThan(conferir);
    expect(texto.indexOf('firebase deploy')).toBeGreaterThan(texto.indexOf('node "$TRAVA" exclusoes'));
  });

  it('--force no deploy só com permitir_exclusao = sim', () => {
    const comForce = texto.split('\n').filter(l => l.includes('--force') && !l.trim().startsWith('#'));
    for (const l of comForce) {
      const ok = l.includes('functions:artifacts:setpolicy') || l.includes('[[ "$PERMITIR_EXCLUSAO" == "sim"');
      expect(ok, l).toBe(true);
    }
    const deploy = texto.split('\n').find(l => l.includes('firebase deploy'))!;
    expect(deploy).not.toContain('--force');
    expect(deploy).toContain('"${EXTRA[@]}"');
    expect(deploy).toContain('--non-interactive');
  });

  it('a única falha tolerada é a da política de limpeza, e nunca com erro de Function', () => {
    expect(texto).toContain('grep -q "could not set up cleanup policy"');
    expect(texto).toContain('! grep -q "Functions deploy had errors"');
    expect(texto).toContain('exit "$CODIGO"');
  });

  it('confere depois que todas as Functions do código foram publicadas', () => {
    expect(texto).toContain('node "$TRAVA" publicadas');
  });

  it('apaga os temporários sempre, mesmo se algo falhar', () => {
    const passo = texto.slice(texto.indexOf('- name: Apagar arquivos temporários (sempre)'));
    expect(passo).toMatch(/if: always\(\)/);
    for (const arq of ['fg-conta.json', 'fg-codigo.json', 'fg-publicadas.json', 'fg-deploy.log', 'firebase.homologacao.tmp.json', 'functions/.env.$PROJETO']) {
      expect(passo).toContain(arq);
    }
    // É o último passo do fluxo.
    expect(texto.indexOf('- name:', texto.indexOf('- name: Apagar arquivos temporários (sempre)') + 5)).toBe(-1);
  });

  it('não muda o firebase.json do repositório: os índices entram numa cópia temporária', () => {
    expect(texto).toContain("writeFileSync('firebase.homologacao.tmp.json'");
    expect(texto).toContain('--config firebase.homologacao.tmp.json');
    expect(texto).not.toMatch(/writeFileSync\('firebase\.json'/);
  });
});

describe('fluxo deploy-homologacao.yml: acesso federado', () => {
  it('a autenticação federada só roda quando a trava escolhe federação, pela action oficial', () => {
    const passo = texto.slice(texto.indexOf('- name: Autenticação federada'), texto.indexOf('- name: Firebase CLI'));
    expect(passo).toContain("if: steps.acesso.outputs.metodo == 'federacao'");
    expect(passo).toMatch(/uses: google-github-actions\/auth@[0-9a-f]{40} # v2\./);
    expect(passo).toContain('workload_identity_provider: ${{ vars.FIREBASE_WIF_PROVIDER }}');
    expect(passo).toContain('service_account: ${{ vars.FIREBASE_CONTA_DEPLOY_HOMOLOGACAO }}');
    expect(passo).toContain('export_environment_variables: false');
    expect(texto.indexOf('node "$TRAVA" acesso')).toBeLessThan(texto.indexOf('- name: Autenticação federada'));
    expect(texto.indexOf('node "$TRAVA" acesso')).toBeGreaterThan(texto.indexOf('node "$TRAVA" projeto'));
  });

  it('o arquivo federado é conferido antes de virar a credencial dos passos seguintes', () => {
    const passo = texto.slice(texto.indexOf('- name: Credenciais temporárias'), texto.indexOf('- name: Conferir que nenhuma Function'));
    expect(passo.indexOf('node "$TRAVA" federada')).toBeLessThan(passo.indexOf('GOOGLE_APPLICATION_CREDENTIALS=$ARQ_FEDERADA'));
    expect(passo.indexOf('node "$TRAVA" credencial')).toBeLessThan(passo.indexOf('GOOGLE_APPLICATION_CREDENTIALS=$RUNNER_TEMP/fg-conta.json'));
    // Nenhum passo aponta direto para um arquivo de credencial.
    expect(texto).not.toMatch(/GOOGLE_APPLICATION_CREDENTIALS:\s*\$\{\{/);
  });

  it('a limpeza final apaga também a credencial em uso', () => {
    const passo = texto.slice(texto.indexOf('- name: Apagar arquivos temporários (sempre)'));
    expect(passo).toContain('rm -f "$GOOGLE_APPLICATION_CREDENTIALS"');
  });
});

describe('rotas pela Routes API só na homologação', () => {
  it('o fluxo de homologação grava MAPS_ROTAS=routes no .env temporário do projeto', () => {
    const texto = fs.readFileSync(FLUXO, 'utf8');
    expect(texto).toContain('echo "MAPS_ROTAS=routes" >> "$APP/functions/.env.$PROJETO"');
  });
  it('o deploy de produção nunca liga a Routes API', () => {
    const producao = fs.readFileSync(path.join(RAIZ, '.github/workflows/deploy.yml'), 'utf8');
    expect(producao).not.toContain('MAPS_ROTAS');
  });
});

describe('simulação do pagamento da empresa só na homologação (E5-3a)', () => {
  it('o fluxo de homologação grava FRETOGO_AMBIENTE=homologacao no .env temporário', () => {
    const texto = fs.readFileSync(FLUXO, 'utf8');
    expect(texto).toContain('echo "FRETOGO_AMBIENTE=homologacao" >> "$APP/functions/.env.$PROJETO"');
  });
  it('o deploy de produção nunca liga a simulação', () => {
    const producao = fs.readFileSync(path.join(RAIZ, '.github/workflows/deploy.yml'), 'utf8');
    expect(producao).not.toContain('FRETOGO_AMBIENTE');
  });
});

describe('listagem das Functions do código', () => {
  it('carrega o index.js sem a credencial (o firebase-admin 12 recusa a federada)', () => {
    const texto = fs.readFileSync(FLUXO, 'utf8');
    const linha = texto.split('\n').find(l => l.includes("require('./functions/index.js')"));
    expect(linha).toBeDefined();
    expect(linha!.trim().startsWith('env -u GOOGLE_APPLICATION_CREDENTIALS node -e')).toBe(true);
  });
});

describe('travas: chave do Maps da homologação', () => {
  const CHAVE_MAPS = 'AIza' + 'B'.repeat(35);
  it('é opcional e, quando vem, precisa ter o formato de chave do Google', () => {
    expect(t.conferirChaveMaps(undefined)).toBeNull();
    expect(t.conferirChaveMaps('')).toBeNull();
    expect(t.conferirChaveMaps(CHAVE_MAPS)).toBe(CHAVE_MAPS);
    expect(() => t.conferirChaveMaps('chave-errada')).toThrow(/formato/);
    expect(() => t.conferirChaveMaps(CHAVE_MAPS + '\nAPP_SECRET=x')).toThrow(/formato/);
  });

  it('linha de comando: grava no .env só com ela; sem ela, só o APP_SECRET; nunca imprime', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-maps-'));
    try {
      const rodar = (env: Record<string, string>) =>
        spawnSync(process.execPath, [TRAVA, 'appsecret', path.join(dir, '.env')], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' });
      const segredo = 'x'.repeat(40);
      let r = rodar({ APP_SECRET_H: segredo, MAPS_H: CHAVE_MAPS });
      expect(r.status).toBe(0);
      expect(fs.readFileSync(path.join(dir, '.env'), 'utf8')).toBe(`APP_SECRET=${segredo}\nGOOGLE_MAPS_API_KEY=${CHAVE_MAPS}\n`);
      expect(r.stdout + r.stderr).not.toContain(CHAVE_MAPS);
      r = rodar({ APP_SECRET_H: segredo });
      expect(r.status).toBe(0);
      expect(fs.readFileSync(path.join(dir, '.env'), 'utf8')).toBe(`APP_SECRET=${segredo}\n`);
      expect(r.stdout).toContain('cotação de frete fica indisponível');
      r = rodar({ APP_SECRET_H: segredo, MAPS_H: 'ruim' });
      expect(r.status).toBe(1);
      expect(r.stdout + r.stderr).not.toContain('ruim');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('travas: acesso federado', () => {
  const PROV = 'projects/1019790136177/locations/global/workloadIdentityPools/github/providers/fretogo';
  const CONTA = `deploy-homologacao@${PROJETO}.iam.gserviceaccount.com`;
  const federada = (extra: Record<string, unknown> = {}) => JSON.stringify({
    type: 'external_account',
    audience: `//iam.googleapis.com/${PROV}`,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${CONTA}:generateAccessToken`,
    credential_source: { url: 'https://exemplo.test/token', headers: { Authorization: 'Bearer tokensecretodogithub' } },
    ...extra,
  });

  it('nenhuma variável = chave JSON; as duas = federação; só uma = erro', () => {
    expect(t.escolherAcesso('', '', PROJETO)).toBe('chave');
    expect(t.escolherAcesso(undefined, undefined, PROJETO)).toBe('chave');
    expect(t.escolherAcesso(PROV, CONTA, PROJETO)).toBe('federacao');
    expect(() => t.escolherAcesso(PROV, '', PROJETO)).toThrow(/incompleta/);
    expect(() => t.escolherAcesso('', CONTA, PROJETO)).toThrow(/incompleta/);
  });

  it('recusa provedor malformado e conta de outro projeto, de produção ou do Admin SDK', () => {
    expect(() => t.escolherAcesso('projects/x/locations/global/workloadIdentityPools/a/providers/b', CONTA, PROJETO)).toThrow(/formato/);
    expect(() => t.escolherAcesso(PROV, 'deploy@outro-projeto.iam.gserviceaccount.com', PROJETO)).toThrow(/deste projeto/);
    expect(() => t.escolherAcesso(PROV, 'deploy@fretemax-4b257.iam.gserviceaccount.com', PROJETO)).toThrow(/deste projeto/);
    expect(() => t.escolherAcesso(PROV, `firebase-adminsdk-ab12c@${PROJETO}.iam.gserviceaccount.com`, PROJETO)).toThrow(/firebase-adminsdk/);
    expect(() => t.escolherAcesso(PROV, CONTA, 'fretemax-4b257')).toThrow(/produção/);
  });

  it('a chave JSON da firebase-adminsdk também é recusada', () => {
    expect(() => t.conferirCredencial(credencial({ client_email: `firebase-adminsdk-ab12c@${PROJETO}.iam.gserviceaccount.com` }), PROJETO)).toThrow(/firebase-adminsdk/);
  });

  it('confere o arquivo federado: tipo, provedor, conta e ausência de chave', () => {
    expect(t.conferirFederada(federada(), PROV, CONTA, PROJETO).type).toBe('external_account');
    expect(() => t.conferirFederada(federada({ type: 'service_account' }), PROV, CONTA, PROJETO)).toThrow(/federada/);
    expect(() => t.conferirFederada(federada({ audience: '//iam.googleapis.com/projects/1/locations/global/workloadIdentityPools/x/providers/y' }), PROV, CONTA, PROJETO)).toThrow(/outro provedor/);
    expect(() => t.conferirFederada(federada({ service_account_impersonation_url: 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/outra@fretemax-4b257.iam.gserviceaccount.com:generateAccessToken' }), PROV, CONTA, PROJETO)).toThrow(/conta de publicação/);
    expect(() => t.conferirFederada(federada({ private_key: '-----BEGIN PRIVATE KEY-----' }), PROV, CONTA, PROJETO)).toThrow(/chave privada/);
    expect(() => t.conferirFederada('{', PROV, CONTA, PROJETO)).toThrow(/JSON/);
  });

  it('linha de comando: grava o método na saída do passo e nunca imprime o token', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-wif-'));
    try {
      const saida = path.join(dir, 'saida');
      const rodar = (args: string[], env: Record<string, string>) =>
        spawnSync(process.execPath, [TRAVA, ...args], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' });
      let r = rodar(['acesso'], { PROJETO, PROVEDOR: PROV, CONTA_DEPLOY: CONTA, GITHUB_OUTPUT: saida });
      expect(r.status).toBe(0);
      expect(fs.readFileSync(saida, 'utf8')).toBe('metodo=federacao\n');
      r = rodar(['acesso'], { PROJETO, GITHUB_OUTPUT: saida });
      expect(r.status).toBe(0);
      expect(fs.readFileSync(saida, 'utf8')).toBe('metodo=federacao\nmetodo=chave\n');
      const arq = path.join(dir, 'cred.json');
      fs.writeFileSync(arq, federada());
      r = rodar(['federada', arq], { PROJETO, PROVEDOR: PROV, CONTA_DEPLOY: CONTA });
      expect(r.status).toBe(0);
      expect(r.stdout + r.stderr).not.toContain('tokensecretodogithub');
      fs.writeFileSync(arq, federada({ audience: 'x' }));
      r = rodar(['federada', arq], { PROJETO, PROVEDOR: PROV, CONTA_DEPLOY: CONTA });
      expect(r.status).toBe(1);
      expect(r.stdout + r.stderr).not.toContain('tokensecretodogithub');
      r = rodar(['federada', path.join(dir, 'nao-existe.json')], { PROJETO, PROVEDOR: PROV, CONTA_DEPLOY: CONTA });
      expect(r.status).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('travas: projeto e confirmação', () => {
  it('aceita um id de homologação válido', () => {
    expect(t.validarProjeto(PROJETO)).toBe(PROJETO);
  });

  it('recusa produção, inclusive dentro de outro nome', () => {
    expect(() => t.validarProjeto('fretemax-4b257')).toThrow(/nunca publica em produção/);
    expect(() => t.validarProjeto('copia-fretemax-4b257')).toThrow(/nunca publica em produção/);
  });

  it('recusa vazio e formato inválido', () => {
    for (const v of ['', undefined, 'ABC', 'curto', 'tem espaço aqui', '1comeca-com-numero', 'termina-com-hifen-', 'a'.repeat(31), 'proj;rm -rf /']) {
      expect(() => t.validarProjeto(v)).toThrow();
    }
  });

  it('exige HOMOLOGACAO exata e um alvo conhecido', () => {
    expect(t.validarConfirmacao('HOMOLOGACAO', 'functions,firestore')).toBe('functions,firestore');
    expect(() => t.validarConfirmacao('homologacao', 'functions')).toThrow(/HOMOLOGACAO/);
    expect(() => t.validarConfirmacao('HOMOLOGACAO ', 'functions')).toThrow();
    expect(() => t.validarConfirmacao('HOMOLOGACAO', 'functions; rm -rf /')).toThrow(/Alvo/);
    expect(() => t.validarConfirmacao('HOMOLOGACAO', 'hosting')).toThrow(/Alvo/);
  });
});

describe('travas: credencial', () => {
  it('aceita a conta de serviço do projeto, com várias linhas', () => {
    expect(credencial()).toContain('\n');
    const c = t.conferirCredencial(credencial(), PROJETO);
    expect(c.private_key).toBe(CHAVE);
  });

  it('recusa conta de serviço de produção ou de outro projeto', () => {
    expect(() => t.conferirCredencial(credencial({ project_id: 'fretemax-4b257' }), PROJETO)).toThrow(/produção/);
    expect(() => t.conferirCredencial(credencial({ project_id: 'outro-projeto' }), PROJETO)).toThrow(/outro projeto/);
    expect(() => t.conferirCredencial(credencial({ client_email: 'x@fretemax-4b257.iam.gserviceaccount.com' }), PROJETO)).toThrow(/e-mail/);
  });

  it('recusa JSON inválido, outro tipo e sem chave', () => {
    expect(() => t.conferirCredencial('', PROJETO)).toThrow(/Defina/);
    expect(() => t.conferirCredencial('{não é json', PROJETO)).toThrow(/JSON válido/);
    expect(() => t.conferirCredencial(credencial({ type: 'authorized_user' }), PROJETO)).toThrow(/conta de serviço/);
    expect(() => t.conferirCredencial(credencial({ private_key: '' }), PROJETO)).toThrow(/chave privada/);
  });

  it('nenhuma mensagem de erro carrega pedaço da credencial', () => {
    const casos = [
      () => t.conferirCredencial(credencial({ project_id: 'outro-projeto' }), PROJETO),
      () => t.conferirCredencial(credencial({ type: 'x' }), PROJETO),
      () => t.conferirCredencial(credencial().slice(0, 200), PROJETO),
    ];
    for (const f of casos) {
      try { f(); throw new Error('devia falhar'); } catch (e) {
        const m = (e as Error).message;
        expect(m).not.toContain('PRIVATE KEY');
        expect(m).not.toContain('idsecretodachave');
        expect(m).not.toContain('109876543210987654321');
      }
    }
  });

  it('APP_SECRET: 32+ caracteres, numa linha só', () => {
    expect(t.conferirAppSecret('x'.repeat(32))).toHaveLength(32);
    expect(() => t.conferirAppSecret('')).toThrow(/Defina/);
    expect(() => t.conferirAppSecret('curto')).toThrow(/32/);
    expect(() => t.conferirAppSecret(`${'x'.repeat(40)}\nAPP_SECRET=outro`)).toThrow(/quebra de linha/);
  });
});

describe('travas: índices, exclusões e publicação', () => {
  let dir: string;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-hml-')); });
  afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  it('exige regras e índices válidos na branch quando o alvo tem Firestore', () => {
    expect(t.conferirIndices('functions', dir)).toEqual({ necessario: false });
    expect(() => t.conferirIndices('firestore', dir)).toThrow(/firestore.rules/);
    fs.writeFileSync(path.join(dir, 'firestore.rules'), 'rules_version = "2";');
    expect(() => t.conferirIndices('functions,firestore', dir)).toThrow(/firestore.indexes.json/);
    fs.writeFileSync(path.join(dir, 'firestore.indexes.json'), '{ruim');
    expect(() => t.conferirIndices('firestore', dir)).toThrow(/JSON válido/);
    fs.writeFileSync(path.join(dir, 'firestore.indexes.json'), '{"indexes":[{},{}]}');
    expect(t.conferirIndices('firestore', dir)).toEqual({ necessario: true, quantidade: 2 });
  });

  it('o firestore.indexes.json desta branch passa na trava e tem os três índices do código', () => {
    const app = path.resolve(__dirname, '../..');
    expect(t.conferirIndices('firestore', app)).toEqual({ necessario: true, quantidade: 3 });
    const j = JSON.parse(fs.readFileSync(path.join(app, 'firestore.indexes.json'), 'utf8'));
    const campos = j.indexes.map((i: { fields: { fieldPath: string }[] }) => i.fields.map(f => f.fieldPath).join(','));
    // E5-3a: repasses (estado + liberaEmMs) para a liberação depois de 24 h.
    expect(campos).toEqual(['status,dispatchStatus,ofertaExpiraEm', 'status,dataAgendada', 'estado,liberaEmMs']);
  });

  it('recusa Functions em Node abaixo de 22 (o 20 foi desativado)', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-node-'));
    expect(t.conferirRuntime('firestore', d)).toEqual({ necessario: false });
    expect(() => t.conferirRuntime('functions', d)).toThrow(/package.json/);
    fs.mkdirSync(path.join(d, 'functions'));
    const gravar = (engines: unknown) => fs.writeFileSync(path.join(d, 'functions/package.json'), JSON.stringify({ engines }));
    gravar({ node: '20' });
    expect(() => t.conferirRuntime('functions,firestore', d)).toThrow(/Node 20.*22/);
    gravar({});
    expect(() => t.conferirRuntime('functions', d)).toThrow(/engines.node/);
    gravar({ node: '22' });
    expect(t.conferirRuntime('functions', d)).toEqual({ necessario: true, versao: 22 });
    fs.rmSync(d, { recursive: true, force: true });
  });

  it('o firebase.json desta branch continua sem declarar índices (produção não muda)', () => {
    const c = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../firebase.json'), 'utf8'));
    expect(c.firestore).toEqual({ rules: 'firestore.rules' });
  });

  it('lê os nomes da saída do functions:list (id ou name)', () => {
    expect(t.nomesPublicados({ status: 'success', result: [{ id: 'a' }, { name: 'projects/p/locations/us-central1/functions/b' }, {}] })).toEqual(['a', 'b']);
    expect(t.nomesPublicados({})).toEqual([]);
  });

  it('recusa o deploy que apagaria Function publicada, salvo permissão explícita', () => {
    expect(t.conferirExclusoes(['a', 'b'], ['a', 'b', 'c'], 'nao')).toEqual([]);
    expect(() => t.conferirExclusoes(['a', 'velha'], ['a'], 'nao')).toThrow(/apagaria 1 .*velha/);
    expect(() => t.conferirExclusoes(['velha'], ['a'], undefined)).toThrow(/permitir_exclusao/);
    expect(t.conferirExclusoes(['a', 'velha'], ['a'], 'sim')).toEqual(['velha']);
  });

  it('aponta Function do código que não apareceu publicada', () => {
    expect(t.faltandoPublicar(['a', 'b'], ['a', 'b'])).toEqual([]);
    expect(t.faltandoPublicar(['a'], ['a', 'b', 'c'])).toEqual(['b', 'c']);
  });
});

describe('travas: linha de comando', () => {
  let dir: string;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-cli-')); });
  afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const rodar = (args: string[], env: Record<string, string>) =>
    spawnSync(process.execPath, [TRAVA, ...args], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8' });

  it('projeto: produção sai com erro e mensagem fixa', () => {
    const r = rodar(['projeto'], { PROJETO: 'fretemax-4b257', ALVO: 'functions', CONFIRMACAO: 'HOMOLOGACAO' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('::error::Este fluxo nunca publica em produção.');
  });

  it('credencial: grava o arquivo só para o dono, mascara os ids e não imprime a chave', () => {
    const destino = path.join(dir, 'conta.json');
    const r = rodar(['credencial', destino], { PROJETO, CONTA_JSON: credencial() });
    expect(r.status).toBe(0);
    expect(fs.statSync(destino).mode & 0o777).toBe(0o600);
    expect(JSON.parse(fs.readFileSync(destino, 'utf8')).project_id).toBe(PROJETO);
    const saida = r.stdout + r.stderr;
    expect(saida).not.toContain('PRIVATE KEY');
    expect(saida).toContain('::add-mask::idsecretodachave0123456789');
    expect(saida).toContain('::add-mask::109876543210987654321');
  });

  it('credencial de produção: erro sem gravar nada', () => {
    const destino = path.join(dir, 'prod.json');
    const r = rodar(['credencial', destino], { PROJETO, CONTA_JSON: credencial({ project_id: 'fretemax-4b257' }) });
    expect(r.status).toBe(1);
    expect(fs.existsSync(destino)).toBe(false);
    expect(r.stdout + r.stderr).not.toContain('PRIVATE KEY');
  });

  it('appsecret: grava o .env só para o dono e não imprime o valor', () => {
    const destino = path.join(dir, '.env.teste');
    const valor = 'segredo-de-teste-com-mais-de-32-caracteres';
    const r = rodar(['appsecret', destino], { APP_SECRET_H: valor });
    expect(r.status).toBe(0);
    expect(fs.readFileSync(destino, 'utf8')).toBe(`APP_SECRET=${valor}\n`);
    expect(fs.statSync(destino).mode & 0o777).toBe(0o600);
    expect(r.stdout + r.stderr).not.toContain(valor);
  });

  it('exclusoes e publicadas pelos arquivos do fluxo', () => {
    const pub = path.join(dir, 'pub.json');
    const cod = path.join(dir, 'cod.json');
    fs.writeFileSync(cod, JSON.stringify(['a', 'b']));
    fs.writeFileSync(pub, JSON.stringify({ result: [{ id: 'a' }, { id: 'velha' }] }));
    expect(rodar(['exclusoes', pub, cod], { PERMITIR_EXCLUSAO: 'nao' }).status).toBe(1);
    expect(rodar(['exclusoes', pub, cod], { PERMITIR_EXCLUSAO: 'sim' }).status).toBe(0);
    expect(rodar(['exclusoes', path.join(dir, 'nao-existe.json'), cod], {}).status).toBe(0);
    expect(rodar(['publicadas', pub, cod], {}).status).toBe(1);
    fs.writeFileSync(pub, JSON.stringify({ result: [{ id: 'a' }, { id: 'b' }] }));
    expect(rodar(['publicadas', pub, cod], {}).status).toBe(0);
  });
});

describe('deploy.yml (produção): só publica quando mudam as Functions', () => {
  const producao = fs.readFileSync(path.join(RAIZ, '.github/workflows/deploy.yml'), 'utf8');
  const on = producao.slice(producao.indexOf('\non:'), producao.indexOf('\njobs:'));
  const caminhos = [...on.matchAll(/^\s+- '([^']+)'\s*$/gm)].map(m => m[1]);

  it('roda só em push na main, filtrado por caminho', () => {
    expect(on).toMatch(/push:\s*\n\s*branches:\s*\n\s*- main/);
    expect(on).toContain('paths:');
    expect(on).not.toContain('paths-ignore');
    expect(caminhos).toEqual(['fretemax-projeto-final/functions/**', 'fretemax-projeto-final/firebase.json']);
  });

  it('arquivos só de homologação, CI, app ou documentação não disparam a publicação', () => {
    const naoDisparam = [
      '.github/workflows/deploy-homologacao.yml', '.github/workflows/ci.yml', '.github/workflows/deploy.yml',
      '.github/scripts/homologacao.mjs', 'fretemax-projeto-final/firestore.indexes.json',
      'fretemax-projeto-final/firestore.rules', 'fretemax-projeto-final/tests/unit/workflow-homologacao.test.ts',
      'fretemax-projeto-final/src/main.tsx', 'docs/preparacao-homologacao.md', 'CLAUDE.md',
    ];
    const casa = (arq: string) => caminhos.some(c => c.endsWith('/**') ? arq.startsWith(c.slice(0, -2)) : arq === c);
    for (const arq of naoDisparam) expect(casa(arq), arq).toBe(false);
    expect(casa('fretemax-projeto-final/functions/index.js')).toBe(true);
    expect(casa('fretemax-projeto-final/functions/package.json')).toBe(true);
    expect(casa('fretemax-projeto-final/firebase.json')).toBe(true);
  });

  it('o fluxo de homologação nunca usa o segredo nem o projeto de produção', () => {
    expect(texto).not.toContain('secrets.FIREBASE_SERVICE_ACCOUNT }}');
    expect(texto).not.toMatch(/--project\s+fretemax-4b257/);
  });

  it('a homologação usa uma versão fixa do firebase-tools da linha 16 (a da produção)', () => {
    expect(texto).toMatch(/npm install -g firebase-tools@16\.\d+\.\d+ /);
  });
});
