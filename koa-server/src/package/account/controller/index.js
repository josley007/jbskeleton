/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * user.js 即为 '/user'
 */
const path = require('path');
const dayjs = require('dayjs');
const XLSX = require('xlsx');
// 引入表对象
const Model = require('../model');
// 查询条件格式化
const searchQueryFormat = require('../../../../util/searchQueryFormat');
// 分页方法 传递Model，查询条件
const pageHelper = require('../../../../util/pageHelper');
const intercepters = require('../../../../util/intercepters');

const { baseGetAll, baseGetById } = require('../../../baseController');
const baseController = require('../../../baseController');

async function getAll(ctx) {
  intercepters.isAdmin(ctx);
  const { search } = ctx.query;
  const pattern = {};
  if (search) {
    pattern.$or = [
      { username: { $regex: search, $options: 'i' } },
      { nickname: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }
  await baseGetAll(ctx, Model, pattern);
}

async function getById(ctx) {
  intercepters.isAdmin(ctx);
  return baseGetById(ctx, Model);
}

async function getSelfInfo(ctx) {
  const { user } = ctx;
  const { _id } = user;
  const { timezone } = ctx.query;

  // 获取今日分析计数统计
  const today = new Date();
  if (timezone) {
    // 根据时区调整日期
    const tzOffset = parseInt(timezone, 10);
    today.setHours(today.getHours() + tzOffset);
  }

  // 更新用户最后活跃时间
  await Model.findByIdAndUpdate(_id, { lastActiveDate: new Date() }, { new: true });

  const _new_userinfo = await Model.findById(_id);

  ctx.success({
    ..._new_userinfo.toObject(),
  });
}

async function update(ctx) {
  const {
    nickname, avatar, gender, age, birthday,
  } = ctx.request.body;
  const { user } = ctx;
  const { _id } = user;

  const data = {
    nickname,
    avatar,
    gender,
    age,
    birthday,
  };

  // remove empty fields
  Object.keys(data).forEach((key) => {
    if (data[key] === undefined || data[key].length <= 0) {
      delete data[key];
    }
  });

  const result = await Model.findByIdAndUpdate(_id, data, { new: true });
  ctx.success(result);
}

async function deleteById(ctx) {
  intercepters.isAdmin(ctx);
  return baseController.baseDel(ctx, Model);
}

module.exports = {
  // 实体描述
  name: '系统账号',
  description: '系统账号',
  // 实体接口 [[name]:[method] [path]]: [Function]
  'GET /': getAll,
  'GET /mine': getSelfInfo,
  'GET /:id': getById,
  'PUT /': update,
  'DEL /': deleteById,
};
