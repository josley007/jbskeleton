// 初始化脚本在安装依赖之前运行，这里只使用 Node 内置模块。
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { parseEnv } = require('node:util');

const server = path.resolve(__dirname, '..');
const keys = ['JWT_SECRET', 'ADMIN_PASSWORD'];

function readFile(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (!stat.isFile() || stat.nlink !== 1) throw new Error(`需要独立的普通文件：${file}`);
  return fs.readFileSync(file, 'utf8');
}

function parse(content) {
  // 避免 Node 把仅含空格的赋值与下一行合并。
  return parseEnv(content.replace(/^\uFEFF/, '').replace(/=[ \t]+(?=\r?$)/gm, '='));
}

function setValue(content, key, value) {
  const line = new RegExp(`^(\\uFEFF?[\\t ]*(?:export[\\t ]+)?${key}[\\t ]*=)[^\\r\\n]*`, 'gm');
  const matches = [...content.matchAll(line)];
  if (matches.length > 1) throw new Error(`请合并重复的 ${key} 配置`);
  if (matches.length) {
    const comment = matches[0][0].match(/[ \t]+#.*$/)?.[0] ?? '';
    return content.replace(line, (_, prefix) => prefix + value + comment);
  }
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const separator = !content || content.endsWith('\n') ? '' : newline;
  return `${content}${separator}${key}=${value}${newline}`;
}

function save(file, original, content) {
  // 独占临时文件，写完后原子替换。并发初始化时禁止覆盖另一进程生成的凭据。
  const temp = `${file}.tmp`;
  const fd = fs.openSync(temp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, content);
    } finally {
      fs.closeSync(fd);
    }
    if (readFile(file) !== original) throw new Error(`配置已更改，请重试：${file}`);
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

function initialize({ compose = false, settings = {} } = {}) {
  const file = compose ? path.resolve(server, '../.env') : path.join(server, '.env.local');
  const template = compose ? `${file}.example` : path.join(server, '.env.development.example');
  const defaults = fs.readFileSync(template, 'utf8');
  const original = readFile(file);
  let content = original ?? defaults;
  const values = parse(content);
  const changes = { ...settings };
  const generated = [];

  for (const key of keys) {
    if (!process.env[key]?.trim() && !values[key]?.trim()) {
      changes[key] = randomBytes(32).toString('hex');
      generated.push(key);
    }
  }

  for (const [key, value] of Object.entries(changes)) {
    if (value !== values[key]) content = setValue(content, key, value);
  }
  const parsed = parse(content);
  for (const [key, value] of Object.entries(changes)) {
    if (parsed[key] !== value) throw new Error(`请检查 ${file} 中的 ${key} 格式`);
  }
  // 测试进程等已注入全部凭据时，不为直接启动创建空的本地配置。
  if (content !== original && (compose || Object.keys(changes).length)) save(file, original, content);
  if (generated.length) console.info(`已生成 ${generated.join('、')}，请从 ${file} 读取`);
  return { ...parse(defaults), ...parsed };
}

function loadEnvironment() {
  const mode = process.env.NODE_ENV;
  let values = {};
  if (!mode || mode === 'development') {
    values = initialize();
  } else if (mode === 'production') {
    values = parse(readFile(path.join(server, '.env')) ?? '');
  }
  // Compose 由编排器从根 .env 注入。容器和生产进程绝不生成凭据。
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined || (keys.includes(key) && !process.env[key].trim())) {
      process.env[key] = value;
    }
  }
  for (const key of keys) {
    if (!process.env[key]?.trim()) throw new Error(`缺少必填配置 ${key}`);
  }
}

module.exports = { initialize, loadEnvironment };

if (require.main === module) {
  const { INIT_MONGO_URL, INIT_PORT } = process.env;
  if (!/^mongodb:\/\/[^\s#]+$/.test(INIT_MONGO_URL) || !/^\d+$/.test(INIT_PORT)) {
    throw new Error('请检查 MongoDB 地址和后端端口');
  }
  initialize({ settings: { MONGO_URL: INIT_MONGO_URL, PORT: INIT_PORT } });
}
