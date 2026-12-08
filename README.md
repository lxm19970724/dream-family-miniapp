# dream-family-miniapp

家族管理系统的移动端 H5 应用（手机 / 平板自适应），纯 Vue 3 + Vite 单页应用。供家族成员与家族管理角色在移动端使用：战报、积分、兑换、动态、审批、成员分布地图等。

## 技术栈

| 层面 | 选型 |
| --- | --- |
| 框架 | Vue 3（`<script setup lang="ts">`） |
| 构建 | Vite 8 + TypeScript 6 + vue-tsc |
| 路由 | vue-router 5（History 模式，动态 import 懒加载） |
| 状态 | 自研轻量 store（`reactive` 单例，位于 `src/stores/`） |
| 样式 | SCSS（`src/assets/scss/` 统一管理令牌、mixins、reset） |
| 地图 | MapLibre GL JS（行政区 choropleth，边界数据来自后端自有 GeoJSON） |
| HTTP | 原生 `fetch` 封装，JWT 自动注入、统一响应解包 |

无 UI 组件库、无动画库依赖。

## 环境要求

- Node.js 20.19+ / 22.12+（Vite 8 要求）
- npm

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器（默认 http://localhost:5173）
npm run dev

# 3. 类型检查 + 生产构建，产物输出到 dist/
npm run build

# 4. 本地预览构建产物
npm run preview
```

页面为纯前端，数据全部来自后端 API。开发 / 预览时 Vite 会把 `/api` 代理到本地后端 `http://127.0.0.1:8081`（见 `vite.config.ts`），因此**需要先启动后端服务**，否则接口会报「无法连接服务器，请确认后端服务已启动（8081）」。部署时由网关 / Nginx 将 `/api` 转发到后端。

## 功能页面

路由定义在 `src/router/routes.ts`，页面位于 `src/views/<name>/index.vue`：

| 路径 | 页面 | 说明 |
| --- | --- | --- |
| `/login` | 登录 | 账号密码登录，JWT 由 API 层保存 |
| `/home` | 首页 | 公告轮播、快捷入口、动态首屏、下拉刷新 |
| `/shop` | 兑换商城 | 积分商品浏览、发起兑换 |
| `/requests` | 我的申请 | 兑换申请进度时间线 |
| `/points` | 我的积分 | 流水时间线、申请加分、扣分申诉 |
| `/records` | 我的战报 | 本期战绩、历史趋势、挑战历史 |
| `/moments` | 家族动态 | 图文发布、九宫格、点赞评论 |
| `/notices` | 家族公告 | 分类筛选、详情浮层 |
| `/profile` | 我的 | 资料卡、地区补录、头像上传 |
| `/team` | 深渊队伍 | 成员看本队；管理看全队并可增删改、分配成员、设队长 |
| `/map` | 成员分布 | 行政区下钻 choropleth，仅展示聚合人数 |
| `/abyss` | 深渊战报 | 家族管理视角：按期切换、搜索、参与筛选 |
| `/points-admin` | 积分管理 | 手动加减分、加分审核、全家族积分流水 |
| `/members` | 家族成员名册 | 只读：搜索 + 角色筛选 |
| `/approvals` | 审批中心 | 加分申请 / 兑换 / 减分申诉 / 管理员调整申诉 |
| `/content-admin` | 公告管理 | 公告发布、置顶 |

底部 TabBar（首页 / 战报 / 积分 / 我的）按权限动态显隐，部分页面 `hideTab: true` 以沉浸式展示。

## 权限与会话

- 移动端仅放行四类家族角色：`leader`（族长）、`vice`（副族长）、`elder`（长老）、`member`（成员）；`admin`/`dev` 账号只能在 PC 端登录。
- 登录后由后端 `/auth/me` 权威确定角色，`src/stores/session.ts` 的 `ACCESS` 表是前端页面权限事实源。
- 路由守卫 `src/router/guard.ts` 负责：JWT 恢复会话 → 未登录跳登录 → 按 `meta.pageId` 校验权限；`meta.pageId` 支持数组，表示「任一权限即可」。
- 前端权限仅作展示层过滤，真正的越权拦截由后端 `PermissionService`（403）兜底。

## 目录结构

```
src/
├── api/          # HTTP 封装、JWT/token、后端数据适配（adapters）
├── assets/scss/  # 令牌、mixins、reset、全局样式与动效
├── components/   # 通用 UI 组件（MiniHeader、TabBar、KpiCard、GeoMap 等）
├── composables/  # 全局 toast、快捷发布弹层状态
├── router/       # 路由表与权限守卫
├── services/     # 业务 API 封装（content / member / pointsAdmin / approvals …）
├── stores/       # 会话与演示数据 store
├── types/        # 共享类型定义
├── utils/        # 工具函数
├── views/<name>/index.vue  # 页面组件，每页独立目录
├── App.vue       # 根容器：路由出口、TabBar、快捷发布浮层、toast
└── main.ts       # 入口
```

## 与后端对接

- 本地后端工程：`F:/javaProject/ninja3-family-manage`，端口 `8081`。
- `src/api/http.ts` 封装请求：自动注入 JWT、解包 `{ code, data, message }`（`code=0` 直接返回 `data`），并对 401/403/地区未录全等业务错误派发全局事件。
- 地图边界与聚合人数分别来自后端 `/geo/map/{adcode}` 与 `/geo/stats`，不加载任何境外瓦片源，仅渲染聚合数据、不含成员精确坐标。

## 地图 worker

`GeoMap.vue` 使用复制到 `public/maplibre-gl-worker.mjs` 的自包含 worker（通过 `setWorkerUrl` 显式指定），以兼容 Vite 预打包后的根路径与子路径部署。若升级 maplibre-gl，需同步更新该文件。
