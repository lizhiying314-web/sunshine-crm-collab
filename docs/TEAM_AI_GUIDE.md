# 给团队 6 位同事的 AI 协作极简指南（3 步填完自己的模块并实时同步）

大家好！李志颖已经把 **SUNSHINE CRM 的整体底座框架、跨模块共享数据层、以及 `06 公司客户` 完整样板** 搭建完毕并上传到了 GitHub。

为了让大家用各自的 AI（**Codex / Cursor / Claude Code / Antigravity**）开发时**最省事、风格自动统一、而且 7 个人同时提交代码绝不冲突**，仓库里已经为大家配好了 **专属隔离文件夹 + 内置 AI 开发技能 (`SKILL.md`) + 一键复制提示词**！

---

## 一、确认你自己的专属文件夹（每人只改自己的目录，0 冲突！）

| 模块编号 | 模块名称 | 负责人 | 岗位 | 你唯一需要让 AI 修改的专属目录 |
| :--- | :--- | :--- | :--- | :--- |
| `01` | **My工作台** | **陈倩倩** | 业务员 | `src/modules/01-workbench/` |
| `02` | **数据看板** | **黄家宝** | 组长 | `src/modules/02-dashboard/` |
| `03` | **邮件** | **单林涛** | 业务员 | `src/modules/03-email/` |
| `04` | **客户查重** | **吴欣华** | 业务员 | `src/modules/04-dedup/` |
| `05` | **线索库** | **肖楠** | 业务员 | `src/modules/05-leads/` |
| `06` | **公司客户** | **李志颖** | 业务员 | `src/modules/06-customers/` *(已完成样板，大家可直接参考)* |
| `07` | **平台管理** | **刘刚** | 总经理 | `src/modules/07-admin/` |

---

## 二、只需 3 步，用 AI 完成你的模块

### 第 1 步：拉取仓库并在本地跑起测试环境
- **线上实时测试网站（免安装直接看最新进展）**：https://lizhiying314-web.github.io/sunshine-crm-collab/
- **GitHub 协作仓库地址**：https://github.com/lizhiying314-web/sunshine-crm-collab

```bash
git clone https://github.com/lizhiying314-web/sunshine-crm-collab.git
cd sunshine-crm-collab
npm install
npm run dev
```
浏览器打开本地地址（或直接打开我们的线上测试环境网址），在左侧菜单点击**你自己负责的模块**。

### 第 2 步：一键复制你的专属 AI 指令喂给 AI
在测试网站里打开你的模块页面（目前是一个为你定制好的 **「AI 模块任务舱」**，里面已经帮你梳理好了 22 页规划稿和线下会议手写批注的所有业务规则！）：
1. 点击页面右上角的橙色按钮 **【一键复制 XX 的专属 AI 开发指令】**；
2. 用你的 AI 工具（Codex / Cursor / Claude Code / Antigravity）打开 `sunshine-crm-collab` 文件夹，**直接粘贴发送**！
   - 仓库内置了 `.agents/skills/sunshine-crm-module-builder/SKILL.md`，你的 AI 会自动读取你的业务规则、自动连接共享数据源（比如点击公司名直接滑出李志颖做好的公司 360 档案抽屉、新建日程自动和工作台互通），并且只会修改你专属文件夹里的代码！

### 第 3 步：一键同步到 GitHub，全员在测试网站实时看进展（Mac / Windows 通用）
每天开工前拉取大家最新进度，只需运行（或直接让你的 AI 帮你执行）：
```bash
npm run sync:pull
```
等你的 AI 改完你的模块后，一键自检并推送到 GitHub：
```bash
npm run sync:push
```
（该命令会自动先检查 `npm run build` 无报错 → 自动拉取合并其他人最新更新 → 自动推送到 GitHub！）
推送完成后约 **30 秒**，GitHub 会自动重新打包更新我们的**线上测试环境网站**，顶部「协作进展」里你的模块也会自动亮起绿灯！
