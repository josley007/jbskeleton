import { defineStore } from 'pinia'
import { ref } from 'vue'

import router from '@/router';

import { dbGet, dbSet } from '@/libs/util.db'

import setting from '@/setting'

interface QueryObject {
  [key: string]: any
}

type Page = {
  meta: {
    cache?: boolean | null
    title: string
    depth?: number
    auth?: boolean | null
  }
  title?: string | null
  name: string
  path: string
  fullPath: string
  params?: QueryObject
  query?: QueryObject
}

export const usePageStore = defineStore('page', () => {
  // 可以在多页 tab 模式下显示的页面
  const pool = ref<Page[]>([])
  // 当前显示的多页面列表
  const opened = ref<Page[]>(setting.page.opened)
  // 已经加载多标签页数据 https://github.com/d2-projects/d2-admin/issues/201
  const openedLoaded = ref(false)
  // 当前页面
  const current = ref('')
  // 需要缓存的页面 name
  const keepAlive = ref<string[]>([])

  async function isLoaded() {
    if (openedLoaded.value) return Promise.resolve()
    return new Promise((resolve) => {
      const timer = setInterval(() => {
        if (openedLoaded.value) {
          resolve(clearInterval(timer))
        }
      }, 10)
    })
  }

  async function openedLoad() {
    // store 赋值
    const value: Page[] =
      dbGet({
        dbName: 'sys',
        path: 'page.opened',
        defaultValue: setting.page.opened,
        user: true
      }) || []
    // 在处理函数中进行数据优化 过滤掉现在已经失效的页签或者已经改变了信息的页签
    // 以 fullPath 字段为准
    // 如果页面过多的话可能需要优化算法
    // valid 有效列表 1, 1, 0, 1 => 有效, 有效, 失效, 有效
    const valid: number[] = []
    // 处理数据
    opened.value = value
      .map((opened) => {
        // 忽略首页
        if (opened.fullPath === '/index') {
          valid.push(1)
          return opened
        }
        // 尝试在所有的支持多标签页的页面里找到 name 匹配的页面
        const find = pool.value.find((item) => item.name === opened.name)
        // 记录有效或无效信息
        valid.push(find ? 1 : 0)
        // 返回合并后的数据 新的覆盖旧的
        // 新的数据中一般不会携带 params 和 query, 所以旧的参数会留存
        return {
          ...find,
          ...opened
        }
      })
      .filter((opened, index: number) => valid[index] === 1)
    openedLoaded.value = true
    keepAliveRefresh()
  }

  function opened2db() {
    dbSet({
      dbName: 'sys',
      path: 'page.opened',
      value: opened.value,
      user: true
    })
  }

  function setTitle({ title = '', fullPath = '' }) {
    // 更新页面列表某一项
    if (fullPath === '') {
      fullPath = current.value || ''
    }
    const _opened = opened.value
    const index = _opened.findIndex((item) => item.fullPath === fullPath)
    if (index < 0) return
    const page = _opened[index]
    page.title = title
    _opened.splice(index, 1, page)
    // 持久化
    opened2db()
  }

  function add({
    tag,
    params,
    query,
    fullPath
  }: {
    tag: Page
    params: QueryObject | null
    query: QueryObject | null
    fullPath: string | null
  }) {
    const newTag = JSON.parse(JSON.stringify(tag))
    newTag.params = params || newTag.params
    newTag.query = query || newTag.query
    newTag.fullPath = fullPath || newTag.fullPath
    opened.value.push(newTag)
    if (isKeepAlive(newTag)) {
      keepAlive.value.push(newTag.name)
    }
    opened2db()
  }

  function openedUpdate({ index, params, query, fullPath }: any) {
    const page = opened.value[index]
    page.params = params || page.params
    page.query = query || page.query
    page.fullPath = fullPath || page.fullPath
    opened.value.splice(index, 1, page)
    opened2db()
  }

  function open(
    { name, params, query, fullPath } = { name: '', params: {}, query: {}, fullPath: '' }
  ) {
    let pageOpenedIndex = 0
    const pageOpened = opened.value.find((page, index) => {
      const same = page.fullPath === fullPath
      pageOpenedIndex = same ? index : pageOpenedIndex
      return same
    })
    if (pageOpened) {
      openedUpdate({
        index: pageOpenedIndex,
        params,
        query,
        fullPath
      })
    } else {
      const page = pool.value.find((e) => e.name === name)
      if (page) {
        add({
          tag: page,
          params,
          query,
          fullPath
        })
      }
    }
    // set current
    current.value = fullPath
  }

  async function close(fullPath = current.value) {
    const index = opened.value.findIndex(page => page.fullPath === fullPath)
    if (index <= 0) return
    if (router.currentRoute.value.fullPath === fullPath) {
      const next = opened.value[index + 1] || opened.value[index - 1]
      if (await router.push(next.fullPath)) return
    }
    opened.value = opened.value.filter(page => page.fullPath !== fullPath)
    keepAliveRefresh()
    opened2db()
  }

  async function closeOther(fullPath: string) {
    if (!opened.value.some(page => page.fullPath === fullPath)) return
    if (router.currentRoute.value.fullPath !== fullPath && await router.push(fullPath)) return
    opened.value = opened.value.filter((page, index) => index === 0 || page.fullPath === fullPath)
    keepAliveRefresh()
    opened2db()
  }

  function closeAll() {
    if (opened.value.length) return closeOther(opened.value[0].fullPath)
  }

  function isKeepAlive(data: Page) {
    return data.meta.cache || false
  }

  function keepAliveRefresh() {
    keepAlive.value = opened.value.filter(isKeepAlive).map((e) => e.name)
  }

  function init(routes: any[]) {
    const _pool: Page[] = []
    const push = function (routes: any) {
      routes.forEach((route: any) => {
        if (route.children) {
          push(route.children)
        } else if (!route.hidden) {
          const { meta = {}, name = '', path = '' } = route
          _pool.push({
            meta,
            name,
            fullPath: path,
            title: meta.title || '',
            path: path,
            params: {},
            query: {}
          })
        }
      })
    }
    push(routes)
    pool.value = _pool
  }

  // update actions
  function openedValueUpdate(list: Page[]) {
    opened.value = list
    opened2db()
  }

  return {
    pool,
    opened,
    openedLoaded,
    current,
    keepAlive,
    openedLoad,
    setTitle,
    add,
    open,
    close,
    closeAll,
    closeOther,
    isLoaded,
    init,
    openedValueUpdate
  }
})
