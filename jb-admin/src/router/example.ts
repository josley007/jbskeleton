import { routes as materialRoutes } from '@/views/example/material/routes'

export const exampleRoutes = [
    ...materialRoutes,
    {
        path: '/example/table',
        name: 'ExampleTable',
         meta: {
            title: '表格示例',
            cache: true
        },
        component: () => import('@/views/example/tableView.vue'),
    },
];
