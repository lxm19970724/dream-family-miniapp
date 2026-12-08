import { createRouter, createWebHistory } from 'vue-router'
import routes from './routes'
import { installGuard } from './guard'
import { notify } from '@/composables/toast'

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

/** 导航兜底：懒加载 chunk 失败（如发版后旧页面缓存）时提示用户重试，避免静默白屏 */
router.onError((error) => {
  console.error('[router] 导航失败：', error)
  notify('页面加载失败，请下拉刷新或稍后重试', 'error')
})

installGuard(router)

export default router
