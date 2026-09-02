import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from '@/plugin/request/index'
import { dictByType, taskTypeDict } from '@/dict'

const pageRequest = (query: UserPageQuery) => {
  return basePage('task', query)
}

const addRequest = ({ form }: any) => {
  return baseAdd('task', form)
}

const editRequest = ({ form }: any) => {
  return baseEdit('task', form)
}

const delRequest = ({ row }: any) => {
  return baseDel('task', row._id)
}

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      // 自定义crudOptions配置
      request: {
        pageRequest: (query: UserPageQuery) => {
          return pageRequest({...query, type: context.type})
        },
        addRequest,
        editRequest,
        delRequest
      },
      actionbar: {
        buttons: {
          add: { show: false }
        }
      },
      rowHandle: {
        buttons: {
          edit: { show: false },
          remove: { show: true },
          customView: {
            type: 'primary',
            size: 'small',
            text: '查看',
            click: ({ row }) => {
              context.router.push({ name: 'TaskView', params: { id: row._id } })
            }
          },

        }
      },
      //两个字段
      columns: {
        id: {
          title: '编号',
          type: 'text',
          search: { show: true },
          width: 80,
          basic: true,
          readonly: true,
        },
        uuid: {
          title: '任务号',
          type: 'text',
          search: { show: true },
          column: {
            align: 'center',
            resizable: true,
            width: 120,
            sortable: 'custom',
            order: 0,
          },
          readonly: true,
        },
        status: {
          title: '状态',
          type: 'dict-select',
          width: 80,
          basic: true,
          dict: dictByType('billStatus')
        },
        type: {
          title: '类型',
          type: 'dict-select',
          width: 80,
          basic: true,
          dict: taskTypeDict
        },
        createdAt: {
          column: {
            show: true
          }
        },
        updatedAt: {
          column: {
            show: true
          }
        },
        createdBy: {
          column: {
            show: true
          }
        },
        updatedBy: {
          column: {
            show: true
          }
        },
      }
    }
  }
}
