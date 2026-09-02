const ips = [
  '127.0.0.1',
  'localhost',
  '222.93.125.169',
  '110.88.96.20',
  '112.5.154.7',
  '222.92.22.26',
  '223.74.73.208',
  '116.235.236.72',
  '58.37.137.227',
  '116.235.236.60',
];

module.exports = async (ctx, next) => {
  let ip = ctx.request.headers['x-forwarded-for'] || ctx.request.headers['x-real-ip'];
  if (!ip) ip = ctx.request.ip;
  if (ip.indexOf('::ffff:') === 0) ip = ip.substr(7);
  if (ip === '::1') ip = 'localhost';
  ip = ip.split(',');
  const isMatched = ips.some((v) => ip.includes(v));
  if (isMatched) {
    ctx.body = {
      code: 403,
      msg: 'Forbidden',
    };
    return;
  }
  await next();
};
