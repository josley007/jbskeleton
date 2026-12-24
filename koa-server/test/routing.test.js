// Build first, then run node --test test/routing.test.js from koa-server.
'use strict';

const assert = require('node:assert/strict');
const { channel } = require('node:diagnostics_channel');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const { Controller, Get, controllerMapping } = require('../dist/src/core/routing');

test('mapping preserves the final method, action and receiver, rejecting duplicate routes', () => {
  class Sample {
    show() { return this.value; }
  }
  Controller({ name: '示例' })(Sample);
  const instance = new Sample();
  instance.value = 42;
  const initializers = [];
  const context = {
    access: { get: (target) => target.show },
    addInitializer: (fn) => initializers.push(fn),
  };
  Get('/item/', '详情')(Sample.prototype.show, context);
  Get('/item', '另一个动作')(Sample.prototype.show, context);
  Sample.prototype.show = function wrapped() { return this.value + 1; };
  initializers[0].call(instance);
  assert.equal(controllerMapping(instance)['详情@GET /item'](), 43);
  assert.throws(() => initializers[1].call(instance), /Duplicate route/);
  assert.throws(() => controllerMapping({}), /Missing @Controller/);
});

// Stub before the first require. Never start app.js or load the real DB, config or log sinks.
function stub(t, name, exports) {
  const id = require.resolve(name);
  const previous = require.cache[id];
  require.cache[id] = { id, filename: id, loaded: true, exports };
  t.after(() => {
    if (previous) require.cache[id] = previous;
    else delete require.cache[id];
  });
}

