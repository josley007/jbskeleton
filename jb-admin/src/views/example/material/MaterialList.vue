<template>
  <JbPage :title="title">
    <fs-crud ref="crudRef" v-bind="crudBinding" :table="table">
      <template #cell_title="{ row }">
        <router-link v-if="router.hasRoute('MaterialView')" :to="{ name: 'MaterialView', params: { id: row._id } }">{{ row.title }}</router-link>
        <span v-else>{{ row.title }}</span>
        <small v-if="row.desc" class="record-excerpt">{{ row.desc }}</small>
      </template>
    </fs-crud>
  </JbPage>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { useFs } from '@fast-crud/fast-crud'
import JbPage from '@/components/JbPage.vue'
import createCrudOptions from './crud'

defineOptions({ name: 'MaterialList' })
const title = "资料"
const router = useRouter()
const context = { router }
const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context })
const compact = useMediaQuery('(max-width: 760px)')
const table = computed(() => {
  const config = crudBinding.value.table
  if (!compact.value || !config?.columns) return config
  const { createdBy, updatedAt, ...columns } = config.columns
  return { ...config, columns }
})
let mounted = false
onMounted(async () => { await crudExpose.doRefresh(); mounted = true })
onActivated(() => { if (mounted) crudExpose.doRefresh() })
</script>
