import type { RouteRecordRaw } from 'vue-router'
import { routes as materialRoutes } from '@/views/example/material/routes'

export const exampleRoutes: RouteRecordRaw[] = [
    {
        path: '/example/agent-chat', name: 'AgentChat', meta: { title: 'Agent', auth: true },
        component: () => import('@/views/example/AgentChat.vue'),
    },
    { path: '/example/projects', name: 'Projects', meta: { title:'我的项目', auth:true }, component: () => import('@/views/example/Projects.vue') },
    { path: '/example/projects/:id', name: 'ProjectWorkspace', props:true, meta: { title:'项目工作区', auth:true }, component: () => import('@/views/example/Projects.vue') },
    { path: '/example/projects/:projectId/chat', name: 'ProjectChat', redirect: to => {
        const { ask, ...query } = to.query
        return { name:'AgentChat', query:{...query, project:String(to.params.projectId)} }
    } },
    ...materialRoutes,
];
