import type { Page } from '@contracts/crud'
import type { __Entity__Input, __Entity__Query, __Entity__Record, __Entity__Update } from '@contracts/__name__'
import request from '@/plugin/request'
import { modelRequests } from '@/plugin/request/crud'

const model = '__name__'
const actions = modelRequests(model)

// FastCrud may pass a complete row. Keep server-owned fields out of the form payload.
function input({ name, status }: __Entity__Input): __Entity__Input {
  return { name, status }
}

export default {
  pageRequest(query: __Entity__Query) {
    const { currentPage, pageSize, name, status, orderProp, orderAsc } = query
    const params: __Entity__Query = { currentPage, pageSize, name, status }
    if (orderProp && orderAsc != null) Object.assign(params, { orderProp, orderAsc })
    return request<Page<__Entity__Record>>({ url: '/' + model, method: 'get', params })
  },
  addRequest({ form }: { form: __Entity__Input }) {
    return actions.addRequest({ form: { ...input(form) } })
  },
  editRequest({ form, row }: { form: __Entity__Update, row?: __Entity__Record }) {
    const data: __Entity__Update = { ...input(form), _id: row?._id ?? form._id }
    return actions.editRequest({ form: { ...data } })
  },
  delRequest: actions.delRequest
}
