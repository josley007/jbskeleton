// Offline only. No URL, credential, project checkout or Docker context overrides.
import { execFileSync, fork, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  rmSync, symlinkSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { parseEnv } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { exercise } from './e2e-isolated-checks.mjs';

const root = resolve(import.meta.dirname, '..');
const host = '127.0.0.1';
const windows = process.platform === 'win32';
const run = 'jb-e2e-' + randomUUID();
const guard = join(import.meta.dirname, 'e2e-isolated-guard.cjs');
const httpOnly = process.argv.includes('--http-only');
const cleanups = [];
let stage = 'arguments';
let interrupted = false;
const mark = name => {
  if (interrupted) throw new Error();
  stage = name;
  console.log('RUN   ' + name);
};
function check(value) {
  if (!value || interrupted) throw new Error();
}

// Never print subprocess output, thrown messages, response bodies or Playwright traces.
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);
function interrupt() { interrupted = true; }

const env = {};
for (const name of ['PATH', 'SystemRoot', 'WINDIR', 'ComSpec', 'PATHEXT', 'ProgramFiles', 'ProgramFiles(x86)']) {
  if (process.env[name]) env[name] = process.env[name];
}
const dockerHost = windows ? 'npipe:////./pipe/dockerDesktopLinuxEngine' : 'unix:///var/run/docker.sock';
function docker(...args) {
  return execFileSync('docker', ['--host', dockerHost, ...args], {
    cwd: env.HOME, env, encoding: 'utf8', timeout: 30000, windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function database(network, image, paths, command) {
  mark('create ' + image);
  const id = docker('create', '--pull=never', '--network', network, '--label', 'jb.e2e=' + run,
    ...paths.flatMap(path => ['--tmpfs', path]),
    image, ...command);
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error();
  cleanups.push(() => docker('rm', '-fv', id));
  mark('start ' + image);
  docker('start', id);
  return id;
}

// Internal Docker networks may ignore -p entirely. Keep the network internal and
// relay raw TCP via the Alpine image's BusyBox. No HTTP or DB protocol emulation.
async function relay(alpine, address, port) {
  const streams = new Set();
  const listener = createServer(socket => {
    const pipe = spawn('docker', ['--host', dockerHost, 'exec', '-i', alpine,
      'busybox', 'nc', address, String(port)], {
      cwd: env.HOME, env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
    });
    streams.add(socket);
    pipe.on('error', () => socket.destroy());
    pipe.stdin.on('error', () => socket.destroy());
    pipe.stdout.on('error', () => socket.destroy());
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      streams.delete(socket);
      pipe.kill();
    });
    socket.pipe(pipe.stdin);
    pipe.stdout.pipe(socket);
  });
  listener.listen(0, host);
  await once(listener, 'listening');
  cleanups.push(() => new Promise(done => {
    listener.close(done);
    for (const socket of streams) socket.destroy();
  }));
  return listener.address().port;
}

async function databases() {
  mark('local Docker images and private network');
  for (const image of ['mongo:7', 'redis:7-alpine']) docker('image', 'inspect', '--format', '{{.Id}}', image);
  const network = docker('network', 'create', '--internal', '--label', 'jb.e2e=' + run, run);
  if (!/^[a-f0-9]{64}$/.test(network)) throw new Error();
  cleanups.push(() => docker('network', 'rm', network));
  mark('new MongoDB and Redis on random loopback ports');
  const mongo = database(network, 'mongo:7', ['/data/db', '/data/configdb'], ['mongod', '--bind_ip_all']);
  const redis = database(network, 'redis:7-alpine', ['/data'], ['redis-server', '--save', '', '--appendonly', 'no']);
  const redisCli = (...args) => docker('exec', redis, 'redis-cli', '--raw', ...args);
  const mongoIp = docker('inspect', '--format', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', mongo);
  check(/^\d+(\.\d+){3}$/.test(mongoIp));
  mark('database readiness');
  for (let i = 0; i < 30; i++) {
    check(!interrupted);
    try {
      if (redisCli('PING') === 'PONG' && docker('exec', '-e', 'MONGOSH_DISABLE_TELEMETRY=1', mongo,
        'mongosh', '--norc', '--quiet', '--eval', 'db.runCommand({ping:1}).ok') === '1') {
        check(redisCli('DBSIZE') === '0');
        break;
      }
    } catch { /* first startup */ }
    check(i < 29);
    await delay(400);
  }
  mark('loopback TCP relays into internal network');
  return { mongoPort: await relay(redis, mongoIp, 27017), redisPort: await relay(redis, host, 6379), redisCli };
}

function copyProject(work, name, entries) {
  const from = join(root, name);
  const to = join(work, name);
  mkdirSync(to);
  check(lstatSync(from).isDirectory());
  for (const entry of entries) {
    cpSync(join(from, entry), join(to, entry), {
      recursive: true,
      filter(file) {
        const base = basename(file);
        if (/^\.env/i.test(base) && file !== join(from, '.env.development.example')) return false;
        if (['.git', 'node_modules', 'dist', 'logs', 'cert', 'wechat-info.json'].includes(base)) return false;
        const stat = lstatSync(file);
        check(stat.isDirectory() || (stat.isFile() && stat.nlink === 1));
        return true;
      },
    });
  }
  // Share installed packages only. Keep Vite caches and build output inside the copy.
  const modules = join(from, 'node_modules');
  check(lstatSync(modules).isDirectory());
  mkdirSync(join(to, 'node_modules'));
  for (const entry of readdirSync(modules, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || !entry.isDirectory()) continue;
    symlinkSync(join(modules, entry.name), join(to, 'node_modules', entry.name), 'junction');
  }
  return to;
}

function node(cwd, args, settings = {}) {
  execFileSync(process.execPath, ['--require', guard, ...args], {
    cwd, env: { ...env, ...settings }, timeout: 120000, stdio: 'ignore', windowsHide: true,
  });
}

async function start(server, port, settings) {
  const child = fork(join(server, 'app.js'), [], {
    cwd: server, execArgv: ['--require', guard], env: { ...env, ...settings },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true,
  });
  const closed = new Promise(resolveClose => child.once('close', resolveClose));
  cleanups.push(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  });
  const signal = AbortSignal.timeout(40000);
  const message = await Promise.race([once(child, 'message', { signal }), closed.then(() => [])]);
  check(message[0]?.ready?.address === host && message[0].ready.port === port);
  return child;
}

async function main() {
  check(process.argv.length === (httpOnly ? 3 : 2));
  mark('fresh source copy');
  const work = mkdtempSync(join(tmpdir(), run + '-'));
  cleanups.push(() => rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 }));
  Object.assign(env, { HOME: work, USERPROFILE: work, TEMP: work, TMP: work, TMPDIR: work,
    DOCKER_CONFIG: join(work, 'docker'), APPDATA: join(work, 'roaming'), LOCALAPPDATA: join(work, 'local') });
  mkdirSync(env.DOCKER_CONFIG);
  const server = copyProject(work, 'koa-server', [
    'src', 'util', 'config', 'scripts', 'app.js', 'tsconfig.json', 'package.json', '.env.development.example',
  ]);
  const ui = httpOnly && !existsSync(join(root, 'jb-admin/node_modules'))
    ? undefined : copyProject(work, 'jb-admin', httpOnly ? ['package.json'] : [
    'src', 'index.html', 'vite.config.ts', 'package.json', 'tsconfig.json', 'tsconfig.app.json',
    'tsconfig.node.json', 'tsconfig.vitest.json', 'public/favicon.ico',
  ]);
  mark('backend TypeScript build');
  node(server, ['scripts/build.cjs']);
  if (!httpOnly) {
    mark('Vite build without mocks');
    node(ui, ['node_modules/vite/bin/vite.js', 'build', '--outDir', join(server, 'public/admin')], {
      NODE_ENV: 'production', VITE_APP_MOCK: 'false', VITE_APP_BASE_URL: '/admin/',
      VITE_APP_BASE_API: '/', VITE_APP_TITLE: 'Isolated E2E',
    });
  }
  const { mongoPort, redisPort, redisCli } = await databases();
  mark('fresh configuration and idempotent reinitialization');
  const reservation = createServer();
  reservation.listen(0, host);
  await once(reservation, 'listening');
  reservation.unref();
  const port = reservation.address().port;
  const base = 'http://' + host + ':' + port;
  const mongoUrl = 'mongodb://' + host + ':' + mongoPort + '/' + run + '?directConnection=true';
  const local = join(server, '.env.local');
  check(!existsSync(local));
  const defaults = parseEnv(readFileSync(join(server, '.env.development.example'), 'utf8'));
  check(!defaults.ADMIN_PASSWORD?.trim() && !defaults.JWT_SECRET?.trim());
  const initialize = () => node(server, ['config/initEnv.js'], { INIT_PORT: String(port), INIT_MONGO_URL: mongoUrl });
  initialize();
  const original = readFileSync(local, 'utf8');
  const config = parseEnv(original);
  check(config.MONGO_URL === mongoUrl && config.PORT === String(port));
  check(config.ADMIN_PASSWORD?.length >= 32 && config.JWT_SECRET?.length >= 32 && config.ADMIN_PASSWORD !== config.JWT_SECRET);
  initialize();
  check(readFileSync(local, 'utf8') === original);
  await new Promise(done => reservation.close(done));
  mark('real Koa startup and database initialization');
  const app = await start(server, port, {
    NODE_ENV: 'development', SINGLE_SESSION: 'true', ADMINS: 'admin', PUBLIC_URL: base,
    MONGO_URL_AGENDA: mongoUrl, REDIS_URL: 'redis://' + host + ':' + redisPort,
    E2E_DB_PORTS: [mongoPort, redisPort].join(','), UPLOAD_DIR: join(work, 'uploads'),
  });
  const checkLive = value => check(value && app.exitCode === null && app.signalCode === null);
  await exercise({ base, password: config.ADMIN_PASSWORD, redisCli, mark, check: checkLive, ui, env, httpOnly });
  checkLive(true);
}

try {
  await main();
} catch (error) {
  console.error('FAIL  ' + stage);
  const reason = ['Timeout', 'Target page, context or browser has been closed', 'ENOENT', 'EPERM',
    'EACCES', 'ECONNRESET', 'ECONNREFUSED', 'MODULE_NOT_FOUND', 'Executable doesn\'t exist',
    'sandbox', 'Failed to launch', 'spawn', 'is not a function'].find(text => error.message?.includes(text));
  if (reason) console.error('Category: ' + reason);
  process.exitCode = 1;
} finally {
  for (const cleanup of cleanups.reverse()) {
    try { await cleanup(); } catch {
      console.error('FAIL  cleanup (' + run + ')');
      process.exitCode = 1;
    }
  }
  if (interrupted) process.exitCode = 1;
  if (!process.exitCode) console.log('PASS  isolated HTTP' + (httpOnly ? ' (browser skipped)' : ' + browser') + ' and cleanup');
}
