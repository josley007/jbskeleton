<template>
  <JbPage :title="title">
      <fs-crud ref="crudRef" v-bind="crudBinding" />
  </JbPage>
</template>

<script setup lang="ts">
import JbPage from "@/components/JbPage.vue";
import { ref, onMounted } from 'vue'
import { usePageStore } from '@/stores/page'
import { useFs } from '@fast-crud/fast-crud'
import { useRouter } from 'vue-router'
import createCrudOptions from './crud'

const router = useRouter()
const pageStore = usePageStore()

const title = ref('角色管理')

const context: any = { router }

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context })

onMounted(() => {
  pageStore.setTitle({ title: title.value })
  crudExpose.doRefresh()
})
</script>
