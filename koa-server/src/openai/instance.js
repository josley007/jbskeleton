// 两个客户端都会在加载时检查密钥。不要在这里同时 require，
// 否则没配的那一边会把整个进程打崩。
function createClient() {
  if (process.env.USE_AZURE === 'true') {
    return require('./instance_azure');
  }
  return require('./instance_openai');
}

module.exports = createClient;
