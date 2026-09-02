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
  {
    path: '/system/roles',
    name: 'SystemRoles',
    meta: {
      title: '角色管理',
      cache: true
    },
    component: async () => await import('@/views/sys/role/RoleList.vue')
  },
  // 「权限管理」（Api / Right 两张表的可视化配置）和「系统设置」还没有页面。
  // 要补的话按 .claude/skills/jb-admin-page 的流程加，后端 /api、/right 接口已就绪。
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
