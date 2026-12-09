<template>
  <JbRecordDetail model="dict" :id="id" heading="字典详情" list-route="SystemDictionary" :fields="fields">
    <template #field-status="{ value }">{{ value === 'active' ? '启用' : value === 'inactive' ? '禁用' : value }}</template>
  </JbRecordDetail>
</template>

<script setup lang="ts">
import JbRecordDetail from '@/components/JbRecordDetail.vue'
defineProps<{ id: string }>()
const fields = [
  { key: 'label', label: '标签' }, { key: 'value', label: '值' },
  { key: 'type', label: '类型' }, { key: 'status', label: '状态' },
  { key: 'order', label: '排序' }, { key: 'description', label: '描述' }
]
</script>
