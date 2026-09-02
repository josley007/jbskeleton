export const menu: Array<MenuItem> = [
  {
    title: '首页',
    url: '/index',
    icon: 'House',
  },
  {
    title: '功能示例',
    icon: 'Document',
    url: '/example/table',
    module: 'example',
    child: [
      {
        title: '在线表格',
        url: '/example/table',
        icon: 'Menu',
      },
    ]
  },
  {
    title: '系统管理',
    icon: 'Setting',
    url: '/system/users',
    module: 'system',
    child: [
      {
        title: '用户管理',
        url: '/system/users',
        icon: 'User',
      },
      {
        title: '角色管理',
        url: '/system/roles',
        icon: 'UserFilled',
      },
      {
        title: '字典管理',
        url: '/system/dictionary',
        icon: 'Notebook',
      },
      {
        title: '系统日志',
        url: '/system/logs',
        icon: 'Document',
      },
    ],
  },
];

export interface MenuItem {
  title: string;
  url?: string;
  icon?: string;
  child?: MenuItem[];
  disabled?: boolean;
  module?: string;
}