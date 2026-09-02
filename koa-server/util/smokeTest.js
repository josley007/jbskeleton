/* eslint-disable no-console */
/**
 * 后端冒烟测试：真的把服务跑起来，跑一遍核心链路（登录 / 鉴权 / 分页 / 增删改）。
 *
 *   yarn smoke
 *
 * 说明：
 * - 会用一个独立的临时库（在 MONGO_URL 的库名后加 _smoketest），跑完自动删掉，不碰你的数据
 * - 会占用一个临时端口（默认 16777，可用 SMOKE_PORT 改），不影响正在跑的 dev 服务
 * - 需要 MongoDB 已经启动
 */
const { spawn } = require('child_process');
const path = require('path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const ROOT = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(ROOT, '.env.development') });

const PORT = process.env.SMOKE_PORT || 16777;
const BASE = `http://127.0.0.1:${PORT}`;
const MONGO_URL = `${(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/jbskeleton').replace(/\/$/, '')}_smoketest`;

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -> ${detail}` : ''}`);
}

const server = spawn(process.execPath, ['app.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), MONGO_URL },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function waitUp(timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await fetch(`${BASE}/dict`, { signal: AbortSignal.timeout(2000) });
      return true;
    } catch (e) {
      // eslint-disable-next-line no-await-in-loop
      await sleep(400);
    }
  }
  return false;
}

