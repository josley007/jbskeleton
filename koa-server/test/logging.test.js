// node --test koa-server/test/logging.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const processor = require('../util/logProcessor');

const marker = 'PRIVATE_' + randomUUID().replaceAll('-', '');
const userId = '0123456789abcdef01234567';
const jwt = 'eyJhbGciOiJIUzI1NiJ9.' + marker + '.test';
const payload = Object.freeze({
  password: marker, nested: [{ 'X-API_KEY': marker, refreshToken: marker, otp: 913842 }],
  data: { value: jwt, text: marker }, [marker]: marker,
});

function clean(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  assert.ok(!/PRIVATE_|913842|eyJhbGciOiJIUzI1NiJ9|%50%52%49%56%41%54%45/i.test(text),
    'sensitive data reached a log sink');
}

function runTests() {
  const { test } = require('node:test');
  test('metadata projection skips request and response contents and untrusted URLs', () => {
    const trap = () => { throw new Error('unexpected read'); };
    const request = Object.freeze({
      method: 'POST', url: '/reset/' + marker, get body() { return trap(); },
      get headers() { return trap(); }, get query() { return trap(); },
      userInfo: payload, userAgent: marker, userId: marker,
    });
    const response = Object.freeze({
      status: 403, get body() { return trap(); }, get length() { return trap(); },
      message: marker, cache: marker, contentLength: marker,
    });
    const record = processor.processLogData(request, response, 31);
    clean(record);
    assert.equal(record.url, '/[unmatched]');
    assert.equal(record.level, 'warn');
    assert.equal(record.time, 31);
    assert.equal(processor.determineLogLevel(200, 5001), 'warn');
    assert.equal(processor.shouldLogDetails('/login', 'POST', 500), false);
    const businessError = processor.processLogData(request, { status: 200, code: 401 }, 3);
    assert.equal(businessError.status, 200);
    assert.equal(businessError.level, 'warn');
    assert.deepEqual(businessError.response, { code: 401 });
    assert.equal(processor.readStatus({ get code() { return trap(); } }, 'code'), undefined);
    assert.equal(processor.readStatus({ code: 913842 }, 'code'), undefined);
    assert.equal(processor.readStatus(new Proxy({}, { getOwnPropertyDescriptor: trap }), 'code'), undefined);
    clean(processor.processLogData({ method: marker, route: '/x?' + marker }, { status: marker }, marker));
  });

  test('nested fields, oversized summaries, binary, cycles and accessors stay private', () => {
    let reads = 0;
    const input = {
      nested: [{ 'refresh_TOKEN': marker, 'api-key': marker, password: 913842, count: 3 }],
      message: marker.repeat(30000), raw: Buffer.from(marker), err: new Error(marker),
      get bad() { reads += 1; return marker; },
      toJSON() { reads += 1; return marker; },
    };
    input.data = input;
    Object.freeze(input);
    const safe = processor.filterSensitiveData(input);
    clean(safe);
    assert.equal(safe.nested[0].count, 3);
    assert.equal(safe.nested[0].password, '[FILTERED]');
    assert.ok(input.nested[0].password === 913842 && input.data === input);
    assert.equal(safe.data, '[FILTERED]');
    clean(processor.filterSensitiveData(payload));
    clean(processor.filterSensitiveData([Buffer.from(marker), jwt, new Error(marker), 913842]));
    clean(processor.filterSensitiveData(new Proxy({}, { ownKeys() { throw new Error(marker); } })));
    clean(processor.generateSummary(input));
    clean(processor.limitDataSize(input, 8));
    clean(processor.limitDataSize(input));
    assert.equal(reads, 0);
  });

  test('manual writes project only scalar metadata and reject operator or invalid id fields', () => {
    const row = Object.freeze({
      _id: { $ne: marker }, $set: payload, 'response.data': payload, level: marker,
      get status() { throw new Error('unexpected read'); },
      method: 'POST', time: 5, url: 'https://u:' + marker + '@invalid.invalid/?key=' + marker,
    });
    const safe = processor.sanitizeLogWrite(row, true, userId);
    clean(safe);
    assert.deepEqual(safe, { url: '/[manual]', method: 'POST', time: 5 });
    assert.equal(processor.sanitizeLogWrite({}, true, userId)._id, userId);
    assert.equal(processor.sanitizeLogWrite({ id: userId }, true)._id, userId);
  });

  test('Koa application errors, upload keys and payment failures have no console bypass', () => {
    runIsolated('bypasses');
  });

  test('loopback HTTP, log4js stdout + files, jobs, mock persistence and write failures', () => {
    runIsolated('middleware');
  });
}

