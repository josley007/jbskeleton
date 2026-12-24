'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');

const repo = path.resolve(__dirname, '../..');
const id = '0123456789abcdef01234567';
const user = 'abcdef0123456789abcdef01';

function build(t) {
  // Keep the copy beneath test so module resolution works without installing or linking dependencies.
  const root = fs.mkdtempSync(path.join(__dirname, 'crud-'));
  t.after(() => {
    assert.equal(path.dirname(root), __dirname);
    assert.match(path.basename(root), /^crud-[a-zA-Z0-9]+$/);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const server = path.join(root, 'koa-server');
  const write = (p, source) => {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, source, 'utf8');
  };
  for (const p of ['scripts/create.cjs', 'scripts/create-templates', 'koa-server/tsconfig.json',
    'koa-server/src/contracts/crud.ts', 'koa-server/src/core', 'koa-server/src/controller.js',
    'koa-server/src/middleware/response.js', 'koa-server/src/middleware/permissions-filter.js',
    'koa-server/util/pageHelper.js']) {
    fs.cpSync(path.join(repo, p), path.join(root, p), { recursive: true });
  }
  fs.mkdirSync(path.join(server, 'src/package'));
  fs.mkdirSync(path.join(root, 'jb-admin/src/views'), { recursive: true });
  write(path.join(root, 'jb-admin/src/router/routes.ts'), 'export const routes = [\n]\n');
  write(path.join(root, 'jb-admin/src/menu/index.ts'), 'export const menu: Array<MenuItem> = [\n];\n');
  require(path.join(root, 'scripts/create.cjs')).create('product');
  const tsc = require.resolve('typescript/bin/tsc', { paths: [__dirname, path.join(repo, 'jb-admin')] });
  const result = spawnSync(process.execPath, [tsc, '-p', server], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);

  const load = (p) => require(path.join(server, p));
  function stub(file, value) {
    const p = path.join(server, file + '.js');
    write(p, 'module.exports = {};\n');
    require(p);
    require.cache[p].exports = value;
  }
  const apis = [];
  stub('src/baseController', {});
  stub('util/log', { debug() {}, error: assert.fail });
  stub('config/apiAccessConfig', { validateURLandMethod: () => true });
  stub('src/package/api/service', {
    recordMappingApi(entry) { apis.push(entry); },
    pruneOrphanApis() {},
  });
  stub('src/package/api/model', {
    find: () => ({ sort: () => [{ auth: 1, _id: 'restricted' }] }),
  });
  stub('src/package/right/model', { find: () => [] });
  stub('src/package/role/model', {
    findOne: ({ name }) => ({ permission: name === 'editor' ? ['read', 'create', 'update', 'delete'] : [] }),
  });
  return { load, apis };
}

test('generated controller, real scanner, permissions, Zod, paging and disconnected Mongoose', async (t) => {
  const { load, apis } = build(t);
  const app = new Koa();
  app.use(bodyParser());
  app.use(load('src/middleware/response'));
  app.use(async (ctx, next) => {
    const role = ctx.get('x-test-role');
    ctx.user = ctx.decoded = role ? { _id: user, role } : {};
    return next();
  });
  app.use(load('src/middleware/permissions-filter'));
  app.use(load('src/controller')());
  assert.deepEqual(apis.map((api) => [api.method, api.path, api.model]), [
    ['GET', '/product', 'product'], ['GET', '/product/:id', 'product'],
    ['POST', '/product', 'product'], ['PUT', '/product', 'product'], ['DEL', '/product', 'product'],
  ]);

  const Product = load('dist/src/package/product/model').default;
  assert.equal(Product.db.readyState, 0);
  const calls = [];
  const row = { _id: id, name: 'Tea', status: 'active' };
  for (const [method, result] of Object.entries({
    find: { toArray: async () => [row] }, countDocuments: 23,
    insertOne: { acknowledged: true }, findOne: row, findOneAndUpdate: row,
    deleteMany: { deletedCount: 1 },
  })) {
    t.mock.method(Product.collection, method, async (...args) => {
      calls.push({ method, args });
      return result;
    });
  }
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  async function send(method, suffix = '', body, role = 'editor') {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/product' + suffix, {
      method, headers: { 'content-type': 'application/json', 'x-test-role': role },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 200);
    return res.json();
  }
  await t.test('auth runs before validation, with no queries on invalid inputs', async () => {
    assert.equal((await send('POST', '', {}, '')).code, 401);
    assert.equal((await send('PUT', '', {}, 'guest')).code, 403);
    assert.equal((await send('DELETE', '?id=' + id, { $where: 1 })).code, 400);
    for (const body of [{}, [], row, { name: ' ', status: 'active' }, { name: 'n', status: 'bad' },
      { name: { $ne: 1 }, status: 'active' }, { name: 'n', status: 'active', createdBy: id }]) {
      assert.equal((await send('POST', '', body)).code, 400);
    }
    for (const body of [{ _id: id }, { ...row, _id: '' }, { ...row, $set: { name: 'x' } }]) {
      assert.equal((await send('PUT', '', body)).code, 400);
    }
    for (const suffix of ['?pageSize=101', '?pageSize=-1', '?currentPage=1.2', '?currentPage=0',
      '?orderBy={}', '?orderProp=createdBy', '?orderProp=name&orderAsc=1', '?populate=author',
      '?skipPaging=true', '?status[$ne]=x', '?name=a&name=b', '?$where=1', '/invalid']) {
      assert.equal((await send('GET', suffix)).code, 400, suffix);
    }
    for (const suffix of ['', '?id=', '?id=,', '?id=' + id + ',', '?id=' + id + '&x=1',
      '?id[$ne]=null', '?id=' + Array(101).fill(id).join(',')]) {
      assert.equal((await send('DELETE', suffix)).code, 400);
    }
    assert.equal(calls.length, 0);
  });

  await t.test('pageHelper receives bounded paging, literal search and stable ordering', async () => {
    const result = await send('GET', '?currentPage=2&pageSize=10&orderProp=name&orderAsc=true&name=a.*&status=active');
    assert.equal(result.code, 200);
    assert.deepEqual(result.data, { items: [row], totalNum: 23, currentPage: 2, pageSize: 10, isMore: 1 });
    const [where, options] = calls.find((call) => call.method === 'find').args;
    assert.equal(where.status, 'active');
    assert.ok(where.name.test('A.*'));
    assert.ok(!where.name.test('abc'));
    assert.equal(options.skip, 10);
    assert.equal(options.limit, 10);
    assert.deepEqual(options.sort, { name: 1, _id: -1 });
    assert.deepEqual(Object.keys(options.projection).sort(), ['_id', 'createdAt', 'name', 'status', 'updatedAt']);
    assert.equal((await send('GET', '/' + id)).data.name, 'Tea');
  });

  await t.test('writes project input and output, use server audit fields and require nonempty ids', async () => {
    const result = await send('POST', '', { name: '  Tea  ', status: 'active' });
    assert.equal(result.code, 200);
    assert.equal(result.data.name, 'Tea');
    assert.equal(result.data.createdBy, undefined);
    const [inserted] = calls.find((call) => call.method === 'insertOne').args;
    assert.equal(String(inserted.createdBy), user);
    assert.equal(String(inserted.updatedBy), user);
    assert.equal((await send('PUT', '', row)).code, 200);
    const [where, update, options] = calls.find((call) => call.method === 'findOneAndUpdate').args;
    assert.equal(String(where._id), id);
    assert.equal(update.$set._id, undefined);
    assert.equal(String(update.$set.updatedBy), user);
    assert.equal(options.returnDocument, 'after');
    assert.equal(options.projection.name, 1);
    assert.deepEqual((await send('DELETE', '?id=' + id + ',' + id)).data, { deletedCount: 1 });
    assert.deepEqual(calls.at(-1).args[0]._id.$in.map(String), [id]);
  });

  await t.test('generic helper rejects unsafe policy, nested updates and empty arrays independently of Zod', async () => {
    const { createCrud } = load('dist/src/core/crud');
    const policy = { writable: ['name'], sortable: ['name'], filters: { name: 'exact' } };
    for (const key of ['constructor', 'createdBy', '$set', 'a.b', '_id', '__proto__']) {
      assert.throws(() => createCrud(Product, { ...policy, writable: ['name', key] }));
    }
    const crud = createCrud(Product, policy);
    const count = calls.length;
    const codes = [];
    const ctx = { error: (code) => codes.push(code), success: assert.fail };
    await crud.remove({ ...ctx, query: { id: [] } });
    await crud.remove({ ...ctx, query: { id: { $ne: null } } });
    await crud.update({ ...ctx, request: { body: { _id: id, name: { $ne: null } } } });
    await crud.create({ ...ctx, request: { body: { createdBy: user } } });
    await crud.list({ ...ctx, query: { name: { $regex: '.*' } } });
    assert.deepEqual(codes, [400, 400, 400, 400, 400]);
    assert.equal(calls.length, count);
  });
});
