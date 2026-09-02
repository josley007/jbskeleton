export const exampleRoutes = [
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