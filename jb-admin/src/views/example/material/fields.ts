import type { RecordField } from '@/components/record/fields'

export const fields: RecordField[] = [
  { key: 'title', label: '标题', required: true },
  { key: 'desc', label: '正文', kind: 'textarea' },
  { key: 'attachments', label: '附件', kind: 'attachments' }
]
