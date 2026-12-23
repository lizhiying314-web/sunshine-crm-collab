# CODEX_DESIGN_BRIEF.md — 给 Codex 最新模型的视觉设计升级简报

> **使用方法（给李志颖）**：
> 当你用 Codex 客户端打开本项目文件夹 `sunshine-crm-collab` 后，直接把下方【一键发送给 Codex 的视觉设计指令】复制粘贴给 Codex 最新模型即可！全站底层业务逻辑与 CSS 变量都已经为你彻底解耦完毕。

---

## 👇 一键复制下方整段指令发给 Codex 最新模型 👇

```text
请先阅读项目根目录下的 AGENTS.md、docs/MODULE_LOGIC_SPECS.md，并重点检视以下核心文件：
- 全局设计变量与基础组件：src/styles/tokens.css、src/styles/base.css
- 整体 CRM 框架壳层：src/core/AppShell.vue、src/core/TeamProgressDrawer.vue、src/core/ModuleBlueprintWorkspace.vue
- 我个人负责的完整业务模块：src/modules/06-customers/CustomersModule.vue、src/modules/06-customers/CompanyDetailDrawer.vue

请发挥你最新的企业级 B2B SaaS 审美与精细化排版能力（对标 Attio / Linear / Stripe Dashboard 的清爽呼吸感，同时贴合 SUNSHINE 国际再生金属与塑料交易平台的暖阳橙 #ED6D1E + 严谨专业质感），为我们这套 7 人协作 CRM 平台做一次高水准的全局视觉设计升级：

1. 【设计语言与视觉基调】
   - 保留左上角官方透明高清 `public/sunshine-logo.png` 品牌标识（严禁替换成普通文字或虚构 SVG）；
   - 保持清爽耐看的浅色企业级工作画布（拒绝大面积压抑黑底、拒绝廉价花哨霓虹渐变或模糊毛玻璃），通过细腻的字重层级、恰到好处的卡片留白、精致的 1px 边框层次、克制的暖阳橙主操作与青绿语义状态色，让高密度外贸 CRM 数据一眼可读、久看不累；
   - 所有数字、日期、金额、倒计时天数统一保持 `tabular-nums` 等宽对齐。

2. 【重点精雕区域】
   - 整体框架（AppShell）：打磨顶部通栏（品牌区、⌘K 全局搜索框与下拉结果面板、7人协作进度胶囊、岗位视角切换器）与左侧 01~07 模块导航栏（清晰区分已完成模块与待接入任务舱的精致状态指示）；
   - 06 公司客户主工作台（CustomersModule）：优化「公司档案与归属（我的客户/所有客户/公海认领/黑名单）」的筛选工具栏与高密度数据表格（让公司信息、认证/店铺双状态徽章、五档会员标签、S/A/B/C 信用评估徽章、双时间戳对比与行操作按钮排布得极其舒展高级）；打磨「创建公司客群」的左筛选预览 + 右保存派单双栏布局，以及「我的客群」批次卡片与三色进度条质感；
   - 公司 360 深度档案抽屉（CompanyDetailDrawer）：精雕顶部固定跟进摘要卡（4宫格核心指标 + 阻碍点 + 工作台联动任务条）与下方 6 大业务标签页（统一时间线、8节点全链路与双市场动态、三维度分离的 AI 背调信用评估台、商机步进器与多期会员成果表）；
   - 其余 6 位同事的 AI 模块任务舱（ModuleBlueprintWorkspace）与 7人进度总控抽屉（TeamProgressDrawer）：让任务说明卡、实时共享数据联调预览与代码提示词框像现代开发者门户一样清晰美观，并确保 `src/styles/base.css` 中的 `.crm-card / .crm-btn / .crm-badge / .crm-table` 原子样式升级后，其他 6 位同事后续生成的模块能自动继承这套高级视觉！

3. 【绝对不可触碰的业务逻辑红线】
   - 严禁删除或简化 `src/shared/` 与 `src/modules/06-customers/` 中已梳理好的任何业务字段、筛选逻辑、状态枚举、交互弹窗或提示文案（包括：我的客户公海认领、未认证先建档、认证与店铺独立状态及跳转现有平台审核入口、最近联系 vs 最近有效沟通双时间戳、客群派单沿用已有未结任务、信用评估 S/A/B/C 与活跃度/付费意向三者分离、同步异常保护、黑名单拦截等）；
   - 严禁破坏 `src/modules/01~07` 的 7 人物理目录隔离结构；
   - 保证 1440×900 与 1280×800 分辨率下零页面级横向溢出（宽表格在自身容器内平滑滚动）。

完成后请运行 `npm run build` 确保零编译报错，并在本地浏览器实测切换模块、全局搜索、客群筛选派单与打开公司 360 抽屉的全部 6 个标签页！
```
