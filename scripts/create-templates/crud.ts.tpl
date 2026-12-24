import type { CreateCrudOptionsProps, CreateCrudOptionsRet } from '@fast-crud/fast-crud'
import { activityStatusDict } from '@/dict'
import request from './api'

export default function (_: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      request,
      rowHandle: {
        width: 180,
        buttons: { edit: { show: true }, remove: { show: true }, view: { show: true } }
      },
      columns: {
        id: { hidden: true },
        name: {
          title: '名称',
          type: 'text',
          basic: true,
          search: { show: true },
          form: {
            rules: [
              { required: true, whitespace: true, message: '请输入名称' },
              { max: 100, message: '名称最多 100 个字符' }
            ]
          }
        },
        status: {
          title: '状态',
          type: 'dict-select',
          basic: true,
          width: 100,
          dict: activityStatusDict,
          search: { show: true },
          form: { value: 'active', rules: [{ required: true, message: '请选择状态' }] }
        },
        createdAt: { column: { show: true } },
        updatedAt: { column: { show: true } }
      }
    }
  }
}
