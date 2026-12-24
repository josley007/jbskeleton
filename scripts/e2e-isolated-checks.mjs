import { randomUUID } from 'node:crypto';
import { request } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function exercise({ base, password, redisCli, mark, check, ui, env, httpOnly }) {
  // node:http does not follow redirects. Never feed an absolute response URL to a client.
  async function api(method, path, token, body, expected = 200) {
    const target = new URL(path, base);
    check(target.origin === base);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await new Promise((resolve, reject) => {
      const req = request(target, { method, headers, agent: false, signal: AbortSignal.timeout(12000) }, resolve);
      req.on('error', reject);
      req.end(JSON.stringify(body));
    });
    let raw = '';
    response.setEncoding('utf8');
    for await (const chunk of response) raw += chunk;
    const result = JSON.parse(raw);
    check(response.statusCode === 200 && result.code === expected);
    if (expected !== 200) check(result.data === null);
    return result.data;
  }
  const login = async (username, pwd, role) => {
    const account = await api('POST', '/login', null, { username, password: pwd });
    check(account.username === username && account.role === role && account.token && !account.password);
    check(/^[0-9a-f]{24}$/.test(account._id));
    const key = '[]__user_token__' + account._id;
    check(redisCli('GET', key) === account.token && Number(redisCli('TTL', key)) > 0);
    check((await api('GET', '/account/mine', account.token))._id === account._id);
    return { token: account.token, key };
  };

  mark('bad password, admin login, Redis session and seed roles');
  await api('POST', '/login', null, { username: 'admin', password: randomUUID() }, 400);
  const { token: admin } = await login('admin', password, 'admin');
  const roles = await api('GET', '/role?skipPaging=true', admin);
  for (const name of ['admin', 'user']) check(roles.items.filter(r => r.name === name).length === 1);
  const accounts = await api('GET', '/account', admin);
  check(accounts.totalNum === 1 && accounts.items[0].username === 'admin');

  mark('registered dictionary routes and anonymous denial (401)');
  // The route scanner persists API registrations asynchronously.
  let routes;
  for (let i = 0; i < 40; i++) {
    routes = (await api('GET', '/api?model=dict&skipPaging=true', admin)).items
      .filter(r => !r.deprecated && r.model === 'dict');
    if (routes.length >= 5) break;
    await delay(150);
  }
  check(routes.some(r => r.path === '/dict/:id' && r.method === 'GET'));
  const writes = routes.filter(r => r.path === '/dict' && ['POST', 'PUT', 'DEL', 'DELETE'].includes(r.method));
  check(new Set(writes.map(r => r.method === 'DEL' ? 'DELETE' : r.method)).size === 3);
  check(routes.some(r => r.path === '/dict' && r.method === 'GET'));
  await api('GET', '/dict', null, undefined, 401);

  mark('ordinary account login and admin-only denial (403)');
  const username = 'isolated_' + randomUUID().replaceAll('-', '').slice(0, 12);
  const pwd = randomUUID() + 'Aa1!';
  await api('POST', '/register', admin, { username, password: pwd, role: 'user' });
  const { token: user, key } = await login(username, pwd, 'user');
  await api('GET', '/account', user, undefined, 403);

  mark('explicit dictionary write policy via PUT /api');
  for (const route of writes) {
    const saved = await api('PUT', '/api', admin, { _id: route._id, auth: 1 });
    check(saved._id === route._id && saved.auth === 1);
  }
  const record = { label: '初始标签', type: 'common', value: 'http-' + randomUUID(), order: 3 };
  const list = () => api('GET', '/dict?type=common', admin);
  const paged = () => api('GET', '/dict?needPage=1&value=' + record.value, admin);
  mark('denied create (403) and empty readback');
  await api('POST', '/dict', user, record, 403);
  check((await paged()).totalNum === 0);

  mark('create, detail, active list and pagination');
  const { _id: id } = await api('POST', '/dict', admin, record);
  check(/^[0-9a-f]{24}$/.test(id));
  const detail = () => api('GET', '/dict/' + id, admin);
  async function verify(row) {
    const page = await paged();
    const active = await list();
    check(page.totalNum === 1 && page.items.length === 1 && active.length === 1);
    for (const item of [await detail(), page.items[0], active[0]]) {
      check(item._id === id && item.status === 'active' && Object.keys(row).every(k => item[k] === row[k]));
    }
  }
  await verify(record);
  mark('denied update/delete (403) and unchanged readback');
  const updated = { ...record, _id: id, label: '更新标签', order: 9 };
  await api('PUT', '/dict', user, updated, 403);
  await api('DELETE', '/dict?id=' + id, user, undefined, 403);
  await verify(record);
  mark('Redis session removal invalidates the ordinary login (401)');
  check(redisCli('DEL', key) === '1');
  await api('GET', '/account/mine', user, undefined, 401);
  mark('admin update and readback');
  await api('PUT', '/dict', admin, updated);
  await verify(updated);
  mark('admin delete and absent detail/list/page');
  const deleted = await api('DELETE', '/dict?id=' + id, admin);
  check(deleted.deletedCount === 1 && await detail() === null && (await list()).length === 0);
  check((await paged()).totalNum === 0);
  console.log('PASS  real HTTP + MongoDB + Redis');
  if (!httpOnly) await browserChecks({ ui, env, base, password, api, mark, check });
}

