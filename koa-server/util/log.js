const log4js = require('log4js');
const { types } = require('node:util');
const { formatAccessLog, processLogData } = require('./logProcessor');

log4js.configure({
  appenders: {
    'debug-appender': {
      type: 'dateFile', filename: 'logs/debug/debug.log', compress: true, numBackups: 10,
    },
    'info-appender': {
      type: 'dateFile', filename: 'logs/info/info.log', compress: true, numBackups: 10,
    },
    'error-appender': {
      type: 'dateFile', filename: 'logs/error/error.log', compress: true, numBackups: 10,
    },
    info: {
      type: 'logLevelFilter', appender: 'info-appender', level: 'info', maxLevel: 'warn',
    },
    debug: {
      type: 'logLevelFilter', appender: 'debug-appender', level: 'debug', maxLevel: 'debug',
    },
    error: { type: 'logLevelFilter', appender: 'error-appender', level: 'error' },
    out: { type: 'stdout' },
    // jobs
    'jobs-info-appender': {
      type: 'dateFile', filename: 'logs/jobs/info/info.log', compress: true, numBackups: 10,
    },
    'jobs-error-appender': {
      type: 'dateFile', filename: 'logs/jobs/error/error.log', compress: true, numBackups: 10,
    },
    jobsInfo: {
      type: 'logLevelFilter', appender: 'jobs-info-appender', level: 'info', maxLevel: 'warn',
    },
    jobsError: { type: 'logLevelFilter', appender: 'jobs-error-appender', level: 'error' },
  },
  categories: {
    default: { appenders: ['debug', 'info', 'error', 'out'], level: 'debug' },
    jobs: { appenders: ['jobsInfo', 'jobsError'], level: 'debug' },
  },
  pm2: process.env.NODE_ENV === 'production',
});

// 普通日志的参数可能是数据库连接串、任务输入、SDK 异常，甚至已经插值的
// 错误消息。只发送事件名称，避免 log4js 再通过 %s、inspect 或 stack 展开原值。
const events = [
  'Koa request failed', 'Request handler failed', 'Payment update failed', 'Payment notification failed',
  'Failed to save api log', 'Failed to process api log', 'Failed to load api log',
  'Mongoose connection open', 'Mongoose connection error', 'Mongoose connection disconnected',
  'redis connect success', 'Agenda is ready', 'Agenda 启动失败', 'Server started',
  '加载翻译文件时出错', '已加载的语言', '未匹配翻译', '未匹配后备翻译',
  'Api 表清理失败', 'model not found', 'invalid API', 'No bucket name provided',
  'process controller', 'register URL mapping', 'Auto register', 'multipul delete',
  '启动失败，请检查数据库及初始化配置', '已创建管理员账号', 'Init role', 'Api 表有',
  'init bucket', 'progressData.percent', 'test =====',
];

function eventName(message) {
  if (types.isNativeError(message)) {
    // 仅识别固定故障类型，不读取可能由第三方提供的 name、message、cause 或 stack。
    const code = Object.getOwnPropertyDescriptor(message, 'code')?.value;
    if (['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EACCES', 'ENOENT', 11000].includes(code)) {
      return 'Error ' + code;
    }
    return 'Error [details omitted]';
  }
  if (typeof message !== 'string') return '[details omitted]';
  return events.find((name) => message.startsWith(name)) || '[details omitted]';
}

const levels = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];
function safeLogger(category) {
  const sink = log4js.getLogger(category);
  function write(level, message) {
    try {
      sink[level](message);
    } catch {
      // 不向控制台回退打印原始日志或写入异常。
    }
  }
  const logger = {};
  for (const level of levels) {
    logger[level] = (message) => write(level, eventName(message));
  }
  logger.log = (level, message) => {
    const name = typeof level === 'string' && level.toLowerCase();
    if (levels.includes(name)) logger[name](message);
    else logger.info(level);
  };
  logger.access = (request, response, elapsed) => {
    const data = processLogData(request, response, elapsed);
    write('info', formatAccessLog(data));
    return data;
  };
  return logger;
}

const logger = safeLogger('default');
const jobs = safeLogger('jobs');
// 保留现有 jobs 调用方式，不导出可绕过过滤的原始 logger。
logger.log4js = {
  getLogger: (category) => (category === 'jobs' ? jobs : logger),
  shutdown: (callback) => log4js.shutdown(callback),
};
module.exports = logger;