async function main() {
  const up = await waitUp();
  check('服务启动并监听端口', up, up ? BASE : serverLog.slice(-600));
  if (!up) return;
  await sleep(2500); // 等 initDbData 建好 admin 账号和角色

  // 登录
  let r = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'Sharing2@' }),
  });
  let j = await r.json();
  const token = j.data && j.data.token;
  check('admin 登录成功', j.code === 200 && !!token, j.code === 200 ? '' : JSON.stringify(j));
  if (!token) return;
  check('登录写入 loginIp', Object.prototype.hasOwnProperty.call(j.data, 'loginIp'), `loginIp=${j.data.loginIp}`);

  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  r = await fetch(`${BASE}/account?pageSize=1`, { headers: auth });
  j = await r.json();
  check('合法 token 可访问受保护接口', j.code === 200);

  // 伪造签名的 token 必须被拒（验证 jwt.verify 是否生效）
  const p = jwt.decode(token);
  const forged = jwt.sign({
    username: p.username,
    name: p.name,
    _id: p._id,
    role: p.role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  }, 'totally-wrong-secret');
  r = await fetch(`${BASE}/account?pageSize=1`, { headers: { Authorization: `Bearer ${forged}` } });
  j = await r.json();
  check('伪造签名的 token 被拒绝', j.code === 401, JSON.stringify(j).slice(0, 120));

  r = await fetch(`${BASE}/account?pageSize=1`);
  j = await r.json();
  check('无 token 访问被拒绝', j.code === 401);
  check('401 响应结构统一（有 message）', typeof j.message === 'string');

  // 分页 / skipPaging
  await fetch(`${BASE}/dict`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify([...Array(15)].map((_, i) => ({ label: `L${i}`, value: `v${i}`, type: 'smoke' }))),
  });
  r = await fetch(`${BASE}/dict?needPage=1&type=smoke&pageSize=10`, { headers: auth });
  j = await r.json();
  check('默认分页只返回一页', j.data.items.length === 10 && j.data.totalNum >= 15, `items=${j.data.items.length} total=${j.data.totalNum}`);

  r = await fetch(`${BASE}/dict?needPage=1&type=smoke&skipPaging=true`, { headers: auth });
  j = await r.json();
  check('skipPaging=true 返回全部', j.data.items.length === j.data.totalNum, `items=${j.data.items.length} total=${j.data.totalNum}`);

  // 批量更新要等写入完成
  const rows = j.data.items.slice(0, 5).map((x) => ({ _id: x._id, label: 'batched' }));
  await fetch(`${BASE}/dict`, { method: 'PUT', headers: auth, body: JSON.stringify(rows) });
  r = await fetch(`${BASE}/dict?needPage=1&type=smoke&label=batched&skipPaging=true`, { headers: auth });
  j = await r.json();
  check('批量 PUT 返回时写入已完成', j.data.totalNum === 5, `已更新 ${j.data.totalNum} 条`);

  // PUT 的 id 放 query 也认（原来只读 body 里的 _id）
  r = await fetch(`${BASE}/dict?needPage=1&type=smoke&skipPaging=true`, { headers: auth });
  j = await r.json();
  const one = j.data.items[0];
  await fetch(`${BASE}/dict?id=${one._id}`, {
    method: 'PUT', headers: auth, body: JSON.stringify({ label: 'by-query' }),
  });
  r = await fetch(`${BASE}/dict/${one._id}`, { headers: auth });
  j = await r.json();
  check('PUT 的 id 放 query 也能更新', j.data && j.data.label === 'by-query', `label=${j.data && j.data.label}`);

  // DEL 的 id 放 body 也认（原来只读 query）
  r = await fetch(`${BASE}/dict`, {
    method: 'DELETE', headers: auth, body: JSON.stringify({ id: one._id }),
  });
  const delOneOk = (await r.json()).code === 200;
  r = await fetch(`${BASE}/dict/${one._id}`, { headers: auth });
  j = await r.json();
  check('DEL 的 id 放 body 也能删除', delOneOk && !j.data, `delOk=${delOneOk}`);

  // 批量删除
  r = await fetch(`${BASE}/dict?needPage=1&type=smoke&skipPaging=true`, { headers: auth });
  j = await r.json();
  const ids = j.data.items.map((x) => x._id).join(',');
  r = await fetch(`${BASE}/dict?id=${ids}`, { method: 'DELETE', headers: auth });
  const delOk = (await r.json()).code === 200;
  r = await fetch(`${BASE}/dict?needPage=1&type=smoke&skipPaging=true`, { headers: auth });
  j = await r.json();
  check('批量删除生效', delOk && j.data.totalNum === 0, `剩余 ${j.data.totalNum} 条`);

  // 内置角色（Role 表是角色的唯一定义来源）
  r = await fetch(`${BASE}/role?pageSize=100`, { headers: auth });
  j = await r.json();
  const roles = (j.data && j.data.items) || [];
  check(
    '内置角色 admin / user 已初始化',
    ['admin', 'user'].every((n) => roles.some((x) => x.name === n)),
    roles.map((x) => x.name).join(','),
  );

  // Api 表登记 + 孤儿记录清理
  r = await fetch(`${BASE}/api?pageSize=500`, { headers: auth });
  j = await r.json();
  const apis = (j.data && j.data.items) || [];
  const orphans = apis.filter((a) => a.deprecated);
  check(
    'Api 表已登记路由且无孤儿记录',
    apis.length > 20 && orphans.length === 0,
    `共 ${apis.length} 条，deprecated ${orphans.length} 条`,
  );

  // 开发环境返回真实错误
  r = await fetch(`${BASE}/account/not-an-objectid`, { headers: auth });
  j = await r.json();
  check('开发环境返回真实错误信息', j.code === 400 && j.message !== 'Invalid id', `message=${j.message}`);
}

main()
  .catch((e) => check('脚本异常', false, e.stack))
  .finally(async () => {
    server.kill();
    try {
      await mongoose.connect(MONGO_URL);
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
      console.log('\n临时库已清理');
    } catch (e) {
      console.log(`\n临时库清理失败（可手动删除 ${MONGO_URL}）：${e.message}`);
    }
    const failed = results.filter((x) => !x.ok);
    if (failed.length) console.log(`\n服务端日志尾部:\n${serverLog.slice(-800)}`);
    console.log(`\n===== ${results.length - failed.length}/${results.length} 通过 =====`);
    process.exit(failed.length ? 1 : 0);
  });
