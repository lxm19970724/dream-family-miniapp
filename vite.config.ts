import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// 三端统一：@ → src；SCSS 自动注入令牌与 mixin。
// 用 import.meta.url 解析路径，避免 __dirname（Vite future configLoader:'native' 下不支持）。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        charset: false,
        additionalData: `
          @use "@/assets/scss/_tokens.scss" as *;
          @use "@/assets/scss/_mixins.scss" as *;
        `,
      },
    },
  },
  build: {
    // MapLibre GL 约 1.1MB，已被 /map 页懒加载隔离、不进首屏；
    // 提高阈值以消除该已知大依赖的体积警告（并非异常膨胀）。
    chunkSizeWarningLimit: 1200,
  },
  // 对接后端 F:/javaProject/ninja3-family-manage（8081）；前端 /api 请求由代理转发，避免跨域。
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8081',
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8081',
        changeOrigin: true,
      },
    },
  },
})
