import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { menu } from '@/menu'
import { usePageStore } from './page'

export const useLayoutStore = defineStore('layout', () => {
  const title = ref(import.meta.env.VITE_APP_TITLE || 'Admin')
  const isDark = ref(
    localStorage.getItem('isDark') === 'true' ||
      window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  const collapsed = ref(false)
  watch(
    isDark,
    (v) => {
      localStorage.setItem('isDark', v.toString())
      const html = document.body.parentElement
      if (!html) return
      if (v) {
        html.classList.add('dark')
      } else {
        html.classList.remove('dark')
      }
    },
    { immediate: true }
  )
  function toggleCollapse() {
    collapsed.value = !collapsed.value
  }
  const pageStore = usePageStore()
  const sideMenu = computed(() => {
    const currentPage = pageStore.current
    const currentModulePath = currentPage.split('/').filter(Boolean).slice(0, 1).join('/')
    // 根据当前路由找到对应的一级菜单模块
    const currentModule = menu.find((menuItem) => menuItem.module === currentModulePath)
    // 如果找到对应模块，返回该模块的所有子菜单，否则返回空数组
    return currentModule ? currentModule.child : []
  })
  return { title, isDark, menu, sideMenu, collapsed, toggleCollapse }
})
