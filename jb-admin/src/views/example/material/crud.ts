import type { CreateCrudOptionsProps, CreateCrudOptionsRet } from '@fast-crud/fast-crud'
import { modelRequests } from '@/plugin/request/crud'

export default function ({ context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request: modelRequests('material'),
      actionbar: {
        buttons: {
          add: { show: true, click: () => context.router.push({ name: 'MaterialCreate' }) }
        }
      },
      rowHandle: {
        buttons: {
          edit: { link: true, show: true, click: ({ row }) => context.router.push({ name: 'MaterialEdit', params: { id: row._id } }) },
          remove: { link: true, show: true },
          customView: {
            link: true,
            type: 'primary',
            size: 'small',
            show: context.router.hasRoute('MaterialView'),
            text: '查看',
            click: ({ row }) => {
              context.router.push({ name: 'MaterialView', params: { id: row._id } })
            }
          },

        }
      },
      columns: {
        title: {
          title: '标题', type: 'text', search: { show: true },
          column: { order: 0, minWidth: 180 },
          form: { rules: [{ required: true, message: '请填写标题' }] }
        },
        desc: {
          title: '正文', type: 'textarea', column: { show: false },
          form: { col: { span: 24 } }
        },
        id: { column: { show: false }, search: { show: false } },
        createdAt: {
          column: {
            show: false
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
            show: false
          }
        },
      }
    }
  }
}
