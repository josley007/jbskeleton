import request from './index'

interface Update { type:'delta'|'reset'|'tool'; text?:string }

export async function sendChatMessage<T>(url:string, data:unknown, onUpdate:(update:Update)=>void): Promise<T> {
  const response = await request<ReadableStream<Uint8Array> | T>({
    url, method:'post', data, headers:{Accept:'application/x-ndjson'},
    adapter:'fetch', responseType:'stream', timeout:150000, silent:true,
  })
  // A replay of an already committed request returns the normal JSON response.
  if (!(response instanceof ReadableStream)) return response
  const reader = response.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const {value, done} = await reader.read()
      buffer += decoder.decode(value, {stream:!done})
      let end: number
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0,end)
        buffer = buffer.slice(end+1)
        if (!line.trim()) continue
        const packet = JSON.parse(line)
        if (packet.type === 'done') return packet.data as T
        if (packet.type === 'error') throw new Error(packet.message)
        if (packet.type === 'delta' || packet.type === 'reset' || packet.type === 'tool') onUpdate(packet)
      }
      if (done) throw new Error('回复连接已中断，请重试')
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
