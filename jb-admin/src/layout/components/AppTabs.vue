<template>
  <el-popover v-model:visible="open" trigger="click" placement="bottom-end" :width="280">
    <template #reference>
      <button class="pages-trigger" aria-label="已打开页面" :aria-expanded="open"><el-icon><Files /></el-icon>已打开 <b>{{ pages.opened.length }}</b></button>
    </template>
    <nav aria-label="已打开页面" class="pages-list">
      <div v-for="page in pages.opened" :key="page.fullPath" class="opened-row">
        <button :title="page.title || page.meta.title" :aria-current="route.fullPath === page.fullPath ? 'page' : undefined"
          @click="open = false; router.push(page.fullPath)">{{ page.title || page.meta.title }}</button>
        <button v-if="page.fullPath !== '/index'" :aria-label="'关闭 ' + (page.title || page.meta.title)" @click="pages.close(page.fullPath)"><el-icon><Close /></el-icon></button>
      </div>
    </nav>
    <div class="pages-actions"><button @click="pages.closeOther(route.fullPath)">关闭其他</button><button @click="open = false; pages.closeAll()">关闭全部</button></div>
  </el-popover>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Files, Close } from '@element-plus/icons-vue'
import { usePageStore } from '@/stores/page'
const pages = usePageStore()
const route = useRoute()
const router = useRouter()
const open = ref(false)
</script>
<style scoped>
button { font:inherit; cursor:pointer; color:var(--el-text-color-regular); background:none; border:0; border-radius:6px; }
.pages-trigger, .opened-row, .pages-actions { display:flex; align-items:center; gap:5px; }
.pages-trigger, .pages-actions button { font-size:12px; padding:5px 7px; }
.pages-trigger b { font-size:11px; color:var(--rail-active); }
.pages-list { max-height:min(52vh,360px); overflow:auto; }
.opened-row button { padding:6px; font-size:13px; text-align:left; }
.opened-row button:first-child { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
button:hover, button[aria-current] { color:var(--el-color-primary); background:var(--el-color-primary-light-9); }
.pages-actions { border-top:1px solid var(--el-border-color-light); padding-top:5px; margin-top:6px; }
</style>
