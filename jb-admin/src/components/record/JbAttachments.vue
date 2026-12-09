<template>
  <div class="attachments">
    <label v-if="editable" class="pick">
      <el-icon><Upload /></el-icon> 添加附件
      <input type="file" multiple :disabled="disabled" @change="addFiles" />
    </label>
    <ul v-if="items.length">
      <li v-for="(item, index) in items" :key="index">
        <el-image v-if="isImage(item)" class="thumb" :src="url(item)" :alt="item.name"
          :preview-src-list="[url(item)]" preview-teleported fit="cover" tabindex="0"
          @keydown.enter.prevent="($event.currentTarget as HTMLElement).querySelector('img')?.click()" />
        <span v-else class="file-mark"><el-icon><Document /></el-icon></span>
        <span class="name"><strong>{{ item.name }}</strong><small>{{ fileSize(item.size) }}</small></span>
        <a v-if="url(item)" :href="url(item)" :download="item.name" @click.prevent="download(item)">下载</a>
        <button v-if="editable" type="button" :disabled="disabled" @click="remove(index)" :aria-label="'移除 ' + item.name">移除</button>
      </li>
    </ul>
    <span v-else-if="!editable">暂无附件</span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { Upload, Document } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { attachmentUrl, type DraftAttachment } from './fields'

const props = defineProps<{ modelValue?: DraftAttachment[]; editable?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [files: DraftAttachment[]] }>()
const items = computed(() => Array.isArray(props.modelValue) ? props.modelValue : [])
const previews = new Map<File, string>()
watch(items, list => {
  const files = new Set(list.map(item => item.file))
  for (const [file, src] of previews) {
    if (!files.has(file)) { URL.revokeObjectURL(src); previews.delete(file) }
  }
  for (const file of files) if (file && !previews.has(file)) previews.set(file, URL.createObjectURL(file))
}, { immediate: true })
onBeforeUnmount(() => { for (const src of previews.values()) URL.revokeObjectURL(src) })
function fileSize(bytes: number) {
  if (!Number.isFinite(bytes)) return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}
function url(item: DraftAttachment) {
  return (item.file && previews.get(item.file)) || attachmentUrl(item.path)
}
function isImage(item: DraftAttachment) {
  return /^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(item.type)
}
async function download(item: DraftAttachment) {
  try {
    const response = await fetch(url(item))
    if (!response.ok) throw new Error()
    const href = URL.createObjectURL(await response.blob())
    const link = document.createElement('a')
    link.href = href
    link.download = item.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  } catch { ElMessage.error('文件下载失败，请重试') }
}
function addFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const added = Array.from(input.files || [], file => ({ name: file.name, path: '', size: file.size, type: file.type, file }))
  emit('update:modelValue', [...items.value, ...added])
  input.value = ''
}
function remove(index: number) {
  emit('update:modelValue', items.value.filter((_, i) => i !== index))
}
</script>

<style scoped>
.attachments { width:100%; white-space:normal; }
.pick, button, a { font:inherit; color:var(--el-color-primary); cursor:pointer; }
.pick { position:relative; display:flex; gap:6px; align-items:center; justify-content:center; min-height:48px; border:1px dashed var(--el-color-primary-light-5); border-radius:9px; background:var(--el-color-primary-light-9); }
.pick:focus-within { outline:2px solid var(--el-color-primary); }
input { position:absolute; inset:0; width:100%; opacity:0; cursor:pointer; }
ul { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr)); gap:6px; padding:0; margin:0; list-style:none; }
.pick + ul { margin-top:8px; }
li { display:flex; align-items:center; gap:8px; padding:7px; border:1px solid var(--el-border-color-light); border-radius:10px; background:var(--el-fill-color-lighter); }
.thumb, .file-mark { flex:none; width:46px; height:46px; border-radius:7px; }
.thumb { cursor:zoom-in; }
.file-mark { display:grid; place-items:center; color:var(--rail-active); background:var(--el-color-primary-light-9); font-size:19px; }
.name { flex:1; min-width:0; overflow-wrap:anywhere; line-height:1.35; }
.name strong, .name small { display:block; }
.name strong { font-weight:550; }
.name small, .attachments > span { color:var(--el-text-color-secondary); font-size:12px; }
a, button { font-size:12px; flex:none; }
button { border:0; background:none; }
</style>