test('original Koa scanner, auth chain and compiled dict controller over loopback', async (t) => {
  const apis = [];
  const grants = new Set();
  const queries = [];
  const writes = [];
  const lookups = [];
  let bypass = false;
  const item = { _id: 'd1', type: 'private-type', label: 'private-label', status: 'active' };
  class Dict {
    constructor(data) { Object.assign(this, data); }
    async save() { writes.push({ ...this }); return this; }
    static schema = { paths: { type: { instance: 'String' }, status: { instance: 'String' } } };
    static find(query) {
      queries.push(query);
      return {
        sort(order) {
          if (query.status === 'active') {
            assert.deepEqual(order, { type: 1, order: 1 });
            return [item];
          }
          return this;
        },
        limit() { return this; },
        skip() { return this; },
        populate() { return this; },
        lean() { return [item]; },
      };
    }
    static async countDocuments() { return 1; }
    static findById(id) { return { populate: () => (id === item._id ? item : null) }; }
    static findByIdAndUpdate(id, data) {
      writes.push(data);
      return { _id: id, label: data.label, exec: async () => ({}) };
    }
    static async deleteMany(filter) { return { deletedCount: filter._id.$in.length }; }
  }
  stub(t, '../src/package/dict/model', Dict);
  stub(t, '../util/log', { debug() {}, error() {}, info() {} });
  stub(t, '../config/dataMap', { queryMap: [] });
  stub(t, '../config/apiAccessConfig', { validateURLandMethod: () => bypass });
  stub(t, '../src/package/api/service', {
    recordMappingApi(api) {
      apis.push({ ...api, auth: 1, _id: api.index });
      return `${api.method} ${api.path}`;
    },
    pruneOrphanApis() {},
  });
  stub(t, '../src/package/api/model', {
    find({ model, method, deprecated, path: template }) {
      lookups.push({ model, method, template });
      return {
        sort: () => apis.filter((api) => (model === undefined || api.model === model)
          && (template === undefined || (template instanceof RegExp ? template.test(api.path) : api.path === template))
          && (method.$in || [method]).includes(api.method) && api.deprecated !== deprecated.$ne)
          .sort((a, b) => a.index - b.index),
      };
    },
  });
  stub(t, '../src/package/right/model', {
    find: async ({ user, api }) => (user === 'u1' ? (api.$in || [api]).filter((id) => grants.has(id)) : []),
  });
  stub(t, '../src/package/role/model', {
    findOne: async ({ name }) => ({
      permission: { editor: ['read', 'create', 'update'], remover: ['delete'] }[name] || [],
    }),
  });
  stub(t, '../src/package/account/model', { findById: async () => ({ status: 'active' }) });
  stub(t, '../src/package/token/model', { findOne: async () => ({}) });
  stub(t, '../util/jwt', {
    decodeToken: (token) => (['editor', 'guest', 'remover', 'admin'].includes(token)
      ? { _id: token === 'editor' ? 'u1' : 'u2', role: token, exp: Date.now() / 1000 + 600 } : null),
  });

  const app = new Koa();
  app.silent = true;
  app.use(bodyParser());
  app.use(require('../src/middleware/response'));
  app.use(require('../src/middleware/auth-decode'));
  app.use(require('../src/middleware/token-validate'));
  app.use(require('../src/middleware/permissions-filter'));
  app.use((ctx, next) => {
    if (ctx.query.cached) return ctx.success('cache');
    return next();
  });
  const DictController = require('../dist/src/package/dict/controller').default;
  const del = t.mock.method(DictController.prototype, 'del');
  const baseDel = t.mock.method(require('../src/baseController'), 'baseDel');
  const deleteMany = t.mock.method(Dict, 'deleteMany');
  const scan = require('../src/controller');
  const packages = path.resolve(__dirname, '../src/package');
  const readDir = fs.readdirSync;
  const listing = t.mock.method(fs, 'readdirSync', (dir, ...args) => (
    path.resolve(dir) === packages ? ['dict'] : readDir(dir, ...args)
  ));
  try {
    const routes = scan();
    assert.equal(scan(), routes);
    app.use(routes);
  } finally {
    listing.mock.restore();
  }
  assert.deepEqual(apis.map(({ method, path: url, actionName, index }) => [method, url, actionName, index]), [
    ['GET', '/dict', '列表', 0],
    ['GET', '/dict/:id', 'id查询', 1],
    ['POST', '/dict', '创建', 2],
    ['PUT', '/dict', '更新', 3],
    ['DEL', '/dict', '删除', 4],
  ]);
  assert.ok(apis.every((api) => api.model === 'dict' && api.name === '字典' && api.description === ''));

  const timings = [];
  const timing = channel('jbskeleton.dict.timing');
  const collect = (event) => timings.push(event);
  timing.subscribe(collect);
  t.after(() => timing.unsubscribe(collect));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function request(method, url, token = 'editor', body) {
    const headers = token ? { authorization: `Bearer ${token}` } : {};
    if (body) headers['content-type'] = 'application/json';
    const res = await fetch(origin + url, {
      method, headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    assert.equal(res.status, 200);
    return res.json();
  }

  assert.deepEqual(await request('GET', '/dict', ''), {
    code: 401, data: null, message: 'API Authentication Error',
  });
  assert.equal((await request('GET', '/dict', 'invalid')).code, 401);
  assert.deepEqual(await request('GET', '/dict', 'guest'), {
    code: 403, data: null, message: 'Forbidden',
  });
  assert.equal((await request('GET', '/dict/d1', 'guest')).code, 403);
  assert.equal((await request('POST', '/dict', 'guest', item)).code, 403);
  assert.equal(queries.length, 0);
  assert.equal(timings.length, 0);

  await t.test('explicit checks precede cache and reject missing or stale registrations even on bypass', async () => {
    const detail = apis.find((api) => api.path === '/dict/:id');
    bypass = true;
    assert.equal((await request('GET', '/dict?cached=1', 'guest')).code, 403);
    assert.equal((await request('GET', '/dict/d1', 'guest')).code, 403);
    detail.deprecated = true;
    assert.equal((await request('GET', '/dict/d1', '')).code, 401);
    assert.equal((await request('GET', '/dict/d1', 'editor')).code, 403);
    assert.deepEqual(await request('GET', '/dict/d1', 'admin'), { code: 200, data: item });
    detail.deprecated = false;
    bypass = false;
    const n = lookups.length;
    assert.equal((await request('GET', '/dict/id-with-hyphen', 'editor')).code, 200);
    assert.equal(lookups.length, n + 1);
    assert.equal(lookups[n].template, '/dict/:id');
  });

  assert.deepEqual(await request('GET', '/dict?type=private-type&status=inactive'), {
    code: 200, data: [item],
  });
  assert.equal(queries[0].status, 'active');
  assert.match(item.type, queries[0].type.$regex);
  assert.doesNotMatch('other', queries[0].type.$regex);
  assert.deepEqual(await request('GET', '/dict?needPage=1&pageSize=5'), {
    code: 200, data: { items: [item], currentPage: 1, pageSize: 5, totalNum: 1, isMore: 0 },
  });
  assert.equal(queries.length, 2);
  assert.deepEqual(await request('GET', '/dict/d1'), { code: 200, data: item });
  assert.deepEqual(await request('POST', '/dict', 'editor', item), {
    code: 200, data: { ...item, createdBy: 'u1', updatedBy: 'u1' },
  });
  assert.deepEqual(await request('PUT', '/dict?id=d1', 'editor', { label: 'new' }), {
    code: 200, data: { _id: 'd1', label: 'new' },
  });

  await t.test('Zod rejects invalid bodies before writes and forwards only parsed fields', async () => {
    const invalid = { label: ' ', status: 'private-status', $set: { label: 'private' } };
    const before = writes.length;
    assert.equal((await request('POST', '/dict', 'guest', invalid)).code, 403);
    for (const [method, body] of [
      ['POST', invalid], ['POST', [item, invalid]], ['POST', { label: 'ok', order: {} }],
      ['PUT', [{ label: 'missing id' }]], ['PUT', { id: 'd1', $unset: { status: 1 } }],
      ['DELETE', { id: { $ne: null } }],
    ]) {
      assert.deepEqual(await request(method, '/dict', method === 'DELETE' ? 'remover' : 'editor', body),
        { code: 400, data: null, message: '请求参数无效' });
    }
    assert.equal(writes.length, before);
    assert.equal(deleteMany.mock.callCount(), 0);
    const extra = { createdBy: 'forged', $set: { type: 'forged' }, secret: 'private' };
    assert.deepEqual(await request('POST', '/dict', 'editor', { ...extra, label: ' A ', order: '2' }), {
      code: 200, data: { label: 'A', order: 2, createdBy: 'u1', updatedBy: 'u1' },
    });
    assert.deepEqual(await request('POST', '/dict', 'editor', [item, { label: 'B', value: 0, ...extra }]),
      { data: 2, code: 200 });
    assert.deepEqual(writes.at(-1), { label: 'B', value: '0', createdBy: 'u1', updatedBy: 'u1' });
    assert.deepEqual(await request('PUT', '/dict', 'editor', [{ _id: 'd1', order: '7', ...extra }]),
      { data: 1, code: 200 });
    assert.equal(writes.at(-1).order, 7);
    assert.deepEqual(Object.keys(writes.at(-1)).sort(), ['_id', 'order', 'updatedAt', 'updatedBy']);
  });

  async function checkDelete(token, code, url = '/dict?id=d1,d2') {
    const before = baseDel.mock.callCount();
    const beforeController = del.mock.callCount();
    const result = await request('DELETE', url, token);
    const expected = before + (code === 200 ? 1 : 0);
    assert.equal(del.mock.callCount(), beforeController + (code === 200 ? 1 : 0), 'DictController.del calls');
    assert.equal(baseDel.mock.callCount(), expected, 'baseDel calls');
    assert.equal(deleteMany.mock.callCount(), expected, 'deleteMany calls');
    if (code === 200) {
      assert.deepEqual(result, { code, data: { deletedCount: 2 } });
    } else {
      assert.deepEqual(result, { code, data: null, message: code === 401 ? 'API Authentication Error' : 'Forbidden' });
    }
  }

  const legacy = apis.find((api) => api.method === 'DEL');
  await t.test('DEL registration requires delete permission or a personal grant', async () => {
    await checkDelete('', 401);
    await checkDelete('editor', 403);
    await checkDelete('editor', 403, '/dict/?id=d1,d2');
    await checkDelete('', 401, '/DICT?id=d1,d2');
    await checkDelete('remover', 200);
    grants.add(legacy._id);
    await checkDelete('editor', 200);
    await checkDelete('guest', 403);
    grants.clear();
  });

  const full = { ...legacy, method: 'DELETE', _id: 'full', index: legacy.index + 1 };
  apis.push(full);
  await t.test('DELETE registration and either equivalent restricted grant remain valid', async () => {
    legacy.deprecated = true;
    await checkDelete('editor', 403);
    await checkDelete('remover', 200);
    grants.add(full._id);
    await checkDelete('editor', 200);
    legacy.deprecated = false;
    await checkDelete('editor', 200);
    grants.clear();
    grants.add(legacy._id);
    await checkDelete('editor', 200);
    grants.clear();
  });

  await t.test('stricter active deletion policy wins regardless of alias or order', async () => {
    full.auth = 0;
    grants.add(full._id);
    await checkDelete('', 401);
    await checkDelete('editor', 403);
    full.path = '/DICT/';
    await checkDelete('editor', 403);
    full.path = legacy.path;
    await checkDelete('remover', 200);
    grants.clear();
    legacy.auth = 2;
    await checkDelete('', 401);
    await checkDelete('guest', 200);
    full.auth = 1;
    full.index = -1;
    await checkDelete('guest', 403);
    full.deprecated = true;
    await checkDelete('guest', 200);
    legacy.auth = 0;
    await checkDelete('', 200);
  });
  assert.equal(timings.length, 2);
  for (const event of timings) {
    assert.deepEqual(Object.keys(event).sort(), ['durationMs', 'method']);
    assert.equal(event.method, 'getAll');
    assert.ok(Number.isFinite(event.durationMs) && event.durationMs >= 0);
  }
});
