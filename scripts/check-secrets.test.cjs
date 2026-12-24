'use strict';

// Run with node --test scripts/check-secrets.test.cjs. Never use the caller's index.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const scanner = path.join(__dirname, 'check-secrets.cjs');
const hook = path.join(__dirname, '..', '.githooks', 'pre-commit');
const marker = 'syntheticPrivateValue9283';
const token = 'sk-proj-' + marker;
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
env.GIT_CONFIG_NOSYSTEM = '1';
delete env.FORCE_COLOR;
env.GIT_TERMINAL_PROMPT = '0';

function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const isolated = {
    ...env, GIT_CONFIG_GLOBAL: path.join(dir, '.git', 'no-global-config'),
    GIT_CEILING_DIRECTORIES: path.dirname(dir),
  };
  function run(cmd, args, cwd = dir) {
    const result = spawnSync(cmd, args, { cwd, env: isolated, encoding: 'utf8', windowsHide: true });
    if (result.error) throw result.error;
    return result;
  }
  function git(...args) {
    const result = run('git', args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  function write(file, data) {
    const dest = path.join(dir, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
  }
  git('init', '--quiet', '--template=');
  return {
    dir, write, run, git,
    scan: (...args) => run(process.execPath, [scanner, ...args]),
  };
}

function expectScan(result, expected = {}) {
  const { status, stderr, stdout } = result;
  assert.equal(stdout, '');
  assert.ok(!stderr.includes(marker), 'secret leaked in diagnostics');
  assert.equal(status, Object.keys(expected).length ? 1 : 0, stderr);
  if (!status) return assert.equal(stderr, '');
  const lines = stderr.trimEnd().split(/\r?\n/);
  assert.equal(lines.pop(), 'Secret check blocked: ' + Object.keys(expected).length + ' file(s).');
  const findings = lines.map(line => JSON.parse(line));
  assert.equal(findings.length, Object.keys(expected).length);
  for (const [file, rule] of Object.entries(expected)) {
    const metadata = Array.isArray(rule) ? { file, rule: rule[0], line: rule[1] } : { file, rule };
    assert.deepEqual(findings.find(f => f.file === file), metadata);
  }
}

test('reads only index blobs by default even when the same file differs on disk', t => {
  const { dir, git, write, scan, run } = repo(t);
  const file = '子目录/with spaces.js';
  const clean = 'const secret = process.env.JWT_SECRET;';
  const unsafe = clean + '\r\nconst password = process.env.ADMIN_PASSWORD || "' + marker + '";';
  write(file, unsafe);
  expectScan(scan());
  git('add', '--', file);
  write(file, clean);
  const index = git('ls-files', '--stage');
  expectScan(run(process.execPath, [scanner], path.dirname(path.join(dir, file))),
    { [file]: ['ADMIN_PASSWORD', 2] });
  expectScan(scan('--worktree'));
  assert.equal(git('ls-files', '--stage'), index);
  git('add', '--', file);
  write(file, unsafe);
  expectScan(scan());
  expectScan(scan('--worktree'), { [file]: ['ADMIN_PASSWORD', 2] });
  fs.unlinkSync(path.join(dir, file));
  expectScan(scan('--worktree'));
  expectScan(scan());
});

test('worktree includes untracked files, honors ignores and never follows a file symlink', t => {
  const { dir, git, write, scan } = repo(t);
  write('.gitignore', 'local/\n*.ignored\n');
  write('local/.env', marker);
  write('local/file.txt', token);
  write('tracked/file.txt', 'safe');
  git('add', '--', 'tracked/file.txt');
  fs.renameSync(path.join(dir, 'tracked'), path.join(dir, 'original'));
  fs.symlinkSync(path.join(dir, 'local'), path.join(dir, 'tracked'), 'junction');
  write('token.ignored', token);
  if (process.platform !== 'win32') fs.symlinkSync('token.ignored', path.join(dir, 'link'));
  write('new file.txt', token);
  expectScan(scan());
  expectScan(scan('--worktree'), { 'new file.txt': ['API_KEY', 1] });
  git('add', '-f', '--', 'local/.env');
  expectScan(scan(), { 'local/.env': 'ENV_FILE' });
});

test('blocks environment files, binary key containers and private keys in arbitrary text', t => {
  const { write, git, scan } = repo(t);
  const expected = {};
  for (const file of ['.env', '.env.local', 'service/.env.production', 'koa-server/.env.compose',
    '.env.example.local', 'config/prod.env']) {
    write(file, '');
    expected[file] = 'ENV_FILE';
  }
  for (const ext of ['p12', 'PFX', 'key', 'pem', 'crt', 'jks']) {
    const file = 'cert/client.' + ext;
    write(file, Buffer.from([0, 255, 3]));
    expected[file] = 'KEY_FILE';
  }
  write('hidden.txt', 'header\n-----BEGIN ' + 'RSA PRIVATE KEY-----\n' + marker);
  expected['hidden.txt'] = ['PRIVATE_KEY', 2];
  git('add', '--all');
  expectScan(scan(), expected);
  expectScan(scan('--worktree'), expected);
});

test('detects provider signatures, assigned keys and fixed defaults without printing values', t => {
  const { write, scan } = repo(t);
  const fixtures = {
    'openai.txt': [token, 'API_KEY'],
    'github.txt': ['ghp_' + marker.repeat(2), 'ACCESS_TOKEN'],
    'aws.txt': ['AKIA' + 'Q'.repeat(16), 'CLOUD_KEY'],
    'slack.txt': ['xoxb-' + marker, 'ACCESS_TOKEN'],
    'settings.json': [JSON.stringify({ jwtSecret: marker }), 'JWT_SECRET'],
    'config.js': ['const secret = process.env.JWT_SECRET ?? "' + marker + '";', 'JWT_SECRET'],
    'sign.js': ['jwt.sign({ uid: 1, role: role }, "' + marker + '");', 'JWT_SECRET'],
    'verify.js': ['jwt.verify(token, "' + marker + '");', 'JWT_SECRET'],
    'util/jwt.js': ['const secret = "' + marker + '";', 'JWT_SECRET'],
    'util/initDbData.js': ['const password = "' + marker + '";', 'ADMIN_PASSWORD'],
    'compose.yaml': ['- ADMIN_PASSWORD=${ADMIN_PASSWORD:-' + marker + '}', 'ADMIN_PASSWORD'],
    'init.ts': ['const adminPassword = "' + marker + '";', 'ADMIN_PASSWORD'],
    'jb-admin/.env': ['AGENT_API_KEY=' + marker, 'SECRET_VALUE'],
    'koa-server/.env.development': ['JWT_SECRET=' + marker, 'JWT_SECRET'],
    'service.js': ['const clientSecret = "' + marker + '";', 'SECRET_VALUE'],
    'storage.yml': ['COS_SECRET_KEY: ' + marker, 'SECRET_VALUE'],
    'docs/leak.md': [token, 'API_KEY'],
  };
  const expected = {};
  for (const [file, [line, rule]] of Object.entries(fixtures)) {
    write(file, '\n' + line);
    expected[file] = [rule, 2];
  }
  expectScan(scan('--worktree'), expected);
});

test('allows public defaults, empty certificates, templates, examples, tests and references', t => {
  const { write, git, scan } = repo(t);
  const example = 'ADMIN_PASSWORD="example"\nJWT_SECRET="dummy"\nAPI_KEY=your-key';
  for (const file of ['.env.example', 'app/.env.production.sample', '.env.template', 'README.md',
    'docs/guide.txt', 'src/run.test.js', 'util/smokeTest.js', 'tests/data.json', 'app.spec.ts']) {
    write(file, example);
  }
  write('koa-server/cert/apiclient_cert.p12', '');
  write('jb-admin/.env', 'VITE_BASE_URL=/api');
  write('jb-admin/.env.development', 'VITE_PORT=3000');
  write('docs/aws.md', 'AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE');
  write('koa-server/.env.development', 'PORT=3000\nADMIN_PASSWORD=\nJWT_SECRET=""');
  write('compose.yml', 'JWT_SECRET: ${JWT_SECRET:?required}\nADMIN_PASSWORD: "${ADMIN_PASSWORD:-}"');
  write('app.js', 'const apiKey = config.apiKey;\nconst jwtSecret = process.env.JWT_SECRET;\n' +
    'const password = process.env.ADMIN_PASSWORD || "";\nif (jwtSecret === "missing") throw Error();\n' +
    'jwt.sign({ uid: 1, role: role }, jwtSecret);\njwt.verify(token, process.env.JWT_SECRET);');
  write('binary.bin', Buffer.from([1, 0, 255, 4]));
  write('scripts/check-secrets.cjs', fs.readFileSync(scanner));
  write('scripts/check-secrets.test.cjs', fs.readFileSync(__filename));
  git('add', '--all');
  expectScan(scan());
  expectScan(scan('--worktree'));
});

test('hook runs the default scanner and propagates its exit status without installation', t => {
  const { run, git, write } = repo(t);
  write('scripts/check-secrets.cjs', fs.readFileSync(scanner));
  write('.githooks/pre-commit', fs.readFileSync(hook));
  const shell = process.platform === 'win32'
    ? path.resolve(path.dirname(run('where.exe', ['git.exe']).stdout.split(/\r?\n/)[0]), '..', 'bin', 'sh.exe')
    : 'sh';
  write('.env', marker);
  expectScan(run(shell, ['.githooks/pre-commit']));
  git('add', '--', '.env');
  expectScan(run(shell, ['.githooks/pre-commit']), { '.env': 'ENV_FILE' });
});

test('invalid arguments and missing repositories fail closed without echoing input', t => {
  const { dir, scan } = repo(t);
  fs.renameSync(path.join(dir, '.git'), path.join(dir, 'disabled'));
  for (const result of [scan('--' + marker), scan()]) {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.ok(!result.stderr.includes(marker));
  }
});
