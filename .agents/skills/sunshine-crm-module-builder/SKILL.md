---
name: sunshine-crm-module-builder
description: SUNSHINE CRM 7人团队模块化协作专属开发技能。当团队成员（倩、黄、林、欣、肖、李、刘）要求开发、完善或联调各自负责的 CRM 一级模块（01 My工作台 ~ 07 平台管理）时必须调用本 Skill，确保 7 人并行提交 GitHub 零冲突、跨模块状态打通且 100% 符合 22 页产品规划与会议手写批注。
---

# SUNSHINE CRM 模块化开发技能 (`sunshine-crm-module-builder`)

欢迎使用 **SUNSHINE CRM 7人团队 AI 协作开发技能**！本仓库采用**「统一框架底座 + 7 模块物理隔离目录 + 跨模块共享状态总线」**架构。

在编写任何代码之前，请严格按以下 5 步执行：

---

## 第 1 步：确认当前负责的模块编号与物理隔离边界（零 Git 冲突铁律）

核对用户要开发的是以下 7 个模块中的哪一个，并**锁定唯一允许修改的专属文件夹**：

| 模块编号 | 模块名称 | 负责人 | 唯一允许新建/修改的专属目录 |
| :--- | :--- | :--- | :--- |
| `01` | **My工作台** | **陈倩倩（业务员）** | `src/modules/01-workbench/` |
| `02` | **数据看板** | **黄家宝（组长）** | `src/modules/02-dashboard/` |
| `03` | **邮件** | **单林涛（业务员）** | `src/modules/03-email/` |
| `04` | **客户查重** | **吴欣华（业务员）** | `src/modules/04-dedup/` |
| `05` | **线索库** | **肖楠（业务员）** | `src/modules/05-leads/` |
| `06` | **公司客户** | **李志颖（业务员·框架总控）** | `src/modules/06-customers/` *(已完成标杆样板，可供参考)* |
| `07` | **平台管理** | **刘刚（总经理）** | `src/modules/07-admin/` |

### 严禁越界红线：
1. **绝对禁止修改** 其他 6 位同事的 `src/modules/0X-xxx/` 目录！
2. **禁止擅自修改** `src/core/`（全局顶栏与侧栏壳层）、`package.json` 或删改 `src/shared/types.ts` 中已有的共享字段（避免多人 `git push` 时产生合并冲突）。
3. 你可以在自己专属目录 `src/modules/0X-xxx/` 下自由拆分子组件（如 `components/*.vue`）、本地工具函数（`utils.ts`）或模块局部模拟数据（`localMock.ts`）。

---

## 第 2 步：读取本模块的权威业务逻辑与会议手写修订

动手写界面前，请务必读取以下 3 个文件：
1. 本模块专属目录内的 `module.meta.ts`（包含全部二级功能点 `subFeatures` 与会议手写修订 `handwrittenNotes`）；
2. `docs/MODULE_LOGIC_SPECS.md`（包含全平台跨模块口径、双计数原则、双时间戳规则、客群四数分离规则与前台官网映射）；
3. `src/modules/06-customers/CustomersModule.vue` 与 `src/shared/crmSharedStore.ts`（参考李志颖已完成的标准交互风格与 Store 调用方式）。

