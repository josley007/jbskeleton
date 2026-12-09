const { promisify } = require('node:util');
const { gzip, gunzip } = require('node:zlib');
const { checkLeaseDeadline, createStateStore, mapTransaction, serialQueue } = require('@violoop-ai/agent-sdk/store');
const compress = promisify(gzip);
const decompress = promisify(gunzip);

// Each run works on a private SDK state copy. The controller commits it together
// with the visible turn only after generation succeeds and the caller still owns the lock.
async function restoreCheckpoint(bytes) {
  let entries = new Map(bytes ? JSON.parse(await decompress(bytes)) : []);
  const queue = serialQueue();
  const store = createStateStore({
    async initialize() {},
    async close() {},
    read: (_, operation) => queue(() => operation(mapTransaction(entries))),
    write: (_, operation) => queue(async () => {
      const next = new Map(entries);
      const transaction = mapTransaction(next);
      const result = await operation(transaction);
      checkLeaseDeadline(transaction, Date.now());
      entries = next;
      return result;
    }),
  }, { capabilities: { durability: 'memory', concurrency: 'process' } });
  return { store, save: () => compress(JSON.stringify([...entries])) };
}
module.exports = { restoreCheckpoint };
