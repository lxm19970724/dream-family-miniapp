/** 小程序端 H5 路由（T01 地基；T04 将补齐 6 页完整交互） */
import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'Root', redirect: '/home' },
  { path: '/login', name: 'Login', component: () => import('@/views/login/index.vue'), meta: { hideTab: true } },
  { path: '/home', name: 'Home', component: () => import('@/views/home/index.vue'), meta: { pageId: 'home' } },
  // 守卫口径与 TabBar/入口一致：用业务 ID（my-shop/my-requests），
  // 管理角色不持成员侧权限，输 URL 也会被拦回首页。
  { path: '/shop', name: 'Shop', component: () => import('@/views/shop/index.vue'), meta: { pageId: 'my-shop' } },
  { path: '/requests', name: 'Requests', component: () => import('@/views/requests/index.vue'), meta: { pageId: 'my-requests' } },
  { path: '/profile', name: 'Profile', component: () => import('@/views/profile/index.vue'), meta: { pageId: 'profile' } },
  { path: '/moments', name: 'Moments', component: () => import('@/views/moments/index.vue'), meta: { hideTab: true, pageId: 'moments' } },
  { path: '/points', name: 'Points', component: () => import('@/views/points/index.vue'), meta: { pageId: 'my-points' } },
  { path: '/records', name: 'Records', component: () => import('@/views/records/index.vue'), meta: { pageId: ['my-records', 'records'] } },
  { path: '/abyss', name: 'Abyss', component: () => import('@/views/abyss/index.vue'), meta: { pageId: 'abyss' } },
  { path: '/points-admin', name: 'PointsAdmin', component: () => import('@/views/points-admin/index.vue'), meta: { pageId: 'points' } },
  { path: '/members', name: 'Members', component: () => import('@/views/members/index.vue'), meta: { pageId: 'members' } },
  // 审批中心 / 内容管理：复用后端 points / content 权限，家族管理三角色可见。
  { path: '/approvals', name: 'Approvals', component: () => import('@/views/approvals/index.vue'), meta: { hideTab: true, pageId: 'points' } },
  { path: '/content-admin', name: 'ContentAdmin', component: () => import('@/views/content-admin/index.vue'), meta: { hideTab: true, pageId: 'content' } },
  { path: '/notices', name: 'Notices', component: () => import('@/views/notices/index.vue'), meta: { hideTab: true, pageId: 'my-notices' } },
  // 队伍详情：成员走 my-team（仅本队），家族管理走 abyss（全家族队伍列表），与页面内角色分流一致
  { path: '/team', name: 'Team', component: () => import('@/views/team/index.vue'), meta: { hideTab: true, pageId: ['my-team', 'abyss'] } },
  // 成员分布：普通成员走 my-overview，家族管理（leader/vice/elder）走 members 权限
  { path: '/map', name: 'Map', component: () => import('@/views/map/index.vue'), meta: { hideTab: true, pageId: ['my-overview', 'members'] } },
  { path: '/:pathMatch(.*)*', redirect: '/home' },
]

export default routes
