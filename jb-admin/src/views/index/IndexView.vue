<template>
  <JbPage title="工作台" panels>
    <div class="home-grid">
      <section class="work-panel">
        <h2><el-icon><Grid /></el-icon>工作入口</h2>
        <article v-for="group in groups" :key="group.title">
          <h3>{{ group.title }}</h3>
          <div class="links">
            <RouterLink v-for="item in group.child" :key="item.url" :to="item.url!">{{ item.title }}<el-icon><ArrowRight /></el-icon></RouterLink>
          </div>
        </article>
      </section>
      <section class="work-panel">
        <h2><el-icon><Clock /></el-icon>已打开页面</h2>
        <div class="links history">
          <RouterLink v-for="page in history" :key="page.fullPath" :to="page.fullPath">{{ page.title || page.meta.title }}<el-icon><ArrowRight /></el-icon></RouterLink>
          <p v-if="!history.length">打开业务页面后，可在这里继续处理。</p>
        </div>
      </section>
      <section class="work-panel calendar"><h2><el-icon><Calendar /></el-icon>工作日历</h2>
        <vc-calendar borderless expanded trim-weeks :is-dark="layout.isDark" :attributes="calendarAttributes" />
      </section>
    </div>
  </JbPage>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { Grid, Clock, Calendar, ArrowRight } from '@element-plus/icons-vue'
import JbPage from '@/components/JbPage.vue'
import { useLayoutStore } from '@/stores/layout'
import { usePageStore } from '@/stores/page'
const layout = useLayoutStore()
const pages = usePageStore()
const groups = computed(() => layout.menu.map(group => ({ ...group, child: group.child?.filter(item => item.url && !item.disabled) })).filter(group => group.child?.length))
const history = computed(() => pages.opened.filter(page => page.fullPath !== '/index').slice().reverse())
const calendarAttributes = [{ key:'today', dates:new Date(), highlight:{ color:'purple', fillMode:'light' } }]
</script>
<style scoped>
.home-grid { display:grid; grid-template-columns:minmax(0,1.6fr) minmax(240px,1fr); align-items:start; gap:12px; }
.calendar { grid-column:2; }
article + article { margin-top:14px; }
h3, p { font-size:12px; color:var(--el-text-color-secondary); }
h3 { margin:0 0 5px; }
.links { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr)); gap:6px; }
.links a { display:flex; align-items:center; justify-content:space-between; padding:8px 10px; color:var(--el-text-color-primary); border:1px solid var(--el-border-color-light); border-radius:9px; }
.links a:hover { background:var(--el-color-primary-light-9); color:var(--el-color-primary); }
.links a .el-icon { color:var(--el-text-color-secondary); }
.history { grid-template-columns:1fr; max-height:240px; overflow:auto; }
@media(max-width:840px) { .home-grid { grid-template-columns:minmax(0,1fr); } .calendar { grid-column:auto; } }
</style>
