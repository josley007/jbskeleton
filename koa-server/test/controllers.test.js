// node --test test/controllers.test.js — 在临时目录编译和扫描，不读取工作区 dist。
'use strict';

const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const Koa = require('koa');
const bodyParser = require('koa-bodyparser');

const root = path.resolve(__dirname, '..');
const crud = ['GET /', 'GET /:id', 'POST /', 'PUT /', 'DEL /'];
const contracts = {
  account: ['系统账号', '系统账号', [
    'GET /', '我的信息@GET /mine', 'GET /:id', '更新我的信息@PUT /mine', 'PUT /', 'DEL /',
  ]],
  api: ['API配置', 'API接口权限管理', ['GET /', 'PUT /', 'DEL /']],
  department: ['department', '', [
    'GET /', 'GET /tree', 'GET /:id/members', 'POST /:id/members', 'POST /:id/leader',
    'GET /:id', 'POST /', 'PUT /', 'DEL /', 'DEL /node/:id', 'DEL /members/:id',
  ]],
  file: ['文件资源', '文件资源', ['查询@GET /', '上传@POST /']],
  material: ['资料管理', '', crud],
  notification: ['通知', '站内通知', [
    '未读数量@GET /count/unread', 'GET /', 'GET /:id', 'POST /',
    '全部已读@PUT /read/all', '标记已读@PUT /:id/read', 'DEL /',
  ]],
  right: ['api权限配置', '用户侧操作权限配置', crud],
  role: ['角色', '账号角色', crud],
  token: ['访问令牌', '访问令牌', ['GET /', 'GET /:id', 'DEL /']],
};
const names = Object.keys(contracts);

function compile(dir) {
  const ts = require(require.resolve('typescript', { paths: [root, path.resolve(root, '../jb-admin')] }));
  const { compilerOptions } = require('../tsconfig.json');
  const { options, errors } = ts.convertCompilerOptionsFromJson(compilerOptions, root);
  assert.equal(options.strict, true);
  const program = ts.createProgram(
    names.map((name) => path.join(root, 'src/package', name, 'controller.ts')),
    { ...options, typeRoots: [path.join(root, 'node_modules/@types')], outDir: path.join(dir, 'dist') },
  );
  const result = program.emit();
  const diagnostics = [...errors, ...ts.getPreEmitDiagnostics(program), ...result.diagnostics];
  assert.equal(diagnostics.length, 0, ts.formatDiagnostics(diagnostics, {
    getCurrentDirectory: () => root, getCanonicalFileName: (p) => p, getNewLine: () => '\n',
  }));
  assert.equal(result.emitSkipped, false);
}

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-controllers-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  compile(dir);
  const load = (name) => require(path.join(dir, name));
  function write(name, contents) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
  }
  function copy(name) {
    write(name, fs.readFileSync(path.join(root, name)));
  }
  function stub(name, value) {
    write(name, '');
    load(name);
    const id = require.resolve(path.join(dir, name));
    require.cache[id].exports = value;
    t.after(() => { delete require.cache[id]; });
  }

  // 临时树只包含扫描器、路由、中间件和测试替身。遗漏的依赖会直接加载失败。
  for (const dep of ['@koa/router', '@stdlib/utils-escape-regexp-string']) {
    stub(`node_modules/${dep}/index.js`, require(dep));
  }
  for (const name of ['response', 'auth-decode', 'token-validate', 'permissions-filter']) {
    copy(`src/middleware/${name}.js`);
  }
  copy('src/controller.js');
  copy('util/intercepters.js');
  stub('config/apiAccessConfig.js', { validateURLandMethod: () => false });
  stub('util/log.js', { debug() {}, error() {} });
  stub('util/jwt.js', {
    decodeToken: (role) => ({ _id: 'self', role, exp: Date.now() / 1000 + 600 }),
  });

  const apis = [];
  const calls = [];
  const models = {};
  for (const name of names) {
    copy(`src/package/${name}/controller.ts`);
    models[name] = class Model {
      constructor(data) { Object.assign(this, data, { _id: 'new' }); }
      async save() { return this; }
    };
    stub(`src/package/${name}/model/index.js`, models[name]);
  }
  stub('src/package/api/service/index.js', {
    recordMappingApi(api) {
      apis.push({ ...api, _id: apis.length + 1, auth: 1 });
      return `${api.method} ${api.path}`;
    },
    pruneOrphanApis() {},
  });
  models.api.find = ({ model, method }) => ({
    sort: () => apis.filter((api) => api.model === model && (method.$in || [method]).includes(api.method)),
  });
  models.right.find = async () => [];
  models.role.findOne = async ({ name }) => ({
    permission: name === 'guest' ? [] : ['read', 'create', 'update', 'delete'],
  });
  models.token.findOne = async () => ({});
  models.account.findById = (id) => ({
    status: 'active', toObject: () => ({ _id: id }), lean: () => (id === 'missing' ? null : { _id: id }),
  });
  models.account.findByIdAndUpdate = async (id, data, options) => {
    calls.push({ id, data, options });
    return data;
  };
  const base = {};
  for (const action of ['baseGetAll', 'baseGetById', 'basePost', 'basePut', 'baseDel']) {
    base[action] = async (ctx, model, filter) => {
      const name = names.find((key) => models[key] === model);
      calls.push({ action, name, body: ctx.request.body, filter });
      ctx.success({ action, name });
    };
  }
  stub('src/baseController.js', base);
  stub('util/uploader/azureService.js', class {
    async checkExist(key) { return key === 'found'; }
    async getPublicUrl(key) { return `url/${key}`; }
  });
  stub('util/uploader/index.js', class {
    constructor(options) { calls.push(options); }
    isAssetTypeInImage() { return false; }
    async exec() { return { fileValue: 'local-path' }; }
    async cosUpload() { return 'cos-path'; }
  });
  models.file.create = async (data) => calls.push(data);
  return { apis, calls, models, load, copy };
}

