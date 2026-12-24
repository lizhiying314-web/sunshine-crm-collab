# 全站壳层接入补丁说明（交给总控李志颖一键合入）

严格遵循 7 人协作物理隔离规范，本目录下所有组件与状态均已在 `src/modules/07-admin/` 内开发并上线验证。涉及 `src/App.vue` 与 `src/core/AppShell.vue` 的全站入口改动已打包为标准 Git 补丁，供总控李志颖一键合入。

---

## 一、推荐一键合入补丁：`shell-login-and-profile.patch`（全量三合一）

该补丁整合了以下 3 项全站壳层联动能力（仅改动 `src/App.vue` 与 `src/core/AppShell.vue`）：
1. **全站未登录拦截与品牌登录页（`App.vue`）**：
   - 未登录或点击退出登录时，全屏展示 `PlatformLoginView`（支持企业邮箱/工号 + 密码 + 验证码登录、记住登录状态，以及底部测试环境团队账号一键填充/快捷登录）。
2. **顶栏右上角头像下拉菜单与全局个人账号设置弹窗（`AppShell.vue`）**：
   - 顶栏头像实时同步显示员工在「个人账号设置」中上传的自定义头像图片或配色文字简称；
   - 点击右上角账号区弹出菜单：支持在全站任意模块直接打开**「个人账号设置」弹窗**（头像、邮箱绑定、联系方式、社媒链接、修改密码、2FA 与登录设备会话管理）、保留**测试环境 7 人视角快捷切换**、支持**退出当前登录**。
3. **无权限一级大模块自动隐藏（`AppShell.vue`）**：
   - 调用 `canAccountViewModule(accountId, moduleId)`，当某账号在「07 平台管理 → 权限管理」被取消某一级模块的「模块查看」权限（或账号停用）时，左侧一级导航与全局搜索均隐藏该模块，手输 URL 自动回跳至首个可见模块。

### 合入命令
```bash
git apply --ignore-whitespace src/modules/07-admin/shell-login-and-profile.patch
npm run build
```

---

## 二、仅合入「无权限大模块隐藏」独立补丁：`shell-module-visibility.patch`

若只需先合入左侧一级导航按权限隐藏，可单独执行：
```bash
git apply --ignore-whitespace src/modules/07-admin/shell-module-visibility.patch
npm run build
```

> 注：两个补丁为二选一关系（`shell-login-and-profile.patch` 已完整包含 `shell-module-visibility.patch` 的全部逻辑，请勿重复叠加执行）。在补丁合入前，所有团队成员均可直接进入 `#/07-admin` 下的【个人与登录】分组体验完整的「个人账号设置」与「平台登录页（含全屏预览）」。
