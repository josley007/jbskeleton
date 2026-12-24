// Run with node --test e2e/local.test.mjs. No browser, service or project config required.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { guardBrowser, localFetch, localUrl, smokeSettings } from './local.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'jb-e2e-settings-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'koa-server'));
  const root = pathToFileURL(dir + sep);
  return {
    resolve: env => smokeSettings(env, root),
    write: (name, value) => writeFileSync(new URL(name, root), value),
  };
}

test('admin environment wins, deployment files stay separate', t => {
  const { resolve, write } = fixture(t);
  const dev = randomUUID() + '#=';
  const compose = randomUUID();
  const override = randomUUID();
  const deployed = { BASE_URL: 'http://[::1]:8080/' };
  write('.env', `ADMIN_PASSWORD=${compose}\n`);
  assert.throws(() => resolve({}));
  write('koa-server/.env.local', `\uFEFFADMIN_PASSWORD="${dev}"\r\n`);
  assert.ok(resolve({}).password === dev);
  assert.ok(resolve(deployed).password === compose);
  assert.ok(resolve({ ...deployed, E2E_MODE: 'dev' }).password === dev);
  assert.ok(resolve({ ADMIN_PASSWORD: override, E2E_PWD: randomUUID() }).password === override);
  assert.ok(resolve({ ...deployed, ADMIN_PASSWORD: override }).password === override);
  assert.throws(() => resolve({ E2E_USER: 'another' }));
  assert.throws(() => resolve({ E2E_MODE: 'unknown' }));
  write('koa-server/.env.local', 'ADMIN_PASSWORD=  \nJWT_SECRET=' + randomUUID());
  assert.throws(() => resolve({}));
});

test('both origins are validated before loading or using any credentials', t => {
  const { resolve } = fixture(t);
  for (const value of ['http://localhost.invalid', 'http://127.0.0.1@outside.invalid',
    'http://outside.invalid:5173', 'https://[::2]', 'file:///login', 'http://user@localhost']) {
    for (const field of ['BASE_URL', 'API_URL']) {
      assert.throws(() => resolve({ [field]: value }), /Local test target/);
      assert.throws(() => resolve({ [field]: value, ADMIN_PASSWORD: randomUUID() }));
    }
  }
  assert.throws(() => localUrl('mongodb://outside.invalid', ['mongodb:']));
});

test('direct requests reject redirects and never fetch remote URLs', async t => {
  const send = t.mock.method(globalThis, 'fetch', async () => ({}));
  assert.throws(() => localFetch('https://outside.invalid/login'));
  await localFetch('http://127.0.0.1:16000/login', { redirect: 'follow' });
  assert.equal(send.mock.callCount(), 1);
  assert.equal(send.mock.calls[0].arguments[1].redirect, 'error');
});

test('browser blocks unexpected origins and login redirects', async () => {
  let handle;
  const context = { route: (_, handler) => { handle = handler; } };
  await guardBrowser(context, 'http://localhost:5173', 'http://localhost:16000');
  const visit = (url, status) => handle({
    request: () => ({ url: () => url, method: () => 'POST' }),
    abort: () => 'blocked',
    fetch: async options => {
      assert.equal(options.maxRedirects, 0);
      return { status: () => status };
    },
    fulfill: () => 'allowed',
  });
  assert.equal(await visit('http://localhost.invalid/login', 200), 'blocked');
  assert.equal(await visit('http://localhost:16000/login', 307), 'blocked');
  assert.equal(await visit('http://localhost:16000/login', 308), 'blocked');
  assert.equal(await visit('http://localhost:16000/login', 200), 'allowed');
});
