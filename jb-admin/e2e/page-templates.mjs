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
import { childEnvironment, guardBrowser, launchChrome, localFetch, localUrl } from './local.mjs'

// Assertion diffs, browser errors and driver failures can contain full responses.
// Keep even setup and cleanup failures out of the default Node exception reporter.
let stage = 'initialization'
process.once('uncaughtException', () => {
  console.error('FAIL page templates - ' + stage)
  process.exit(1)
})

const admin = fileURLToPath(new URL('../', import.meta.url))
const server = path.resolve(admin, '../koa-server')
const requireServer = createRequire(path.join(server, 'package.json'))
const { MongoClient } = requireServer('mongoose').mongo
const database = 'jb_templates_' + randomUUID().replaceAll('-', '')
const mongo = localUrl(process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017', ['mongodb:'])
mongo.searchParams.set('directConnection', 'true')
const embedding = localUrl(process.env.TEST_EMBEDDING_BASE_URL || 'http://127.0.0.1:18085/v1')
mongo.pathname = '/' + database
const db = new MongoClient(mongo.href, { dbName: database })
const work = await mkdtemp(path.join(tmpdir(), 'jb-templates-'))
const password = randomUUID() + 'Aa1'
const children = []
let browser
let modelRequest
const partialReply = Promise.withResolvers()
const interruptedReply = Promise.withResolvers()
let interruptedOnce = false
const modelServer = httpServer(async (req, res) => {
  if (req.url !== '/v1/chat/completions') { res.writeHead(404).end(); return }
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  modelRequest = JSON.parse(Buffer.concat(chunks).toString())
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  let delta = { content: '测试摘要已生成' }
  let finish = 'stop'
  if (modelRequest.tools?.some(t => t.function?.name === 'read_entry')) {
    const sourceId = JSON.stringify(modelRequest.messages.find(m => m.role === 'user')?.content || '').match(/[0-9a-f]{24}/)?.[0]
    const results = modelRequest.messages.filter(m => m.role === 'tool')
    if (sourceId && results.length < 2) {
      const name = results.length ? 'save_knowledge' : 'read_entry'
      const args = results.length ? { title:'验证知识', body:'设备在蓝灯亮起后完成重连', sourceId } : { id:sourceId }
      delta = { tool_calls:[{ index:0, id:'call_'+name, type:'function', function:{ name, arguments:JSON.stringify(args) } }] }
      finish = 'tool_calls'
    }
  }
  const lastUser = modelRequest.messages.findLastIndex(message => message.role === 'user')
  const searchQuestion = ['请用知识库检索蓝灯','机器何时重新联机？','土星的卫星有哪些？'].find(q =>
    JSON.stringify(modelRequest.messages[lastUser]?.content).includes(q))
  if (modelRequest.tools?.some(t => t.function?.name === 'search_knowledge')
    && searchQuestion
    && !modelRequest.messages.slice(lastUser+1).some(message => message.role === 'tool')) {
    delta = {tool_calls:[{index:0,id:'call_'+randomUUID(),type:'function',function:{name:'search_knowledge',arguments:JSON.stringify({query:searchQuestion})}}]}
    finish = 'tool_calls'
  }
  const userContent = JSON.stringify(modelRequest.messages[lastUser]?.content)
  if (userContent?.includes('请记住设备代号青柚')) {
    res.write('data: '+JSON.stringify({choices:[{index:0,delta:{content:'测试摘'},finish_reason:null}]})+'\n\n')
    await partialReply.promise
    delta = {content:'要已生成'}
  }
  if (userContent?.includes('验证流式断线恢复') && !interruptedOnce) {
    interruptedOnce = true
    res.write('data: '+JSON.stringify({ choices:[{index:0,delta:{content:'未完成片段'},finish_reason:null}] })+'\n\n')
    await interruptedReply.promise
  }
  if (userContent?.includes('验收会话工作区') && modelRequest.tools?.some(t=>t.function.name==='run_python')
      && !modelRequest.messages.slice(lastUser+1).some(m=>m.role==='tool')) {
    const code = userContent.includes('续写')
      ? "from pathlib import Path\np=Path('notes.txt')\nassert p.read_text()=='first'\np.write_text('second')"
      : "from pathlib import Path\nfrom reportlab.pdfgen import canvas\nfrom pptx import Presentation\nfrom PIL import Image\nPath('notes.txt').write_text('first')\nc=canvas.Canvas('report.pdf'); c.drawString(50,100,'sandbox'); c.save()\nPresentation().save('report.pptx')\nImage.new('RGB',(24,24)).save('preview.png')"
    delta = {tool_calls:[{index:0,id:'call_'+randomUUID(),type:'function',function:{name:'run_python',arguments:JSON.stringify({code})}}]}
    finish = 'tool_calls'
  }
  if (userContent?.includes('验证点击停止')) {
    res.write('data: '+JSON.stringify({choices:[{index:0,delta:{content:'等待停止'},finish_reason:null}]})+'\n\n')
    await once(res,'close')
    return
  }
  if (userContent?.includes('读取附件验收') && modelRequest.tools?.some(t=>t.function.name==='run_python')
      && !modelRequest.messages.slice(lastUser+1).some(m=>m.role==='tool')) {
    const code="from PIL import Image\nim=Image.open('输入 (1).png')\nim.resize((13,17)).save('scaled.png')"
    delta={tool_calls:[{index:0,id:'call_'+randomUUID(),type:'function',function:{name:'run_python',arguments:JSON.stringify({code})}}]}
    finish='tool_calls'
  }
  const packet = { choices: [{ index: 0, delta, finish_reason: null }] }
  res.write('data: ' + JSON.stringify(packet) + '\n\n')
  res.end('data: '+JSON.stringify({ choices:[{ index:0, delta:{}, finish_reason:finish }] })+'\n\ndata: [DONE]\n\n')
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
  const child = spawn(process.execPath, args, { cwd, env: { ...childEnvironment(), ...env }, stdio: 'ignore', windowsHide: true })
  children.push(child)
  return child
}
const apiPort = await freePort()
const uiPort = await freePort()
const api = 'http://127.0.0.1:' + apiPort
const site = 'http://127.0.0.1:' + uiPort + '/admin'
async function post(url, body, token) {
  const response = await localFetch(api + url, { method: 'POST', headers: {
    'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token })
  }, body: JSON.stringify(body) })
  return response.json()
}
try {
  stage = 'code generation'
  const generate = args => execFileSync(process.execPath, ['code_generator.js', ...args, 'output=' + work],
    { cwd: admin, env: childEnvironment(), stdio: 'ignore' })
  generate(['name=material', 'parent=example', 'desc=资料', 'mode=page', 'agent=summary'])
  for (const file of await readdir(path.join(work, 'example/material'))) {
    const content = async dir => (await readFile(path.join(dir, file), 'utf8')).replaceAll('\r\n', '\n')
    assert.equal(await content(path.join(work, 'example/material')), await content(path.join(admin, 'src/views/example/material')), file)
  }
  generate(['name=small', 'mode=drawer'])
  assert.ok(!(await readdir(path.join(work, 'small'))).includes('SmallEditor.vue'))

  stage = 'local services'
  modelServer.listen(0, '127.0.0.1')
  await once(modelServer, 'listening')
  await db.connect()
  const serverEnv = { NODE_ENV: 'compose', MONGO_URL: mongo.href, JWT_SECRET: randomUUID(),
    AGENT_API_KEY: 'local-test-only', AGENT_MODEL: 'gpt-4.1-mini',
    EMBEDDING_BASE_URL: embedding.href, EMBEDDING_API_KEY: '', REDIS_URL: '', MONGO_URL_AGENDA: mongo.href,
    AGENT_BASE_URL: 'http://127.0.0.1:' + modelServer.address().port + '/v1',
    ADMIN_PASSWORD: password, PORT: String(apiPort), UPLOAD_DIR: path.join(work, 'uploads') }
  if (process.env.TEST_AGENT_SANDBOX === '1') {
    const port = await freePort()
    serverEnv.SANDBOX_URL = 'http://127.0.0.1:'+port
    serverEnv.SANDBOX_TOKEN = randomUUID()
    start(path.resolve(server,'../sandbox'),['broker.cjs'],{SANDBOX_PORT:String(port),SANDBOX_TOKEN:serverEnv.SANDBOX_TOKEN})
  }
  const apiProcess = start(server, ['app.js'], serverEnv)
  start(admin, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(uiPort), '--strictPort'],
    { VITE_APP_BASE_API: api, VITE_APP_MOCK: 'false' })
  let token
  for (let i = 0; i < 90; i++) {
    try {
      token ||= (await post('/login', { username: 'admin', password })).data?.token
      if (token && (await localFetch(site + '/')).ok) break
    } catch { /* Servers are starting. */ }
    await delay(400)
  }
  assert.ok(token, 'test server login')
  assert.equal((await post('/agent/summary', { text: '测试' })).code, 401)
  assert.equal((await post('/agent/summary', { text: ' ' }, token)).code, 400)
  const docs = Array.from({ length: 85 }, (_, i) => ({ title: '模板样本 ' + i, desc: '示例正文' }))
  assert.equal((await post('/material', docs, token)).code, 200)
  stage = 'browser login'
  browser = await launchChrome()
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, acceptDownloads: true, serviceWorkers: 'block' })
  await guardBrowser(page.context(), site, api)
  page.setDefaultTimeout(12000)
  let errors = 0
  page.on('pageerror', () => { errors++ })
  const button = name => page.getByRole('button', { name, exact: true })
  const form = page.locator('.editor')
  const title = form.getByRole('textbox', { name: '标题' })
  const body = form.getByRole('textbox', { name: '正文' })
  await page.goto(site + '/login')
  assert.ok(new URL(page.url()).origin === new URL(site).origin)
  await page.getByPlaceholder('用户名').fill('admin')
  await page.getByPlaceholder('密码').fill(password)
  await button('登录').click()
  await page.waitForURL(url => !url.pathname.endsWith('/login'))
  stage = 'materials'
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
  const extra = await localFetch(api + '/material?currentPage=500&pageSize=20', {
    headers: { Authorization: 'Bearer ' + token }
  }).then(response => response.json())
  assert.equal(extra.data.currentPage, 5)
  assert.equal(extra.data.items.length, 5)

  // Short settings use the same API adapter with the existing fast-crud drawer.
  stage = 'dictionary'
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
  stage = 'agent chat'
  await page.goto(site + '/example/agent-chat')
  const composer = page.getByRole('textbox', { name: '消息' })
  const choices = page.getByRole('combobox', { name: '选择模型' })
  const replies = page.locator('.message.assistant .reply')
  const firstQuestion = '请记住设备代号青柚'
  await composer.fill(firstQuestion)
  await button('发送').click()
  await page.getByLabel('正在生成的回答').getByText('测试摘',{exact:true}).waitFor()
  assert.equal(await replies.count(),0)
  await page.waitForURL(url=>!!url.searchParams.get('session'))
  await page.reload()
  await page.getByLabel('正在生成的回答').getByText('测试摘',{exact:true}).waitFor()
  partialReply.resolve()
  await replies.first().waitFor()
  assert.equal((await replies.first().innerText()).trim(),'测试摘要已生成')
  assert.equal(await page.getByLabel('正在生成的回答').count(),0)
  assert.equal(modelRequest.model, 'gpt-4.1-mini')
  await choices.selectOption('gpt-4.1')
  await composer.fill('设备代号是什么？')
  await composer.press('Enter')
  await replies.nth(1).waitFor()
  assert.equal(modelRequest.model, 'gpt-4.1')
  assert.ok(JSON.stringify(modelRequest.messages).includes(firstQuestion))
  assert.ok(JSON.stringify(modelRequest.messages).includes('测试摘要已生成'))
  await button('新对话').click()
  await page.getByRole('heading', { name: '开始这段对话' }).waitFor()
  await composer.fill('独立会话的第一条消息')
  await button('发送').click()
  await replies.first().waitFor()
  assert.ok(!JSON.stringify(modelRequest.messages).includes(firstQuestion))
  await page.getByRole('navigation', { name: '会话列表' }).getByRole('button', { name: new RegExp(firstQuestion) }).click()
  await replies.nth(1).waitFor()
  await page.reload()
  await replies.nth(1).waitFor()
  assert.equal(await choices.inputValue(), 'gpt-4.1')
  const sessions = await localFetch(api + '/agent/sessions', { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json())
  const sessionId = sessions.data.find(s => s.title === firstQuestion)._id
  const messagesRoute = '/agent/sessions/' + sessionId + '/messages'
  const detail = await localFetch(api + '/agent/sessions/' + sessionId, { headers: { Authorization: 'Bearer ' + token } }).then(r => r.json())
  const [turn] = detail.data.turns
  const duplicate = await post(messagesRoute, { model: turn.model, text: turn.question, requestId: turn.requestId, version: 0 }, token)
  assert.equal(duplicate.data.turns.length, 2)
  const stale = await post(messagesRoute, { model: turn.model, text: '过期版本', requestId: randomUUID(), version: 0 }, token)
  assert.equal(stale.code, 409)
  assert.equal((await post(messagesRoute, { text: '匿名请求' })).code, 401)
  await page.route(api + messagesRoute, route => route.fulfill({ json: { code: 502, message: '模型回复失败' } }), { times: 1 })
  await composer.fill('重试验证')
  await button('发送').click()
  await page.getByRole('alert').filter({ hasText: '模型回复失败' }).waitFor()
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="消息"]').value === '重试验证')
  await button('发送').click()
  await replies.nth(2).waitFor()
  await page.setViewportSize({ width: 390, height: 620 })
  await page.getByRole('combobox', { name: '选择会话' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  const sendBox = await button('发送').boundingBox()
  assert.ok(sendBox && sendBox.y + sendBox.height <= 620)
  await page.goto(site + '/example/table')
  await page.waitForURL(url => url.pathname.endsWith('/404'))
  assert.equal(await db.db(database).collection('apis').countDocuments({
    path: /^\/form(?:\/|$)/, deprecated: { $ne: true }
  }), 0)
  stage = 'projects and knowledge'
  await page.goto(site + '/example/projects')
  await button('新建项目').click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('项目名称').fill('重连验收')
  await modal.getByLabel('项目目标').fill('验证蓝灯重连')
  await button('保存').click()
  await page.getByRole('heading', {name:'重连验收'}).waitFor()
  const projectUrl = page.url()
  const projectId = projectUrl.split('/').at(-1)
  await button('添加资料').click()
  await modal.locator('input[type=file]').setInputFiles({name:'验证记录.md',mimeType:'text/markdown',buffer:Buffer.from('设备在蓝灯亮起后完成重连')})
  await button('保存').click()
  await page.getByRole('heading',{name:'验证记录.md'}).waitFor()
  await button('请 Agent 整理为知识').click()
  await button('发送').click()
  await replies.first().waitFor()
  assert.ok(JSON.stringify(modelRequest.messages).includes('设备在蓝灯亮起后完成重连'))
  const get = path => localFetch(api+path,{headers:{ Authorization:'Bearer '+token }}).then(r=>r.json())
  const sessionsPath = '/agent/sessions?project='+projectId
  const saved = (await get(sessionsPath)).data[0]
  assert.equal(saved.storage, 'mongodb')
  assert.equal(await page.getByLabel('新会话存储').count(),0)
  await button('新对话').click()
  await page.getByRole('heading',{name:'开始这段对话'}).waitFor()
  await composer.fill('长期保存验证')
  await button('发送').click()
  await replies.first().waitFor()
  const persistent = (await get(sessionsPath)).data.find(s => s.title === '长期保存验证')
  assert.equal(persistent.storage,'mongodb')
  const memory = (await post('/agent/sessions',{project:projectId,storage:'memory'},token)).data
  assert.equal(memory.storage,'memory')
  assert.equal((await get('/agent/sessions')).data.some(s=>s._id === saved._id),false)
  const exited = once(apiProcess,'exit')
  apiProcess.kill()
  await exited
  start(server,['app.js'],serverEnv)
  for(let i=0;i<80;i++) {
    try { if ((await get(sessionsPath)).code === 200) break } catch { /* restarting */ }
    await delay(250)
  }
  assert.equal((await get('/agent/sessions/'+memory._id)).code,404)
  assert.equal((await get('/agent/sessions/'+saved._id)).data.turns.length,1)
  await page.reload()
  await page.locator('.mine').filter({hasText:'长期保存验证'}).waitFor()
  await composer.fill('恢复后继续对话')
  await button('发送').click()
  await replies.nth(1).waitFor()
  assert.equal((await get('/agent/sessions/'+persistent._id)).data.turns.length,2)
  const foreignId = new (requireServer('mongoose').Types.ObjectId)()
  const ownerId = new (requireServer('mongoose').Types.ObjectId)()
  await db.db(database).collection('agentprojects').insertOne({_id:foreignId,owner:ownerId,name:'其他账号的项目'})
  assert.equal((await get('/agent/projects/'+foreignId+'/entries')).code,404)
  assert.equal((await post('/agent/sessions',{project:String(foreignId)},token)).code,404)
  assert.equal((await get('/agent/projects')).data.some(p=>p._id === String(foreignId)),false)
  await page.goto(projectUrl)
  await page.getByRole('button',{name:'知识库 · 1'}).click()
  await page.getByRole('heading',{name:'验证知识'}).waitFor()
  await page.locator('.origin button').click()
  await page.getByRole('heading',{name:'验证记录.md'}).waitFor()
  await post('/agent/projects/'+projectId+'/entries',{kind:'source',title:'周报附录',body:'食堂在周四供应牛肉面和苹果。'},token)
  const indexed = await db.db(database).collection('agentprojectentries').findOne({title:'验证记录.md'})
  assert.ok(indexed.vectorVersion && indexed.vectors[0].vector.length() > 128)
  await page.goto(site + '/example/agent-chat')
  await page.getByLabel('当前项目').selectOption(projectId)
  await page.waitForURL(url => url.pathname.endsWith('/example/agent-chat') && url.searchParams.get('project') === projectId)
  assert.equal(await page.getByLabel('仅依据资料回答').count(),0)
  await button('新对话').click()
  await page.getByRole('heading',{name:'开始这段对话'}).waitFor()
  await composer.fill('机器何时重新联机？')
  await button('发送').click()
  await page.locator('[aria-label="检索到的原文"] summary').filter({hasText:'验证记录.md'}).click()
  assert.ok(JSON.stringify(modelRequest.messages).includes('设备在蓝灯亮起后完成重连'))
  assert.ok(modelRequest.tools.some(t => t.function.name === 'search_knowledge'))
  await page.getByRole('link',{name:'查看原文位置'}).first().click()
  assert.equal(await page.locator('mark').innerText(),'设备在蓝灯亮起后完成重连')
  await button('编辑').click()
  await modal.getByLabel('正文',{exact:true}).fill('替换后的记录：只有绿灯状态代表完成。')
  await button('保存').click()
  await page.getByText('原文版本已更新。对话中保留了回答时的片段。').waitFor()
  await button('打开 Agent').click()
  await replies.first().waitFor()
  await composer.fill('土星的卫星有哪些？')
  const [unrelated] = await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/messages') && r.request().method()==='POST'),
    button('发送').click()
  ])
  assert.ok(unrelated.headers()['content-type'].includes('application/x-ndjson'))
  await replies.nth(1).waitFor()
  const unrelatedSessionId = new URL(unrelated.url()).pathname.split('/').at(-2)
  assert.equal((await get('/agent/sessions/'+unrelatedSessionId)).data.turns.at(-1).question,'土星的卫星有哪些？')
  assert.equal(await page.locator('.message.assistant').nth(1).locator('[aria-label="检索到的原文"]').count(),0)
  await page.reload()
  await page.locator('[aria-label="检索到的原文"] summary').filter({hasText:'验证记录.md'}).waitFor()
  await page.goto(projectUrl+'/chat?ask=library&session='+saved._id)
  await page.waitForURL(url=>url.pathname.endsWith('/example/agent-chat') && url.searchParams.get('session')===saved._id)
  await page.locator('.mine').filter({hasText:'提炼关键知识'}).waitFor()
  await page.goto(projectUrl)
  const knowledgeSwitch = page.getByRole('switch',{name:'启用 Agent 知识库检索'})
  assert.equal(await knowledgeSwitch.isChecked(),true)
  await button('打开 Agent').click()
  await button('新对话').click()
  await page.getByRole('heading',{name:'开始这段对话'}).waitFor()
  await composer.fill('请用知识库检索蓝灯')
  await button('发送').click()
  await page.getByText('已调用知识库检索 · 1 次').waitFor()
  await page.locator('summary').filter({hasText:'验证知识 · 知识库'}).click()
  await page.locator('details[open]').getByRole('link',{name:'查看原文位置'}).click()
  await page.getByRole('heading',{name:'验证知识'}).waitFor()
  assert.equal(await page.getByRole('button',{name:'知识库 · 1'}).getAttribute('aria-pressed'),'true')
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/tools/knowledge') && r.request().method()==='PUT'),knowledgeSwitch.click()])
  await page.reload()
  assert.equal(await knowledgeSwitch.isChecked(),false)
  await button('打开 Agent').click()
  await button('新对话').click()
  await page.getByRole('heading',{name:'开始这段对话'}).waitFor()
  await composer.fill('请用知识库检索蓝灯')
  await button('发送').click()
  await replies.first().waitFor()
  assert.ok(!modelRequest.tools.some(t=>t.function.name==='search_knowledge'))
  assert.equal(await page.locator('.evidence').count(),0)
  const recovery = (await post('/agent/sessions',{},token)).data
  const route = '/agent/sessions/'+recovery._id+'/messages'
  const request = {model:recovery.model,version:0,requestId:randomUUID(),text:'验证流式断线恢复'}
  const abort = new AbortController()
  const response = await localFetch(api+route,{method:'POST',signal:abort.signal,
    headers:{Authorization:'Bearer '+token,Accept:'application/x-ndjson','Content-Type':'application/json'},
    body:JSON.stringify(request)})
  const first = await response.body.getReader().read()
  assert.equal(JSON.parse(new TextDecoder().decode(first.value)).type,'delta')
  abort.abort()
  const sessionCollection = db.db(database).collection('agentchatsessions')
  const selector = {_id:new (requireServer('mongoose').Types.ObjectId)(recovery._id)}
  let recoveredSession = await sessionCollection.findOne(selector)
  assert.ok(recoveredSession?.lockId,'closing the connection keeps the run active')
  assert.equal((await get('/agent/sessions/'+recovery._id)).data.progress.text,'未完成片段')
  interruptedReply.resolve()
  for (let i=0; recoveredSession?.lockId && i<80; i++) {
    await delay(100)
    recoveredSession = await sessionCollection.findOne(selector)
  }
  assert.ok(recoveredSession && !recoveredSession.lockId,'completed run releases its lock')
  assert.equal(recoveredSession.turns.length,1)
  const retry = await post(route,request,token)
  assert.equal(retry.data.turns.length,1)
  assert.equal((await post(route,request,token)).data.version,1)
  await page.goto(site+'/example/agent-chat?session='+recovery._id)
  await composer.fill('验证点击停止')
  await button('发送').click()
  await page.getByLabel('正在生成的回答').waitFor()
  await button('停止生成').click()
  await page.getByText('已停止生成',{exact:true}).waitFor()
  assert.equal((await get('/agent/sessions/'+recovery._id)).data.turns.length,1)
  if (process.env.TEST_AGENT_SANDBOX === '1') {
    await composer.fill('验收会话工作区')
    await button('发送').click()
    await button('查看会话文件').click()
    await page.getByRole('button',{name:/preview.png/}).click()
    await page.getByRole('img',{name:'preview.png'}).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog',{name:'preview.png'}).waitFor({state:'hidden'})
    await page.keyboard.press('Escape')
    await page.getByRole('dialog',{name:'会话文件'}).waitFor({state:'hidden'})
    await page.setViewportSize({width:1320,height:800})
    await page.getByRole('complementary',{name:'会话文件'}).waitFor()
    const file = (session,name)=>get('/agent/sessions/'+session+'/file?name='+encodeURIComponent(name))
    const read = async name => Buffer.from((await file(recovery._id,name)).data.data,'base64')
    assert.equal((await read('report.pdf')).subarray(0,4).toString(),'%PDF')
    assert.equal((await read('report.pptx')).subarray(0,2).toString(),'PK')
    assert.equal((await read('notes.txt')).toString(),'first')
    assert.equal((await file(saved._id,'notes.txt')).code,404)
    const {insertedId:otherSession} = await sessionCollection.insertOne({owner:ownerId,model:recovery.model,workspace:[{name:'notes.txt',data:'Zmlyc3Q='}]})
    assert.equal((await file(otherSession,'notes.txt')).code,404)
    await composer.fill('验收会话工作区续写')
    await button('发送').click()
    await replies.nth(2).waitFor()
    assert.equal((await read('notes.txt')).toString(),'second')
    const original = await read('preview.png')
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="12"><rect width="20" height="12" fill="blue"/></svg>')
    const attachments = [{name:'输入 (1).png',data:original.toString('base64')},{name:'diagram.svg',data:svg.toString('base64')}]
    const field = page.getByLabel('选择会话附件')
    await field.setInputFiles(attachments.map((f,i)=>({name:f.name,mimeType:i?'image/svg+xml':'image/png',buffer:Buffer.from(f.data,'base64')})))
    await page.getByRole('button',{name:'移除 diagram.svg'}).waitFor()
    await composer.fill('读取附件验收')
    await button('发送').click()
    await page.getByRole('button',{name:/scaled.png/}).click()
    const scaled = page.getByRole('img',{name:'scaled.png'})
    await scaled.waitFor()
    await scaled.evaluate(async img=>{await img.decode();if(img.naturalWidth!==13 || img.naturalHeight!==17)throw Error('incorrect image dimensions')})
    await button('原始尺寸').click()
    await page.keyboard.press('Escape')
    await page.reload()
    await page.getByRole('button',{name:/diagram.svg/}).click()
    await page.getByRole('img',{name:'diagram.svg'}).evaluate(async img=>{await img.decode();if(img.naturalWidth!==20)throw Error('SVG preview failed')})
    await page.keyboard.press('Escape')
    assert.deepEqual(await read('输入 (1).png'),original)
    const detail=(await get('/agent/sessions/'+recovery._id)).data
    const turn=detail.turns.at(-1)
    assert.deepEqual(turn.attachments,attachments.map(f=>f.name))
    const replay={text:turn.question,requestId:turn.requestId,model:turn.model,version:detail.version-1,attachments}
    assert.equal((await post(route,replay,token)).code,200)
    assert.equal((await post(route,{...replay,attachments:[]},token)).code,409)
    const next={...replay,requestId:randomUUID(),version:detail.version}
    assert.equal((await post(route,{...next,attachments:[{name:'../bad',data:'YQ=='}]},token)).code,400)
    assert.equal((await post(route,{...next,attachments:[{name:'输入 (1).png',data:'YQ=='}]},token)).code,409)
    assert.deepEqual(await read('输入 (1).png'),original)
    console.log('PASS user attachment upload, sandbox image edits, SVG preview, durable message references and replay protection')
  }
  assert.equal(errors, 0)
  console.log('PASS page templates, reload during generation, explicit cancellation, project tools and MongoDB restart recovery')
} catch {
  console.error('FAIL page templates - ' + stage)
  process.exitCode = 1
} finally {
  stage = 'cleanup'
  partialReply.resolve()
  interruptedReply.resolve()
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
