<template>
  <JbPage title="Agent">
    <template #actions>
      <label class="project-picker">当前项目
        <select aria-label="当前项目" :value="projectId || ''" :disabled="initializing || creating || !!pending" @change="changeProject">
          <option value="">未关联项目</option>
          <option v-for="p in projects" :key="p._id" :value="p._id">{{ p.name }}</option>
        </select>
      </label>
      <router-link v-if="projectId" :to="'/example/projects/' + projectId">返回项目资料与知识</router-link>
      <router-link v-else to="/example/projects">我的项目</router-link>
    </template>
    <div ref="studio" class="studio" :class="{ 'with-files': fileCount && !compactFiles }">
      <aside class="library">
        <div class="rail-head"><h2>我的会话</h2><button class="new" :disabled="initializing || creating || !models.length" @click="createChat"><el-icon><Plus /></el-icon>新对话</button></div>

        <nav class="sessions" aria-label="会话列表">
          <button v-for="item in sessions" :key="item._id" :aria-current="activeId === item._id ? 'page' : undefined" @click="selectChat(item._id)">
            <el-icon><ChatLineRound /></el-icon>
            <span><strong>{{ item.title }}</strong><small>{{ item.storage === 'memory' ? '临时 · ' : '' }}{{ timeLabel(item.updatedAt) }}</small></span>
          </button>
          <p v-if="!sessions.length && !initializing">还没有历史会话</p>
        </nav>
        <select class="mobile-sessions" aria-label="选择会话" :value="activeId" @change="selectChat(($event.target as HTMLSelectElement).value)">
          <option v-if="!sessions.length" value="">新对话</option>
          <option v-for="item in sessions" :key="item._id" :value="item._id">{{ item.title }}</option>
        </select>
      </aside>
      <section class="conversation">
        <header class="chat-head">
          <h2>{{ current?.title || '新对话' }}</h2>
          <button v-if="compactFiles && fileCount" class="files-toggle" type="button" aria-label="查看会话文件" aria-haspopup="dialog" @click="fileDrawer=true"><el-icon><FolderOpened /></el-icon>文件 · {{ fileCount }}</button>
          <label>模型<select v-model="selectedModel" aria-label="选择模型" :disabled="loading || initializing || isPending">
            <option v-for="id in models" :key="id" :value="id">{{ modelLabel(id) }}</option>
          </select></label>
        </header>
        <div class="transcript" ref="transcript" aria-label="聊天记录" aria-live="polite">
          <p v-if="loadError" role="alert" class="state">{{ loadError }} <el-button link @click="retryLoad">重新加载</el-button></p>
          <p v-else-if="initializing || loading" class="state" role="status">正在打开会话…</p>
          <div v-else-if="!current?.turns.length && !isPending" class="welcome">
            <span class="mark"><el-icon><ChatDotRound /></el-icon></span><h2>开始这段对话</h2>
            <p>输入问题，或选一个话题开始。</p>
            <div class="prompts"><button v-for="prompt in prompts" :key="prompt.label" @click="usePrompt(prompt.text)">{{ prompt.label }} <el-icon><ArrowRight /></el-icon></button></div>
          </div>
          <template v-for="turn in current?.turns" :key="turn.requestId">
            <article class="message mine"><small>你</small><p>{{ turn.question }}</p>
              <span v-for="name in turn.attachments" :key="name" class="message-file">📎 {{ name }}</span>
            </article>
            <article class="message assistant">
              <small><el-icon><ChatDotRound /></el-icon>{{ turn.libraryOnly && !turn.sources?.length ? '资料库检索' : modelLabel(turn.model) }}</small>
              <ChatReply :text="turn.answer" />
              <details v-if="turn.knowledgeSearches?.length" class="evidence">
                <summary>已调用知识库检索 · {{ turn.knowledgeSearches.length }} 次</summary>
                <p v-for="(search,i) in turn.knowledgeSearches" :key="i">“{{ search.query }}” · {{ search.failed ? '检索失败' : '召回 ' + search.hits + ' 个片段' }}</p>
              </details>
              <div v-if="projectId && turn.sources?.length" class="evidence" aria-label="检索到的原文">
                <span>检索到的原文</span>
                <details v-for="(source,index) in turn.sources" :key="source.entryId + ':' + source.start">
                  <summary>[{{ index+1 }}] {{ source.title }}{{ source.kind === 'knowledge' ? ' · 知识库' : '' }}</summary>
                  <small v-if="source.score != null">余弦相似度 {{ source.score.toFixed(3) }}</small>
                  <p>{{ source.excerpt }}</p>
                  <router-link :to="{path:'/example/projects/'+projectId,query:{entry:source.entryId,rev:source.revision,start:source.start,end:source.end}}">查看原文位置</router-link>
                </details>
              </div>
            </article>
          </template>
          <template v-if="isPending && pending">
            <article class="message mine"><small>你</small><p>{{ pending.text }}</p>
              <span v-for="name in pendingNames" :key="name" class="message-file">📎 {{ name }}</span>
            </article>
            <article v-if="live?.text" class="message streaming" aria-label="正在生成的回答">
              <small>{{ modelLabel(pending.model) }}</small><ChatReply :text="live.text" />
            </article>
            <p v-else class="waiting" role="status">{{ live?.usingTool ? '正在调用工具…' : modelLabel(pending.model) + ' 正在回复…' }}</p>
          </template>
        </div>

        <footer class="compose">
          <small v-if="current?.storage === 'memory'">此临时会话在服务重启或两小时无活动后清除。</small>
          <p v-if="sendError" class="problem" role="alert">{{ sendError }}</p>
          <form @submit.prevent="send" @dragover.prevent @drop.prevent="addFiles($event.dataTransfer?.files)">
            <div v-if="attached.length" class="draft-files">
              <span v-for="file in attached" :key="file.name">
                <img v-if="imageType(file.name)" :src="'data:'+imageType(file.name)+';base64,'+file.data" alt="" />
                {{ file.name }}
                <button type="button" :aria-label="'移除 '+file.name" :disabled="isPending" @click="removeAttachment(file.name)">×</button>
              </span>
            </div>
            <textarea v-model="draft" ref="input" aria-label="消息" placeholder="输入消息…" :maxlength="8000"
              :disabled="initializing || loading || creating || isPending" @paste="pasteFiles" @keydown.enter="onEnter" />
            <div class="compose-actions">
              <input ref="fileInput" type="file" aria-label="选择会话附件" multiple hidden @change="chooseFiles" />
              <el-button :disabled="!canAttach" title="选择或拖入文件，会话文件合计最多 4 MiB" @click="fileInput?.click()">
                <el-icon><Paperclip /></el-icon>{{ reading ? '正在读取…' : '添加附件' }}
              </el-button>
              <small>Enter 发送 · Shift + Enter 换行</small>
              <el-button v-if="isPending" :disabled="stopping" @click="stopRun">停止生成</el-button>
              <el-button v-else type="primary" native-type="submit" :disabled="!canSend"><el-icon><Promotion /></el-icon>发送</el-button>
            </div>
          </form>
        </footer>
      </section>
      <template v-if="current?.files?.length">
        <aside v-if="!compactFiles" class="file-rail" aria-label="会话文件">
          <header><h2><el-icon><FolderOpened /></el-icon>会话文件</h2><small>{{ fileCount }} 个</small></header>
          <ChatFileList :session="current._id" :version="current.version" :files="current.files" />
        </aside>
        <el-drawer v-else v-model="fileDrawer" title="会话文件" direction="rtl" size="min(320px,88vw)" body-class="chat-file-drawer-body" append-to-body destroy-on-close>
          <ChatFileList :session="current._id" :version="current.version" :files="current.files" />
        </el-drawer>
      </template>
    </div>
  </JbPage>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Plus, ArrowRight, ChatDotRound, ChatLineRound, Promotion, Paperclip, FolderOpened } from '@element-plus/icons-vue'
