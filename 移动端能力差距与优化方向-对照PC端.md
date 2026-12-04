# 移动端能力差距与优化方向（对照 PC 端）

> 分析对象：移动端 `dream-family-miniapp`（Vue3 + Vite，H5 外壳）vs PC 端 `ninja3-family-manage`（Vue3 + Ant Design Vue，家族管理后台）
> 后端：`F:/javaProject/ninja3-family-manage`，权限权威在 `AccessControl.java` / `PermissionService.java`，两端共用 `127.0.0.1:8081`
> 分析日期：2026-12-04　｜　视角：移动产品经理（结论先行 · 步骤落地 · 风险先知）

> **⚠️ 定位修正（用户 2026-12-04 明确）——以下结论优先于全文：**
> 移动端 = 家族内部工具，**仅** leader/vice/elder（家族管理）与 member（普通成员）登录使用；
> 账号分发、租户建档任命（leader-appoint / admin 角色）及相关管理**全部在 PC 端完成**，dev 与分发账号也不进移动端。
> 据此，**原 §1.2「补齐 can() 两层拦截」与 §1.3「给 admin 补建档页/引导页」两条建议作废**，修正见文末 §六。

---

## 〇、一句话结论

移动端是**「成员自助 + 轻管理」外壳**，不是 PC 端的全量搬移：成员侧功能基本齐全，管理侧大面积留白。真正需要补齐的不是"把所有 PC 页面搬上手机"，而是三类：

1. **权限口径不一致（必改）**——移动端 `can()` 比 PC 端少两层运行时拦截，且 `admin` 在移动端是空壳；
2. **高频轻管理场景缺失（建议改）**——审批、内容管理、加分申请状态回看；
3. **悬空能力未接线（建议改）**——service 已封装但无页面调用的几个接口。

**红线：不改后端权限矩阵。** 后端是权威，历史上已经因为"为了让移动端能用而改后端权限"踩过坑（v11 已回滚）。移动端缺功能应通过"复用后端已有接口 + 前端对齐权限"解决。

---

## 一、权限专项（最高优先级，用户重点关注）

### 1.1 权限矩阵本身：两端已对齐 ✅

两端 `ACCESS` 表的**角色—页面映射完全一致**（后端 `AccessControl.java` 为权威）：

| 页面/权限 | admin | leader | vice | elder | member |
|---|:---:|:---:|:---:|:---:|:---:|
| leader-appoint | ✅ | — | — | — | — |
| dashboard / members / changes / abyss / records | — | ✅ | ✅ | ✅ | — |
| points / rules / rewards / redemptions / content | — | ✅ | ✅ | ✅ | — |
| subscription / settings / audit | — | ✅ | ✅ | — | — |
| my-overview / my-records / my-points / my-shop / my-requests / my-notices / my-team | — | — | — | — | ✅ |
| my-moments / my-profile / mobile | — | ✅ | ✅ | ✅ | ✅ |

**结论**：矩阵层面无需改动。问题出在矩阵的**运行时判定**和**页面覆盖**上。

### 1.2 差异 A（必改）：移动端 `can()` 少了两层拦截

- PC 端 `can()` = ① 角色矩阵 → ② **分发账号拦截**（`distributedAccounts` 命中则积分/兑换类一律 false）→ ③ **兑换权限开关**（`pointRoles` 决定 leader/vice/elder 能否用 rewards/redemptions）。
- 移动端 `can()` = 仅 ① 角色矩阵（`src/stores/session.ts:37-40`）。

后果分两层看：

| 层面 | 影响 | 严重度 |
|---|---|---|
| 数据安全 | 后端 `PermissionService` 仍是权威，越权请求会 403，**不构成数据泄露** | 低 |
| 体验/一致性 | 分发账号登录移动端会看到本不该有的积分/兑换入口；家族关掉了某角色的兑换权限，移动端照常显示入口，点了才报错 | 中 |

**关键障碍**：移动端 `Tenant` 类型和 `adaptTenant()`（`src/api/adapters.ts:151`）**根本没有 `permissions` 字段**，`src/api/data.ts` 只拉 `/tenant` 不拉 `/tenant/config`。也就是说，前端目前**拿不到** `distributedAccounts` / `pointRoles`，想对齐也无从判起。

