const Model = require('../model');
const base = require('../../../baseController');

module.exports = {
  name: '资料管理',
  'GET /': ctx => base.baseGetAll(ctx, Model),
  'GET /:id': ctx => base.baseGetById(ctx, Model),
  'POST /': ctx => base.basePost(ctx, Model),
  'PUT /': ctx => base.basePut(ctx, Model),
  'DEL /': ctx => base.baseDel(ctx, Model),
};
