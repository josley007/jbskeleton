// node --test koa-server/test/credentials.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseEnv } = require('node:util');

const repo = path.resolve(__dirname, '../..');
const local = 'koa-server/.env.local';
const start = ['-e', "require('./koa-server/config/initEnv').loadEnvironment()"];
const compose = ['init-compose.js'];
const random = () => randomBytes(32).toString('hex');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jbs-credentials-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = name => path.join(root, name);
  const read = name => fs.readFileSync(file(name), 'utf8');
  const write = (name, data) => fs.writeFileSync(file(name), data);
  const exists = name => fs.existsSync(file(name));
  for (const name of [
    '.env.example', 'init-compose.js', 'init.ps1', 'init.sh', 'docker-compose.yml',
    'koa-server/app.js', 'koa-server/.env.development.example', 'koa-server/config/initEnv.js',
    'koa-server/util/initDbData.js', 'koa-server/util/cryptPWD.js', 'koa-server/util/jwt.js',
  ]) {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.copyFileSync(path.join(repo, name), file(name));
  }

  const env = {};
  for (const key of ['SystemRoot', 'ComSpec', 'TEMP', 'TMP', 'PATHEXT', 'HOME', 'USERPROFILE']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  function run(args, vars = {}, options = {}) {
    const { command = process.execPath, input, fail = false } = options;
    const result = spawnSync(command, args, {
      cwd: root, encoding: 'utf8', input, timeout: 20000, env: { ...env, ...vars },
    });
    assert.ifError(result.error);
    const output = result.stdout + result.stderr;
    for (const source of [vars, ...[local, '.env'].filter(exists).map(name => parseEnv(read(name)))]) {
      for (const value of [source.JWT_SECRET, source.ADMIN_PASSWORD]) {
        if (value?.trim()) assert.ok(!output.includes(value), 'credential in child output');
      }
    }
    assert.ok(fail ? result.status !== 0 : result.status === 0, 'unexpected exit ' + result.status);
    return output;
  }
  return { file, read, write, exists, run };
}

function checkGenerated(content) {
  const { JWT_SECRET: jwt, ADMIN_PASSWORD: password } = parseEnv(content);
  assert.ok([jwt, password].every(value => /^[a-f0-9]{64}$/.test(value)));
  assert.ok(jwt !== password);
}

test('development and Compose generate independent credentials once', t => {
  const { run, read, file, exists } = fixture(t);
  for (const [name, args] of [[local, start], ['.env', compose]]) {
    assert.ok(run(args).includes(name.split('/').pop()));
    const original = read(name);
    checkGenerated(original);
    if (process.platform !== 'win32') assert.equal(fs.statSync(file(name)).mode & 0o077, 0);
    const before = fs.statSync(file(name)).mtimeMs;
    run(args, { NODE_ENV: 'development' });
    assert.ok(read(name) === original);
    assert.equal(fs.statSync(file(name)).mtimeMs, before);
    assert.ok(!exists(name + '.tmp'));
  }
  assert.ok(!exists('koa-server/.env.development'));
  assert.ok(!exists('koa-server/.env'));
  for (const key of ['JWT_SECRET', 'ADMIN_PASSWORD']) {
    assert.ok(parseEnv(read(local))[key] !== parseEnv(read('.env'))[key]);
  }
});

test('app entrypoint waits for initialization before jobs and listen, including after restart', t => {
  const { file, write, run, read } = fixture(t);
  // Only run the copied entrypoint. No network, logging or database modules are loaded.
  const stub = (name, code) => {
    const target = 'koa-server/' + name + '.js';
    fs.mkdirSync(path.dirname(file(target)), { recursive: true });
    write(target, 'module.exports = ' + code);
  };
  for (const name of ['koa-bodyparser', 'koa-static', 'koa-mount', '@koa/cors']) {
    stub('node_modules/' + name, '() => {}');
  }
  stub('node_modules/koa-body', '{ koaBody() {} }');
  stub('node_modules/koa', 'class { use() {} listen() { console.info("LISTEN"); } }');
  stub('src/redis/redis', 'class { getInstance() {} }');
  stub('src/controller', '() => {}');
  stub('src/localization', '{}');
  stub('src/jobs', '() => console.info("JOBS")');
  for (const name of ['response', 'arrayQueryFormat', 'auth-decode', 'token-validate',
    'permissions-filter', 'logger', 'state', 'cacheQuery']) {
    stub('src/middleware/' + name, '() => {}');
  }
  stub('util/log', 'console');
  stub('util/initDbData', `async () => {
    await Promise.resolve();
    if (process.env.FAIL_INIT) throw Error(process.env.ADMIN_PASSWORD);
    if (!process.env.JWT_SECRET || !process.env.ADMIN_PASSWORD) throw Error();
    console.info("READY");
  }`);
  const args = ['koa-server/app.js'];
  assert.ok(/READY\s+JOBS\s+LISTEN/.test(run(args)));
  const original = read(local);
  assert.ok(/READY\s+JOBS\s+LISTEN/.test(run(args, { NODE_ENV: 'development' })));
  assert.ok(original === read(local));
  const failed = run(args, { FAIL_INIT: 'yes' }, { fail: true });
  assert.ok(!/JOBS|LISTEN/.test(failed));
});

