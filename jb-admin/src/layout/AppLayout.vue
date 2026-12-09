<template>
  <div class="workspace" :class="{ compact: layout.collapsed }">
    <aside class="desktop-rail"><SideMenu /></aside>
    <header class="topbar">
      <button class="mobile-menu" aria-label="打开导航" @click="navOpen = true"><el-icon><Menu /></el-icon></button>
      <span class="context">{{ section }}</span>
      <AppTabs />
      <AppMenu />
    </header>
    <main class="route-viewport">
      <router-view v-slot="{ Component }">
        <keep-alive :include="pages.keepAlive" :max="10">
          <component :is="Component" :key="viewKey" />
        </keep-alive>
      </router-view>
    </main>
    <el-drawer v-model="navOpen" direction="ltr" size="min(272px, 85vw)" title="导航" :with-header="false" body-class="rail-drawer" append-to-body>
      <SideMenu mobile @navigate="navOpen = false" />
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Menu } from '@element-plus/icons-vue'
import { useRoute } from 'vue-router'
import AppMenu from './components/AppMenu.vue'
import AppTabs from './components/AppTabs.vue'
import SideMenu from './components/SideMenu.vue'
import { usePageStore } from '@/stores/page'
import { useLayoutStore } from '@/stores/layout'
const route = useRoute()
const viewKey = computed(() => route.name === 'AgentChat'
  ? JSON.stringify([route.path,route.query.project,route.query.source])
  : route.meta.key || route.fullPath)
const pages = usePageStore()
const layout = useLayoutStore()
const navOpen = ref(false)
const section = computed(() => layout.menu.find(item => item.module === route.path.split('/')[1] || item.url === route.path)?.title || layout.title)
watch(() => route.fullPath, () => { navOpen.value = false })
</script>

<style scoped>
.workspace { display: grid; grid-template-columns: clamp(166px,15vw,205px) minmax(0,1fr); grid-template-rows: 44px minmax(0,1fr); height: 100%; font-family: var(--ui-font); background: var(--el-bg-color-page); }
.workspace.compact { grid-template-columns: 48px minmax(0,1fr); }
.desktop-rail { grid-row: 1 / 3; min-height: 0; }
.topbar { display: flex; align-items: center; gap: 10px; padding: 0 var(--page-gutter); border-bottom: 1px solid var(--el-border-color-light); background: var(--el-bg-color); min-width: 0; }
.context { margin-right: auto; color: var(--el-text-color-secondary); font-size: 13px; }
.route-viewport { overflow: hidden; min-width: 0; min-height: 0; }
.mobile-menu { display: none; }
:global(.rail-drawer) { padding: 0; }
@media(max-width:760px) {
  .workspace, .workspace.compact { grid-template-columns: minmax(0,1fr); }
  .desktop-rail { display: none; }
  .mobile-menu { display: grid; place-items: center; width:32px; height:32px; border: 0; background: var(--rail-bg); color: var(--rail-active); border-radius: 9px; cursor: pointer; }
}
</style>