function runIsolated(mode) {
  // 子进程只继承测试所需的系统变量。即使回归失败，也不回显 stdout、stderr 或日志样本。
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-logging-'));
  try {
    const child = spawnSync(process.execPath, [__filename, '--isolated-logging', mode], {
      cwd: dir, encoding: 'utf8', timeout: 20000,
      env: { NODE_ENV: 'test', SystemRoot: process.env.SystemRoot, LOG_TEST_DIR: dir,
        NODE_V8_COVERAGE: process.env.NODE_V8_COVERAGE },
    });
    clean(child.stdout || '');
    clean(child.stderr || '');
    const stage = /stage=(\d+ line=\d+ code=[A-Z_]+)/.exec(child.stderr || '')?.[1] || 'startup';
    assert.ok(child.status === 0 && !child.error, 'isolated check failed at stage ' + stage);
    const logs = {};
    for (const name of ['debug/debug', 'info/info', 'error/error', 'jobs/info/info', 'jobs/error/error']) {
      const text = fs.readFileSync(path.join(dir, 'logs', name + '.log'), 'utf8');
      clean(text);
      if (mode === 'middleware') assert.ok(text.length > 0, 'empty test appender ' + name);
      logs[name] = text;
    }
    if (mode === 'bypasses') {
      for (const output of [logs['error/error'], child.stdout]) {
        assert.equal(output.match(/Koa request failed/g)?.length, 2);
        assert.ok(output.includes('Request handler failed'));
        assert.ok(output.includes('Payment notification failed'));
      }
      return;
    }
    assert.ok(child.stdout.includes('POST /account/:id 201 code=201'));
    assert.ok(child.stdout.includes('Failed to save api log'));
    assert.ok(child.stdout.includes('Failed to process api log'));
    assert.ok(child.stdout.includes('Failed to load api log'));
    assert.ok(child.stdout.includes('Error ETIMEDOUT'));
    assert.ok(logs['info/info'].includes('POST /account/:id 201'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 只加载指定文件及显式提供的依赖，禁止入口读取真实环境、证书或启动后台任务。
function loadFixture(name, dependencies) {
  const filename = require.resolve(name);
  const run = require('node:vm').compileFunction(fs.readFileSync(filename, 'utf8'),
    ['require', 'module', '__dirname', 'process'], { filename });
  const mod = { exports: {} };
  run((id) => {
    assert.ok(Object.hasOwn(dependencies, id), 'unexpected fixture dependency');
    return dependencies[id];
  }, mod, process.cwd(), { env: {}, cwd: process.cwd });
  return mod.exports;
}

async function checkBypasses(log, middleware) {
  stage = 5;
  const Koa = require('koa');
  const listening = Promise.withResolvers();
  const pass = (ctx, next) => next();
  const failure = () => Object.assign(new Error(marker), { cause: payload, config: payload });
  loadFixture('../app', {
    './config/initEnv': { loadEnvironment() {} }, path, fs: {},
    koa: class extends Koa {
      listen() { listening.resolve(super.listen(0, '127.0.0.1')); }
    },
    'koa-body': { koaBody: () => async (ctx, next) => {
      if (ctx.path === '/parser') throw failure();
      await next();
    } },
    'koa-bodyparser': () => pass, 'koa-static': () => pass, 'koa-mount': () => pass,
    '@koa/cors': () => pass, './src/redis/redis': class { getInstance() {} },
    './src/middleware/response': require('../src/middleware/response'),
    './src/middleware/arrayQueryFormat': pass, './src/middleware/auth-decode': pass,
    './src/middleware/token-validate': pass, './src/middleware/permissions-filter': pass,
    './src/middleware/cacheQuery': pass, './src/middleware/state': () => pass,
    './src/middleware/logger': middleware, './util/log': log, './util/initDbData': async () => {},
    './src/jobs': () => {}, './src/localization': { setLocale() {} },
    './src/controller': () => async (ctx) => {
      if (ctx.path === '/caught') throw Object.assign(failure(), { status: 422 });
      ctx.body = { toJSON() { throw failure(); } };
    },
  });
  const server = await listening.promise;
  try {
    if (!server.listening) await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    for (const route of ['/parser', '/serialize', '/caught']) {
      const res = await fetch(base + route + '?token=' + marker, { redirect: 'error' });
      if (route === '/caught') {
        const body = await res.json();
        assert.ok(res.status === 200 && body.code === 422 && body.message === marker);
      } else {
        assert.equal(res.status, 500);
        assert.ok((await res.text()) === 'Internal Server Error');
      }
    }
  } finally {
    server.close();
  }

  stage = 6;
  const Upload = loadFixture('../util/uploader', {
    fs: {}, path, sharp: {}, 'node:crypto': { randomUUID }, 'node:stream/promises': {},
    '../log': log, './cosService': { upload: async (options) => options },
  });
  const file = Object.freeze({ originalFilename: marker + ' a.txt', filepath: marker });
  const uploaded = await new Upload({ file }).cosUpload();
  assert.ok(uploaded.key.endsWith('/' + marker + '%20a.txt') && uploaded.filePath === marker);

  stage = 7;
  const payment = {
    parseNotifyData: async () => { throw failure(); },
    replyData: async (ok) => (ok ? 'success' : 'failure'),
  };
  const mini = loadFixture('../src/package/miniapp-disable/controller', {
    request: {}, path, fs: { readFileSync: () => Buffer.alloc(0) },
    'wechat-jssdk': { Wechat: class { constructor() { this.payment = payment; } } },
    'raw-body': async () => marker, '../../mp_user/model': {}, '../../order/model': {},
    '../../../../util/jwt': {}, '../../../../util/log': log,
  });
  const ctx = { request: {} };
  await mini['支付结果反馈@POST /paymentnotify'](ctx);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ctx.body, 'failure');
}

let stage = 0;
async function isolated() {
  // 严禁在仓库目录初始化 log4js、数据库或应用入口。
  assert.ok(process.cwd() === process.env.LOG_TEST_DIR
    && path.basename(process.cwd()).startsWith('koa-logging-'));
  const Koa = require('koa');
  const Router = require('@koa/router');
  const writes = [];
  let failure;
  class Model {
    constructor(data) {
      if (failure === 'sync') throw new Error(marker);
      this.data = data;
    }
    async save() {
      if (failure === 'async') throw new Error(marker);
      writes.push(this.data);
      return this.data;
    }
    static async create(data) { writes.push(data); }
    static findById() { throw new Error(marker); }
    static findByIdAndUpdate(id, data) {
      assert.ok(id === userId);
      writes.push(data);
      return { exec: async () => data };
    }
  }
  function mock(name, value) {
    const id = require.resolve(name);
    require.cache[id] = { id, filename: id, loaded: true, exports: value };
  }
  mock('../src/package/log/model', Model);
  mock('../util/searchQueryFormat', () => ({}));
  const log = require('../util/log');
  const middleware = require('../src/middleware/logger');
  if (process.argv[3] === 'bypasses') {
    try {
      await checkBypasses(log, middleware);
      clean(writes);
      assert.ok(!require.cache[require.resolve('../src/db')]);
    } finally {
      await new Promise((resolve, reject) => log.log4js.shutdown((err) => (err ? reject(err) : resolve())));
    }
    return;
  }
  const controller = require('../src/package/log/controller');
  const service = require('../src/package/log/service');
  const app = new Koa();
  const router = new Router();
  let serialized = 0;
  const reply = Object.freeze({
    code: 201, message: marker, data: payload,
    toJSON() { serialized += 1; return { code: 201, message: marker, data: payload }; },
  });
  app.use(async (ctx, next) => {
    const chunks = [];
    for await (const chunk of ctx.req) chunks.push(chunk);
    ctx.request.body = Object.freeze(JSON.parse(Buffer.concat(chunks).toString()));
    ctx.user = { _id: userId, username: marker, role: payload };
    ctx.state.ip = marker;
    await next();
    assert.ok(ctx.request.body.password === marker);
    assert.ok(ctx.headers.authorization === 'Bearer ' + jwt);
    if (ctx.status === 201) assert.ok(ctx.body === reply);
  });
  app.use(middleware);
  function respond(ctx) {
    ctx.status = 201;
    ctx.body = reply;
    ctx.set('Set-Cookie', 'sid=' + marker);
  }
  router.post('/account/:id', respond);
  router.post('/agent/summary', respond);
  router.post('/login', respond);
  router.post('/fail', (ctx) => {
    ctx.status = 503;
    ctx.message = marker;
    ctx.body = { message: marker, token: jwt };
  });
  app.use(router.routes());

  stage = 1;
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    async function post(url, expected = 201) {
      const res = await fetch('http://127.0.0.1:' + server.address().port + url, {
        method: 'POST', redirect: 'error',
        headers: {
          authorization: 'Bearer ' + jwt, cookie: 'sid=' + marker, 'X-Api-Key': marker,
          'user-agent': marker, username: marker, locale: marker, timezone: marker,
          'app-version': marker, referer: 'https://invalid.invalid/?key=' + marker,
        },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, expected);
      if (expected === 201) {
        const body = await res.json();
        assert.ok(body.data.data.value === jwt && body.message === marker);
        assert.ok(res.headers.get('set-cookie').includes(marker));
      } else if (expected === 503) {
        assert.ok((await res.json()).token === jwt);
      } else await res.text();
    }
    await post('/account/' + marker + '?q=%50%52%49%56%41%54%45&token=' + marker);
    await post('/agent/summary?prompt=' + marker);
    await post('/login?password=' + marker);
    await post('/fail', 503);
    await post('/bad%ZZ/' + marker, 404);
    for (const url of ['/health', '/ping', '/public/x.js', '/apilog', '/log']) {
      await post(url + '?t=' + marker, 404);
    }
    assert.equal(serialized, 3);
    assert.equal(writes.length, 5);
    clean(writes);
    assert.equal(writes[0].url, '/account/:id');
    assert.equal(writes[0].user_id, userId);
    assert.deepEqual(writes[0].response, { code: 201 });
    assert.equal(writes[3].level, 'error');
    assert.equal(writes[4].url, '/[unmatched]');
    stage = 2;
    failure = 'async';
    await post('/login');
    failure = 'sync';
    await post('/login');
    failure = null;
    const thrown = new Error(marker);
    const ctx = { state: { cache: true }, request: { method: 'GET' }, path: '/error',
      response: { get: () => '123' } };
    await assert.rejects(middleware(ctx, async () => { throw thrown; }), (err) => err === thrown);
    assert.equal(writes.at(-1).status, 500);
    assert.equal(writes.at(-1).length, '123B');
    assert.equal(writes.at(-1).cache, 'CACHED');
    thrown.status = 403;
    await assert.rejects(middleware(ctx, async () => { throw thrown; }), (err) => err === thrown);
    assert.equal(writes.at(-1).status, 403);
    stage = 3;
    const err = Object.assign(new Error(marker), { cause: payload, config: payload });
    log.debug('mongodb+srv://u:' + marker + '@invalid.invalid/');
    log.info('Mongoose connection open to ', 'mongodb://u:' + marker + '@invalid.invalid/');
    log.warn('Bearer ' + jwt + '\r\n' + marker);
    log.error(err);
    log.error(Object.assign(new Error(marker), { code: 'ETIMEDOUT' }));
    log.error('Mongoose connection error: ' + marker);
    log.fatal('%j %s', payload, marker);
    log.log('INFO', marker);
    const jobs = log.log4js.getLogger('jobs');
    jobs.log('test =====', payload);
    jobs.error('Agenda 启动失败: ' + marker);
    log.log4js.getLogger(marker).error(payload);
    stage = 4;
    const row = Object.freeze({
      ...payload, _id: userId, method: 'POST', time: 42, status: 200, level: 'info',
      url: '/login/' + marker, body: payload, headers: payload, response: payload, msg: marker,
      $set: { 'body.token': marker }, 'query.secret': marker,
    });
    const manual = {
      method: 'POST', status: 200, user: { _id: userId }, request: { body: row },
      query: {}, params: {}, success() {}, error(code) { assert.equal(code, 400); },
    };
    const before = writes.length;
    await service.createLog({ ...manual, startTime: new Date() }, payload);
    const denial = new Error(marker);
    await assert.rejects(service.createLog({ throw() { throw denial; } }), (err) => err === denial);
    clean(service.describeModifys(row));
    await controller['POST /'](manual);
    await controller['PUT /'](manual);
    assert.ok(manual.request.body === row && row.body === payload);
    manual.request.body = [row, row];
    await controller['POST /'](manual);
    await controller['PUT /'](manual);
    manual.request.body = [row, { _id: { $ne: marker } }];
    await controller['PUT /'](manual);
    manual.request.body = { _id: marker };
    await controller['PUT /'](manual);
    manual.query = { populate: marker, select: marker };
    await controller['GET /:id'](manual);
    assert.equal(writes.length - before, 7);
    clean(writes);
    assert.ok(!require.cache[require.resolve('../src/db')]);
  } finally {
    server.close();
    await new Promise((resolve, reject) => log.log4js.shutdown((err) => (err ? reject(err) : resolve())));
  }
}

if (process.argv[2] === '--isolated-logging') {
  isolated().catch((err) => {
    const line = /logging\.test\.js:(\d+)/.exec(err.stack)?.[1] || 0;
    const code = ['EACCES', 'EPERM', 'ECONNREFUSED', 'ERR_ASSERTION', 'EADDRNOTAVAIL']
      .find((item) => [err.code, err.cause?.code].includes(item)) || 'OTHER';
    process.stderr.write('stage=' + stage + ' line=' + line + ' code=' + code);
    process.exitCode = 1;
  });
} else runTests();