test('partial files retain custom values, quoted credentials and CRLF', t => {
  const { run, write, read } = fixture(t);
  for (const [name, args] of [[local, start], ['.env', compose]]) {
    const jwt = random() + ' # punctuation';
    const prefix = "# custom\r\nexport JWT_SECRET = '" + jwt + "'\r\nPORT=9999\r\n";
    write(name, prefix + 'ADMIN_PASSWORD=   \r\nEXTRA=yes\r\n');
    run(args);
    const text = read(name);
    assert.ok(text.startsWith(prefix) && text.endsWith('\r\nEXTRA=yes\r\n'));
    assert.ok(parseEnv(text).JWT_SECRET === jwt);
    assert.ok(/^[a-f0-9]{64}$/.test(parseEnv(text).ADMIN_PASSWORD));
    write(name, 'ADMIN_PASSWORD=' + random());
    run(args);
    checkGenerated(read(name));
    write(name, '\uFEFFJWT_SECRET=  # keep\r\nADMIN_PASSWORD=""\r\n');
    run(args);
    assert.ok(read(name).includes('  # keep\r\n'));
    checkGenerated(read(name).slice(1));
  }
});

test('process credentials take priority without being written to disk', t => {
  const { run, exists, read } = fixture(t);
  const vars = { JWT_SECRET: random(), ADMIN_PASSWORD: random() };
  const verify = ['-e', start[1] + '; for(const k of ["JWT_SECRET","ADMIN_PASSWORD"])'
    + ' if(process.env[k] !== process.env["EXPECTED_"+k]) process.exit(2)'];
  const expected = { ...vars, EXPECTED_ADMIN_PASSWORD: vars.ADMIN_PASSWORD, EXPECTED_JWT_SECRET: vars.JWT_SECRET };
  run(verify, expected);
  assert.ok(!exists(local));
  run(start);
  const original = read(local);
  run(verify, expected);
  assert.ok(read(local) === original);
  run(compose, { JWT_SECRET: vars.JWT_SECRET });
  assert.ok(!read('.env').includes(vars.JWT_SECRET) && !!parseEnv(read('.env')).ADMIN_PASSWORD);
});

test('production and containers fail before loading services, never fall back to development', t => {
  const { run, write, exists } = fixture(t);
  write(local, 'JWT_SECRET=' + random() + '\nADMIN_PASSWORD=' + random());
  for (const NODE_ENV of ['production', 'compose']) {
    for (const key of ['JWT_SECRET', 'ADMIN_PASSWORD']) {
      const vars = { NODE_ENV, JWT_SECRET: random(), ADMIN_PASSWORD: random(), [key]: '   ' };
      assert.ok(run(['koa-server/app.js'], vars, { fail: true }).includes(key));
    }
    run(start, { NODE_ENV, JWT_SECRET: random(), ADMIN_PASSWORD: random() });
  }
  assert.ok(!exists('koa-server/.env') && !exists('.env'));
  write('koa-server/.env', 'JWT_SECRET=' + random() + '\nADMIN_PASSWORD=' + random());
  run(start, { NODE_ENV: 'production' });
  run(start, { NODE_ENV: 'compose' }, { fail: true });
});

test('conflicting writes and ambiguous blank assignments leave original file untouched', t => {
  const { run, write, read } = fixture(t);
  const duplicate = 'JWT_SECRET=' + random() + '\nJWT_SECRET=\n';
  write(local, duplicate);
  run(start, {}, { fail: true });
  assert.ok(read(local) === duplicate);
  write(local, '# keep\n');
  write(local + '.tmp', 'locked');
  run(start, {}, { fail: true });
  assert.ok(read(local) === '# keep\n' && read(local + '.tmp') === 'locked');
});

