'use strict';

// Preload only in the disposable Node processes. The app normally calls listen(port)
// without a host. Keep the real Koa middleware, router and storage clients intact.
const net = require('node:net');
const host = '127.0.0.1';
const allowed = new Set((process.env.E2E_DB_PORTS || '').split(',').filter(Boolean));
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  // net.connect() passes an already normalized [options, callback] pair.
  const params = Array.isArray(args[0]) ? args[0] : args;
  const options = typeof params[0] === 'object' ? params[0] : { port: params[0], host: params[1] };
  if (options.path || options.host !== host || !allowed.has(String(options.port))) {
    throw new Error('Unexpected test connection');
  }
  return connect.apply(this, args);
};

const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function guardedListen(port, ...args) {
  if (!process.send || !process.env.PORT || String(port) !== process.env.PORT) {
    throw new Error('Unexpected test listener');
  }
  this.once('listening', () => process.send({ ready: this.address() }));
  return listen.call(this, Number(port), host, ...args.filter(arg => typeof arg === 'function'));
};
if (process.send) process.on('disconnect', () => process.exit(0));
