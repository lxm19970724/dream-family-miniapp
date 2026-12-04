import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// 三端统一：@ → src；SCSS 自动注入令牌与 mixin。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        charset: false,
        additionalData: `
          @import "@/assets/scss/_tokens.scss";
          @import "@/assets/scss/_mixins.scss";
        `,
      },
    },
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
