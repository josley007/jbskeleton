import type { RouteRecordRaw } from 'vue-router'

const title = "资料"
export const routes: RouteRecordRaw[] = [
  { path: '/example/material', name: 'MaterialList', meta: { auth: true, cache: true, title }, component: () => import('./MaterialList.vue') },
  { path: '/example/material/new', name: 'MaterialCreate', meta: { auth: true, title: '新建' + title }, component: () => import('./MaterialEditor.vue') },
  { path: '/example/material/:id/edit', name: 'MaterialEdit', props: true, meta: { auth: true, title: '编辑' + title }, component: () => import('./MaterialEditor.vue') },
  { path: '/example/material/:id', name: 'MaterialView', props: true, meta: { auth: true, title: title + '详情' }, component: () => import('./MaterialView.vue') }
]