import JbPage from '@/components/JbPage.vue'
import ChatReply from './ChatReply.vue'
import ChatFileList from './ChatFileList.vue'
import {imageType,readAttachment,type Attachment} from './chatFiles'
import request from '@/plugin/request'
import { sendChatMessage } from '@/plugin/request/chatStream'
import { useUserStore } from '@/stores/user'
import { useRoute, useRouter } from 'vue-router'
const route = useRoute()
const router = useRouter()
const projectId = typeof route.query.project === 'string' ? route.query.project : undefined
const projects = ref<{_id:string;name:string}[]>([])
function changeProject(event: Event) {
  const project = (event.target as HTMLSelectElement).value
  void router.push({name:'AgentChat',query:project ? {project} : {}})
}


interface Session { _id: string; title: string; model: string; storage:string; updatedAt: string; version: number }
interface Source { entryId:string; kind?:string; title:string; revision:number; start:number; end:number; excerpt:string; score?:number }
interface Turn { requestId: string; question: string; answer: string; model: string; attachments?:string[]; libraryOnly?:boolean; sources?:Source[]; knowledgeSearches?:{query:string; hits?:number; failed?:boolean}[] }
interface Progress {requestId:string;question:string;model:string;text:string;usingTool:boolean;stopping?:boolean;error?:string;attachments?:string[]}
interface Detail extends Session { turns:Turn[]; progress?:Progress; files?:{name:string;size:number}[] }
interface Submission { session: string; text: string; model: string; requestId: string; version: number; attachments:Attachment[] }
const models = ref<string[]>([]), sessions = ref<Session[]>([])
const activeId = ref(''), selectedModel = ref(''), current = ref<Detail | null>(null)
const loading = ref(false), initializing = ref(true), creating = ref(false)
const loadError = ref(''), errors = ref<Record<string,string>>({}), drafts = ref<Record<string,string>>({})
const pendingBySession = ref<Record<string, Submission>>({})
const remote = computed(() => current.value?.progress?.error ? undefined : current.value?.progress)
const pending = computed(() => pendingBySession.value[activeId.value] || (remote.value && {
  text:remote.value.question, model:remote.value.model, requestId:remote.value.requestId
}))
const liveBySession = ref<Record<string,{text:string; usingTool:boolean}>>({})
const live = computed(() => liveBySession.value[activeId.value] || remote.value)
const attempts = new Map<string,Submission>()
const transcript = ref<HTMLElement>(), input = ref<HTMLTextAreaElement>()
const storageKey = 'jb.chat.selected.' + useUserStore().username + (projectId ? '.' + projectId : '')
let pickRevision = 0
const isPending = computed(() => !!pending.value)
const sendError = computed(() => errors.value[activeId.value] || current.value?.progress?.error || '')
const stopping = ref(false)
async function stopRun() {
  const id = activeId.value
  if (!pending.value) return
  stopping.value = true
  try { await request({url:'/agent/sessions/'+id+'/stop',method:'post',data:{requestId:pending.value.requestId},silent:true}) }
  catch (err) { errors.value[id] = reason(err) }
  finally { stopping.value = false }
}
const fileInput = ref<HTMLInputElement>(), reading = ref(false)
const selectedFiles = ref<Record<string,Attachment[]>>({})
const attached = computed(()=>selectedFiles.value[activeId.value] || [])
const pendingNames = computed(()=>pendingBySession.value[activeId.value]?.attachments.map(f=>f.name) || remote.value?.attachments || [])
const canAttach = computed(()=>!reading.value && !isPending.value && !creating.value && !loading.value && !initializing.value && !loadError.value)
async function addFiles(files?:FileList|null) {
  if (!files?.length || !canAttach.value) return
  const id=activeId.value, chosen=Array.from(files), previous=attached.value
  reading.value=true
  try {
    const names=new Set(previous.map(f=>f.name))
    let bytes=previous.reduce((n,f)=>n+atob(f.data).length,0)
    for (const f of chosen) {
      if (!/^[\p{L}\p{N}_ -][\p{L}\p{N}_. ()\[\]（）【】-]{0,95}$/u.test(f.name)) throw Error('请使用 1–96 个字符的普通文件名')
      if (names.has(f.name)) throw Error('已选择同名附件：'+f.name)
      names.add(f.name); bytes+=f.size
    }
    if (names.size>32 || bytes>4*1024*1024) throw Error('附件合计最多 4 MiB、32 个文件')
    const incoming=await Promise.all(chosen.map(readAttachment))
    selectedFiles.value[id]=[...previous,...incoming]
    errors.value[id]=''
  } catch (err) {errors.value[id]=reason(err)}
  finally {reading.value=false}
}
function chooseFiles(event:Event) {
  const field=event.target as HTMLInputElement
  void addFiles(field.files)
  field.value=''
}
function pasteFiles(event:ClipboardEvent) {
  if (event.clipboardData?.files.length) {event.preventDefault();void addFiles(event.clipboardData.files)}
}
function removeAttachment(name:string) {
  selectedFiles.value[activeId.value]=attached.value.filter(file=>file.name!==name)
}
// The originating tab receives deltas. Reopened tabs read the shared snapshot until completion.
watch(() => [current.value?._id,remote.value?.requestId,!!pendingBySession.value[activeId.value]] as const,
  ([id,run,local],_,cleanup) => {
    if (!id || !run || local) return
    let disposed = false
    let timer:ReturnType<typeof setTimeout>
    async function refresh() {
      try {
        const detail = await request<Detail>({url:'/agent/sessions/'+id,silent:true})
        if (disposed || activeId.value !== id) return
        current.value = detail
        if (!detail.progress || detail.progress.error) {
          if (detail.progress?.error && !drafts.value[id]) drafts.value[id] = detail.progress.question
          remember(detail)
          return
        }
      } catch { /* A transient network failure leaves the accepted run intact. */ }
      if (!disposed) timer = setTimeout(refresh,800)
    }
    timer = setTimeout(refresh,400)
    cleanup(()=>{disposed=true;clearTimeout(timer)})
  })

