import { beforeEach, describe, expect, it, vi } from 'vitest'
import request from '@/plugin/request'
import { attachmentUrl, displayField, uploadAttachment, writeField } from './fields'

vi.mock('@/plugin/request', () => ({ default: vi.fn() }))
beforeEach(() => vi.mocked(request).mockReset())

describe('整页字段', () => {
  it('保留零值，空数字保存为 null', () => {
    const field = { key: 'count', label: '数量', kind: 'number' } as const
    expect(writeField(field, '0')).toBe(0)
    expect(writeField(field, '')).toBeNull()
    expect(displayField(field, 0)).toBe('0')
  })
  it('显示选项名称，也能读取已停用的历史值', () => {
    const field = { key: 'kind', label: '分类', kind: 'select' as const, options: [{ label: '文档', value: 'doc' }] }
    expect(displayField(field, 'doc')).toBe('文档')
    expect(displayField(field, 'legacy')).toBe('legacy')
    expect(displayField(field, null)).toBe('—')
  })
})

describe('保存附件', () => {
  it('拒绝上级路径和站外地址', () => {
    expect(attachmentUrl('../secret')).toBe('')
    expect(attachmentUrl('https://example.com/test')).toBe('')
    expect(attachmentUrl('attachments/202601/a.bin')).toMatch(/\/public\/attachments\/202601\/a\.bin$/)
  })
  it('保存记录失败后重试复用同一个已上传文件', async () => {
    const file = new File(['text'], '说明.txt', { type: 'text/plain' })
    const item = { name: file.name, type: file.type, size: file.size, path: '', file }
    vi.mocked(request).mockResolvedValue('attachments/month/id.bin')
    const saved = await uploadAttachment(item)
    expect(await uploadAttachment(item)).toEqual(saved)
    expect(saved).not.toHaveProperty('file')
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('上传失败时保留本地文件供下一次保存', async () => {
    const file = new File(['a'], 'a.txt')
    const item = { name: file.name, type: file.type, size: 1, path: '', file }
    vi.mocked(request).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('attachments/month/id.bin')
    await expect(uploadAttachment(item)).rejects.toThrow('offline')
    expect(item.path).toBe('')
    expect((await uploadAttachment(item)).path).toBe('attachments/month/id.bin')
  })
})
