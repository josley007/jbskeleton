<template>
  <JbRecordDetail model="material" :id="id" :heading="heading" list-route="MaterialList" :fields="fields">
    <template #actions="{ record }">
      <JbAgentSummary :title="String(record.title || '')" :text="String(record.desc || '')" />
      <el-button type="primary" @click="$router.push({ name: 'MaterialEdit', params: { id } })">编辑</el-button>
    </template>
  </JbRecordDetail>
</template>

<script setup lang="ts">
import JbRecordDetail from '@/components/JbRecordDetail.vue'
import JbAgentSummary from '@/components/record/JbAgentSummary.vue'
defineProps<{ id: string }>()
const heading = "资料详情"
import { fields } from './fields'
</script>
