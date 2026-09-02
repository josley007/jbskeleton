import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'

import { createHtmlPlugin } from 'vite-plugin-html'

process.env = { ...process.env, ...loadEnv(process.env.NODE_ENV || 'production', process.cwd()) };

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_APP_BASE_URL,
  plugins: [
    vue(),
    vueJsx(),
    createHtmlPlugin({
      minify: true,
      inject: {
        data: {
          title: process.env.VITE_APP_TITLE
        }
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    rollupOptions: {
      output: {
        // 只把「没有别的库依赖它们」的重量级叶子库单独拆出来（表格导出相关），
        // 首屏不会加载它们。刻意不去拆 vue / element-plus / fast-crud ——
        // fast-crud 的 ui-element 包着 element-plus，硬拆容易踩到初始化顺序问题。
        manualChunks: {
          'vendor-sheet': ['xlsx', 'exceljs'],
          'vendor-json-view': ['vue-json-pretty']
        }
      }
    }
  },
  css: {
    preprocessorOptions: {
      less: {
        javascriptEnabled: true,
        additionalData: `@import "@/assets/styles/variables.less";`
      }
    }
  }
})
