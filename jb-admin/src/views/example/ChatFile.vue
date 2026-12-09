<template>
  <button class="file-card" type="button" :title="file.name" :aria-label="file.name+' · '+sizeLabel(file.size)" @click="open">
    <span class="thumb"><img v-if="imageSrc && !broken" :src="imageSrc" alt="" @error="broken=true" /><span v-else>{{ extension }}</span></span>
    <span class="caption"><strong>{{ file.name }}</strong><small>{{ sizeLabel(file.size) }}</small></span>
  </button>
  <el-dialog v-model="visible" class="chat-file-preview" :title="file.name" width="min(800px,94vw)" append-to-body>
    <p v-if="error" role="alert">{{ error }} <el-button link @click="open">重试</el-button></p>
    <p v-else-if="content === null" role="status">正在读取文件…</p>
    <div v-else-if="imageSrc && !broken" class="canvas" :class="{actual}">
      <img :src="imageSrc" :alt="file.name" @load="measure" @error="broken=true" />
    </div>
    <pre v-else-if="textPreview !== null" class="text-preview">{{ textPreview }}</pre>
    <p v-else>{{ broken ? '这张图片未能解码，可以下载原文件。' : '此格式可下载后打开。' }}</p>
    <template #footer>
      <div class="file-actions"><small>{{ dimensions || sizeLabel(file.size) }}</small>
        <el-button v-if="imageSrc && !broken" @click="actual=!actual">{{ actual ? '适应窗口' : '原始尺寸' }}</el-button>
        <a v-if="downloadUrl" class="download" :href="downloadUrl" :download="file.name">下载文件</a>
      </div>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref} from 'vue'
import request from '@/plugin/request'
import {imageType,sizeLabel,type WorkspaceFile} from './chatFiles'
const props = defineProps<{session:string;file:WorkspaceFile}>()
const content = ref<string|null>(null), visible = ref(false), actual = ref(false), broken = ref(false)
const error = ref(''), dimensions = ref(''), downloadUrl = ref(''), textPreview = ref<string|null>(null)
const mime = computed(()=>imageType(props.file.name))
const extension = computed(()=>props.file.name.includes('.') ? props.file.name.split('.').pop()?.toUpperCase().slice(0,5) : '文件')
const imageSrc = computed(()=>mime.value && content.value !== null ? 'data:'+mime.value+';base64,'+content.value : '')
let loading:Promise<void>|undefined, disposed=false
async function load() {
  if (content.value !== null) return
  if (!loading) loading = request<{data:string}>({url:'/agent/sessions/'+props.session+'/file',params:{name:props.file.name},silent:true})
    .then(result=>{if (!disposed) content.value=result.data})
    .catch(()=>{error.value='文件暂时无法读取。'})
    .finally(()=>{loading=undefined})
  await loading
}
function measure(event:Event) {
  const img=event.target as HTMLImageElement
  dimensions.value=img.naturalWidth+' × '+img.naturalHeight+' px'
}
async function open() {
  visible.value=true; actual.value=false; error.value=''
  await load()
  if (disposed || content.value===null || downloadUrl.value) return
  const bytes=Uint8Array.from(atob(content.value),char=>char.charCodeAt(0))
  downloadUrl.value=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}))
  if (/\.(txt|md|csv|json|log|py|ya?ml)$/i.test(props.file.name)) {
    const limit=64*1024
    textPreview.value=new TextDecoder().decode(bytes.subarray(0,limit))+(bytes.length>limit?'\n…（下载查看完整内容）':'')
  }
}
onMounted(()=>{if (mime.value) void load()})
onUnmounted(()=>{disposed=true;if(downloadUrl.value) URL.revokeObjectURL(downloadUrl.value)})
</script>
<style scoped>
.file-card {
  display: inline-flex; align-items: center; gap: 9px; max-width: 215px; padding: 4px 10px 4px 4px;
  border: 1px solid var(--el-border-color-lighter); border-radius: 10px;
  background: var(--el-bg-color); color: var(--el-text-color-primary); text-align: left; cursor: pointer;
}
.file-card:hover { background: var(--el-color-primary-light-9); border-color: var(--el-color-primary-light-5); }
.file-card:focus-visible, .download:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
.thumb {
  display: grid; place-items: center; width: 52px; height: 38px; flex: none;
  overflow: hidden; border-radius: 6px; background: var(--el-fill-color-light);
  font-size: 10px; font-weight: 600; color: var(--el-text-color-secondary);
}
.thumb img { width: 100%; height: 100%; object-fit: contain; }
.caption { display: grid; min-width: 0; gap: 3px; }
.caption strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 550; }
.caption small, .file-actions small { color: var(--el-text-color-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
:global(.chat-file-preview.el-dialog) { border-radius: 14px; }
:global(.chat-file-preview .el-dialog__title) { display: block; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.canvas {
  display: grid; place-items: center; max-height: 64vh; padding: 12px; overflow: auto;
  border: 1px solid var(--el-border-color-lighter); border-radius: 9px;
  background: repeating-conic-gradient(var(--el-fill-color-light) 0% 25%, var(--el-bg-color) 0% 50%) 0 0 / 16px 16px;
}
.canvas img { display: block; max-width: 100%; max-height: 60vh; object-fit: contain; }
.canvas.actual { display: block; }
.canvas.actual img { max-width: none; max-height: none; margin: auto; }
.file-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.file-actions small { margin-right: auto; }
.download { display: inline-flex; align-items: center; min-height: var(--el-component-size,32px); padding: 0 12px;
  border-radius: var(--el-border-radius-base); background: var(--el-color-primary); color: var(--el-color-white); text-decoration: none; }
.download:hover { background: var(--el-color-primary-dark-2); }
.text-preview { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 60vh; overflow: auto; }
</style>
