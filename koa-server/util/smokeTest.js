/**
 * 后端冒烟 / 接口巡检：真的把服务跑起来，逐个模块走一遍。
 *
 *   yarn smoke
 *
 * - 使用本机 MongoDB 上的随机临时库，跑完自动清理
 * - 用临时端口（默认 16777，SMOKE_PORT 可改），不影响正在跑的 dev 服务
 * - 需要 MongoDB 已启动
 */
const { spawn } = require('child_process');
const { mkdtempSync, rmSync } = require('fs');
const { tmpdir } = require('os');
const { once } = require('events');
const path = require('path');
const { randomBytes } = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const ROOT = path.join(__dirname, '..');
const password = () => `${randomBytes(24).toString('hex')}Aa1!`;
const adminPassword = process.env.ADMIN_PASSWORD ?? password();
const PORT = Number(process.env.SMOKE_PORT || 16777);
const BASE = `http://127.0.0.1:${PORT}`;
const database = `jb_smoke_${randomBytes(12).toString('hex')}`;
let server;
let mongoUrl;
let work;

const results = [];
let section = '';
function group(name) {
  section = name;
  console.log(`\n--- ${name} ---`);
}
function check(name, ok) {
  results.push({ section, name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
}

let TOKEN = '';
async function call(method, url, { body, token = TOKEN, headers = {} } = {}) {
  const opt = { method, redirect: 'error', headers: { ...headers } };
  if (token) opt.headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + url, opt);
  return res.json();
}
const GET = (u, o) => call('GET', u, o);
const POST = (u, body, o) => call('POST', u, { body, ...o });
const PUT = (u, body, o) => call('PUT', u, { body, ...o });
const DEL = (u, o) => call('DELETE', u, o);

function startServer() {
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535 || !adminPassword.trim()) {
    throw new Error('Invalid smoke settings');
  }
  const mongo = new URL(process.env.TEST_MONGO_URL || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017');
  if (mongo.protocol !== 'mongodb:' || !['localhost', '127.0.0.1', '[::1]'].includes(mongo.hostname)) {
    throw new Error('Local MongoDB required');
  }
  mongo.pathname = `/${database}`;
  mongo.searchParams.set('directConnection', 'true');
  mongoUrl = mongo.href;
  // Keep development initialization, logs and uploads out of the working tree.
  work = mkdtempSync(path.join(tmpdir(), 'jb-smoke-'));
  server = spawn(process.execPath, [path.join(ROOT, 'app.js')], {
    cwd: work,
    env: {
      NODE_ENV: 'test',
      ADMINS: 'admin',
      UPLOAD_DIR: path.join(work, 'uploads'),
      PORT: String(PORT),
      MONGO_URL: mongoUrl,
      MONGO_URL_AGENDA: mongoUrl,
      ADMIN_PASSWORD: adminPassword,
      JWT_SECRET: password(),
    },
    stdio: 'ignore',
    windowsHide: true,
  });
  server.on('error', () => check('启动子进程', false));
}

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function waitUp(timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null) return false;
    try {
      // eslint-disable-next-line no-await-in-loop
      await fetch(`${BASE}/dict`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
      return true;
    } catch (e) {
      // eslint-disable-next-line no-await-in-loop
      await sleep(400);
    }
  }
  return false;
}