### 全平台必须遵守的 6 条跨模块核心业务铁律：
1. **双主档双计数，绝不相加**：`05 线索库` 按**人**去重计数；`06 公司客户` 按**家**去重计数（同一公司多联系人或多条逾期只计 1 家），线索人数不能与客户家数相加。
2. **两边分别都有「我的」与公海认领（会议手写修订）**：`05 线索库` 必须有「我的线索」（认领后跟进未转化客户）；`06 公司客户` 已有「我的客户」（在客户库认领并维护客户、联络、会员付费与状态）。未认领公海资料对普通销售须调用 `maskSensitiveText()` 脱敏，且 `auditor`（审核岗）不可认领。
3. **最近联系 vs 最近有效沟通双时间戳**：销售单向发信/未接通只更新 `lastContactAt`；只有客户作出实质回复才更新 `lastEffectiveCommAt` 及 `effectiveCommCount30d`。
4. **共用同一条未结日程任务**：`01 My工作台`、`05 线索库`、`06 公司客户` 共用 `store.state.tasks`。调用 `store.upsertSharedTask()` 时，同一对象同一事项若已有未结任务会自动沿用原任务；改期调用 `store.rescheduleTask()` 只改原任务不新建。
5. **同步异常保护与黑名单拦截**：`syncStatus === 'anomaly'` 的记录绝不能当成“从未登录/未发布/未联系”；`isBlacklisted === true` 的禁联企业及 `mailStatus === 'unsubscribed'` 的退订联系人在批量发信与派单时必须拦截排除。
6. **现有平台审核入口跳转（会议手写修订）**：企业认证与店铺上线审核流程留在现有 SUNSHINE 平台后台，CRM 负责独立展示认证状态（区分已提醒补件/客户已重交/审核通过）和店铺状态，并提供跳转现有平台后台审核页的链接按钮。

---

## 第 3 步：复用统一设计变量、标准组件库与跨模块交互能力

1. **标准组件库（开箱即用）**：请优先导入 `import { CrmPageHeader, CrmStatCard, CrmEmptyState } from '../../shared/ui'` 来构建模块顶部标题栏、核心数据卡片和空状态引导，并复用 `src/styles/tokens.css` 与 `src/styles/base.css` 中的通用原子类（`.crm-card`、`.crm-btn`、`.crm-btn-primary`、`.crm-btn-outline`、`.crm-btn-soft`、`.crm-input`、`.crm-select`、`.crm-badge-*`、`.crm-table`、`.tabular-nums`）。
2. **权限脱敏与总线脉冲**：
   - 判断某公司联系方式对当前用户是否需要脱敏，统一调用 `shouldMaskCompanyForUser(company, store.currentUser.value)` + `maskSensitiveText(val, shouldMask)`；
   - 判断是否允许写操作，调用 `canEditCompanyForUser(company, store.currentUser.value)`；
   - 当产生跨模块联动操作（如新建日程同步工作台、转化线索进客户库）时，调用 `store.pushBusEvent('你的模块', '目标模块', store.currentUser.value.name, '动作摘要')`。
3. **跨模块穿透**：在你的模块里凡是展示到具体公司客户的地方，给公司名称绑定 `@click="store.openCompanyDrawer(companyId)"`，即可一键滑出 `06 公司客户` 的 360 深度档案抽屉！
4. **角色权限响应**：使用 `store.currentUser.value`（可在顶部通栏随时切换 7 人真实视角及平台审核岗测试视角）动态响应不同岗位的可见范围与操作权限。

---

## 第 4 步：接入主视图并更新模块完成进度

1. 将你开发好的完整业务界面写入本模块入口文件（例如 `src/modules/01-workbench/WorkbenchModule.vue`，替换掉原有的 `<ModuleBlueprintWorkspace />` 占位引用）；
2. 打开本模块的 `module.meta.ts`，更新进度元数据，让全团队在测试环境顶部「7人协作进展」看板实时看到你的模块已点亮绿灯：
   ```ts
   status: 'completed', // 或 'in_progress'
   progressPercent: 100,
   lastUpdated: '2026-12-XX', // 更新为当天日期
   ```
   并将已完成的 `subFeatures` 子项标记 `done: true`。

---

## 第 5 步：本地构建自检与推送同步

每次修改完毕后，必须在项目根目录执行：
```bash
npm run build
```
确保 `vite build` 退出码为 `0`（无任何 Vue 模板语法、TypeScript 类型或导入路径错误），随后即可提交并 `git push` 到 GitHub 主仓库，线上测试环境网站将自动更新！
