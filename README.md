# SUNSHINE CRM — 7人模块化实时协作平台 & 测试环境

面向 **正阳信息 · SUNSHINE 国际再生资源交易平台 (`SUNSHINE V1.0.1`)** 打造的 7 人团队并行开发 CRM 基座与实时同步测试环境。

---

## 核心特性

1. **整体框架 + `06 公司客户` 全闭环落地（李志颖负责）**：
   - **全局顶部通栏**：SUNSHINE 官方品牌标识、`⌘K` 跨库全局搜索（同时检索线索与公司客户）、5 种岗位权限实时切换视角（销售/总控/主管/审核岗）、**7人协作进展实时总控抽屉**。
   - **`06 公司客户` 完整实现**：
     - **公司档案与归属**：支持 `我的客户` / `所有可见客户` / `公海客户（脱敏与一键认领至我的客户）` / `黑名单（整企禁联）`、未认证企业先行建档、列表勾选另存为固定客群。
     - **创建公司客群 & 我的客群追踪**：100% 还原规划稿高级筛选器、按公司主档去重、动态客群 vs 固定客群、批量续费邮件（自动拦截禁联与退订）、批量安排回访（自动沿用已有未结任务并实时同步至 `01 My工作台`）、批次快照进度复盘。
     - **公司 360 深度档案抽屉**：顶部固定摘要（严格区分`最近联系时间`与`最近有效沟通时间`）、统一时间线、企业平台动态（对接官网 `SUNSHINE Leads` 与 `Supply & Demand Market` 双市场 + **跳转现有平台审核后台入口**）、**AI 背调与信用评估**（S/A/B/C 人工复核确认，与活跃度、付费意向三者分离）、商机与五档会员周期使用成果核对、多联系人与关联集团管理、客户归属交接（未结日程同步移交）。
2. **其余 6 位同事零冲突「AI 模块任务舱」+ 仓库内置 Skill**：
   - `01 My工作台（倩）`、`02 数据看板（黄）`、`03 邮件（林）`、`04 客户查重（欣）`、`05 线索库（肖）`、`07 平台管理（刘）` 各自拥有独立物理目录 `src/modules/0X-xxx/`。
   - 未提交代码前展示清晰的业务规则清单、会议手写修订提示、跨模块共享数据实时沙盒与**一键复制专属 AI 开发指令**按钮。
   - 内置 `.agents/skills/sunshine-crm-module-builder/SKILL.md`，任何同事用 AI 打开仓库即可一键生成标准模块且绝不冲突。
3. **Codex 最新模型视觉升级就绪**：
   - 全局视觉 Token 已抽离至 `src/styles/tokens.css`，根目录备好 `CODEX_DESIGN_BRIEF.md` 供一键交给 Codex 升级视觉设计。
4. **GitHub 实时同步测试环境**：
   - 内置 `.github/workflows/deploy-pages.yml`，上传 GitHub 后开启 Pages（Source 选 `GitHub Actions`），7 人中任何人 `git push` 即自动更新线上测试网站。

---

## 本地启动与构建

```bash
npm install
npm run dev      # 启动本地实时预览测试环境 (http://localhost:5180)
npm run build    # TypeScript 与生产静态包构建自检
```

---

## 在线测试环境与仓库地址

- **实时测试环境网址（Push 后约 30 秒自动同步更新）**：https://lizhiying314-web.github.io/sunshine-crm-collab/
- **GitHub 协作主仓库**：https://github.com/lizhiying314-web/sunshine-crm-collab
- **团队 6 位同事 AI 接入指南**：请直接阅读 `docs/TEAM_AI_GUIDE.md`

```bash
# 同事日常一键拉取最新进度（Mac / Windows 通用）
npm run sync:pull

# 同事改完自己模块后一键检查并推送到线上测试网站
npm run sync:push
```
