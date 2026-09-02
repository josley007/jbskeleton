import { exampleRoutes } from './example'

// 首页
export const homeRoutes = [
  {
    path: '/index',
    name: 'IndexView',
    meta: {
      title: '首页',
      cache: true
    },
    component: async () => await import('@/views/index/IndexView.vue')
  }
]

// 系统管理模块
export const systemRoutes = [
  {
    path: '/system/users',
    name: 'SystemUsers',
    meta: {
      title: '用户管理',
      cache: true
    },
    component: async () => await import('@/views/sys/user/UserList.vue')
  },
  // 角色管理 / 权限管理 / 系统设置三个页面尚未实现。
  // 之前这里留着没有 component 的路由 + 菜单项，点进去是空白页，先摘掉；
  // 要补页面时按 .claude/skills/jb-admin-page 的流程加回来（后端 /role、/api、/right 已就绪）。
  {
    path: '/system/dictionary',
    name: 'SystemDictionary',
    meta: {
      title: '字典管理',
      cache: true
    },
    component: async () => await import('@/views/sys/dict/DictList.vue')
  },
  {
    path: '/system/logs',
    name: 'SystemLogs',
    meta: {
      title: '系统日志',
      cache: true
    },
    component: async () => await import('@/views/sys/log/LogList.vue')
  }
]

// 汇总所有路由
export const routes = [
  ...homeRoutes,
  ...systemRoutes,
  ...exampleRoutes,
]
