<template>
  <JbPage title="字典管理">
    <fs-crud ref="crudRef" v-bind="crudBinding">
      <template #cell_label="{ row }">
        <router-link class="record-link" :to="{ name: 'SystemDictionaryDetail', params: { id: row._id } }">
          {{ row.label || row.value }}
        </router-link>
      </template>
    </fs-crud>
  </JbPage>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useFs } from '@fast-crud/fast-crud'
import JbPage from '@/components/JbPage.vue'
import createCrudOptions from './crud'

defineOptions({ name: 'SystemDictionary' })
const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context: {} })
onMounted(() => crudExpose.doRefresh())
</script>

<style scoped>
.record-link { color: var(--el-color-primary); text-decoration: none; }
.record-link:hover, .record-link:focus-visible { text-decoration: underline; }
</style>