function createRequest(load, matched) {
  const app = new Koa();
  app.silent = true;
  app.use(bodyParser());
  app.use(load('src/middleware/response'));
  app.use(async (ctx, next) => {
    ctx.request.files = ctx.request.body?.files;
    try {
      await next();
    } catch (error) {
      if (![401, 403].includes(error.status)) throw error;
      ctx.error(error.status, error.message);
    }
  });
  for (const name of ['auth-decode', 'token-validate', 'permissions-filter']) {
    app.use(load(`src/middleware/${name}`));
  }
  // 扫描时尚未复制旧 JS 入口，确保走自动发现分支。
  app.use(load('src/controller')());
  const dispatch = app.compose(app.middleware);
  return async (method, url, role = 'editor', body) => {
    const req = new IncomingMessage(new Socket());
    req.method = method;
    req.url = url;
    if (role) req.headers.authorization = `Bearer ${role}`;
    if (body) {
      const bytes = Buffer.from(JSON.stringify(body));
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(bytes.length);
      req.push(bytes);
    }
    req.push(null);
    const ctx = app.createContext(req, new ServerResponse(req));
    ctx.res.statusCode = 404;
    await dispatch(ctx);
    assert.equal(ctx.status, 200, `${method} ${url}`);
    if (ctx.routerPath) matched.add(`${method === 'DELETE' ? 'DEL' : method} ${ctx.routerPath}`);
    return JSON.parse(JSON.stringify(ctx.body));
  };
}

