import request from '@/plugin/request'

export interface RecordField {
  key: string
  label: string
  kind?: 'text' | 'textarea' | 'select' | 'number' | 'date' | 'attachments'
  options?: { label: string; value: string }[]
  required?: boolean
}

export interface Attachment {
  name: string
  path: string
  type: string
  size: number
}
export interface DraftAttachment extends Attachment {
  file?: File
}

export function displayField(field: RecordField, value: unknown) {
  if (value == null || value === '') return '—'
  if (field.kind === 'select') return field.options?.find(option => option.value === value)?.label ?? String(value)
  return String(value)
}

export function writeField(field: RecordField, value: string) {
  if (field.kind === 'number') return value === '' ? null : Number(value)
  return value
}

export function attachmentUrl(path: string) {
  // Local uploads are stored as extension/month/filename, relative to /public.
  if (!path || path.split('/').some(part => !part || part === '.' || part === '..')) return ''
  const base = import.meta.env.VITE_APP_BASE_API || ''
  return base.replace(/\/$/, '') + '/public/' + path.split('/').map(encodeURIComponent).join('/')
}

export async function uploadAttachment(item: DraftAttachment) {
  if (!item.path && item.file) {
    const data = new FormData()
    data.append('file', item.file)
    const path = await request<string>({ url: '/file', params: { asAttachment: 1 }, method: 'post', data, timeout: 120000,
      headers: { 'Content-Type': 'multipart/form-data' } })
    if (typeof path !== 'string' || !attachmentUrl(path)) throw new Error('未收到上传地址')
    item.path = path
  }
  return { name: item.name, path: item.path, type: item.type, size: item.size }
}
