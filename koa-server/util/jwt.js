const jwt = require('jsonwebtoken');

const secret = process.env.JWT_SECRET;

if (!secret?.trim()) {
  throw new Error('JWT_SECRET 未配置，请检查服务端环境变量');
}

function genToken(payload, tokenExpiresTime = 30 * 24 * 60 * 60) {
  const token = jwt.sign({
    ...payload,
    exp: Math.floor(Date.now() / 1000) + tokenExpiresTime,
  }, secret);
  return token;
}

/**
 * 校验并解出 token 内容。
 * 注意：这里必须用 verify 而不是 decode —— decode 只做 base64 解码、不校验签名，
 * 用它等于允许任何人自己造一个 payload 冒充别人。
 * @returns payload，token 无效 / 过期 / 签名不对时返回 null
 */
function decodeToken(token) {
  if (!token) return null;
  try {
    return jwt.verify(token, secret);
  } catch (error) {
    return null;
  }
}

// 检查token是否有效（签名 + 过期时间）
function checkSession(token) {
  return decodeToken(token) !== null;
}

module.exports = {
  genToken,
  decodeToken,
  checkSession,
};
