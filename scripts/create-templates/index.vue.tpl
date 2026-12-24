<template>
  <JbPage title="__Entity__管理">
    <fs-crud ref="crudRef" v-bind="crudBinding" />
  </JbPage>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useFs } from '@fast-crud/fast-crud'
import JbPage from '@/components/JbPage.vue'
import createCrudOptions from './crud'

defineOptions({ name: 'Business__Entity__' })
const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context: {} })
onMounted(() => crudExpose.doRefresh())
</script>