**修复路径（不改后端）**：
1. 后端 `/tenant` 或 `/auth/me` 响应里已有权限配置则透出即可；若确实没有，需在后端**仅补一个只读配置的出参**（不涉及权限判定逻辑，不属于"改权限矩阵"）。
   - 需先核实后端 `/tenant` 返回体是否含 `config.permissions`；历史上的 `tenant/config` 接口存在 `GET /tenant/config`。
2. 移动端 `Tenant` 类型 + `adaptTenant()` 补 `permissions` 字段。
3. `session.ts` 的 `can()` 按 PC 端逻辑补齐 ②③ 两层（照抄 PC `session.ts:44-59`，常量定义复用）。
4. 注意：补齐后管理角色在移动端将**看不到** `shop`/`requests`（外壳页）——这与 PC 口径一致，但会改变现有 TabBar 结构，需同步评估。

### 1.3 差异 B（必改）：`admin` 在移动端是空壳

- `ACCESS.admin`（移动端）= `leader-appoint` + 5 个外壳页 `home/shop/requests/profile/moments`。
- 移动端**没有 `/leader-appoint` 路由**，其余 5 个是空壳外壳；首页/我的页的 10 个入口全部被 `can()` 过滤为空。
- 实际表现：租户管理员登录后 TabBar 只剩「首页｜我的」，两页几乎无内容，`homePathOf()` 固定返回 `/home`。

**三个处置选项（需产品决策）**：

| 选项 | 做法 | 适用场景 |
|---|---|---|
| A. 明确不支持 | `admin` 登录时给出"家族建档请在 PC 端操作"提示，或引导页 | 移动端定位严格为成员/家族内部使用 |
| B. 补轻管理页 | 把 `leader-appoint` 的成员建档/身份任命做移动版 | 管理员需要移动建档（高频） |
| C. 维持现状 | 空壳但不报错 | 不推荐，用户会困惑 |

### 1.4 差异 C（必改）：外壳 pageId 造成"隐藏可达"

- 路由守卫按 `meta.pageId` 放行：`/shop` 用 `shop`、`/requests` 用 `requests`（外壳 ID，leader/vice/elder 都有）。
- TabBar 显隐按 `require` 过滤：商城 tab 用 `my-shop`、申请 tab 用 `my-requests`（管理角色没有）。
- 结果：**管理角色直接输 URL 能进 `/shop`、`/requests`，但 TabBar 不显示入口**——守卫口径与导航口径不一致。
- 另外移动端 `PageId` 含 `redemptions` 但无 `approvals`，PC 端相反；`my-map`、`accounts` 等 ID 无任何路由/权限使用。

**建议**：统一 pageId 口径——外壳 ID 只做容器，页面实际权限应绑定业务 ID（如 `/shop` 用 `my-shop`），或明确文档说明外壳放行的产品意图。

### 1.5 差异 D（建议改）：数据加载未按角色裁剪

- PC 端 `api/loader.ts` 有 `TASKS_BY_ROLE`，member 只拉 9 类数据，跳过 members/ledger/audit 等管理接口，避免 403 噪音。
- 移动端 `loadAllData(state, _role)`（`/src/api/data.ts:30`）的 `role` 参数**未使用**，所有角色无差别拉 8 个接口。
- 影响：管理角色/分发账号登录会产生 404/403 请求（`safe()` 吞错所以用户无感），但日志噪音、首屏耗时、越权探测痕迹都在。
- 建议：按角色裁剪请求，与 PC 端 `TASKS_BY_ROLE` 对齐。

---

## 二、功能缺口清单（PC 有、移动无）

### 2.1 家族管理侧（完全无页面、无 API）

