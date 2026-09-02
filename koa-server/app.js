const dotenv = require('dotenv');
const path = require('path');

if (process.env.NODE_ENV === 'production') {
  dotenv.config({ path: path.join(__dirname, '.env') });
} else if (process.env.NODE_ENV === 'compose') {
  dotenv.config({ path: path.join(__dirname, '.env.compose') });
} else {
  dotenv.config({ path: path.join(__dirname, '.env.development') });
}

const Koa = require('koa');
const bodyParser = require('koa-bodyparser');
const koaBody = require('koa-body');
const koaStatic = require('koa-static');
const koaMount = require('koa-mount');
const cors = require('@koa/cors');
const Redis = require('./src/redis/redis');
const controller = require('./src/controller');
const response = require('./src/middleware/response');
const arrayQueryFormat = require('./src/middleware/arrayQueryFormat');
const authDecode = require('./src/middleware/auth-decode');
const tokenValidate = require('./src/middleware/token-validate');
const permissionsFilter = require('./src/middleware/permissions-filter');
const log = require('./util/log');
const logger = require('./src/middleware/logger');
const initDbData = require('./util/initDbData');
const state = require('./src/middleware/state');
const cacheQuery = require('./src/middleware/cacheQuery');
const jobs = require('./src/jobs');
const i18n = require('./src/localization');

const app = new Koa();

const port = process.env.PORT || 16000;

const redis = new Redis().getInstance();

// Middlevare
app.use(cors());

// koa body
app.use(
  koaBody({
    multipart: true,
    parsedMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    formidable: {
      maxFileSize: 1000 * 1024 * 1024, // 设置上传文件大小最大限制
    },
  }),
);

// body parser
app.use(
  bodyParser({
    formLimit: '5mb',
    jsonLimit: '5mb',
  }),
);

// set ip to ctx.state.ip
app.use(async (ctx, next) => {
  const forwardedFor = ctx.request.header['x-forwarded-for'];
  let clientIp = forwardedFor ? forwardedFor.split(',')[0] : ctx.request.ip;
  if (!clientIp) {
    clientIp = ctx.request.socket.remoteAddress || ctx.request.connection.remoteAddress;
  }
  if (clientIp.indexOf('::ffff:') === 0) {
    clientIp = clientIp.substr(7);
  }
  if (clientIp === '::1') {
    clientIp = '127.0.0.1';
  }
  ctx.state.ip = clientIp;
  await next();
});

// logger
app.use(logger);

// error handler
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    let status = 400;
    let message = err;
    if (err instanceof Error) {
      console.log('Error:', err);
      message = err.message || '服务器错误';
    }
    if (!err) {
      message = '服务器错误';
    } else if (err.status) {
      status = err.status;
    }
    ctx.error(status, message);
  }
});

// ctx.state
app.use(state({ redis }));

// set locale
app.use(async (ctx, next) => {
  const { locale = 'en' } = ctx.headers;
  i18n.setLocale(locale);
  ctx.i18n = i18n;
  ctx.set('Content-Language', locale);
  await next();
});

// static file
app.use(koaMount('/public', koaStatic(path.join(__dirname, './public/'))));

app.use(koaMount('/admin', koaStatic(path.join(__dirname, './public/admin'))));

// format response
app.use(response);

// format query
app.use(arrayQueryFormat);

// decode token
app.use(authDecode);

// single token validate
app.use(tokenValidate);

// permissions filter
app.use(permissionsFilter);

// cache query
app.use(cacheQuery);

// controller
app.use(controller());

// init data
initDbData();

// jobs
jobs();

app.listen(port);

log.info(`Server started at port ===> ${port}`);
