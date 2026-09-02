const admins = process.env.ADMINS ? process.env.ADMINS.split(',') : [];
function isAdmin(ctx, throwError = true) {
  if (ctx.user.role === 'admin') {
    return true;
  }
  if (admins.includes(ctx.user.username)) {
    return true;
  }
  if (throwError) ctx.throw(401);
}
async function isMine(ctx, model, field = 'createdBy', _id = '') {
  const { user } = ctx;
  if (!_id) {
    _id = ctx.params.id || ctx.request.body._id;
  }
  const item = await model.findById(_id);
  if (!item) {
    ctx.throw(404);
  }
  if (item[field].toString() !== user._id.toString()) {
    ctx.throw(401);
  }
}
async function userByOwnOrAdminGetAll(ctx, field = 'user') {
  const _isAdmin = isAdmin(ctx);
  const { user } = ctx;
  if (!_isAdmin) {
    ctx.query[field] = user._id;
  }
  if (!user.role) {
    ctx.throw(401);
  }
}
function isLogin(ctx) {
  if (!ctx.user) {
    ctx.throw(401);
  }
}
module.exports = {
  isAdmin,
  isMine,
  userByOwnOrAdminGetAll,
  isLogin,
};
