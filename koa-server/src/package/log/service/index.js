const Model = require('../model');
const { processLogData } = require('../../../../util/logProcessor');

// 旧调用方仍可取得变更条数，不把动态字段名、旧值或新值拼进日志。
function describeModifys(obj = {}, originData = {}) {
  const ignored = ['_id', 'createdAt', 'updatedAt', 'updatedBy'];
  return Object.keys(obj)
    .filter((key) => !ignored.includes(key)
      && Object.getOwnPropertyDescriptor(obj, key).value
        !== Object.getOwnPropertyDescriptor(originData, key)?.value)
    .map(() => '[字段已修改]');
}

module.exports = {
  async createLog(ctx, options, auth = true) {
    const userId = ctx.user?._id;
    if (!userId && auth) ctx.throw(401, '请先登录');
    // 旧接口的 options 含任意文本和业务对象，不能直接持久化。
    const log = processLogData(
      { method: ctx.method, route: ctx._matchedRoute, userId },
      { status: ctx.status },
      ctx.startTime instanceof Date ? Date.now() - ctx.startTime : 0,
    );
    await Model.create(log);
    return log;
  },
  describeModifys,
};
