const crypto = require('node:crypto');
const { types } = require('node:util');

const FILTERED = '[FILTERED]';
const methods = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']);
// 只允许已知字段名。任意对象的键本身也可能是令牌、文件名或邮箱。
const containers = new Set([
  'request', 'response', 'headers', 'query', 'body', 'params', 'data', 'nested', 'items', 'list',
]);
const redactedFields = new Set([
  'password', 'passwd', 'pwd', 'oldpassword', 'newpassword', 'confirmpassword', 'passphrase',
  'token', 'accesstoken', 'refreshtoken', 'secret', 'key', 'apikey', 'xapikey', 'authorization',
  'auth', 'jwt', 'session', 'cookie', 'setcookie', 'phone', 'email', 'mobile', 'pin', 'otp',
  'value', 'message', 'msg', 'stack', 'error', 'url',
]);

function ownValue(obj, key) {
  return obj == null ? undefined : Object.getOwnPropertyDescriptor(obj, key)?.value;
}

// 兼容工具函数。不能靠字段名识别所有凭据（如 token 表的 value），
// 因此不保留自由文本，也不调用 getter、toJSON 或自定义 inspect。
function filterSensitiveData(input) {
  let remaining = 1000;
  const seen = new WeakSet();
  function visit(value, depth) {
    if (!value || typeof value !== 'object' || depth >= 8 || seen.has(value)) return FILTERED;
    const array = Array.isArray(value);
    const proto = Object.getPrototypeOf(value);
    if (!array && proto !== null && proto !== Object.prototype) return FILTERED;
    seen.add(value);
    const result = array ? [] : {};
    for (const key of Object.keys(value)) {
      remaining -= 1;
      if (remaining < 0) break;
      if (array) {
        if (/^\d{1,10}$/.test(key)) result.push(visit(ownValue(value, key), depth + 1));
      } else if (containers.has(key)) {
        result[key] = visit(ownValue(value, key), depth + 1);
      } else if (key === 'count') {
        const count = ownValue(value, key);
        if (Number.isSafeInteger(count) && count >= 0) result.count = count;
      } else if (key.length <= 32 && redactedFields.has(key.replace(/[_-]/g, '').toLowerCase())) {
        result[key] = FILTERED;
      }
    }
    return result;
  }
  try {
    return visit(input, 0);
  } catch {
    return FILTERED;
  }
}

function calculateHash(data) {
  if (!data) return null;
  try {
    if (typeof data === 'object' && !Object.keys(data).length) return null;
    const text = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('md5').update(text).digest('hex');
  } catch {
    return null;
  }
}

function calculateDataSize(data) {
  if (!data) return 0;
  try {
    return Buffer.byteLength(typeof data === 'string' ? data : JSON.stringify(data));
  } catch {
    return 0;
  }
}

function generateSummary(data, maxLength = 500) {
  if (data == null) return null;
  const kind = Array.isArray(data) ? 'array' : typeof data;
  return ('[' + kind + ' omitted]').slice(0, maxLength);
}

function limitDataSize(data, maxSize = 1024 * 1024) {
  const safe = filterSensitiveData(data);
  const size = calculateDataSize(safe);
  return size <= maxSize ? safe : { _oversized: true, _summary: generateSummary(safe) };
}

function determineLogLevel(status, time = 0) {
  if (status >= 500) return 'error';
  if (status >= 400 || time > 5000) return 'warn';
  return 'info';
}

function shouldLogDetails() {
  return false;
}

function validId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

function validStatus(value) {
  return Number.isInteger(value) && value >= 100 && value <= 599;
}

function readStatus(obj, key) {
  if (!obj || typeof obj !== 'object' || types.isProxy(obj)) return undefined;
  const status = ownValue(obj, key);
  return validStatus(status) ? status : undefined;
}

// 仅接收路由器注册的模板，不从 URL 推测路径。未匹配的路径也可能含令牌。
function processLogData(request, response, responseTime) {
  const { route, method, userId } = request;
  const { status, cache, contentLength } = response;
  const data = {
    method: methods.has(method) ? method : undefined,
    url: typeof route === 'string' && /^\/[a-zA-Z0-9_:/-]{0,180}$/.test(route)
      ? route : '/[unmatched]',
    status: validStatus(status) ? status : 500,
    time: Number.isSafeInteger(responseTime) && responseTime >= 0 ? responseTime : 0,
    requestAt: new Date(),
  };
  const code = readStatus(response, 'code');
  if (code) data.response = { code };
  data.level = determineLogLevel(Math.max(data.status, code || 0), data.time);
  if (validId(userId)) data.user_id = userId;
  if (cache === 'CACHED' || cache === 'NON-CACHED') data.cache = cache;
  if (typeof contentLength === 'string' && /^\d{1,15}$/.test(contentLength)) {
    data.length = contentLength + 'B';
  }
  return data;
}

// /log 的手工写入没有可信的路由模板。按字段重建，禁止透传更新操作符和点路径。
function sanitizeLogWrite(row, update, fallbackId) {
  const result = {};
  if (update) {
    const id = ownValue(row, '_id') || ownValue(row, 'id') || fallbackId;
    if (validId(id)) result._id = id;
  }
  const method = ownValue(row, 'method');
  const status = ownValue(row, 'status');
  const time = ownValue(row, 'time');
  const level = ownValue(row, 'level');
  if (methods.has(method)) result.method = method;
  if (validStatus(status)) result.status = status;
  if (Number.isSafeInteger(time) && time >= 0) result.time = time;
  if (['info', 'warn', 'error'].includes(level)) result.level = level;
  if (!update || ownValue(row, 'url') !== undefined) result.url = '/[manual]';
  return result;
}

function formatAccessLog(data) {
  const code = data.response?.code;
  return [data.method || 'OTHER', data.url, data.status, code && 'code=' + code,
    data.time + 'ms', data.length, data.cache]
    .filter(Boolean).join(' ');
}

module.exports = {
  calculateHash,
  filterSensitiveData,
  determineLogLevel,
  shouldLogDetails,
  processLogData,
  calculateDataSize,
  limitDataSize,
  generateSummary,
  sanitizeLogWrite,
  formatAccessLog,
  readStatus,
};
