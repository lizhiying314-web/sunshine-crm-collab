# 全站壳层接入补丁说明（交给总控李志颖一键合入）

严格遵循 7 人协作物理隔离规范，本目录下所有登录鉴权、个人账号设置、会话与权限判断逻辑均已在 `src/modules/07-admin/` 内开发并上线验证。涉及 `src/App.vue` 与 `src/core/AppShell.vue` 的全站壳层改动已打包为标准 Git 补丁，供总控李志颖一键合入。

---

## 一、推荐一键合入补丁：`shell-login-and-profile.patch`（全量四合一）

该补丁整合了以下 4 项全站壳层联动能力（仅改动 `src/App.vue` 与 `src/core/AppShell.vue`）：
1. **全站未登录拦截与极简登录页（`App.vue`）**：
   - 未登录、主动退出或账号被停用/踢下线时，全屏展示 `PlatformLoginView`（支持账号密码 + 图形验证码、连续 5 次输错防暴破锁定 15 分钟、2FA 双因素动态码核验、临时密码首次登录强制改密，以及测试环境团队账号快捷联调入口）。
2. **刷新自动按登录会话恢复身份（`App.vue`）**：
   - 启动与刷新时自动调用 `restoreAuthenticatedUserOnBoot()` 恢复已登录账号（包括在「账号管理」中新建的自定义员工账号），解决刷新后退回默认测试视角或岗位名称不一致的问题。
3. **顶栏头像同步、全局个人设置弹窗 & 登录后隐藏顶栏视角切换（`AppShell.vue`）**：
   - 顶栏头像实时渲染当前已登录员工上传的图片头像或配色文字简称；
   - 点击右上角账号区弹出菜单：支持在全站任意模块直接打开**「个人账号设置」弹窗**，并支持**退出当前登录 / 切换其他账号登录**；
   - **已登录状态下自动隐藏顶栏原始测试视角切换框**，杜绝“登录身份”与“业务视角”脱节导致越权误改他人资料。
4. **无权限一级大模块自动隐藏（`AppShell.vue`）**：
   - 调用 `canAccountViewModule(accountId, moduleId)`，当某账号被取消某一级模块的「模块查看」权限或被停用时，左侧一级导航与全局搜索自动隐藏该模块，手输 URL 自动回跳至首个可见模块。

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

> 注：两个补丁为二选一关系（`shell-login-and-profile.patch` 已包含 `shell-module-visibility.patch` 全部能力，请勿重复叠加执行）。
