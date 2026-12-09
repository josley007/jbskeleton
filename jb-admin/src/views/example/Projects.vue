<template>
  <JbPage :title="project?.name || (id ? '项目工作区' : '我的项目')">
    <template #actions>
      <template v-if="id"><el-button @click="router.push('/example/projects')">所有项目</el-button>
        <el-button type="primary" :disabled="!project" @click="chat()">打开 Agent</el-button></template>
      <el-button v-else type="primary" @click="openProject">新建项目</el-button>
    </template>
    <p v-if="error" role="alert">{{ error }} <el-button link @click="load">重试</el-button></p>
    <p v-else-if="busy" role="status">正在加载项目…</p>
    <div v-else-if="!id" class="overview">
      <p v-if="!projects.length" class="empty">新建一个项目，把资料、知识和 Agent 对话放在一起。</p>
      <router-link v-for="item in projects" :key="item._id" :to="'/example/projects/' + item._id" class="project-card">
        <el-icon><FolderOpened /></el-icon><div><h2>{{ item.name }}</h2><p>{{ item.goal || '查看项目资料与知识' }}</p></div><span>进入 →</span>
      </router-link>
    </div>
    <div v-else class="workspace-pane">
      <p v-if="project?.goal" class="goal">{{ project.goal }}</p>
      <div v-if="project" class="agent-tool">
        <div><strong>Agent 知识库检索</strong><small>允许项目 Agent 按需检索本项目的知识和资料，并引用原文。</small></div>
        <button type="button" class="knowledge-switch" role="switch" :aria-checked="project.knowledgeSearchEnabled !== false"
          aria-label="启用 Agent 知识库检索" :disabled="updatingTool" @click="setKnowledgeSearch(project.knowledgeSearchEnabled === false)">
          {{ updatingTool ? '保存中…' : project.knowledgeSearchEnabled !== false ? '已开启' : '已关闭' }}
        </button>
      </div>
      <p v-if="toolError" role="alert">{{ toolError }}</p>
      <div class="tools"><div class="tabs">
        <button v-for="(label,key) in labels" :key="key" :aria-pressed="kind === key" @click="switchKind(key)">{{ label }} · {{ entries.filter(e => e.kind === key).length }}</button>
      </div><el-button @click="openEntry()">添加{{ kind === 'source' ? '资料' : '知识' }}</el-button></div>
      <div class="library-layout">
        <nav aria-label="项目条目"><p v-if="!visible.length" class="empty">{{ kind === 'source' ? '添加原始记录，或导入 TXT、Markdown 文档。' : '可以手动添加，也可以请项目 Agent 从资料中整理。' }}</p>
          <button v-for="entry in visible" :key="entry._id" :aria-current="entry._id === selected?._id ? 'page' : undefined" @click="select(entry._id)">
            <strong>{{ entry.title }}</strong><small>{{ entry.author === 'agent' ? '项目 Agent' : '手动录入' }} · {{ date(entry.updatedAt) }}</small>
          </button>
        </nav>
        <article v-if="selected"><div class="entry-head"><h2>{{ selected.title }}</h2><el-button link @click="openEntry(selected)">编辑</el-button></div>
          <p v-if="selected.source" class="origin">来源 <button @click="openSource(selected.source)">{{ entries.find(e => e._id === selected?.source)?.title || '打开原始资料' }}</button></p>
          <p v-if="linkedEntry && !highlight" role="status">原文版本已更新。对话中保留了回答时的片段。</p>
          <pre v-if="highlight">{{ selected.body.slice(0,highlight.start) }}<mark ref="quoted">{{ selected.body.slice(highlight.start,highlight.end) }}</mark>{{ selected.body.slice(highlight.end) }}</pre>
          <pre v-else>{{ selected.body }}</pre>
          <el-button v-if="kind === 'source'" @click="chat(selected)">请 Agent 整理为知识</el-button>
        </article>
      </div>
    </div>
    <el-dialog v-model="dialog" :title="dialogTitle" width="min(540px, 94vw)" append-to-body :close-on-click-modal="false">
      <form @submit.prevent="save" class="editor">
        <label>{{ id ? '标题' : '项目名称' }}<input v-model="name" required :maxlength="id ? 120 : 80" autofocus /></label>
        <label>{{ id ? '正文' : '项目目标' }}<textarea v-model="body" :required="!!id" :maxlength="id ? 24000 : 2000" rows="7" /></label>
        <label v-if="id && kind === 'source'" class="import">从 TXT / Markdown 导入正文<input type="file" accept=".txt,.md,.markdown" @change="importText" /></label>
        <p v-if="formError" role="alert">{{ formError }}</p>
        <div class="buttons"><el-button @click="dialog=false">取消</el-button><el-button type="primary" native-type="submit" :loading="saving">保存</el-button></div>
      </form>
    </el-dialog>
  </JbPage>