async function main() {
  group('启动');
  startServer();
  const up = await waitUp();
  check('服务启动并监听端口', up);
  if (!up) return;
  await sleep(2500);
  if (server.exitCode !== null || server.signalCode !== null) {
    check('测试服务仍在运行', false);
    return;
  }

  // ============ 登录与鉴权 ============
  group('登录与鉴权');
  let j = await POST('/login', { username: 'admin', password: adminPassword }, { token: '' });
  TOKEN = j.data && j.data.token;
  check('admin 登录成功', j.code === 200 && !!TOKEN);
  if (!TOKEN) return;
  check('登录写入 loginIp', Object.prototype.hasOwnProperty.call(j.data, 'loginIp'));

  j = await GET('/account?pageSize=1');
  check('合法 token 可访问受保护接口', j.code === 200);

  const p = jwt.decode(TOKEN);
  const forged = jwt.sign({
    username: p.username,
    name: p.name,
    _id: p._id,
    role: p.role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  }, 'totally-wrong-secret');
  j = await GET('/account?pageSize=1', { token: forged });
  check('伪造签名的 token 被拒绝', j.code === 401);

  j = await GET('/account?pageSize=1', { token: ' ' });
  check('无 token 访问被拒绝', j.code === 401);
  check('401 响应结构统一（有 message）', typeof j.message === 'string');

  j = await POST('/parseToken', { token: TOKEN });
  check('POST /parseToken 能解出 payload', j.code === 200 && j.data && j.data.username === 'admin');

  // ============ 账号 ============
  group('账号 account');
  j = await GET('/account/mine');
  const adminId = j.data && j.data._id;
  check('GET /account/mine 返回当前登录人', j.code === 200 && j.data.username === 'admin');

  j = await GET(`/account/${adminId}`);
  check('GET /account/:id', j.code === 200 && j.data._id === adminId);

  const testPhone = `139${Date.now()}`.slice(0, 11);
  const testPwd = password();
  j = await POST('/register', {
    phone: testPhone, name: '冒烟测试账号', password: testPwd, role: 'user',
  });
  check('POST /register 创建账号', j.code === 200);

  // 不给密码时后端要随机生成一个并回传。
  const autoUser = `smoke_auto${Date.now()}`;
  const auto = await POST('/register', { username: autoUser, name: '自动密码', role: 'user' });
  const autoPwd = auto.data && auto.data.password;
  check('不给密码时自动生成并回传', auto.code === 200 && !!autoPwd && autoPwd.length >= 8);
  j = await POST('/login', { username: autoUser, password: autoPwd }, { token: '' });
  check('自动生成的密码可以直接登录', j.code === 200 && !!(j.data && j.data.token));

  j = await GET(`/account?username=${testPhone}`);
  const testUser = j.data.items.find((x) => x.username === testPhone);
  check('新账号能被列表查到', !!testUser);
  if (!testUser) return;

  // 关键回归：以前 PUT /account 改的是管理员自己，不是目标账号
  await PUT('/account', { _id: testUser._id, name: '改过的名字' });
  const after = await GET(`/account/${testUser._id}`);
  const me = await GET('/account/mine');
  check('PUT /account 改的是目标账号', after.data.name === '改过的名字');
  check('PUT /account 不会误改管理员自己', me.data.name === 'Admin');

  j = await PUT('/account/mine', { name: 'Admin' });
  check('PUT /account/mine 更新自己的资料', j.code === 200 && j.data.name === 'Admin');

  await PUT('/account', { _id: testUser._id, password: password() });
  const pwdCheck = await GET(`/account/${testUser._id}`);
  check('PUT /account 不接受明文改密码', pwdCheck.data.password === undefined);

  // 后台用户表单里没有手机号字段，只给账号也必须能建
  j = await POST('/register', { username: `smoke_u${Date.now()}`, name: '只给账号', password: password() });
  check('POST /register 只给账号（不给手机号）也能建', j.code === 200);
  j = await POST('/register', { name: '两个都不给' });
  check('账号和手机号都不给时明确报错', j.code === 400 && /至少填一个/.test(j.message || ''));

  // 补声明的字段要能作为查询条件（searchQueryFormat 只认 schema 里声明过的）
  await PUT('/account', {
    _id: testUser._id, nickname: '小烟', gender: 'male', age: 28, email: 'smoke@example.com',
  });
  j = await GET('/account?nickname=小烟');
  check('新声明的 nickname 可作为查询条件', j.code === 200 && j.data.totalNum === 1);
  j = await GET('/account?age=28');
  check('新声明的 age（数字）可作为查询条件', j.code === 200 && j.data.totalNum === 1);
  j = await GET('/account?gender=male');
  check('新声明的 gender 可作为查询条件', j.code === 200 && j.data.totalNum >= 1);

  j = await GET('/account/mine');
  check('GET /account/mine 刷新 lastActiveDate', !!j.data.lastActiveDate);

  // ============ 密码 ============
  group('密码 home');
  j = await POST('/login', { username: testPhone, password: testPwd }, { token: '' });
  const userToken = j.data && j.data.token;
  check('普通角色（role=user）可以登录', j.code === 200 && !!userToken);

  const newPwd = password();
  j = await POST('/changePWD', { currentPassword: testPwd, newPassword: newPwd }, { token: userToken });
  check('POST /changePWD 修改密码', j.code === 200);

  j = await POST('/login', { username: testPhone, password: newPwd }, { token: '' });
  check('用新密码能登录', j.code === 200 && !!(j.data && j.data.token));

  j = await POST('/changePWD', { currentPassword: password(), newPassword: password() }, { token: userToken });
  check('旧密码不对时拒绝改密', j.code === 400);

  j = await POST('/resetPwd', { _id: testUser._id });
  const randomPwd = j.data;
  check('POST /resetPwd 返回新密码', j.code === 200 && typeof randomPwd === 'string' && randomPwd.length >= 6);
  j = await POST('/login', { username: testPhone, password: randomPwd }, { token: '' });
  check('重置后的密码可登录', j.code === 200);

  // ============ 角色 ============
  group('角色 role');
  j = await GET('/role?pageSize=100');
  const roles = (j.data && j.data.items) || [];
  check('内置角色 admin / user 已初始化', ['admin', 'user'].every((n) => roles.some((x) => x.name === n)));
  check('角色带 canLoginAdmin 字段', roles.every((x) => typeof x.canLoginAdmin === 'boolean'));

  j = await POST('/role', {
    name: 'smoke_role', title: '冒烟角色', permission: ['read'], canLoginAdmin: false,
  });
  const smokeRoleId = j.data && j.data._id;
  check('POST /role 新建角色', j.code === 200 && !!smokeRoleId);

  await PUT('/account', { _id: testUser._id, role: 'smoke_role' });
  j = await POST('/login', { username: testPhone, password: randomPwd }, { token: '' });
  check('canLoginAdmin=false 的角色被拒绝登录', j.code === 400 && /不允许登录/.test(j.message || ''));

  await PUT('/account', { _id: testUser._id, role: 'not_exists_role' });
  j = await POST('/login', { username: testPhone, password: randomPwd }, { token: '' });
  check('角色不在角色表里时报错明确', j.code === 400 && /未在角色表中定义/.test(j.message || ''));
  await PUT('/account', { _id: testUser._id, role: 'user' });

  j = await DEL(`/role?id=${smokeRoleId}`);
  check('DEL /role 删除角色', j.code === 200);

  // ============ 字典 + 分页 ============
  group('字典 dict / 分页');
  await POST('/dict', [...Array(15)].map((_, i) => ({ label: `L${i}`, value: `v${i}`, type: 'smoke' })));
  j = await GET('/dict?needPage=1&type=smoke&pageSize=10');
  check('默认分页只返回一页', j.data.items.length === 10 && j.data.totalNum >= 15);

  j = await GET('/dict?needPage=1&type=smoke&skipPaging=true');
  check('skipPaging=true 返回全部', j.data.items.length === j.data.totalNum);

  j = await GET('/dict?type=smoke');
  check('GET /dict 不带 needPage 时返回数组', Array.isArray(j.data));

  const dictItems = (await GET('/dict?needPage=1&type=smoke&skipPaging=true')).data.items;
  await PUT('/dict', dictItems.slice(0, 5).map((x) => ({ _id: x._id, label: 'batched' })));
  j = await GET('/dict?needPage=1&type=smoke&label=batched&skipPaging=true');
  check('批量 PUT 返回时写入已完成', j.data.totalNum === 5);

  const one = dictItems[0];
  await PUT(`/dict?id=${one._id}`, { label: 'by-query' });
  j = await GET(`/dict/${one._id}`);
  check('PUT 的 id 放 query 也能更新', j.data && j.data.label === 'by-query');

  j = await DEL('/dict', { body: { id: one._id } });
  const delOneOk = j.code === 200;
  j = await GET(`/dict/${one._id}`);
  check('DEL 的 id 放 body 也能删除', delOneOk && !j.data);

  const rest = (await GET('/dict?needPage=1&type=smoke&skipPaging=true')).data.items.map((x) => x._id).join(',');
  await DEL(`/dict?id=${rest}`);
  j = await GET('/dict?needPage=1&type=smoke&skipPaging=true');
  check('批量删除生效', j.data.totalNum === 0);

  // ============ 通知 ============
  group('通知 notification');
  j = await POST('/notification', { user: adminId, title: '冒烟通知1', content: '正文' });
  check('POST /notification 发通知', j.code === 200);
  await POST('/notification', { user: [adminId, testUser._id], title: '冒烟通知2' });

  j = await GET('/notification/count/unread');
  check('GET /notification/count/unread 返回 count', j.code === 200 && j.data.count === 2);

  j = await GET('/notification?currentPage=1&pageSize=10');
  const notis = (j.data && j.data.items) || [];
  const mine = notis.every((n) => String((n.user && n.user._id) || n.user) === String(adminId));
  check('GET /notification 只返回自己的通知', j.code === 200 && notis.length === 2 && mine);

  j = await PUT(`/notification/${notis[0]._id}/read`);
  check('PUT /notification/:id/read 标记单条已读', j.code === 200 && j.data.status === 'read');

  j = await PUT('/notification/read/all');
  check('PUT /notification/read/all 全部已读', j.code === 200);
  j = await GET('/notification/count/unread');
  check('全部已读后未读数归零', j.data.count === 0);

  j = await GET(`/notification/${notis[0]._id}`, { token: userToken });
  check('看不到别人的通知', j.code === 404);

  await DEL(`/notification?id=${notis.map((n) => n._id).join(',')}`);
  j = await GET('/notification');
  check('DEL /notification 删除通知', j.data.totalNum === 0);

  // ============ 部门 ============
  group('部门 department');
  j = await POST('/department', { name: '总部', level: 1 });
  const deptId = j.data && j.data._id;
  check('POST /department 建部门', j.code === 200 && !!deptId);

  j = await POST('/department', { name: '研发部', parent: deptId, level: 2 });
  check('建子部门', j.code === 200 && !!(j.data && j.data._id));

  j = await GET('/department/tree');
  check('GET /department/tree 返回树', j.code === 200 && Array.isArray(j.data) && j.data.length >= 1);

  j = await POST(`/department/${deptId}/members`, { members: [testUser._id] });
  check('POST /department/:id/members 加成员', j.code === 200);

  j = await GET(`/department/${deptId}/members`);
  check('GET /department/:id/members 查成员', j.code === 200 && Array.isArray(j.data) && j.data.length === 1);

  j = await POST(`/department/${deptId}/leader`, { leader: testUser._id });
  check('POST /department/:id/leader 设负责人', j.code === 200);

  j = await DEL(`/department/members/${deptId}`, { body: { members: [testUser._id] } });
  check('DEL /department/members/:id 移除成员', j.code === 200);

  j = await DEL(`/department/node/${deptId}`);
  check('DEL /department/node/:id 删除节点及子节点', j.code === 200);
  j = await GET('/department?skipPaging=true');
  check('子部门被一并删除', j.data.totalNum === 0);

  // ============ 日志与系统表 ============
  group('日志与系统表');
  j = await GET('/log?pageSize=5');
  check('GET /log 有请求日志落库', j.code === 200 && j.data.totalNum > 0);
  const logId = j.data.items[0] && j.data.items[0]._id;
  j = await GET(`/log/${logId}`);
  check('GET /log/:id 带出隐藏字段', j.code === 200 && j.data._id === logId);

  j = await GET('/api?pageSize=500');
  const apis = (j.data && j.data.items) || [];
  const orphans = apis.filter((a) => a.deprecated);
  check('Api 表已登记路由且无孤儿记录', apis.length > 20 && orphans.length === 0);

  const apiRec = apis.find((a) => a.path === '/dict' && a.method === 'GET');
  check('Api 记录带上模块名与描述', !!apiRec.name && apiRec.actionName === '列表');
  j = await GET('/api?model=dict');
  check('新声明的 Api.name 等字段可作为查询条件', j.code === 200 && j.data.totalNum >= 5);
  j = await POST('/right', { api: apiRec._id, user: testUser._id, grantedBy: adminId });
  const rightId = j.data && j.data._id;
  check('POST /right 建授权记录', j.code === 200 && !!rightId);
  await DEL(`/right?id=${rightId}`);

  j = await GET('/token?pageSize=5');
  check('GET /token 登录写入了 token 记录', j.code === 200 && j.data.totalNum > 0);
  check('token 记录带 expiredAt（原来 schema 拼成了 expierdAt）', !!(j.data.items[0] && j.data.items[0].expiredAt));
  j = await GET(`/token?expiredAt=${new Date().toISOString()}`);
  check('expiredAt 声明为 Date 后可按时间筛选', j.code === 200 && j.data.totalNum > 0);

  // ============ 文件上传 ============
  group('文件 file');
  const form = new FormData();
  form.append('file', new Blob(['smoke test content'], { type: 'text/plain' }), 'smoke.txt');
  const res = await fetch(`${BASE}/file?type=local`, {
    method: 'POST', redirect: 'error', headers: { Authorization: `Bearer ${TOKEN}` }, body: form,
  });
  j = await res.json();
  check('POST /file 本地上传', j.code === 200 && typeof j.data === 'string');

  // ============ 权限语义 ============
  group('权限语义');
  j = await GET('/account?pageSize=1', { token: userToken });
  check('非管理员访问账号列表返回 403 而不是 401', j.code === 403);

  j = await GET('/account/not-an-objectid');
  check('开发环境返回真实错误信息', j.code === 400 && j.message !== 'Invalid id');

  await DEL(`/account?id=${testUser._id}`);
}

main()
  .catch(() => check('脚本异常，请检查端口、本机测试库和测试环境', false))
  .finally(async () => {
    if (server) {
      try {
        if (server.exitCode === null && server.signalCode === null) {
          const stopped = once(server, 'exit');
          server.kill();
          await stopped;
        }
        await mongoose.connect(mongoUrl, { dbName: database });
        await mongoose.connection.dropDatabase();
        console.log('\n临时库已清理');
      } catch {
        check('临时库清理', false);
      } finally {
        await mongoose.disconnect().catch(() => check('断开测试库连接', false));
      }
    }
    if (work) {
      try {
        rmSync(work, { recursive: true, force: true });
      } catch {
        check('清理临时目录', false);
      }
    }
    const failed = results.filter((x) => !x.ok);
    if (failed.length) {
      console.log(`\n失败项：\n${failed.map((f) => `  [${f.section}] ${f.name}`).join('\n')}`);
    }
    console.log(`\n===== ${results.length - failed.length}/${results.length} 通过 =====`);
    process.exit(failed.length ? 1 : 0);
  });
