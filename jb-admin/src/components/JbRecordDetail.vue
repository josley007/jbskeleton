<template>
  <JbPage :title="title" panels>
    <template #actions>
      <slot v-if="record" name="actions" :record="record" />
      <el-button size="small" @click="$router.push({ name: listRoute })">返回列表</el-button>
    </template>
    <p v-if="loading" role="status">正在加载…</p>
    <div v-else-if="failed" role="alert">
      记录加载失败。<el-button link type="primary" @click="attempt++">重试</el-button>
    </div>
    <el-empty v-else-if="!record" description="记录不存在或已移除" />
    <div v-else class="record-layout" :class="{ 'only-facts': !contentFields.length }">
      <div v-if="contentFields.length" class="record-content">
        <section v-for="field in contentFields" :key="field.key" class="work-panel">
          <h2><el-icon><Paperclip v-if="field.kind === 'attachments'" /><Document v-else /></el-icon>{{ field.label }}</h2>
          <dl><dd class="reading"><slot :name="'field-' + field.key" :value="record[field.key]">
            <JbAttachments v-if="field.kind === 'attachments'" :model-value="(record[field.key] as Attachment[])" />
            <template v-else>{{ displayField(field, record[field.key]) }}</template>
          </slot></dd></dl>
        </section>
      </div>
      <aside v-if="facts.length || timestamps.length" class="work-panel record-facts">
        <h2><el-icon><Tickets /></el-icon>记录信息</h2>
        <dl>
          <div v-for="field in facts" :key="field.key">
            <dt>{{ field.label }}</dt><dd><slot :name="'field-' + field.key" :value="record[field.key]">{{ displayField(field, record[field.key]) }}</slot></dd>
          </div>
          <div v-for="stamp in timestamps" :key="stamp.key"><dt>{{ stamp.label }}</dt><dd>{{ stamp.value }}</dd></div>
        </dl>
      </aside>
      <div v-if="$slots.default" class="extra"><slot :record="record" /></div>
    </div>
  </JbPage>
</template>

<script setup lang="ts">
import { computed, ref, useSlots, watch } from 'vue'
import { Paperclip, Document, Tickets } from '@element-plus/icons-vue'
import dayjs from 'dayjs'
import { useRoute } from 'vue-router'
import { baseGet } from '@/plugin/request'
import { usePageStore } from '@/stores/page'
import JbPage from './JbPage.vue'
import JbAttachments from './record/JbAttachments.vue'
import { displayField, type RecordField, type Attachment } from './record/fields'

const props = defineProps<{
  model: string
  id: string
  heading: string
  listRoute: string
  fields: RecordField[]
}>()
const slots = useSlots()
const route = useRoute()
const pages = usePageStore()
const record = ref<Record<string, unknown> | null>(null)
const loading = ref(true)
const failed = ref(false)
const attempt = ref(0)
const title = computed(() => String(record.value?.title || record.value?.label || record.value?.name || props.heading))

const contentFields = computed(() => [
  ...props.fields.filter(f => f.kind === 'attachments'),
  ...props.fields.filter(f => f.kind === 'textarea')
])
const facts = computed(() => props.fields.filter(field => {
  if (contentFields.value.includes(field)) return false
  return field.key !== 'title' || record.value?.title !== title.value || Boolean(slots['field-title'])
}))
const timestamps = computed(() => [
  { key: 'createdAt', label: '创建时间' }, { key: 'updatedAt', label: '更新时间' }
].flatMap(stamp => {
  const value = record.value?.[stamp.key]
  if (typeof value !== 'string' || props.fields.some(f => f.key === stamp.key) || !dayjs(value).isValid()) return []
  return [{ ...stamp, value: dayjs(value).format('YYYY-MM-DD HH:mm') }]
}))

watch(() => [props.model, props.id, attempt.value], async (_, __, onCleanup) => {
  let active = true
  onCleanup(() => { active = false })
  const path = route.fullPath
  record.value = null
  failed.value = false
  loading.value = true
  try {
    const result = await baseGet(props.model, props.id)
    if (active) {
      record.value = result
      pages.setTitle({ title: title.value, fullPath: path })
    }
  } catch {
    if (active) failed.value = true
  } finally {
    if (active) loading.value = false
  }
}, { immediate: true })
</script>

<style scoped>
.record-layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(220px,28%); gap:12px; align-items:start; }
.record-layout.only-facts { grid-template-columns:minmax(0,620px); }
.record-content { display:grid; gap:10px; min-width:0; }
dl, dd { margin:0; }
.reading { white-space:pre-wrap; overflow-wrap:anywhere; font-size:13px; line-height:1.5; }
.record-facts { position:sticky; top:0; }
.record-facts dl > div { display:grid; grid-template-columns:minmax(54px,32%) minmax(0,1fr); gap:8px; padding:6px 0; border-bottom:1px solid var(--el-border-color-lighter); }
.record-facts dl > div:last-child { border:0; }
dt { color:var(--el-text-color-secondary); }
dd { overflow-wrap:anywhere; }
.extra { grid-column:1/-1; }
@media(max-width:840px) { .record-layout { grid-template-columns:minmax(0,1fr); } .record-facts { position:static; } }
</style>