</template>
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { FolderOpened } from '@element-plus/icons-vue'
import request from '@/plugin/request'
import JbPage from '@/components/JbPage.vue'

interface Project { _id:string; name:string; goal:string; knowledgeSearchEnabled?:boolean }
type Kind = 'source' | 'knowledge'
interface Entry { _id:string; title:string; kind:Kind; author:string; source?:string; updatedAt:string; revision:number }
interface Detail extends Entry { body:string }
const { id } = defineProps<{ id?:string }>()
const router = useRouter(), url = '/agent/projects' + (id ? '/' + id : '')
const projects = ref<Project[]>([]), project = ref<Project>(), entries = ref<Entry[]>([]), selected = ref<Detail>()
const kind = ref<Kind>('source'), labels = { source:'资料库', knowledge:'知识库' }
const visible = computed(() => entries.value.filter(e => e.kind === kind.value))
const busy = ref(true), error = ref(''), dialog = ref(false), saving = ref(false), formError = ref('')
const name = ref(''), body = ref(''), editing = ref<Detail>()
const dialogTitle = computed(() => id ? (editing.value ? '编辑' : '添加') + labels[kind.value].slice(0,-1) : '新建项目')
const route = useRoute()
const quoted = ref<HTMLElement>()
const linkedEntry = computed(() => !!selected.value && selected.value._id === route.query.entry)
const highlight = computed(() => {
  if (!linkedEntry.value || !selected.value || Number(route.query.rev) !== selected.value.revision) return null
  const start = Number(route.query.start), end = Number(route.query.end)
  return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= selected.value.body.length ? {start,end} : null
})
let selection = 0
const updatingTool = ref(false), toolError = ref('')
async function setKnowledgeSearch(value:boolean) {
  if (updatingTool.value) return
  updatingTool.value = true; toolError.value = ''
  try {
    project.value = await request<Project>({url:url+'/tools/knowledge', method:'put', data:{enabled:value}, silent:true})
  } catch (e) { toolError.value=message(e) } finally { updatingTool.value=false }
}
function message(e:unknown) { return e instanceof Error ? e.message : '操作失败，请重试' }
function date(value:string) { return new Date(value).toLocaleDateString('zh-CN') }
async function select(entryId:string) {
  const ticket = ++selection
  selected.value = undefined
  try {
    const value = await request<Detail>({ url:url+'/entries/'+entryId, silent:true })
    if (ticket === selection) { selected.value = value; kind.value = value.kind }
  } catch(e) { if (ticket === selection) error.value=message(e) }
}
async function switchKind(value:Kind) {
  kind.value=value
  ++selection
  selected.value=undefined
  if (visible.value.length) await select(visible.value[0]._id)
}
async function load() {
  busy.value=true; error.value=''
  try {
    if (!id) projects.value=await request<Project[]>({url,silent:true})
    else {
      const [p, list]=await Promise.all([request<Project>({url,silent:true}),request<Entry[]>({url:url+'/entries',silent:true})])
      project.value=p; entries.value=list
      if (typeof route.query.entry === 'string') await select(route.query.entry)
      else await switchKind(kind.value)
    }
  } catch(e) {error.value=message(e)} finally {busy.value=false}
  await nextTick(); quoted.value?.scrollIntoView({block:'center'})
}
function openProject() { name.value=''; body.value=''; formError.value=''; dialog.value=true }
function openEntry(entry?:Detail) { editing.value=entry; name.value=entry?.title || ''; body.value=entry?.body || ''; formError.value=''; dialog.value=true }
async function importText(ev:Event) {
  const file=(ev.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    if (file.size > 100000) throw new Error('文档过大，单条资料最多 24000 字')
    const content=await file.text()
    if (content.length > 24000) throw new Error('单条资料最多 24000 字')
    body.value=content; name.value ||= file.name; formError.value=''
  } catch(e) { formError.value=message(e) }
}
async function save() {
  if (saving.value) return
  saving.value=true; formError.value=''
  try {
    if (!id) {
      const p=await request<Project>({url,method:'post',data:{name:name.value,goal:body.value},silent:true})
      dialog.value=false; await router.push('/example/projects/'+p._id)
    } else {
      const entry=await request<Detail>({url:url+'/entries'+(editing.value ? '/'+editing.value._id : ''),method:editing.value ? 'put' : 'post', timeout:60000,
        data:{title:name.value, body:body.value, kind:kind.value, revision:editing.value?.revision},silent:true})
      ++selection; entries.value=[entry,...entries.value.filter(x=>x._id!==entry._id)]; selected.value=entry; dialog.value=false
    }
  } catch(e) {formError.value=message(e)} finally {saving.value=false}
}
function openSource(source:string) { kind.value='source'; void select(source) }
function chat(entry?:Entry) {
  void router.push({name:'AgentChat',query:{project:id, ...(entry && {source:entry._id})}})
}
onMounted(load)
</script>
<style scoped>
.overview,.workspace-pane {padding:16px;min-width:0}
.overview {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,275px),1fr));align-content:start;gap:12px}
.project-card {border:1px solid var(--el-border-color-light);border-radius:12px;padding:15px;display:flex;align-items:center;gap:12px;color:inherit;text-decoration:none}
.project-card:hover,.tabs button[aria-pressed=true],nav button[aria-current] {background:var(--el-color-primary-light-9);color:var(--el-color-primary)}
.project-card div {min-width:0;flex:1}.project-card p {overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
h2 {margin:0;font-size:15px;overflow-wrap:anywhere}.goal {white-space:pre-wrap;border-bottom:1px solid var(--el-border-color-light);padding-bottom:10px;overflow-wrap:anywhere}
.agent-tool {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 12px;border:1px solid var(--el-border-color-light);border-radius:10px}
.knowledge-switch {font:inherit;flex:none;cursor:pointer;border:1px solid var(--el-border-color);border-radius:16px;padding:3px 10px;background:var(--el-fill-color-light);color:var(--el-text-color-secondary)}
.knowledge-switch[aria-checked=true] {background:var(--el-color-primary-light-9);border-color:var(--el-color-primary-light-5);color:var(--el-color-primary)}
.tools,.tabs,.buttons,.entry-head {display:flex;align-items:center;gap:8px}.tools,.entry-head {justify-content:space-between;margin:10px 0}
.tabs button,nav button,.origin button {font:inherit;color:inherit;border:0;background:transparent;cursor:pointer;padding:7px 10px;border-radius:8px}
.library-layout {display:grid;grid-template-columns:minmax(150px,24%) minmax(0,1fr);gap:18px}
nav button {display:block;width:100%;text-align:left;overflow-wrap:anywhere}small {display:block;color:var(--el-text-color-secondary)}
article {border-left:1px solid var(--el-border-color-light);padding-left:18px}pre {font:inherit;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0 18px}
.editor,.editor label {display:grid;gap:6px}.editor {gap:12px}.editor input,.editor textarea {font:inherit;color:inherit;background:var(--el-bg-color);border:1px solid var(--el-border-color);border-radius:8px;padding:8px}
.buttons {justify-content:flex-end}.empty,.project-card p {color:var(--el-text-color-secondary);margin:4px 0}
@media(max-width:680px){.workspace-pane,.overview{padding:10px}.library-layout{grid-template-columns:1fr;gap:6px}article{padding:0;border:0}nav{max-height:180px;overflow:auto}}
</style>
