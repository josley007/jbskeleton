/**
 * 「在线表格」(JbExcel) 里「选项来源 = 外部 API」功能依赖的两个工具。
 *
 * 说明：组件 OptionsInput.vue 一直在 `await import('@/libs/externalApi')` 这个模块，
 * 但仓库里从来没有它 —— 该功能在运行时必然抛错，同时也会让 `yarn build` 的类型检查失败。
 * 这里按组件的调用契约把它补上。
 */

export interface Option {
  label: string
  value: string
}

export interface ExternalApiRequestOptions {
  url: string
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: unknown
  /** 超时毫秒数，默认 15s */
  timeout?: number
}

/** 请求失败时返回的结构，组件通过 `response.error` 判断 */
export interface ExternalApiError {
  error: true
  message: string
  status?: number
}

/**
 * 请求一个外部接口。
 *
 * 刻意不走 `@/plugin/request` 的 axios 实例：那个实例会自动注入本系统的 JWT，
 * 把它带到第三方地址上去是不应该的。这里用原生 fetch，不带任何凭证。
 *
 * @returns 接口返回的数据；失败时返回 `{ error: true, message }`，不抛异常
 */
export async function externalApiRequest(
  options: ExternalApiRequestOptions
): Promise<any | ExternalApiError> {
  const { url, method = 'GET', headers = {}, body, timeout = 15000 } = options

  if (!url || !/^https?:\/\//i.test(url)) {
    return { error: true, message: '请填写以 http:// 或 https:// 开头的接口地址' }
  }

  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      signal: AbortSignal.timeout(timeout)
    })

    const text = await res.text()
    let data: any = text
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      // 不是 JSON 就原样返回文本，交给解析器代码处理
    }

    if (!res.ok) {
      return {
        error: true,
        status: res.status,
        message: `接口返回 ${res.status} ${res.statusText}`
      }
    }
    return data
  } catch (e: any) {
    const message =
      e?.name === 'TimeoutError'
        ? `请求超时（${timeout / 1000}s）`
        : e?.message || '请求失败，请检查地址是否可访问、对方是否允许跨域'
    return { error: true, message }
  }
}

/** 没写解析器时的兜底：从常见的字段名里猜 label / value */
function defaultParse(data: any): Option[] {
  let list: any = data
  if (!Array.isArray(list)) {
    list = data?.items ?? data?.data ?? data?.records ?? data?.list ?? data?.rows ?? []
  }
  if (!Array.isArray(list)) return []
  return list.map((item: any) => {
    if (item === null || typeof item !== 'object') {
      return { label: String(item), value: String(item) }
    }
    const label = item.label ?? item.name ?? item.title ?? item.text ?? item.value ?? item.id
    const value = item.value ?? item.id ?? item.uuid ?? item.code ?? item.key ?? label
    return { label: String(label ?? ''), value: String(value ?? '') }
  })
}

/**
 * 用用户写的解析器代码把接口响应转成选项列表。
 *
 * 解析器代码的契约（和组件里「示例代码」弹窗一致）：
 *   - `data`   ：接口返回的原始数据
 *   - `result` ：预置为 `[]`，代码里给它赋值或往里 push
 *
 * 注意：这段代码由配置表单的管理员编写，会在浏览器里执行（`new Function`）。
 * 它的信任级别等同于「能进后台配置表单的人」；不要把不受信任的解析器代码存进库里。
 */
export function parseApiResponse(data: any, parserCode?: string): Option[] {
  if (!parserCode || !parserCode.trim()) {
    return defaultParse(data)
  }

  let raw: any
  try {
    // eslint-disable-next-line no-new-func
    const run = new Function('data', `let result = [];\n${parserCode}\n;return result;`)
    raw = run(data)
  } catch (e: any) {
    throw new Error(`解析器代码执行出错: ${e?.message || e}`)
  }

  if (!Array.isArray(raw)) {
    throw new Error('解析器必须给 result 赋值成一个数组')
  }

  return raw
    .map((item: any) => {
      if (item === null || typeof item !== 'object') {
        return { label: String(item), value: String(item) }
      }
      return {
        label: String(item.label ?? item.name ?? ''),
        value: String(item.value ?? item.id ?? '')
      }
    })
    .filter((o: Option) => o.label !== '' || o.value !== '')
}

export default { externalApiRequest, parseApiResponse }
