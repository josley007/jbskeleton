const apiAccessConfig = require('../../config/apiAccessConfig');
const escapeRegExp = require('@stdlib/utils-escape-regexp-string');

const ApiModel = require('../package/api/model');
const RightModel = require('../package/right/model');
const RoleModel = require('../package/role/model');

/**
 * 取角色自带的权限集合。
 * token 里的 role 目前是字符串（Account.role 的枚举值），之前直接对字符串解构
 * `const { permission = [] } = decoded.role` 永远拿到空数组，Role.permission 形同虚设。
 */
async function getRolePermission(role) {
  if (!role) return [];
  if (typeof role === 'object') return role.permission || [];
  const doc = await RoleModel.findOne({ name: role });
  return (doc && doc.permission) || [];
}

function mapMethod(method) {
  switch (method) {
    case 'GET':
      return 'read';
    case 'POST':
      return 'create';
    case 'PUT':
      return 'update';
    case 'DEL':
    case 'DELETE':
      return 'delete';
    default:
      return 'none';
  }
}

const approved = new WeakMap();
let protectedPath = () => undefined;

function methodFilter(method) {
  return method === 'DELETE' || method === 'DEL' ? { $in: ['DEL', 'DELETE'] } : method;
}

async function allowed(ctx, policies, method) {
  const { decoded } = ctx;
  if (policies.length && policies.every((entry) => entry.auth === 0)) return true;
  if (!decoded?._id) {
    ctx.error(401, 'API Authentication Error');
    return false;
  }
  // 显式声明尚未登记时，不能靠角色默认动作、其他路径的 Right 或白名单放行。
  if (!policies.length) {
    if (decoded.role === 'admin' || ctx.user?.isAdmin === true) return true;
    ctx.error(403, 'Forbidden');
    return false;
  }
  const restricted = policies.filter((entry) => entry.auth !== 0 && entry.auth !== 2);
  if (!restricted.length) return true;
  // 两种写法都要求授权时，任一受限登记上的个人授权均有效。
  const apiId = restricted.length === 1 ? restricted[0]._id : { $in: restricted.map((entry) => entry._id) };
  const right = await RightModel.find({ user: decoded._id, api: apiId });
  if (right.length) return true;
  const permission = await getRolePermission(decoded.role);
  if (Array.isArray(permission) && permission.includes(mapMethod(method))) return true;
  ctx.error(403, 'Forbidden');
  return false;
}

// 精确使用路由模板和动作。无模型的模块在 Api 表中 model 为空，也能正确鉴权。
async function requirePermission(ctx, template = ctx.routerPath) {
  const method = ctx.method === 'HEAD' ? 'GET' : ctx.method;
  if (!template) {
    ctx.error(403, 'Forbidden');
    return false;
  }
  const key = `${method} ${template}`;
  if (approved.get(ctx) === key) return true;
  const path = method === 'DELETE' || method === 'DEL'
    ? new RegExp(`^${escapeRegExp(template)}/?$`, 'i') : template;
  const policies = await ApiModel.find({ path, method: methodFilter(method), deprecated: { $ne: true } })
    .sort({ index: 1 });
  if (!await allowed(ctx, policies, method)) return false;
  approved.set(ctx, key);
  return true;
}

module.exports = async (ctx, next) => {
  const { url, method } = ctx.request;
  const pathname = url.split('?')[0];
  const template = protectedPath(pathname, method);
  if (template) {
    if (await requirePermission(ctx, template)) return next();
    return;
  }

  // 未声明 @Permission 的路由保留原白名单、路径匹配顺序和未登记放行规则。
  if (apiAccessConfig.validateURLandMethod(ctx)) return next();
  const isDelete = method === 'DELETE' || method === 'DEL';
  const normalize = (path) => (isDelete ? path.toLowerCase().replace(/\/$/, '') : path);
  const path = normalize(pathname);
  const model = path.split('/')[1];
  const listedApis = await ApiModel
    .find({ model, method: methodFilter(method), deprecated: { $ne: true } })
    .sort({ index: 1 });
  const matches = listedApis.filter((entry) => {
    const apiPath = normalize(entry.path).split('/');
    const pattern = apiPath.map((e) => (e.indexOf(':') === -1 ? e : '\\w*')).join('/');
    return new RegExp(`^${pattern}$`).test(path);
  });
  const api = matches.at(-1);
  if (!api) return next();
  const policies = isDelete ? matches.filter((entry) => normalize(entry.path) === normalize(api.path)) : [api];
  if (await allowed(ctx, policies, method)) return next();
};

module.exports.requirePermission = requirePermission;
module.exports.setProtectedRoutes = (layers, requiresPermission) => {
  protectedPath = (path, method) => {
    const layer = layers.find((entry) => entry.methods.includes(method) && entry.match(path));
    return layer?.stack.some(requiresPermission) ? layer.path : undefined;
  };
};
