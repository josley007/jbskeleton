<template>
  <el-button :disabled="!text.trim()" title="使用服务端配置的模型概括标题和正文" @click="generate">AI 摘要</el-button>
  <el-dialog v-model="open" title="AI 摘要" width="min(520px, 92vw)" append-to-body @close="cancel">
    <p v-if="busy" role="status">正在生成摘要…</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else class="result">{{ result }}</p>
    <template #footer>
      <el-button v-if="error" @click="generate">重试</el-button>
      <el-button @click="open = false">关闭</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import request from '@/plugin/request'

const props = defineProps<{ title: string; text: string }>()
const open = ref(false), busy = ref(false), result = ref(''), error = ref('')
let current: AbortController | undefined
function cancel() {
  current?.abort()
  current = undefined
  busy.value = false
}
onBeforeUnmount(cancel)
async function generate() {
  if (busy.value) return
  open.value = true
  result.value = error.value = ''
  const controller = new AbortController()
  current = controller
  busy.value = true
  try {
    const response = await request<{ text: string }>({
      url: '/agent/summary', method: 'post', data: { title: props.title, text: props.text },
      timeout: 65000, silent: true, signal: controller.signal
    })
    if (current === controller) result.value = response.text
  } catch (cause) {
    if (current === controller) error.value = cause instanceof Error ? cause.message : '生成失败'
  } finally {
    if (current === controller) { current = undefined; busy.value = false }
  }
}
</script>
<style scoped>
.result { white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.55; max-height:55vh; overflow:auto; }
</style>
