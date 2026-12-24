// After compiling with rootDir "." and outDir "dist", run node --test test/aop.test.js.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Around, Before, AfterReturning, AfterThrowing } = require('../dist/src/core/aop.js');

// Apply standard method decorators bottom-up, as in TypeScript's emitted code.
function decorate(target, name, ...decorators) {
  const context = { kind: 'method', name, static: typeof target === 'function', private: false };
  target[name] = decorators.reduceRight((method, apply) => apply(method, context), target[name]);
}

test('stacked advice awaits each stage and preserves receiver, arguments and result', async () => {
  const events = [];
  class Counter {
    async add(amount, item) {
      events.push('method');
      this.total += amount;
      return item;
    }
  }
  const counter = new Counter();
  counter.total = 3;
  const item = {};
  decorate(Counter.prototype, 'add',
    Around(async (invocation, next) => {
      assert.equal(invocation.method, 'add');
      assert.equal(invocation.target, counter);
      assert.deepEqual(invocation.args, [4, item]);
      events.push('enter');
      const result = await next();
      events.push('exit');
      return result;
    }),
    Before(async () => {
      await Promise.resolve();
      events.push('before');
    }),
    AfterReturning(async (invocation, result) => {
      assert.equal(result, item);
      assert.equal(invocation.target.total, 7);
      await Promise.resolve();
      events.push('returned');
    }),
    AfterThrowing(() => assert.fail('unexpected failure')),
  );
  assert.equal(await counter.add(4, item), item);
  assert.deepEqual(events, ['enter', 'before', 'method', 'returned', 'exit']);
});

test('AfterThrowing awaits advice and rethrows the same failure, including synchronous throws', async () => {
  const events = [];
  const target = {
    run(failure, sync) {
      if (sync) throw failure;
      return Promise.reject(failure);
    },
  };
  decorate(target, 'run',
    AfterThrowing(async (invocation, error) => {
      assert.equal(error, invocation.args[0]);
      await Promise.resolve();
      events.push(error);
    }),
    AfterReturning(() => assert.fail('unexpected success')),
  );
  for (const sync of [true, false]) {
    const failure = new Error('failed');
    await assert.rejects(target.run(failure, sync), error => error === failure);
    assert.equal(events.at(-1), failure);
  }
  assert.equal(events.length, 2);
});

test('a rejected Before stops the method and reaches outer advice', async () => {
  const failure = new Error('denied');
  const target = { async run() { assert.fail('method must not run'); } };
  let observed;
  decorate(target, 'run',
    AfterThrowing((_, error) => { observed = error; }),
    Before(async () => { throw failure; }),
  );
  await assert.rejects(target.run(), error => error === failure);
  assert.equal(observed, failure);
});

test('passing arguments through advice does not serialize or log them', async t => {
  const output = ['log', 'info', 'warn', 'error', 'debug'].map(name =>
    t.mock.method(console, name, () => {}),
  );
  const input = { toJSON() { assert.fail('argument was serialized'); } };
  const target = { async run(value) { return value; } };
  decorate(target, 'run',
    Around(async (_, next) => await next()),
    Before(() => {}),
    AfterReturning(() => {}),
    AfterThrowing(() => {}),
  );
  assert.equal(await target.run(input), input);
  for (const write of output) assert.equal(write.mock.callCount(), 0);
});

test('Around can skip next or transform the result of a static symbol method', async () => {
  const key = Symbol('read');
  class Store {
    static async [key]() { return this.value; }
  }
  Store.value = 4;
  let calls = 0;
  decorate(Store, key,
    Around(async ({ target, method, args }, next) => {
      assert.equal(target, Store);
      assert.equal(method, 'Symbol(read)');
      return args[0] ? 0 : (await next()) + 1;
    }),
    Before(() => { calls++; }),
  );
  assert.equal(await Store[key](true), 0);
  assert.equal(await Store[key](false), 5);
  assert.equal(calls, 1);
});

test('next rejects repeated calls both during and after the first execution', async () => {
  let calls = 0;
  const target = { async run() { return ++calls; } };
  decorate(target, 'run', Around(async (_, next) => {
    const first = next();
    await assert.rejects(next(), /next\(\) called multiple times/);
    const value = await first;
    await assert.rejects(next(), /next\(\) called multiple times/);
    return value;
  }));
  assert.equal(await target.run(), 1);
  assert.equal(await target.run(), 2);
  assert.equal(calls, 2);
});

test('overlapping calls on the same and different instances have isolated invocation state', async () => {
  const releases = new Map();
  const active = new Set();
  class Worker {
    async run(id) { return this.name + id; }
  }
  decorate(Worker.prototype, 'run', Around(async (invocation, next) => {
    const { target, args: [id] } = invocation;
    active.add(invocation);
    await new Promise(resolve => releases.set(id, resolve));
    const value = await next();
    assert.equal(invocation.target, target);
    assert.equal(invocation.args[0], id);
    active.delete(invocation);
    return value;
  }));
  const a = new Worker();
  const b = new Worker();
  a.name = 'a';
  b.name = 'b';
  const first = a.run(1);
  const second = a.run(2);
  const third = b.run(3);
  assert.equal(active.size, 3);
  releases.get(2)();
  assert.equal(await second, 'a2');
  releases.get(3)();
  assert.equal(await third, 'b3');
  releases.get(1)();
  assert.equal(await first, 'a1');
  assert.equal(active.size, 0);
});
