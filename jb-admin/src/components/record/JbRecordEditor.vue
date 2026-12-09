<template>
  <JbPage :title="heading" panels>
    <template #actions>
      <el-button @click="cancel" :disabled="saving">取消</el-button>
      <el-button type="primary" :disabled="loading || failed || missing" :loading="saving" @click="save">保存</el-button>
    </template>
    <p v-if="loading" role="status">正在读取记录…</p>
    <p v-else-if="failed" role="alert">读取失败。<el-button link type="primary" @click="attempt++">重试</el-button></p>
    <el-empty v-else-if="missing" description="记录不存在或已移除" />
    <el-form v-else label-position="top" :disabled="saving" class="editor" @submit.prevent="save">
      <section v-for="group in groups" :key="group.title" class="work-panel" :class="group.className">
        <h2><el-icon><component :is="group.icon" /></el-icon>{{ group.title }}</h2>
        <div class="form-grid">
        <el-form-item v-for="field in group.fields" :key="field.key" :label="field.label" :required="field.required"
        :error="errors[field.key]" :class="{ wide: field.kind === 'textarea' || field.kind === 'attachments' }">
        <JbAttachments v-if="field.kind === 'attachments'" v-model="files[field.key]" editable :disabled="saving"
          @update:model-value="delete errors[field.key]" />
        <el-select v-else-if="field.kind === 'select'" v-model="values[field.key]" clearable
          @change="delete errors[field.key]">
          <el-option v-for="option in field.options" :key="option.value" :value="option.value" :label="option.label" />
        </el-select>
        <el-input v-else v-model="values[field.key]" :type="field.kind || 'text'"
          :step="field.kind === 'number' ? 'any' : undefined"
          :autosize="field.kind === 'textarea' ? { minRows: 6, maxRows: 18 } : false"
          @input="delete errors[field.key]" />
        </el-form-item>
        </div>
      </section>
      <p v-if="message" class="wide" role="status">{{ message }}</p>
    </el-form>
  </JbPage>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { usePageStore } from '@/stores/page'
import { Document, Paperclip } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { baseAdd, baseEdit, baseGet } from '@/plugin/request'
import JbPage from '../JbPage.vue'
import JbAttachments from './JbAttachments.vue'
import { uploadAttachment, writeField, type DraftAttachment, type RecordField } from './fields'

const props = defineProps<{ model: string; id?: string; heading: string; fields: RecordField[]; listRoute: string; detailRoute: string }>()
const groups = computed(() => [
  { title: '记录内容', icon: Document, className: 'content', fields: props.fields.filter(f => f.kind !== 'attachments') },
  { title: '附件材料', icon: Paperclip, className: 'materials', fields: props.fields.filter(f => f.kind === 'attachments') }
].filter(group => group.fields.length))
const router = useRouter()
const route = useRoute()
const pages = usePageStore()
const values = ref<Record<string, string>>({})
const files = ref<Record<string, DraftAttachment[]>>({})
const errors = ref<Record<string, string>>({})
const attempt = ref(0)
const loading = ref(false), saving = ref(false), failed = ref(false), missing = ref(false)
const message = ref('')
const fingerprint = computed(() => JSON.stringify([values.value, Object.entries(files.value).map(([key, list]) =>
  [key, list.map(item => [item.name, item.size, item.type, item.file?.lastModified ?? item.path])])]))
const baseline = ref('')
const dirty = computed(() => !!baseline.value && fingerprint.value !== baseline.value)
watch(() => [props.id, props.model, attempt.value], async (_, __, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  const path = route.fullPath
  baseline.value = ''
  loading.value = true
  failed.value = missing.value = false
  errors.value = {}
  message.value = ''
  try {
    const record: Record<string, unknown> = props.id ? await baseGet(props.model, props.id) : {}
    if (!current) return
    if (!record) { missing.value = true; return }
    if (props.id && record.title) pages.setTitle({ title: '编辑 · ' + record.title, fullPath: path })
    values.value = {}
    files.value = {}
    for (const field of props.fields) {
      const value = record[field.key]
      if (field.kind === 'attachments') files.value[field.key] = Array.isArray(value) ? value : []
      else values.value[field.key] = String(value ?? '')
    }
    baseline.value = fingerprint.value
  } catch { if (current) failed.value = true }
  finally { if (current) loading.value = false }
}, { immediate: true })

async function canLeave() {
  if (saving.value) return false
  if (!dirty.value) return true
  try {
    await ElMessageBox.confirm('离开后会丢失未保存的内容。', '放弃修改？', {
      confirmButtonText: '放弃修改', cancelButtonText: '继续填写'
    })
    return true
  } catch { return false }
}
onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || canLeave())
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value || saving.value) { event.preventDefault(); event.returnValue = '' }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

async function cancel() {
  const path = route.fullPath
  if (!await router.push({ name: props.listRoute })) await pages.close(path)
}

async function save() {
  if (saving.value || loading.value || missing.value || failed.value) return
  errors.value = {}
  for (const field of props.fields) {
    const filled = field.kind === 'attachments' ? files.value[field.key]?.length : values.value[field.key]?.trim()
    if (field.required && !filled) errors.value[field.key] = '请填写' + field.label
  }
  if (Object.keys(errors.value).length) return
  saving.value = true
  message.value = ''
  let id
  try {
    const data: Record<string, unknown> = {}
    for (const field of props.fields) {
      if (field.kind !== 'attachments') data[field.key] = writeField(field, values.value[field.key] ?? '')
    }
    for (const [key, list] of Object.entries(files.value)) {
      const uploaded = []
      for (const item of list) {
        if (!item.path) message.value = '正在上传 ' + item.name
        uploaded.push(await uploadAttachment(item))
      }
      data[key] = uploaded
    }
    message.value = '正在保存…'
    const record = props.id ? await baseEdit(props.model, { ...data, _id: props.id }) : await baseAdd(props.model, data)
    if (!record?._id) throw new Error('记录未保存')
    id = String(record._id)
    baseline.value = fingerprint.value
  } catch {
    message.value = '保存失败，已保留填写内容，可再次保存。'
    return
  } finally { saving.value = false }
  ElMessage.success('已保存')
  const path = route.fullPath
  if (!await router.replace({ name: props.detailRoute, params: { id } })) await pages.close(path)
}
</script>

<style scoped>
.editor { display:grid; grid-template-columns:minmax(0,1fr) minmax(250px,30%); gap:12px; align-items:start; }
.editor .work-panel:only-of-type { grid-column:1/-1; }
.form-grid { display:grid; gap:12px; grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr)); }
.wide { grid-column:1/-1; }
.editor :deep(.el-form-item) { margin:0; min-width:0; }
.editor :deep(.el-form-item.is-error) { padding-bottom:12px; }
.editor :deep(.el-form-item__label) { margin-bottom:4px; font-size:12px; color:var(--el-text-color-secondary); }
.editor :deep(.el-textarea__inner) { line-height:1.5; }
@media(max-width:840px) { .editor { grid-template-columns:minmax(0,1fr); } }
</style>