async function browserChecks({ ui, env, base, password, api, mark, check }) {
  mark('headless Chromium launch');
  // Playwright reads protocol logging settings from the controlling process.
  for (const key of Object.keys(process.env)) delete process.env[key];
  // Windows Chrome rejects its temporary debugging profile when USERPROFILE
  // points into the same temporary tree. Playwright supplies --user-data-dir.
  const browserEnv = { ...env };
  if (process.platform === 'win32') {
    delete browserEnv.USERPROFILE;
    delete browserEnv.LOCALAPPDATA;
    delete browserEnv.APPDATA;
  }
  Object.assign(process.env, browserEnv);
  const { chromium } = createRequire(join(ui, 'package.json'))('playwright-core');
  const executables = (process.platform === 'win32' ? [
    join(env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
    join(env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
  ] : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']).filter(existsSync);
  check(executables.length);
  let browser;
  for (const executablePath of executables) {
    mark('launch ' + (executablePath.includes('msedge') ? 'Edge' : 'Chrome/Chromium') + ' with temporary profile');
    try {
      browser = await chromium.launch({
        executablePath, headless: true, env: browserEnv, timeout: 30000,
        handleSIGINT: false, handleSIGTERM: false,
        args: ['--disable-background-networking', '--disable-component-update', '--disable-sync',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--no-proxy-server', '--disable-quic'],
      });
      break;
    } catch (error) {
      console.warn('Browser launch failed ' + (error.message.match(/exitCode=-?\d+/)?.[0] || ''));
      if (executablePath === executables.at(-1)) throw error;
    }
  }
  try {
    mark('browser network restrictions');
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    // Forward only to this run's Koa process, never follow a redirect, never synthesize data.
    await context.route('**/*', async route => {
      if (new URL(route.request().url()).origin !== base) return route.abort();
      try {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() >= 300 && response.status() < 400) return route.abort();
        await route.fulfill({ response });
      } catch { await route.abort().catch(() => {}); }
    });
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const button = name => page.getByRole('button', { name, exact: true });
    const submit = async (method, path, locator) => {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.request().method() === method && r.url().split('?')[0] === base + path),
        locator.click(),
      ]);
      const result = await response.json();
      check(response.ok() && result.code === 200);
      return result.data;
    };
    mark('browser login form → real POST /login');
    await page.goto(base + '/admin/login');
    await page.getByPlaceholder('用户名').fill('admin');
    await page.getByPlaceholder('密码').fill(password);
    const session = await submit('POST', '/login', button('登录'));
    check(session.username === 'admin' && session.token);
    await page.waitForURL(url => url.origin === base && !url.pathname.endsWith('/login'));
    const value = 'ui-' + randomUUID();
    const read = id => api('GET', '/dict/' + id, session.token);
    const row = label => page.locator('.el-table__row').filter({ hasText: label }).first();
    const drawer = page.getByRole('dialog').last();
    const field = name => drawer.locator('.el-form-item').filter({
      has: page.getByText(name, { exact: true }),
    }).locator('input').first();

    mark('browser dictionary create and HTTP readback');
    await page.goto(base + '/admin/system/dictionary');
    await button('添加').click();
    await field('标签').fill('浏览器新增');
    await field('值').fill(value);
    const created = await submit('POST', '/dict', button('确定'));
    const saved = await read(created._id);
    check(saved.label === '浏览器新增' && saved.value === value);

    mark('browser edit, detail and HTTP readback');
    await row('浏览器新增').getByRole('button', { name: '编辑' }).click();
    await field('标签').fill('浏览器更新');
    await submit('PUT', '/dict', button('确定'));
    await page.getByRole('link', { name: '浏览器更新' }).click();
    await page.getByRole('heading', { name: '浏览器更新' }).waitFor();
    await page.getByText(value, { exact: true }).first().waitFor();
    check((await read(created._id)).label === '浏览器更新');

    mark('browser delete and HTTP readback');
    await button('返回列表').click();
    await row('浏览器更新').getByRole('button', { name: '删除' }).click();
    await submit('DELETE', '/dict', page.locator('.el-message-box .el-button--primary'));
    await row('浏览器更新').waitFor({ state: 'hidden' });
    check(await read(created._id) === null);
    check((await api('GET', '/dict?needPage=1&value=' + value, session.token)).totalNum === 0);
  } finally {
    await browser.close();
  }
}