| PC 功能 | pageId | 移动端现状 | 移动化建议 |
|---|---|---|---|
| 数据总览（地图+地区排行） | dashboard | 仅 `/map` 省级聚合，无 KPI 总览 | P2 留 PC |
| 成员管理（建档/任命/称号/族长转让/Excel 差异导入/缺勤预警） | members | 无 | P2 重表格操作，留 PC |
| 成员变动记录 | changes | 无 | P2 留 PC |
| 深渊排班（队伍 CRUD/成员分配/设队长发公告） | abyss | `/abyss` 是战报只读，`/team` 明确不可排班 | P2 穿梭框重操作，留 PC |
| 战报导入 / 结算 | records | 无 | P2 留 PC |
| 积分规则配置（v2 结构化规则 + dry-run 试算） | rules | 无 | P1 可先做**只读查看** |
| 兑换物品管理（商品 CRUD/上下架） | rewards | 仅商城只读 + 提交兑换 | P2 留 PC |
| 订阅与续费 | subscription | 无 | P2 低频，留 PC |
| 家族设置（12 项阈值） | settings | 无 | P2 留 PC |
| 权限与审计 | audit | 无 | P2 留 PC |
| 族长任命/建档 | leader-appoint | 无 | 见 §1.3 决策 |

### 2.2 高频轻管理（建议移动化，后端接口齐全）

| PC 功能 | 后端接口 | 移动端现状 | 建议 |
|---|---|---|---|
| **审批管理**（加分申请/减分申诉/管理员调整申诉/兑换申请，四合一） | `/point-applications/{id}/review`、`/point-deductions/{id}/review`、`/point-ledger/appeals/{id}/review`、`/redemptions/{id}/review` | 仅 `points-admin.vue` 做了加分申请审核；**兑换审批、两类申诉审核全无页面**（`reviewRedemption` 只封装未调用） | **P1 必补**：审批中心是管理角色手机上最高频的动作 |
| **公告发布 / 置顶 / 动态审核** | `POST /announcements`、`PATCH /announcements/{id}/pin`、`POST /moments/{id}/moderate` | service 已封装（`src/services/content.ts`），**无页面调用** | **P1 必补**：紧急公告/动态审核适合移动处理 |
| **加分申请状态回看** | `GET /me/point-applications` | 成员提交后看不到申请列表与状态（PC 有） | **P1**：`points.vue` 增加"我的申请"分段 |
| 全员兑换审批列表 | `GET /redemptions` | 无 | P1，随审批中心一起做 |

### 2.3 成员侧（基本齐全，2 处小缺口）

- ✅ 已有：我的积分流水、申请加分（选加分项+凭证）、减分项/管理员减分申诉、我的战报（近 6 期趋势）、全员战报、兑换商城、我的申请、家族公告、家族动态（发布/点赞/评论）、我的队伍（只读）、成员分布（省级）、个人中心（头像/地区）。
- ⚠️ 缺口 1：**申请加分后无状态回看**（见 2.2）。
- ⚠️ 缺口 2：申诉弹窗未传凭证图（`appealLedger` 的附件参数 UI 未接），PC 支持 ≤3 张凭证图。
- ⚠️ 缺口 3：移动端 `map.vue` 只有省级聚合（`getGeoStats(1)`），PC `my-overview` 有完整 KPI（成员数/地域填充率）；属可接受差异。

### 2.4 悬空能力（service 已封装、无页面调用）

`publishAnnouncement`、`togglePinned`、`reviewMoment`、`reviewRedemption`（`services/content.ts` / `services/redemptions.ts`）——这些是 §2.2 的 workaround 基础，接页面即可，无需新写接口。

---

## 三、优化方向（按优先级，明确必改/建议改）

### P0 · 必改（权限与一致性，涉及生产安全口径）

1. **补齐 `can()` 的运行时两层拦截**（§1.2）
   - 前置：确认 `/tenant` 或 `/auth/me` 是否下发 `permissions`；缺失则需后端**只读出参**支持（不改判定逻辑）。
   - 改动：`Tenant` 类型 + `adaptTenant()` + `can()` + `loadAllData` 拉取配置。
   - 适配场景：分发账号登录、家族关闭某角色兑换权限时入口正确隐藏。
   - 回归重点：补齐后管理角色 TabBar 会变化，需全角色走查。

2. **消除 `admin` 空壳**（§1.3）——先做产品决策 A/B/C，再落地；推荐 A（明确引导 PC）。

3. **统一 pageId 口径**（§1.4）——外壳 ID 与业务 ID 的放行/显隐一致性。

### P1 · 建议改（高频场景，ROI 最高）

4. **审批中心**（复用 4 个 review 接口 + `GET /redemptions`）：四 tab（加分申请/减分申诉/管理员调整申诉/兑换申请），通过/驳回（驳回原因必填），凭证图预览。入口：`points-admin` 页新增 tab 或 TabBar 管理角色新增"审批"。
   - 参考依据：PC `views/approvals/index.vue` 的交互与状态机。
   - 适配场景：管理者不在电脑前时处理待办；配合首页 KPI 红点。

