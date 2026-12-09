// Uses a fresh database, temporary upload directory and two ephemeral local ports.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { createServer as httpServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const admin = fileURLToPath(new URL('../', import.meta.url))
const server = path.resolve(admin, '../koa-server')
const requireServer = createRequire(path.join(server, 'package.json'))
const { MongoClient } = requireServer('mongoose').mongo
const database = 'jb_templates_' + randomUUID().replaceAll('-', '')
const mongo = new URL(process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017')
mongo.pathname = '/' + database
const db = new MongoClient(mongo.href)
const work = await mkdtemp(path.join(tmpdir(), 'jb-templates-'))
const password = randomUUID() + 'Aa1'
const children = []
let browser
let modelRequest
const modelServer = httpServer(async (req, res) => {
  if (req.url !== '/v1/chat/completions') { res.writeHead(404).end(); return }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  modelRequest = JSON.parse(Buffer.concat(chunks).toString())
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const packet = { choices: [{ index: 0, delta: { content: '测试摘要已生成' }, finish_reason: null }] }
  res.write('data: ' + JSON.stringify(packet) + '\n\n')
  res.end('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
})

async function freePort() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  return port
}
function start(cwd, args, env) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: 'ignore', windowsHide: true })
  children.push(child)
}
const apiPort = await freePort()
const uiPort = await freePort()
const api = 'http://127.0.0.1:' + apiPort
const site = 'http://127.0.0.1:' + uiPort + '/admin'
async function post(url, body, token) {
  const response = await fetch(api + url, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token })
  }, body: JSON.stringify(body) })
  return response.json()
}
try {
  const generate = args => execFileSync(process.execPath, ['code_generator.js', ...args, 'output=' + work], { cwd: admin })
  generate(['name=material', 'parent=example', 'desc=资料', 'mode=page', 'agent=summary'])
  for (const file of await readdir(path.join(work, 'example/material'))) {
    const content = async dir => (await readFile(path.join(dir, file), 'utf8')).replaceAll('\r\n', '\n')
    assert.equal(await content(path.join(work, 'example/material')), await content(path.join(admin, 'src/views/example/material')), file)
  }
  generate(['name=small', 'mode=drawer'])
  assert.ok(!(await readdir(path.join(work, 'small'))).includes('SmallEditor.vue'))

  modelServer.listen(0, '127.0.0.1')
  await once(modelServer, 'listening')
  await db.connect()
  start(server, ['app.js'], { NODE_ENV: 'compose', MONGO_URL: mongo.href, JWT_SECRET: randomUUID(),
    AGENT_API_KEY: 'local-test-only', AGENT_MODEL: 'gpt-4.1-mini',
    AGENT_BASE_URL: 'http://127.0.0.1:' + modelServer.address().port + '/v1',
    ADMIN_PASSWORD: password, PORT: String(apiPort), UPLOAD_DIR: path.join(work, 'uploads') })
  start(admin, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(uiPort), '--strictPort'],
    { VITE_APP_BASE_API: api, VITE_APP_MOCK: 'false' })
  let token
  for (let i = 0; i < 90; i++) {
    try {
      token ||= (await post('/login', { username: 'admin', password })).data?.token
      if (token && (await fetch(site + '/')).ok) break
    } catch { /* Servers are starting. */ }
    await delay(400)
  }
  assert.ok(token, 'test server login')
  assert.equal((await post('/agent/summary', { text: '测试' })).code, 401)
  assert.equal((await post('/agent/summary', { text: ' ' }, token)).code, 400)
  const docs = Array.from({ length: 85 }, (_, i) => ({ title: '模板样本 ' + i, desc: '示例正文' }))
  assert.equal((await post('/material', docs, token)).code, 200)
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, acceptDownloads: true })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const form = page.locator('.editor')
  const title = form.getByRole('textbox', { name: '标题' })
  const body = form.getByRole('textbox', { name: '正文' })
  await page.goto(site + '/login')
  await page.getByPlaceholder('用户名').fill('admin')
  await page.getByPlaceholder('密码').fill(password)
  await button('登录').click()
  await page.waitForURL(url => !url.pathname.endsWith('/login'))
  await page.goto(site + '/example/material')
  const link = page.locator('.el-table__row a').first()
  await link.waitFor()
  await Promise.all([
    page.waitForResponse(r => r.url().includes('currentPage=2')),
    page.locator('.el-pager').getByText('2', { exact: true }).click()
  ])
  const savedTitle = await link.innerText()
  await link.click()
  await page.getByRole('heading', { name: savedTitle, exact: true }).waitFor()
  await button('返回列表').click()
  await link.waitFor()
  assert.equal(await page.locator('.el-pager .is-active').innerText(), '2')
  assert.equal(await link.innerText(), savedTitle)
  await button('添加').click()
  await button('保存').click()
  await page.getByText('请填写标题', { exact: true }).waitFor()
  await title.fill('材料 A')
  await button('已打开页面').click()
  const activePage = page.locator('.opened-row').filter({ has: page.locator('[aria-current="page"]') })
  await activePage.getByRole('button', { name: /^关闭 / }).click()
  await button('继续填写').click()
  assert.equal(await title.inputValue(), '材料 A')
  if (await button('已打开页面').getAttribute('aria-expanded') !== 'true') await button('已打开页面').click()
  assert.match(await activePage.innerText(), /新建/)
  await button('已打开页面').click()
  await button('取消').click()
  await button('放弃修改').click()
  await link.waitFor()
  assert.equal(await db.db(database).collection('materials').countDocuments(), 85)

  await button('添加').click()
  const long = '复核原始材料，保留每一行。\n'.repeat(120)
  await title.fill('材料验收')
  await body.fill(long)
  const png = await requireServer('sharp')({ create: { width: 20, height: 20, channels: 3, background: '#dea184' } }).png().toBuffer()
  await form.locator('input[type=file]').setInputFiles([
    { name: '现场图片.png', mimeType: 'image/png', buffer: png },
    { name: '运行记录.txt', mimeType: 'text/plain', buffer: Buffer.from('file contents') }
  ])
  let uploads = 0
  page.on('request', req => { if (req.method() === 'POST' && new URL(req.url()).pathname === '/file') uploads++ })
  await page.route(api + '/material', route => route.fulfill({ json: { code: 400, message: '测试保存失败' } }), { times: 1 })
  await button('保存').click()
  await page.getByText('保存失败，已保留填写内容，可再次保存。').waitFor()
  assert.equal(await body.inputValue(), long)
  assert.equal(uploads, 2)
  await button('保存').dblclick()
  await page.getByRole('heading', { name: '材料验收', exact: true }).waitFor()
  assert.equal(uploads, 2)
  assert.equal(await db.db(database).collection('materials').countDocuments({ title: '材料验收' }), 1)
  const detailUrl = page.url()
  const recordId = new URL(detailUrl).pathname.split('/').at(-1)
  await page.route(api + '/material/' + recordId, route => route.fulfill({ json: { code: 500, message: '测试读取失败' } }), { times: 1 })
  await page.reload()
  await button('重试').click()
  await page.getByRole('heading', { name: '材料验收', exact: true }).waitFor()
  assert.equal(await page.locator('dd').filter({ hasText: '复核原始材料' }).textContent().then(text => text.trim()), long.trim())
  await button('AI 摘要').click()
  await page.getByText('测试摘要已生成', { exact: true }).waitFor()
  assert.ok(JSON.stringify(modelRequest.messages).includes('复核原始材料'))
  assert.ok(!JSON.stringify(modelRequest.messages).includes('现场图片.png'))
  await page.getByRole('dialog', { name: 'AI 摘要' }).getByRole('button', { name: '关闭', exact: true }).last().click()
  const image = page.getByRole('img', { name: '现场图片.png' })
  await image.click()
  await page.locator('.el-image-viewer__wrapper').waitFor()
  await page.keyboard.press('Escape')
  for (const [name, contents] of [['现场图片.png', png], ['运行记录.txt', Buffer.from('file contents')]]) {
    const fileLink = page.locator('.attachments li').filter({ hasText: name }).getByRole('link', { name: '下载' })
    const [download] = await Promise.all([page.waitForEvent('download'), fileLink.click()])
    assert.equal(download.suggestedFilename(), name)
    assert.deepEqual(await readFile(await download.path()), contents)
  }
  await page.setViewportSize({ width: 390, height: 620 })
  await button('编辑').click()
  await title.fill('更新后的资料')
  await button('移除 运行记录.txt').click()
  const visible = await button('保存').boundingBox()
  assert.ok(visible && visible.x >= 0 && visible.x + visible.width <= 390 && visible.y + visible.height <= 620)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await button('保存').click()
  await page.getByRole('heading', { name: '更新后的资料', exact: true }).waitFor()
  assert.equal(page.url(), detailUrl)
  assert.equal(await page.getByText('运行记录.txt', { exact: true }).count(), 0)
  await image.waitFor()
  await button('打开导航').click()
  await page.getByRole('dialog').getByRole('link', { name: '资料管理' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await link.waitFor()
  await page.getByRole('columnheader', { name: '创建人' }).waitFor({ state: 'hidden' })
  const pager = await page.locator('.el-pagination').boundingBox()
  assert.ok(pager && pager.x >= 0 && pager.x + pager.width <= 390)
  await page.setViewportSize({ width: 1100, height: 720 })
  const search = page.locator('.fs-search').getByRole('textbox').first()
  await search.fill('更新后的资料')
  await page.locator('.fs-search button').filter({ hasText: /查询|搜索/ }).first().click()
  const row = page.locator('.el-table__row').filter({ hasText: '更新后的资料' }).first()
  await row.getByRole('button', { name: '删除' }).click()
  await page.locator('.el-message-box .el-button--primary').click()
  await row.waitFor({ state: 'hidden' })
  await page.goto(detailUrl)
  await page.getByText('记录不存在或已移除').waitFor()
  assert.equal(await db.db(database).collection('materials').countDocuments(), 85)
  const extra = await fetch(api + '/material?currentPage=500&pageSize=20', {
    headers: { Authorization: 'Bearer ' + token }
  }).then(response => response.json())
  assert.equal(extra.data.currentPage, 5)
  assert.equal(extra.data.items.length, 5)

  // Short settings use the same API adapter with the existing fast-crud drawer.
  await page.goto(site + '/system/dictionary')
  await button('添加').click()
  const drawer = page.getByRole('dialog').last()
  const shortField = name => drawer.locator('.el-form-item').filter({ has: page.getByText(name, { exact: true }) }).locator('input').first()
  await shortField('标签').fill('验收字典')
  await shortField('值').fill('check')
  await button('确定').click()
  const dictionaryRow = page.locator('.el-table__row').filter({ hasText: '验收字典' }).first()
  await dictionaryRow.getByRole('button', { name: '编辑' }).click()
  await shortField('标签').fill('已修改字典')
  await button('确定').click()
  await page.getByRole('link', { name: '已修改字典' }).click()
  await page.getByRole('heading', { name: '已修改字典' }).waitFor()
  await button('返回列表').click()
  await page.locator('.el-table__row').filter({ hasText: '已修改字典' }).first().getByRole('button', { name: '删除' }).click()
  await page.locator('.el-message-box .el-button--primary').click()
  await page.getByRole('link', { name: '已修改字典' }).waitFor({ state: 'hidden' })
  assert.equal(await db.db(database).collection('dicts').countDocuments({ value: 'check' }), 0)
  assert.deepEqual(errors, [])
  console.log('PASS generator, pagination, full-page CRUD, discard, retry, attachments, deep links and narrow viewport')
} finally {
  modelServer.close()
  await browser?.close()
  for (const child of children.reverse()) {
    if (child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit')
      child.kill()
      await done
    }
  }
  try { await db.db(database).dropDatabase() } finally { await db.close() }
  if (path.dirname(work) === path.resolve(tmpdir()) && path.basename(work).startsWith('jb-templates-'))
    await rm(work, { recursive: true, force: true })
}
