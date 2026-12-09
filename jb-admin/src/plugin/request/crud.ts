import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from './index'

/** Adapter for fast-crud pages backed by the standard model endpoints. */
export function modelRequests(model: string, pageParams: Record<string, unknown> = {}) {
  return {
    pageRequest: (query: UserPageQuery) => basePage(model, { ...query, ...pageParams }),
    addRequest: ({ form }: { form: Record<string, unknown> }) => baseAdd(model, form),
    editRequest: ({ form }: { form: Record<string, unknown> }) => baseEdit(model, form),
    delRequest: ({ row }: { row: { _id: string } }) => baseDel(model, row._id)
  }
}
