'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const Koa = require('koa');
const ts = require(require.resolve('typescript', { paths: [__dirname, path.resolve(__dirname, '../../jb-admin')] }));

test('scanner loads TS defaults and legacy JS once, skipping disabled and stale modules', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'koa-discovery-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  function write(file, content) {
    const dest = path.join(root, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
  }
  function compile(file, source) {
    write(file, source);
    write('dist/' + file.replace(/\.ts$/, '.js'), ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText);
  }

  // Only the scanner and decorator runtime are real. No application bootstrap or persistence.
  write('src/controller.js', fs.readFileSync(require.resolve('../src/controller')));
  for (const name of ['routing', 'permission']) {
    write(`dist/src/core/${name}.js`, fs.readFileSync(require.resolve(`../dist/src/core/${name}`)));
  }
  write('node_modules/@koa/router/index.js', `module.exports = require(${JSON.stringify(require.resolve('@koa/router'))})`);
  write('util/log.js', 'module.exports = { debug() {}, error() {} }');
  write('src/baseController.js', 'exports.baseGetById = (ctx, model) => { ctx.body = model.name; }');
  write('src/package/api/service.js', `
    exports.records = [];
    exports.recordMappingApi = api => exports.records.push(api);
    exports.pruneOrphanApis = () => {};
  `);
  compile('src/package/demo/model.ts', "export default { name: 'typed' };");
  compile('src/package/demo/controller.ts', `
    import { Controller, Get } from '../../core/routing';
    @Controller({ name: 'demo' })
    export default class Demo {
      constructor(private readonly model: { name: string }) {}
      @Get('/') show(ctx) { ctx.body = this.model.name; }
    }
  `);
  compile('src/package/plain/controller.ts', `
    import { Controller, Get } from '../../core/routing';
    @Controller({ name: 'plain' })
    export default class Plain {
      constructor() { if (arguments.length) throw Error('unexpected constructor arguments'); }
      @Get('/ping') ping(ctx) { ctx.body = 'pong'; }
    }
  `);
  const trap = "throw Error('unexpected module load')";
  write('src/package/demo/controller/index.js', trap);
  write('src/package/demo/model/index.js', trap);
  write('src/package/hidden-disable/controller.ts', trap);
  write('src/package/hidden-disable/controller/index.js', trap);
  write('src/package/stale/model/index.js', trap);
  write('dist/src/package/stale/controller.js', trap);
  write('src/package/home/controller/index.js', "module.exports = { 'GET /health': ctx => { ctx.body = 'ok'; } }");
  write('src/package/legacy/controller/index.js', "module.exports = { 'GET /:id': null }");
  write('src/package/legacy/model/index.js', "module.exports = { name: 'legacy' }");

  const scan = require(path.join(root, 'src/controller'));
  const app = new Koa();
  const routes = scan();
  assert.equal(scan(), routes);
  app.use(routes);
  const { records } = require(path.join(root, 'src/package/api/service'));
  assert.deepEqual(records.map((api) => [api.path, api.model]).sort(), [
    ['/demo', 'demo'], ['/health', ''], ['/legacy/:id', 'legacy'], ['/plain/ping', ''],
  ]);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  for (const [url, expected] of [
    ['/demo', 'typed'], ['/plain/ping', 'pong'], ['/health', 'ok'], ['/legacy/1', 'legacy'],
  ]) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
      redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), expected);
  }
});
