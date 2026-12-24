'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

const route = 'jb-admin/src/router/routes.ts';
const menu = 'jb-admin/src/menu/index.ts';
const contract = 'koa-server/src/contracts/product.ts';
const server = 'koa-server/src/package/product';
const client = 'jb-admin/src/views/business/product';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-create-'));
  t.after(() => {
    assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
    assert.match(path.basename(root), /^jb-create-[a-zA-Z0-9]+$/);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const file = (name) => path.join(root, name);
  const read = (name) => fs.readFileSync(file(name), 'utf8');
  for (const dir of ['koa-server/src/package', 'koa-server/src/contracts', 'jb-admin/src/views']) {
    fs.mkdirSync(file(dir), { recursive: true });
  }
  for (const p of ['scripts/create.cjs', 'scripts/create-templates']) {
    fs.cpSync(path.resolve(__dirname, '..', p), file(p), { recursive: true });
  }
  for (const p of [route, menu]) fs.mkdirSync(path.dirname(file(p)), { recursive: true });
  fs.writeFileSync(file(route), 'export const routes = [\r\n  ...homeRoutes,\r\n]\r\n');
  fs.writeFileSync(file(menu), 'export const menu: Array<MenuItem> = [\n];\n');
  const cli = (...args) => spawnSync(process.execPath, [file('scripts/create.cjs'), ...args],
    { cwd: root, encoding: 'utf8' });
  const snapshot = () => fs.readdirSync(root, { recursive: true }).sort().map((p) => [
    p, fs.statSync(file(p)).isFile() ? read(p) : null,
  ]);
  return { file, read, cli, snapshot, create: require(file('scripts/create.cjs')).create };
}

test('CLI generates a complete module, preserving existing registrations and rejecting repeat writes', (t) => {
  const { read, cli, snapshot } = fixture(t);
  const result = cli('product');
  assert.equal(result.status, 0, result.stderr);
  assert.match(read(server + '/controller.ts'), /export default class ProductController/);
  assert.match(read(server + '/model.ts'), /'business_product'/);
  assert.match(read(contract), /interface ProductInput/);
  assert.match(read(client + '/api.ts'), /from '@contracts\/product'/);
  assert.match(read(client + '/crud.ts'), /activityStatusDict/);
  assert.match(read(client + '/index.vue'), /name: 'BusinessProduct'/);
  assert.match(read(route), /path: '\/business\/product'/);
  assert.doesNotMatch(read(route), /(?<!\r)\n/);
  assert.match(read(menu), /url: '\/business\/product'/);
  const before = snapshot();
  assert.equal(cli('product').status, 1);
  assert.deepEqual(snapshot(), before);
  assert.equal(cli('sales-order').status, 0);
  assert.match(read(route), /BusinessSalesOrder/);
  assert.match(read(route), /\.\.\.homeRoutes/);
  assert.equal(read(menu).split("url: '/business/product'").length, 2);
});

test('invalid names, path traversal, public routes, extra arguments and concurrent runs fail closed', (t) => {
  const { file, create, cli, snapshot } = fixture(t);
  const before = snapshot();
  for (const name of [undefined, '', '.', '..', '../product', '..\\escape', 'a/b', 'D:\\tmp',
    'foo.ts', 'Product', 'a\n', 'con', 'com1', 'register', 'user-login', 'a-disable', 'a'.repeat(49)]) {
    assert.throws(() => create(name));
  }
  assert.equal(cli('product', '--force').status, 1);
  assert.deepEqual(snapshot(), before);
  fs.mkdirSync(file('.create.lock'));
  assert.throws(() => create('product'), /EEXIST/);
  assert.ok(fs.existsSync(file('.create.lock')));
});

test('preflight detects collisions, missing input and changed registries before creating files', (t) => {
  for (const target of [server, client, contract, route, menu, 'scripts/create-templates/model.ts.tpl']) {
    const { file, create, snapshot } = fixture(t);
    if (target === client || target === server) fs.mkdirSync(file(target), { recursive: true });
    else if (target === menu) fs.appendFileSync(file(menu), "\n// '/business/product'\n");
    else if (target === route || target === contract) fs.writeFileSync(file(target), 'existing');
    else fs.unlinkSync(file(target));
    const before = snapshot();
    assert.throws(() => create('product'));
    assert.deepEqual(snapshot(), before);
  }
});

test('refuses a linked parent before writing', (t) => {
  const { file, create, snapshot } = fixture(t);
  const before = snapshot();
  const lstat = fs.lstatSync;
  t.mock.method(fs, 'lstatSync', (name, opts) => name === file('jb-admin/src/views')
    ? { isSymbolicLink: () => true } : lstat(name, opts));
  assert.throws(() => create('product'), /链接/);
  assert.deepEqual(snapshot(), before);
});

test('a failure replacing the menu restores the route and all newly created paths', (t) => {
  const { file, create, snapshot } = fixture(t);
  const before = snapshot();
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file(menu)) throw new Error('simulated write failure');
    return rename(from, to);
  });
  assert.throws(() => create('product'), /simulated write failure/);
  assert.deepEqual(snapshot(), before);
});
