/** 小程序端 H5 入口：纯 Vue3 + vue-router，零 antd / gsap 依赖 */
import { createApp } from 'vue'
import '@/assets/scss/index.scss'
import App from './App.vue'
import router from './router'

const app = createApp(App)
app.use(router)
app.mount('#app')
