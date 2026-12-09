<template>
  <div class="rail" :class="{ compact }">
    <RouterLink to="/index" class="brand" :aria-label="layout.title" @click="emit('navigate')">
      <span class="brand-mark"><el-icon><Grid /></el-icon></span>
      <strong v-if="!compact">{{ layout.title }}</strong>
    </RouterLink>
    <nav aria-label="工作台导航">
      <section v-for="group in layout.menu" :key="group.title">
        <h2 v-if="group.child && !compact">{{ group.title }}</h2>
        <template v-for="item in group.child || [group]" :key="item.url || item.title">
          <RouterLink v-if="item.url && !item.disabled" :to="item.url" :title="item.title" :aria-label="item.title"
            :aria-current="matches(item.url) ? 'location' : undefined" @click="emit('navigate')">
            <el-icon><component :is="icons[item.icon || ''] || Document" /></el-icon><span v-if="!compact">{{ item.title }}</span>
          </RouterLink>
          <span v-else class="unavailable" :title="item.title" aria-disabled="true">{{ compact ? '·' : item.title }}</span>
        </template>
      </section>
    </nav>
    <button class="toggle" :aria-label="toggleTitle" @click="mobile ? emit('navigate') : layout.toggleCollapse()">
      <el-icon><ArrowRight v-if="compact" /><ArrowLeft v-else /></el-icon><span v-if="!compact">{{ toggleTitle }}</span>
    </button>
  </div>
</template>
<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ArrowRight, ChatDotRound, Document, Files, Grid, House, Key, Menu, Notebook, User, UserFilled, Setting } from '@element-plus/icons-vue'
import { useLayoutStore } from '@/stores/layout'
const props = defineProps<{ mobile?: boolean }>()
const emit = defineEmits<{ navigate: [] }>()
const route = useRoute()
const layout = useLayoutStore()
const compact = computed(() => !props.mobile && layout.collapsed)
const toggleTitle = computed(() => props.mobile ? '关闭导航' : compact.value ? '展开导航' : '收起导航')
const icons: Record<string, Component> = { ChatDotRound, Document, Files, House, Key, Menu, Notebook, User, UserFilled, Setting }
function matches(url: string) { return route.path === url || route.path.startsWith(url + '/') }
</script>
<style scoped>
.rail { height: 100%; display:flex; flex-direction:column; background:var(--rail-bg); border-right:1px solid var(--rail-line); }
.brand { display:flex; align-items:center; gap:10px; min-height:58px; padding:0 12px; color:var(--heading-color); white-space:nowrap; }
.brand strong { font-size:14px; font-weight:650; overflow:hidden; text-overflow:ellipsis; }
.brand-mark { flex:none; display:grid; place-items:center; width:30px; height:30px; border-radius:10px; color:white; background:linear-gradient(140deg,#8875e9,#5341b8); }
nav { flex:1; overflow:auto; min-height:0; padding:3px 9px 12px; }
section + section { margin-top:15px; }
h2 { font-size:12px; color:var(--rail-muted); margin:4px 9px; }
nav a, .unavailable { display:flex; align-items:center; gap:8px; min-height:33px; margin:2px 0; padding:4px 9px; border-radius:10px; color:var(--rail-text); font-size:13px; }
nav a:hover, .toggle:hover { color:var(--rail-active); background:var(--rail-hover); }
nav a[aria-current] { color:var(--rail-active); background:var(--rail-selected); box-shadow:0 1px 4px var(--shadow-color); }
nav a[aria-current] span { font-weight:600; }
.unavailable { opacity:.55; }
.toggle { display:flex; align-items:center; justify-content:center; gap:8px; height:40px; border:0; border-top:1px solid var(--rail-line); background:transparent; color:var(--rail-text); cursor:pointer; }
.compact nav { padding-inline:5px; }
.compact .brand, .compact nav a { padding-inline:0; justify-content:center; }
</style>
