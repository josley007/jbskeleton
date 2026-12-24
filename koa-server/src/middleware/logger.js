const log = require('../../util/log');
const LogModel = require('../package/log/model');
const { readStatus } = require('../../util/logProcessor');

function skipPersistence(path) {
  return !path || path === '/' || /^\/(?:health|ping)\/?$/i.test(path)
    || /^\/(?:apilog|log|public)(?:\/|$)/i.test(path)
    || /\.(js|css|html?|jpe?g|png|gif|svg|ico|pdf|woff2?|ttf|eot)$/i.test(path);
}

function record(ctx, elapsed, failureStatus) {
  // Koa 的 response.length 可能会 JSON.stringify 整个响应，甚至触发自定义 toJSON。
  const data = log.access({
    method: ctx.request.method,
    route: ctx._matchedRoute,
    userId: ctx.user?._id,
  }, {
    status: failureStatus || ctx.response.status,
    // 业务错误通常仍使用 HTTP 200，只取响应信封的数值状态码。
    code: failureStatus ? undefined : readStatus(ctx.body, 'code'),
    cache: ctx.state.cache ? 'CACHED' : 'NON-CACHED',
    contentLength: ctx.response.get?.('Content-Length'),
  }, elapsed);

  if (!skipPersistence(ctx.path)) {
    new LogModel(data).save().catch(() => log.error('Failed to save api log'));
  }
}

module.exports = async (ctx, next) => {
  ctx.util = { ...ctx.util, log };
  const start = Date.now();
  ctx.startTime = new Date(start);
  let failureStatus;
  try {
    await next();
  } catch (error) {
    failureStatus = readStatus(error, 'status') || 500;
    throw error;
  } finally {
    try {
      record(ctx, Date.now() - start, failureStatus);
    } catch {
      // 日志失败不能覆盖原异常或改变真实响应。
      log.error('Failed to process api log');
    }
  }
};
