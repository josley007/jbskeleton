import { dict, utils } from '@fast-crud/fast-crud'
import { useDictStore } from '@/stores/dict'
const dictStore = useDictStore()

export const accountDict = dict({
  value: '_id',
  label: 'name',
  async getData() {
    const data = dictStore.accounts
    if (!data.length) {
      return []
      // return await dictStore.fetchAccounts()
    }
    return data
  }
})

export const taskStatusDict = dict({
  data: [
    { value: 'drafting', label: '新建' },
    { value: 'processing', label: '处理中' },
    { value: 'completed', label: '已完成' },
    { value: 'canceled', label: '已取消' }
  ]
})

export const taskTypeDict = dict({
  data: [
    { value: 'delivery', label: '发货' },
    { value: 'return', label: '退货' }
  ]
})

export const activityStatusDict = dict({
  data: [
    { value: 'active', label: '启用', color: 'success' },
    { value: 'inactive', label: '禁用', color: 'info' }
  ]
})

export const accountStatusDict = dict({
  data: [
    { label: '待审核', value: 'pending', color: 'warning' },
    { value: 'active', label: '活动', color: 'success' },
    { value: 'inactive', label: '停用', color: 'info' }
  ]
})

export const financeStatusDict = dict({
  data: [
    { value: 'pending', label: '待审核', color: 'warning' },
    { value: 'unsettled', label: '未结算', color: 'info' },
    { value: 'settled', label: '已结算', color: 'success' }
  ]
})

export const dictByType = (type: string) =>
  dict({
    data: dictStore.getDict(type)
  })
