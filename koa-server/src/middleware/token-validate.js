const Token = require('../package/token/model');
const User = require('../package/account/model');

module.exports = async (ctx, next) => {
  let auth_avail = false;
  const { authorization } = ctx.headers;
  if (!authorization) return await next();
  const token = authorization.substring(7);
  const { user } = ctx;
  // if (user.role !== 'admin') {
  if (true) {
    const { exp } = user;
    if (!exp || exp <= Date.now() / 1000) {
      ctx.body = {
        code: 401,
        msg: 'Login expired, please login again',
      };
      return;
    }
    const _user = await User.findById(user._id);
    if (!_user) {
      ctx.body = {
        code: 401,
        msg: 'user not found',
      };
      return;
    }
    if (_user.status === 'inactive') {
      ctx.body = {
        code: 401,
        msg: 'user not found',
      };
      return;
    }
    await next();
    return;
  }
  if (ctx.state.redis) {
    const { redis } = ctx.state;
    const key = `__user_token__${ctx.user._id}`;
    const tokenData = await redis.get(key);
    if (tokenData && tokenData === token) auth_avail = true;
  } else {
    const ret = await Token.findOne({
      value: token,
      expiredAt: {
        $gt: new Date(),
      },
    });
    auth_avail = !!ret;
  }
  if (auth_avail) return await next();
  ctx.body = {
    code: 401,
    msg: 'admin token invalid',
  };
};