test('real bcrypt and JWT with isolated in-memory account and log doubles', async t => {
  const { file, write } = fixture(t);
  // Only the two pure JS dependencies come from the installed server.
  const server = file('koa-server');
  for (const name of ['bcryptjs', 'jsonwebtoken']) {
    fs.mkdirSync(path.join(server, 'node_modules', name), { recursive: true });
    write('koa-server/node_modules/' + name + '/index.js',
      'module.exports = require(' + JSON.stringify(require.resolve(name)) + ');');
  }
  fs.mkdirSync(path.join(server, 'src/package/account'), { recursive: true });
  fs.mkdirSync(path.join(server, 'src/package/role'), { recursive: true });
  write('koa-server/src/package/role/model.js', 'exports.findOne = async () => ({});');
  write('koa-server/src/package/account/model.js', [
    'module.exports = class Account {',
    '  static findOne() { return this.saved; }',
    '  constructor(data) { Object.assign(this, data); }',
    '  save() { if (Account.saved) throw Error("duplicate"); Account.saved = this; }',
    '};',
  ].join('\n'));
  write('koa-server/util/log.js', 'exports.lines = []; exports.info = msg => exports.lines.push(msg);');
  const init = require(file('koa-server/util/initDbData'));
  const Account = require(file('koa-server/src/package/account/model'));
  const log = require(file('koa-server/util/log'));
  const original = process.env;
  process.env = { ADMIN_PASSWORD: ' ', JWT_SECRET: ' ' };
  t.after(() => { process.env = original; });
  await assert.rejects(init(), /ADMIN_PASSWORD/);
  assert.throws(() => require(file('koa-server/util/jwt')), /JWT_SECRET/);
  const password = random();
  process.env.ADMIN_PASSWORD = password;
  process.env.JWT_SECRET = random();
  await init();
  const hash = Account.saved.password;
  assert.ok(require('bcryptjs').compareSync(password, hash));
  assert.ok(!log.lines.join('').includes(password));
  process.env.ADMIN_PASSWORD = random();
  await init();
  delete process.env.ADMIN_PASSWORD;
  await init();
  assert.ok(Account.saved.password === hash);
  const jwt = require(file('koa-server/util/jwt'));
  const token = jwt.genToken({ username: 'admin' });
  assert.equal(jwt.decodeToken(token).username, 'admin');
  assert.ok(!jwt.checkSession(token + 'x'));
});

const windows = process.platform === 'win32';
const bash = windows ? path.join(process.env.ProgramFiles, 'Git/bin/bash.exe') : '/bin/bash';
const powershell = windows ? path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe') : '/usr/bin/pwsh';

for (const shell of [bash, powershell]) {
  test(path.basename(shell) + ' setup and Compose mode work offline', { skip: !fs.existsSync(shell) }, t => {
    const { file, write, read, run, exists } = fixture(t);
    fs.mkdirSync(file('jb-admin'));
    write('jb-admin/.env.development', "VITE_APP_BASE_API = ''\nVITE_APP_TITLE = ''\n");
    const vars = { PATH: [file('.'), path.dirname(process.execPath), '/usr/bin', '/bin'].join(path.delimiter) };
    const options = { command: shell, input: 'demo\nTitle\n19123\n5173\n127.0.0.1:27017\ny\n' };
    let setup;
    let initCompose;
    if (shell === bash) {
      write('yarn', '#!/bin/sh\nexit 0\n');
      write('npm', '#!/bin/sh\nexit 80\n');
      for (const name of ['yarn', 'npm']) fs.chmodSync(file(name), 0o700);
      setup = ['--noprofile', '--norc', 'init.sh'];
      initCompose = [...setup, '--compose'];
    } else {
      const prefix = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command'];
      const mocks = 'function yarn { $global:LASTEXITCODE = 0 }; function npm { throw "offline" }; ';
      setup = [...prefix, mocks + '& ./init.ps1'];
      initCompose = [...prefix, mocks + '& ./init.ps1 -Compose'];
    }
    run(initCompose, vars, options);
    assert.ok(!exists(local));
    const root = read('.env');
    checkGenerated(root);
    run(setup, vars, options);
    const original = read(local);
    checkGenerated(original);
    assert.equal(parseEnv(original).PORT, '19123');
    assert.ok(parseEnv(original).MONGO_URL.endsWith('/demo'));
    run(setup, vars, options);
    run(initCompose, vars, options);
    assert.ok(read(local) === original && read('.env') === root);
    assert.ok(!exists('koa-server/.env.development'));
  });
}

const composeCli = windows
  ? path.join(process.env.ProgramFiles, 'Docker/Docker/resources/cli-plugins/docker-compose.exe')
  : '/usr/bin/docker-compose';
test('Compose config requires both variables and accepts initialized file offline',
  { skip: !fs.existsSync(composeCli) }, t => {
    const { file, run, write } = fixture(t);
    const config = ['-p', 'credentials-test', 'config', '--quiet'];
    const vars = { DOCKER_CONFIG: file('docker-config'), DOCKER_HOST: 'unix:///nonexistent.sock' };
    const command = composeCli;
    for (const key of ['JWT_SECRET', 'ADMIN_PASSWORD']) {
      write('.env', key + '=' + random() + '\n');
      const output = run(config, vars, { command, fail: true });
      assert.ok(output.includes(key === 'JWT_SECRET' ? 'ADMIN_PASSWORD' : 'JWT_SECRET'));
    }
    run(compose);
    run(config, vars, { command });
  });