5. **内容轻管理**：公告发布/置顶 + 动态审核，接已有 service。
   - 适配场景：群里发现违规动态，随手隐藏；临时发公告。

6. **我的申请状态回看**：`points.vue` 增加分段，调 `/me/point-applications`；申诉补凭证图上传。

7. **数据加载按角色裁剪**（§1.5），对齐 PC `TASKS_BY_ROLE`。

### P2 · 可选（重操作，不建议移动化）

成员建档/Excel 差异导入、深渊排班穿梭框、战报导入结算、积分规则 v2 向导、商品上下架、订阅续费、阈值配置、审计日志——这些是**宽表格 / 多步向导 / 低频配置**，手机端体验差，建议明确"请在 PC 端操作"的引导，而非硬搬。

---

## 四、风险与实施注意

- **不改后端权限矩阵**：`AccessControl.java` 的角色映射、`appointableRoles()` 已与两端对齐，任何"为移动端让路"的扩权都会重演 v11 回滚。若确需后端配合，仅限"只读配置出参"，且需走评审。
- **后端权威兜底**：前端权限过滤只是体验层，真正拦截在 `PermissionService`；因此 §1.2 属于"体验一致性"问题而非"安全漏洞"，排期可按体验问题处理。
- **回归风险点**：补齐 `can()` 会改变管理角色可见的 TabBar/入口；v6 日志已记录"浅色页头 + `#right` 插槽白字改深色"是全局回归点，新增页面沿袭。
- **分发账号名单**：历史 v10/v11 记录种子数据含 `429108139` / `dev@xingyuan`，验证权限修复时需用这类账号专项测试。

## 五、交付前自查清单（后续实施时用）

- [ ] 错别字、入口文案与 PC 端一致
- [ ] 全角色（admin/leader/vice/elder/member）+ 分发账号 + 关闭兑换权限场景走查
- [ ] 新增页沿用 `MiniHeader` 浅色页头，`#right` 插槽文字用深色令牌
- [ ] TabBar 权限过滤后左右对称、发布按钮可见性正确
- [ ] 390×844 手机 + 820×1180 平板两档适配
- [ ] 写操作 service 的 `can()` 守卫与路由守卫口径一致

---

## 六、定位修正后的最终修改清单（以此为准）

> 用户明确：移动端仅家族内部使用，登录角色 = leader / vice / elder / member；
> admin、dev、分发账号相关全部在 PC 端。本节覆盖并修正前文建议。

### 6.1 权限模型改造（4 项 · ✅ 已实施 2026-12-04）

| # | 修改项 | 文件 | 具体动作 | 级别 |
|---|---|---|---|---|
| 1 | 收紧角色白名单 | `types/index.ts`、`stores/session.ts` | `Role` 收窄为 `FamilyRole`（leader/vice/elder/member）；`ACCESS` 删除 dev/admin 键；`can()` 简化为单层角色矩阵即可——**不再需要** distributedAccounts / pointRoles 两层（分发账号和租户配置都在 PC，移动端数据源拿不到也不需要） | 必改 |
| 2 | 登录角色拦截 | `stores/session.ts` 的 `login()`/`restoreSession()` | 后端返回 role 为 admin/dev/其他时，前端直接拒绝并提示「该账号请使用 PC 端」，同时 `clearToken()`、不加载数据——即使拿到 token 也进不来 | 必改 |
| 3 | 路由兜底拦截 | `router/guard.ts` | 守卫增加角色白名单判断（纵深防御，防止 token 恢复绕过）；无权限统一回 `/home`，成员误入管理页按 pageId 过滤 | 必改 |
| 4 | 清理死 pageId | `types/index.ts` 的 `PageId` | 移除移动端永不使用的 dev-* / leader-appoint / admin-home / admin-settings / accounts / my-map / redemptions；管理角色 `abyss`/`points` 保留。统一 `/shop`/`/requests` 路由守卫口径（见 §1.4） | 建议改 |

