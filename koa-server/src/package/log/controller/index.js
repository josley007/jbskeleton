/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * user.js 即为 '/user'
 */
// 引入表对象
const Model = require('../model');
const log = require('../../../../util/log');
const { sanitizeLogWrite } = require('../../../../util/logProcessor');
const baseController = require('../../../baseController');

/**
 * @api {get} /log 获取日志列表
 * @apiName getAll
 * @apiGroup log
 * @apiVersion 1.0.0
 *
 * @apiQuery [currentPage]
 * @apiQuery [pageSize]
 *
 * */
async function getAll(ctx) {
  return baseController.baseGetAll(ctx, Model);
}

/**
 * @api {get} /apilog/:id 获取API日志详情
 * @apiName getById
 * @apiGroup apilog
 * @apiVersion 1.0.0
 *
 * @apiParam {String} id 日志 id
 * */
async function getById(ctx) {
  try {
    const { id } = ctx.params;
    let { populate = [], select = [] } = ctx.query;
    if (populate && !(populate instanceof Array)) {
      populate = [populate];
    }
    if (select && !(select instanceof Array)) {
      select = [select];
    }

    // 获取完整的日志记录，包括默认select=false的字段
    const record = await Model.findById(id)
      .populate(populate)
      .select(select.length > 0 ? select : '+body +response +query +headers');

    if (!record) {
      return ctx.error(404, '日志记录不存在');
    }

    ctx.success(record);
  } catch {
    log.error('Failed to load api log');
    ctx.error(400, 'Invalid id');
  }
}

// 通用 CRUD 会直接展开 body。仅给它传递独立的安全副本，保留原 ctx 和响应方法。
function writeLog(ctx, update) {
  const { body } = ctx.request;
  const safe = Array.isArray(body)
    ? body.map((row) => sanitizeLogWrite(row, update))
    : sanitizeLogWrite(body, update, update && (ctx.params?.id || ctx.query?._id || ctx.query?.id));
  if (update && (Array.isArray(safe) ? safe.some((row) => !row._id) : !safe._id)) {
    return ctx.error(400, 'Invalid id');
  }
  const request = Object.create(ctx.request, { body: { value: safe } });
  const context = Object.create(ctx, { request: { value: request } });
  return update ? baseController.basePut(context, Model) : baseController.basePost(context, Model);
}

/**
 * @api {post} /log 创建日志
 * @apiName create
 * @apiGroup log
 * @apiVersion 1.0.0
 *
 * @apiBody {String} title 日志 标题
 * */
async function create(ctx) {
  return writeLog(ctx, false);
}

/**
 * @api {put} /log 更新日志
 * @apiName update
 * @apiGroup log
 * @apiVersion 1.0.0
 *
 * @apiBody {String} _id 日志 id
 * */
async function update(ctx) {
  return writeLog(ctx, true);
}

/**
 * @api {del} /log 删除日志
 * @apiName del
 * @apiGroup log
 * @apiVersion 1.0.0
 *
 * @apiBody {String} id 日志 id
 * */
async function del(ctx) {
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '日志',
  description: '',
  // 实体接口 [[name]:[method] [path]]: [Function]
  'GET /': getAll,
  'GET /:id': getById,
  'POST /': create,
  'PUT /': update,
  'DEL /': del,
};