test('strict controllers with isolated Koa discovery and legacy JS imports', async (t) => {
  const { apis, calls, models, load, copy } = fixture(t);
  const matched = new Set();
  const request = createRequest(load, matched);

  await t.test('route order, action names, prefixes, metadata and JS compatibility', () => {
    assert.equal(apis.length, 47);
    const { controllerMapping } = load('dist/src/core/routing');
    for (const [model, [name, description, keys]] of Object.entries(contracts)) {
      const Controller = load(`dist/src/package/${model}/controller`).default;
      assert.equal(Controller.length, 0);
      copy(`src/package/${model}/controller/index.js`);
      const legacy = load(`src/package/${model}/controller`);
      for (const mapping of [controllerMapping(new Controller()), legacy]) {
        assert.equal(mapping.name, name);
        assert.equal(mapping.description, description);
        assert.deepEqual(Object.keys(mapping).filter((key) => key.includes('/')), keys);
        for (const key of keys) assert.equal(typeof mapping[key], 'function');
      }
      const rows = apis.filter((api) => api.model === model);
      assert.equal(rows.length, keys.length);
      keys.forEach((key, index) => {
        const [action, signature] = key.includes('@') ? key.split('@') : ['', key];
        const [method, suffix] = signature.split(' ');
        const defaults = { GET: suffix === '/:id' ? 'id查询' : '列表', POST: '创建', PUT: '更新', DEL: '删除' };
        const { _id, auth, ...actual } = rows[index];
        assert.deepEqual(actual, {
          model, name, description, index, method, actionName: action || defaults[method],
          path: `/${model}${suffix === '/' ? '' : suffix}`,
        });
      });
    }
  });

  await t.test('existing CRUD subsets and DEL permissions', async () => {
    const actions = ['baseGetAll', 'baseGetById', 'basePost', 'basePut', 'baseDel'];
    for (const name of ['api', 'department', 'material', 'right', 'role', 'token']) {
      for (const key of contracts[name][2]) {
        if (!crud.includes(key) || (name === 'department' && key === 'POST /')) continue;
        const [verb, path] = key.split(' ');
        const method = verb === 'DEL' ? 'DELETE' : verb;
        const result = await request(method, `/${name}${path === '/' ? '' : '/id'}`);
        assert.deepEqual(result, { code: 200, data: { name, action: actions[crud.indexOf(key)] } });
      }
    }
    const before = calls.length;
    assert.equal((await request('DELETE', '/role?id=x', '')).code, 401);
    assert.equal((await request('DELETE', '/ROLE/?id=x', 'guest')).code, 403);
    assert.equal(calls.length, before);
    const grant = apis.find((api) => api.method === 'DEL' && api.path === '/role');
    const rights = t.mock.method(models.right, 'find', async ({ user, api }) =>
      (user === 'self' && api === grant._id ? [grant] : []));
    try {
      assert.equal((await request('DELETE', '/role?id=x', 'guest')).code, 200);
      assert.equal((await request('DELETE', '/right?id=x', 'guest')).code, 403);
    } finally {
      rights.mock.restore();
    }
  });

  await t.test('account admin checks, search, /mine precedence and profile fields', async () => {
    calls.length = 0;
    for (const [method, url] of [['GET', '/account'], ['GET', '/account/x'], ['PUT', '/account'], ['DELETE', '/account']]) {
      assert.equal((await request(method, url)).code, 403);
    }
    assert.equal(calls.length, 0);
    await request('GET', '/account?search=test', 'admin');
    assert.deepEqual(calls.at(-1).filter, {
      $or: ['username', 'name', 'phone'].map((key) => ({ [key]: { $regex: 'test', $options: 'i' } })),
    });
    assert.deepEqual(await request('GET', '/account/mine'), { code: 200, data: { _id: 'self' } });
    assert.ok(calls.at(-1).data.lastActiveDate instanceof Date);
    assert.equal((await request('GET', '/account/x', 'admin')).data.action, 'baseGetById');
    const body = { _id: 'other', name: 'A', role: 'admin', password: 'x', confirmPassword: 'x' };
    await request('PUT', '/account/mine', 'editor', { ...body, age: 0, nickname: '', avatar: null });
    assert.deepEqual(calls.at(-1), {
      id: 'self', data: { name: 'A', age: 0 }, options: { returnDocument: 'after' },
    });
    assert.equal((await request('PUT', '/account/mine', 'editor', { role: 'admin' })).code, 400);
    await request('PUT', '/account', 'admin', body);
    assert.deepEqual(calls.at(-1).body, { _id: 'other', name: 'A', role: 'admin' });
    assert.equal((await request('DELETE', '/account?id=x', 'admin')).data.action, 'baseDel');
  });

  await t.test('notification scope, read operations and admin-only distribution', async () => {
    const model = models.notification;
    model.countDocuments = async (query) => { calls.push(query); return 2; };
    model.findOne = async (query) => { calls.push(query); return null; };
    model.insertMany = async (rows) => rows;
    model.updateMany = async (...args) => { calls.push(args); return { modifiedCount: 2 }; };
    model.findOneAndUpdate = async (...args) => { calls.push(args); return null; };
    await request('GET', '/notification?user=other');
    assert.deepEqual(calls.at(-1).filter, { user: 'self' });
    assert.deepEqual((await request('GET', '/notification/count/unread')).data, { count: 2 });
    assert.deepEqual(calls.at(-1), { user: 'self', status: 'unread' });
    assert.equal((await request('GET', '/notification/x')).code, 404);
    assert.deepEqual(calls.at(-1), { _id: 'x', user: 'self' });
    assert.deepEqual((await request('PUT', '/notification/read/all')).data, { modified: 2 });
    assert.deepEqual(calls.at(-1)[0], { user: 'self', status: 'unread' });
    assert.equal((await request('PUT', '/notification/x/read')).code, 404);
    const [query, change, options] = calls.at(-1);
    assert.deepEqual(query, { _id: 'x', user: 'self' });
    assert.equal(change.status, 'read');
    assert.ok(change.readAt instanceof Date);
    assert.deepEqual(options, { returnDocument: 'after' });
    const message = { user: ['a', 'b'], title: 'hello', createdBy: 'other' };
    assert.equal((await request('POST', '/notification', 'editor', message)).code, 403);
    assert.equal((await request('POST', '/notification', 'admin', {})).code, 400);
    assert.deepEqual((await request('POST', '/notification', 'admin', message)).data,
      ['a', 'b'].map((user) => ({ user, title: 'hello', createdBy: 'self', updatedBy: 'self' })));
    assert.equal((await request('DELETE', '/notification?id=x')).data.action, 'baseDel');
    const legacy = load('src/package/notification/controller');
    for (const key of contracts.notification[2].filter((key) => key !== 'POST /')) {
      await assert.rejects(legacy[key]({ params: {}, throw(code) { throw new Error(String(code)); } }), /401/);
    }
  });

  await t.test('department tree, creation, membership, leadership and deletion', async (t) => {
    const dept = models.department;
    const account = models.account;
    const rows = [{ _id: 'b', name: 'B', parent: 'a' }, { _id: 'a', name: 'A' }, { _id: 'empty' }];
    dept.find = ({ parent }) => ({ lean: () => (parent ? rows.filter((row) => row.parent === parent) : rows) });
    dept.findById = (id) => ({
      lean: () => rows.find((row) => row._id === id),
      populate(field) {
        if (field === 'leader') return this;
        return { _id: id, parent: { path: 'a' }, async save() {} };
      },
    });
    dept.deleteOne = async ({ _id }) => {
      calls.push(_id);
      return { acknowledged: true, deletedCount: 1 };
    };
    dept.updateOne = async (...args) => calls.push(args);
    account.find = (query) => ({ lean: () => [query] });
    account.updateMany = async (...args) => calls.push(args);
    account.updateOne = async (...args) => calls.push(args);
    assert.deepEqual((await request('GET', '/department/tree')).data, [
      { _id: 'a', name: 'A', children: [{ _id: 'b', name: 'B', parent: 'a', children: [] }] },
    ]);
    assert.equal((await request('POST', '/department', 'editor', {})).code, 400);
    const created = await request('POST', '/department', 'editor', { name: 'C', parent: 'a' });
    assert.equal(created.data.path, 'a/new');
    assert.deepEqual((await request('GET', '/department/a/members')).data, [{ department: 'a' }]);
    await request('POST', '/department/a/members', 'editor', { members: ['u'] });
    assert.deepEqual(calls.at(-1), [{ _id: { $in: ['u'] } }, { department: 'a' }]);
    await request('POST', '/department/a/leader', 'editor', { leader: 'u' });
    assert.deepEqual(calls.at(-1), [{ _id: 'a' }, { leader: 'u' }]);
    const before = calls.length;
    assert.deepEqual(await request('POST', '/department/a/leader', 'editor', { leader: 'missing' }),
      { code: 400, data: null, message: '用户不存在' });
    assert.equal(calls.length, before, 'invalid leader must not reach updateOne');
    await request('POST', '/department/a/leader', 'editor', { leader: null });
    assert.deepEqual(calls.at(-1), [{ _id: 'a' }, { leader: null }]);
    await request('DELETE', '/department/members/u');
    assert.deepEqual(calls.at(-1), [{ _id: 'u' }, { department: null }]);
    assert.equal((await request('DELETE', '/department/node/missing')).code, 400);
    assert.equal((await request('DELETE', '/department/node/a')).code, 200);
    assert.deepEqual(calls.slice(-2), ['b', 'a']);

    await t.test('waits for a delayed grandchild before deleting ancestors and responding', async (t) => {
      const gate = Promise.withResolvers();
      const order = [];
      t.mock.method(dept, 'find', ({ parent }) => ({
        lean: () => ({ a: [{ _id: 'b' }], b: [{ _id: 'c' }] }[parent] || []),
      }));
      t.mock.method(dept, 'deleteOne', async ({ _id }) => {
        order.push(_id);
        if (_id === 'c') await gate.promise;
        return { acknowledged: true, deletedCount: 1 };
      });
      const pending = request('DELETE', '/department/node/a').then((response) => {
        order.push('response');
        return response;
      });
      try {
        await new Promise(setImmediate);
        assert.deepEqual(order, ['c']);
      } finally {
        gate.resolve();
      }
      assert.equal((await pending).code, 200);
      assert.deepEqual(order, ['c', 'b', 'a', 'response']);
    });

    await t.test('child errors and missed deletes stop before the parent', async (t) => {
      const failure = new Error('child delete rejected');
      const del = t.mock.method(dept, 'deleteOne', async () => { throw failure; });
      await assert.rejects(request('DELETE', '/department/node/a'), (error) => error === failure);
      for (const result of [{ acknowledged: true, deletedCount: 0 }, { acknowledged: false, deletedCount: 1 }]) {
        del.mock.mockImplementation(async () => result);
        await assert.rejects(request('DELETE', '/department/node/a'), /部门删除失败/);
      }
      assert.deepEqual(del.mock.calls.map(({ arguments: [query] }) => query._id), ['b', 'b', 'b']);
    });

    await t.test('rejects a cycle even when an id has a different object identity', async (t) => {
      const seen = [];
      t.mock.method(dept, 'find', ({ parent }) => ({
        lean() {
          seen.push(String(parent));
          assert.ok(seen.length <= 2, 'cycle was traversed twice');
          return [{ _id: parent === 'a' ? 'b' : { toString: () => 'a' } }];
        },
      }));
      const del = t.mock.method(dept, 'deleteOne');
      await assert.rejects(request('DELETE', '/department/node/a'), /部门层级存在循环/);
      assert.deepEqual(seen, ['a', 'b']);
      assert.equal(del.mock.callCount(), 0);
    });
  });

  await t.test('file lookup, upload validation and storage dispatch without IO', async () => {
    const file = { originalFilename: 'sample.bin' };
    const upload = (query, value = file) => request('POST', `/file?${query}`, 'editor', { files: { file: value } });
    assert.equal((await request('GET', '/file?key=absent')).code, 404);
    assert.equal((await request('GET', '/file?key=found')).data, 'url/found');
    assert.equal((await upload('', [file])).message, '请选择一个文件');
    assert.equal((await upload('isImg=1')).message, 'Image only');
    assert.equal((await upload('type=unknown')).message, '未知存储类型');
    assert.equal((await upload('type=azure')).message, '文件上传失败');
    assert.equal((await upload('asAttachment=1')).data, 'local-path');
    assert.deepEqual(calls.at(-2), { file, asAttachment: true });
    assert.deepEqual(calls.at(-1), { fileName: 'sample.bin', fileValue: 'local-path', user: 'self' });
    assert.equal((await upload('type=cos&asAttachment=1')).data, 'cos-path');
    assert.equal(calls.at(-2).asAttachment, false);
  });

  assert.deepEqual(matched, new Set(apis.map((api) => `${api.method} ${api.path}`)));
});