const draft = computed({
  get: () => drafts.value[activeId.value] || '',
  set: (value: string) => { drafts.value[activeId.value] = value }
})
const canSend = computed(() => (!!draft.value.trim() || !!attached.value.length) && !!selectedModel.value && canAttach.value)
const prompts = projectId ? [
  {label:'盘点资料', text:'查看项目资料库和知识库，概括已有内容和仍需补充的信息。'},
  {label:'整理项目知识', text:'查找项目最近的一份资料，阅读原文并整理成一条有来源的知识，保存到知识库。'},
] : [
  { label: '整理反馈', text: '有三位用户反馈设备重连后录音中断。请帮我列出客服需要补充的三个问题。' },
  { label: '拟定验证步骤', text: '针对 USB 重连后录音中断，请设计一份简短的验证步骤。' }
]
function modelLabel(id: string) { return id.split('/').pop() || id }
function timeLabel(date: string) { return new Date(date).toLocaleString('zh-CN', { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' }) }
function reason(error: unknown) { return error instanceof Error ? error.message : '操作失败，请重试' }
async function bottom() { await nextTick(); if (transcript.value) transcript.value.scrollTop = transcript.value.scrollHeight }
function remember(data: Detail) {
  const { turns, ...info } = data
  sessions.value = [info, ...sessions.value.filter(item => item._id !== info._id)]
}
function show(data: Detail) {
  current.value = data
  if (data.progress?.error && !drafts.value[data._id]) drafts.value[data._id] = data.progress.question
  activeId.value = data._id
  selectedModel.value = models.value.includes(data.model) ? data.model : models.value[0]
  localStorage.setItem(storageKey, data._id)
  if (route.name === 'AgentChat' && route.query.session !== data._id) {
    void router.replace({name:'AgentChat',query:{...route.query,session:data._id}})
  }
  void bottom()
}
async function selectChat(id: string) {
  const revision = ++pickRevision
  activeId.value = id
  loading.value = true
  current.value = null
  loadError.value = ''
  try {
    const detail = await request<Detail>({ url: '/agent/sessions/' + id, silent: true })
    if (revision === pickRevision) show(detail)
  } catch (err) { if (revision === pickRevision) loadError.value = reason(err) }
  finally { if (revision === pickRevision) loading.value = false }
}
async function initialize() {
  initializing.value = true
  loadError.value = ''
  try {
    const [choices, list, projectList] = await Promise.all([
      request<string[]>({ url:'/agent/models', silent:true }),
      request<Session[]>({ url:'/agent/sessions', params:{project:projectId}, silent:true }),
      request<{_id:string;name:string}[]>({url:'/agent/projects', silent:true}),
    ])
    projects.value = projectList
    models.value = choices
    sessions.value = list
    selectedModel.value = choices[0]
    const saved = list.find(item => item._id === route.query.session)
      || list.find(item => item._id === localStorage.getItem(storageKey)) || list[0]
    if (saved) await selectChat(saved._id)
    if (projectId && typeof route.query.source === 'string' && /^[a-f0-9]{24}$/i.test(route.query.source)) {
      draft.value = '请阅读本项目资料 ' + route.query.source + '，提炼关键知识，标注来源并保存到知识库。'
    }
  } catch (err) { loadError.value = reason(err) }
  finally { initializing.value = false }
}
watch(()=>route.query.session,id=>{
  if (route.name === 'AgentChat' && !initializing.value && typeof id === 'string' && activeId.value !== id) void selectChat(id)
})
function retryLoad() { return activeId.value && models.value.length ? selectChat(activeId.value) : initialize() }
const studio = ref<HTMLElement>()
const compactFiles = ref(true), fileDrawer = ref(false)
const fileCount = computed(()=>current.value?.files?.length || 0)
let layoutObserver:ResizeObserver | undefined
onMounted(()=>{
  layoutObserver = new ResizeObserver(([entry])=>{ compactFiles.value = entry.contentRect.width < 800 })
  if (studio.value) layoutObserver.observe(studio.value)
  void initialize()
})
watch([activeId,compactFiles],()=>{fileDrawer.value=false})
onUnmounted(()=>layoutObserver?.disconnect())
async function createChat() {
  if (creating.value) return null
  creating.value = true
  const revision = ++pickRevision
  try {
    const data = await request<Detail>({ url:'/agent/sessions', method:'post', data:{ model:selectedModel.value, project:projectId }, silent:true })
    remember(data)
    if (revision === pickRevision) { loading.value = false; loadError.value = ''; show(data); await nextTick(); input.value?.focus() }
    return data
  } catch (err) { errors.value[activeId.value] = reason(err); return null }
  finally { creating.value = false }
}
function usePrompt(text: string) { draft.value = text; input.value?.focus() }
function onEnter(event: KeyboardEvent) {
  if (event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  void send()
}
async function send() {
  if (!canSend.value) return
  const attachments = attached.value
  const text = draft.value.trim() || '请读取附件并简要概括内容。'
  const detail = current.value || await createChat()
  if (!detail) return
  const session = detail._id
  if (activeId.value !== session) return
  delete drafts.value['']
  delete selectedFiles.value['']
  selectedFiles.value[session] = attachments
  const model = selectedModel.value
  const prior = attempts.get(session)
  const sameFiles = prior?.attachments.length === attachments.length && attachments.every((f,i)=>f.name===prior.attachments[i].name && f.data===prior.attachments[i].data)
  const submission = prior?.text === text && prior.model === model && prior.version === detail.version && sameFiles ? prior :
    { session, text, model, attachments, version:detail.version, requestId:crypto.randomUUID() }
  attempts.set(session, submission)
  pendingBySession.value[session] = submission
  liveBySession.value[session] = {text:'', usingTool:false}
  drafts.value[session] = ''
  errors.value[session] = ''
  void bottom()
  try {
    const response = await sendChatMessage<Detail>('/agent/sessions/'+session+'/messages', submission, update => {
      const element = transcript.value
      const follow = activeId.value === session && element && element.scrollHeight-element.scrollTop-element.clientHeight < 56
      const partial = liveBySession.value[session]
      if (update.type === 'delta') partial.text += update.text || ''
      else partial.text = ''
      partial.usingTool = update.type === 'tool'
      if (follow) void bottom()
    })
    attempts.delete(session)
    delete selectedFiles.value[session]
    remember(response)
    if (activeId.value === session) { ++pickRevision; loading.value = false; show(response) }
  } catch (err) {
    errors.value[session] = reason(err)
    drafts.value[session] = text
    if (activeId.value === session) {
      await selectChat(session)
      if (current.value?.turns.some(turn => turn.requestId === submission.requestId)) {
        drafts.value[session] = errors.value[session] = ''
        attempts.delete(session)
        delete selectedFiles.value[session]
      }
    }
  } finally {
    delete pendingBySession.value[session]
    delete liveBySession.value[session]
    if (activeId.value === session) { await bottom(); input.value?.focus() }
  }
}
</script>
<style scoped>
.studio { height:100%; min-height:0; display:grid; grid-template-columns:clamp(180px,18vw,248px) minmax(0,1fr); }
.library { background:var(--el-fill-color-lighter); border-right:1px solid var(--el-border-color-light); display:flex; flex-direction:column; min-height:0; }
.rail-head,.chat-head,.compose-actions,.new,.chat-head label,.prompts button,.assistant small { display:flex; align-items:center; gap:7px; }
.rail-head,.chat-head { padding:13px 14px; justify-content:space-between; }
h2 { font-size:14px; font-weight:650; margin:0; }
button,select,textarea { font:inherit; color:inherit; }
.new,.prompts button,.sessions button,select { cursor:pointer; }
.new,.prompts button,select { background:var(--el-bg-color); border:1px solid var(--el-border-color); border-radius:8px; padding:4px 8px; }
.new:hover,.prompts button:hover { color:var(--el-color-primary); border-color:var(--el-color-primary-light-5); }

.sessions { overflow:auto; flex:1; padding:0 7px 9px; }
.sessions button { display:flex; align-items:center; gap:9px; width:100%; border:1px solid transparent; border-radius:10px; background:transparent; text-align:left; padding:9px; margin-bottom:3px; }
.sessions button:hover,.sessions button[aria-current] { background:var(--el-color-primary-light-9); color:var(--el-color-primary); }
.sessions button[aria-current] { border-color:var(--el-color-primary-light-7); }
.sessions button span { min-width:0; }
.sessions strong { display:block; font-size:13px; font-weight:550; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
small,.sessions p,.welcome p,.waiting,.chat-head label { color:var(--el-text-color-secondary); font-size:12px; }
.sessions p { padding:10px; } .mobile-sessions { display:none; }
.conversation { min-width:0; min-height:0; display:flex; flex-direction:column; }
.chat-head { border-bottom:1px solid var(--el-border-color-light); gap:10px; flex-wrap:wrap; }
.chat-head h2 { min-width:0; overflow-wrap:anywhere; }
select { color:var(--el-text-color-primary); max-width:100%; min-height:30px; }
.transcript { flex:1; min-height:0; overflow:auto; padding:16px max(14px,calc((100% - 720px)/2)); }
.welcome { min-height:100%; display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; gap:8px; }
.mark { display:grid; place-items:center; background:var(--el-color-primary-light-9); color:var(--el-color-primary); border-radius:14px; width:44px; height:44px; font-size:23px; }
.welcome h2 { font-size:17px; } .prompts { display:flex; gap:7px; flex-wrap:wrap; justify-content:center; margin-top:6px; }
.project-picker { display:flex;align-items:center;gap:6px }.project-picker select {max-width:min(42vw,270px)}
.evidence { margin-top:8px;border-left:2px solid var(--el-color-primary-light-5);padding-left:10px;font-size:12px }
.evidence>span { color:var(--el-text-color-secondary) }.evidence summary {cursor:pointer;margin:4px 0}.evidence p {white-space:pre-wrap;margin:5px 0}
.message { margin-bottom:16px; }
.message small { display:flex; margin:0 0 5px; }
.mine { max-width:82%; width:fit-content; margin-left:auto; }
.mine small { justify-content:flex-end; }
.mine p { white-space:pre-wrap; overflow-wrap:anywhere; border-radius:12px 12px 3px 12px; padding:8px 12px; background:var(--el-color-primary-light-9); }
.assistant { padding-right:4%; } .assistant small .el-icon { color:var(--el-color-primary); }
.compose { padding:10px max(12px,calc((100% - 720px)/2)) 14px; }
.compose form { border:1px solid var(--el-border-color); border-radius:13px; padding:8px 10px; background:var(--el-bg-color); }
.compose form:focus-within { border-color:var(--el-color-primary-light-5); }
textarea { resize:vertical; width:100%; min-height:48px; max-height:150px; border:0; outline:0; background:transparent; line-height:1.5; }
.compose-actions { justify-content:space-between; } .problem { color:var(--el-color-danger); padding:5px 0; }
@media(max-width:760px) {
  .studio { grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); }
  .library { flex-direction:row; align-items:center; justify-content:space-between; gap:8px; padding:7px 9px; border:0; border-bottom:1px solid var(--el-border-color-light); }
  .rail-head { padding:0; gap:6px; flex:none; } .sessions { display:none; } .mobile-sessions { display:block; min-width:0; max-width:48%; }
  .chat-head { padding:8px 10px; } .chat-head h2 { max-width:100%; } .compose { padding:7px 9px; }
}
.studio.with-files { grid-template-columns:clamp(158px,17%,220px) minmax(0,1fr) clamp(186px,21%,264px); }
.file-rail { display:flex; flex-direction:column; min-width:0; min-height:0; border-left:1px solid var(--el-border-color-light); background:var(--el-fill-color-extra-light); }
.file-rail header { display:flex; align-items:center; justify-content:space-between; min-height:54px; padding:0 12px; border-bottom:1px solid var(--el-border-color-light); }
.file-rail h2,.files-toggle { display:flex; align-items:center; gap:6px; }
.file-rail small { color:var(--el-text-color-secondary); font-size:12px; }
.files-toggle { margin-left:auto; padding:5px 8px; border:1px solid var(--el-border-color-light); border-radius:7px; background:var(--el-bg-color); font-size:12px; }
:global(.chat-file-drawer-body) { padding:0; }
.compose-actions small {margin-right:auto}
.draft-files { display:flex; flex-wrap:wrap; gap:5px; padding:4px 0; max-height:96px; overflow:auto; }
.draft-files span,.message-file {display:inline-flex;align-items:center;gap:5px;padding:3px 6px;background:var(--el-fill-color-light);border-radius:6px;font-size:12px;overflow-wrap:anywhere}
.draft-files img {width:27px;height:24px;object-fit:contain}.draft-files button{border:0;background:transparent;color:inherit}.message-file{margin:4px 4px 0 0}
@media(max-width:600px){.compose-actions small{display:none}}
</style>
