<template>
  <JbRecordEditor model="material" :id="id" :heading="(id ? '编辑' : '新建') + title"
    list-route="MaterialList" detail-route="MaterialView" :fields="fields" />
</template>

<script setup lang="ts">
import JbRecordEditor from '@/components/record/JbRecordEditor.vue'
import { fields } from './fields'
defineProps<{ id?: string }>()
const title = "资料"
</script>