**为什么第 1 项反而变简单了**：上一版担心的"分发账号绕过"在移动端不成立——分发账号和兑换权限配置是 PC 端概念，移动端登录者只有家族四类角色，单层 `can()` 与后端 `AccessControl` 对这四类角色的判定一致，后端 403 继续兜底。

### 6.2 功能缺口（按新定位重排优先级 · ✅ 5–8 项已实施）

| # | 修改项 | 依据 | 级别 |
|---|---|---|---|
| 5 | **审批中心**（加分申请/兑换审批/减分申诉/管理员调整申诉） | 家族管理是移动端主角，审核是最高频动作；后端 4 个 review 接口齐全，`reviewRedemption` 已封装未接线 | ✅ 已完成（P1） |
| 6 | **公告发布 / 动态治理** | service 已封装无页面；家族管理在手机上发紧急公告、治理动态合理 | ✅ 已完成（P1） |
| 7 | **申请加分状态回看** + 申诉凭证图 | 成员侧 `/me/point-applications` 后端有，前端未调；成员提交后看不到状态 | ✅ 已完成（P1） |
| 8 | 数据加载按角色裁剪 | `loadAllData` 的 role 参数未用；家族管理不应拉 `/me/redemptions` 等成员侧接口 | ✅ 已完成（P2） |
| 9 | 成员建档/任命、深渊排班、战报导入结算、规则向导、商品上下架、订阅/阈值/审计 | 这些是账号分发/租户配置/重表格操作，**明确留 PC**，移动端不做 | 不做（维持） |

**实施要点与后端契约约束（重要）**：

- 审批中心为独立页 `/approvals.vue`，四 tab 复用后端 `points` / `redemptions` 权限；路由 `pageId` 用 `points`（家族管理三角色共有），成员无入口、输 URL 被守卫拦回首页。驳回原因必填，凭证图可点开预览。
- 兑换审批是**两步状态机**：`pending → approved(待发放) → fulfilled`，且仅 pending 可驳回、驳回必须带原因。因此列表同时拉 pending + approved 两态，按钮按状态切换；积分在成员提交时已扣除，「通过」只推进状态，发放后才完成订单。
- 动态"审核"后端真实语义是 `moderate(id, approved)`：`approved=false` 加隐藏前缀并清空图片，`approved=true` 实为点赞、并非恢复。因此移动端只提供「隐藏」操作，不提供伪「审核通过」，避免误操作。此限制已在页面提示中说明。
- 申诉凭证图只对「管理员手动减分流水」开放：后端 `LedgerAppealReq` 有 `attachments`，而减分项申诉 `PointAppealReq` 只有 `reason`（无凭证字段）。图片走 `/me/point-applications/images` 上传（2MB / 张，最多 3 张），与加分申请共用端点。
- 数据裁剪后管理角色不再请求 `/reward-items`、`/me/redemptions`、`/region/tree`，相应全局 state 置空；审批数据由页面按需加载，不进全局 store。构建验证：`vue-tsc` 零错误 + Vite 2.30s。

### 6.3 产品决策（已定案并实施）

- **admin 登录移动端**：采用「直接拒绝并提示去 PC端」，同时清除已写入的 JWT，不加载任何业务数据。未采用「放行显示引导页」方案。

### 6.4 底部导航最终形态（用户追加，已实施）

| Tab | 家族管理（leader/vice/elder） | 普通成员（member） |
|---|---|---|
| 首页 | `/home` 首页 | `/home` 首页 |
| 战报 | `/records`，页内可切「我的战报 / 全员战报」（`/abyss`） | `/records`，仅「我的战报」，无切换、权限上也进不了 `/abyss` |
| 积分 | `/points-admin`：加减分 / 审核 / 流水 + 审批中心入口 | `/points`：本人积分流水 + 物品兑换 / 我的申请入口 |
| 我的 | `/profile` | `/profile` |

- 移除原底部独立的「商城」「申请」Tab，统一由「积分」Tab 承载，底部固定 4 Tab + 中间发布按钮。
- `TabBar.vue` 的 `require` 改为 `PageId[]` 任一匹配；`managerPath` 按 `can('points')` 动态落点；`ACTIVE_NAMES` 保证子页跳转后所属 Tab 仍高亮。
- **权限矩阵本身未改动**，只是同一权限内的入口重组；后端仍是最终权威。
