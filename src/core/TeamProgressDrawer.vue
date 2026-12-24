<script setup lang="ts">
import { computed } from 'vue'
import { moduleOwner } from '../shared/mockSeedData'
import { X, CheckCircle2, FolderGit2, Copy, ArrowRight, Sparkles, Terminal } from 'lucide-vue-next'
import { CRM_MODULES, type RegisteredCrmModule } from './moduleRegistry'
import { notifyToast, useCrmStore } from '../shared/crmSharedStore'
import type { ModuleId } from '../shared/types'

const emit = defineEmits<{ (e: 'close'): void }>()
const store = useCrmStore()

const overallProgress = computed(() => {
  const sum = CRM_MODULES.reduce((acc, m) => acc + (m.meta.progressPercent || 0), 0)
  return Math.round(sum / CRM_MODULES.length)
})

async function copyQuickCommand(cmd: string, label: string) {
  await navigator.clipboard.writeText(cmd)
  notifyToast(`已复制${label}！`, 'info')
}

function buildColleaguePrompt(mod: RegisteredCrmModule): string {
  return `你好！我们 7 个人正在协作开发 SUNSHINE CRM 平台。
• GitHub 协作仓库地址：https://github.com/lizhiying314-web/sunshine-crm-collab.git
• 线上实时测试网站：https://lizhiying314-web.github.io/sunshine-crm-collab/
• 我负责的是：【${mod.meta.code} ${mod.meta.name}】（负责人：${moduleOwner(mod.meta.id).name}）

请按以下步骤帮我自动拉取并完整开发我的模块：
0. 如果我当前打开的本地目录里还没有代码（没有 AGENTS.md 和 package.json），请先直接帮我运行 \`git clone https://github.com/lizhiying314-web/sunshine-crm-collab.git\` 拉取项目并执行 \`npm install\`（若已有代码则运行 \`npm run sync:pull\`）；
1. 先阅读项目根目录的 AGENTS.md、.agents/skills/sunshine-crm-module-builder/SKILL.md 以及 docs/MODULE_LOGIC_SPECS.md 中关于「${mod.meta.code} ${mod.meta.name}」的业务逻辑与会议手写修订要求；
2. 严格遵守文件隔离红线：只允许新增或修改我专属目录 \`${mod.folderPath}\` 下的文件，绝对不要改动其他 6 位同事的目录或底层共享框架；
3. 直接调用 \`src/shared/crmSharedStore.ts\` 中的 \`useCrmStore()\`、\`shouldMaskCompanyForUser\` 以及 \`src/shared/ui\` 标准组件（\`CrmPageHeader / CrmStatCard / CrmEmptyState\`），复用 \`src/styles/base.css\` 的统一企业级样式；
4. 完整实现以下二级功能与业务规则：
${mod.meta.subFeatures.map((f) => `   - ${f.title}（${f.subtitle}）：${f.rules.join('；')}`).join('\n')}
${mod.meta.handwrittenNotes.length ? `5. 特别落实会议手写批注：${mod.meta.handwrittenNotes.join('；')}` : ''}
6. 完成后，请将 \`${mod.folderPath}module.meta.ts\` 中的 status 更新为 'completed'、progressPercent 更新为 100，运行 \`npm run build\` 零报错后执行 \`npm run sync:push\` 同步上线（若本机尚未授权 GitHub 推送凭证，请引导我完成浏览器登录授权）。`
}

async function copyPrompt(mod: RegisteredCrmModule) {
  await navigator.clipboard.writeText(buildColleaguePrompt(mod))
  notifyToast(`已复制【${mod.meta.code} ${mod.meta.name} · ${moduleOwner(mod.meta.id).name}】专属 AI 开发指令！`)
}

function jumpTo(id: ModuleId) {
  store.navigateToModule(id)
  emit('close')
}
</script>

<template>
  <div class="drawer-backdrop" @click.self="emit('close')">
    <div class="drawer-panel">
      <div class="drawer-header">
        <div>
          <span class="eyebrow">GITHUB 实时同步测试环境 · 7人分工总控台</span>
          <h2>SUNSHINE CRM 七模块协作进展与 AI 交付规范</h2>
        </div>
        <button type="button" class="crm-btn crm-btn-outline" @click="emit('close')">
          <X :size="15" /> 关闭
        </button>
      </div>

      <div class="drawer-body">
        <!-- 全团队整体就绪度与一键 Git 同步条 -->
        <div class="progress-overview crm-card">
          <div class="po-top">
            <div>
              <strong>全平台就绪进度：框架底座 100% + 模块综合 {{ overallProgress }}%</strong>
              <span class="po-sub">线上测试网：https://lizhiying314-web.github.io/sunshine-crm-collab/</span>
            </div>
            <div class="po-btns">
              <button
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="copyQuickCommand('npm run sync:pull', '拉取最新进度命令 (npm run sync:pull)')"
              >
                <Terminal :size="12" /> 复制拉取命令
              </button>
              <button
                type="button"
                class="crm-btn crm-btn-soft crm-btn-sm"
                @click="copyQuickCommand('npm run sync:push', '一键检查并推送命令 (npm run sync:push)')"
              >
                <Terminal :size="12" /> 复制推送命令
              </button>
            </div>
          </div>
          <div class="po-track">
            <div class="po-fill" :style="{ width: `${overallProgress}%` }"></div>
          </div>
        </div>

        <!-- 架构说明卡 -->
        <div class="arch-banner">
          <div class="arch-item">
            <strong>1. 物理目录完全隔离（0 冲突）</strong>
            <p>7 位负责人一人一个独立文件夹（<code>src/modules/01~07</code>），多人同时往 GitHub 推送代码绝不发生合并冲突。</p>
          </div>
          <div class="arch-item">
            <strong>2. 内置专属 AI Skill 与一键提示词</strong>
            <p>仓库内置 <code>.agents/skills/sunshine-crm-module-builder/</code>，同事用 Codex / Cursor / Claude 粘贴专属指令即可自动生成标准模块。</p>
          </div>
          <div class="arch-item">
            <strong>3. 一键同步即更新线上测试网站</strong>
            <p>内置跨平台同步命令 <code>npm run sync:push</code>，任何人推送代码后约 15 秒内线上测试网址自动刷新。</p>
          </div>
        </div>

        <!-- 7 人模块进度列表 -->
        <div class="module-grid">
          <div
            v-for="mod in CRM_MODULES"
            :key="mod.meta.id"
            class="mod-card crm-card"
            :class="{ 'is-done': mod.meta.status === 'completed' }"
          >
            <div class="mod-card-top">
              <div class="mod-title-row">
                <span class="mod-code">{{ mod.meta.code }}</span>
                <h3>{{ mod.meta.name }}</h3>
                <span
                  class="crm-badge"
                  :class="mod.meta.status === 'completed' ? 'crm-badge-success' : 'crm-badge-neutral'"
                >
                  {{ mod.meta.status === 'completed' ? '已完成样板' : '任务舱就绪 · 待同事AI填入' }}
                </span>
              </div>
              <div class="mod-owner-pill">
                负责人：<strong>{{ moduleOwner(mod.meta.id).name }}</strong>（{{ moduleOwner(mod.meta.id).roleLabel }} · {{ mod.meta.ownerRole }}）
              </div>
            </div>

            <p class="mod-summary">{{ mod.meta.summary }}</p>

            <div class="mod-folder">
              <FolderGit2 :size="13" />
              <span>专属改动范围：<code>{{ mod.folderPath }}</code></span>
              <span class="pdf-ref">对应规划稿：{{ mod.meta.pdfReferencePages }}</span>
            </div>

            <div v-if="mod.meta.handwrittenNotes.length" class="mod-notes">
              <Sparkles :size="13" class="note-icon" />
              <div>
                <strong>会议手写修订重点：</strong>
                <ul>
                  <li v-for="(note, index) in mod.meta.handwrittenNotes" :key="index">{{ note }}</li>
                </ul>
              </div>
            </div>

            <div class="mod-sub-tags">
              <span v-for="sub in mod.meta.subFeatures" :key="sub.id" class="sub-chip" :class="{ done: sub.done }">
                <CheckCircle2 v-if="sub.done" :size="11" />
                {{ sub.title }}
              </span>
            </div>

            <div class="mod-actions">
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="copyPrompt(mod)">
                <Copy :size="12" /> 复制给 {{ moduleOwner(mod.meta.id).name }} 的 AI 开发指令
              </button>
              <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="jumpTo(mod.meta.id)">
                进入模块查看 <ArrowRight :size="12" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: var(--crm-overlay);
  display: flex;
  justify-content: flex-end;
}

.drawer-panel {
  width: min(960px, 94vw);
  height: 100vh;
  background: var(--crm-bg-canvas);
  box-shadow: var(--crm-shadow-drawer);
  display: flex;
  flex-direction: column;
}

.drawer-header {
  padding: 22px 28px;
  background: #fff;
  border-bottom: 1px solid var(--crm-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.eyebrow {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: .04em;
  color: var(--crm-text-muted);
}

.drawer-header h2 {
  font-size: 20px;
  margin-top: 5px;
  font-weight: 650;
  color: var(--crm-ink);
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 22px 28px 40px;
}

.arch-banner {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  margin-bottom: 20px;
}

.progress-overview {
  padding: 20px 22px;
  margin-bottom: 16px;
}

.po-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.po-top strong {
  display: block;
  font-size: 15px;
  color: var(--crm-ink);
  margin-bottom: 4px;
}

.po-sub {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.po-btns {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.po-track {
  height: 7px;
  border-radius: 999px;
  background: var(--crm-bg-hover);
  overflow: hidden;
}

.po-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--crm-success);
}

.arch-item {
  background: #fff;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  padding: 16px 18px;
}

.arch-item strong {
  display: block;
  font-size: 13.5px;
  color: var(--crm-ink);
  margin-bottom: 8px;
}

.arch-item p {
  font-size: 12.5px;
  color: var(--crm-text-muted);
  line-height: 1.7;
}

.arch-item code {
  font-family: var(--crm-font-mono);
  color: var(--crm-text-secondary);
  overflow-wrap: anywhere;
  font-size: 12px;
}

.module-grid {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mod-card {
  padding: 22px 24px;
}

.mod-card.is-done {
  border-color: var(--crm-teal-border);
  box-shadow: inset 3px 0 var(--crm-teal-border);
}

.mod-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.mod-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mod-code {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.mod-title-row h3 {
  font-size: 17px;
  font-weight: 600;
  color: var(--crm-ink);
}

.mod-owner-pill {
  font-size: 12.5px;
  color: var(--crm-text-secondary);
}

.mod-summary {
  margin-top: 12px;
  font-size: 13.5px;
  color: var(--crm-text-secondary);
  line-height: 1.75;
}

.mod-folder {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--crm-text-muted);
  line-height: 1.65;
}

.mod-folder code {
  font-family: var(--crm-font-mono);
  background: var(--crm-bg-subtle);
  padding: 2px 6px;
  border-radius: 4px;
  color: var(--crm-ink);
}

.pdf-ref {
  margin-left: auto;
}

.mod-notes {
  margin-top: 16px;
  padding: 14px 16px;
  border-radius: 10px;
  background: #FFFAF2;
  border: 1px solid #F1E6D2;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  color: #65513D;
  overflow-wrap: anywhere;
  line-height: 1.7;
}

.mod-notes strong, .note-icon { color: #8B541E; }
.mod-notes ul { padding-left: 18px; margin: 4px 0 0; }
.mod-notes li + li { margin-top: 4px; }
.note-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.mod-sub-tags {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sub-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 7px;
  background: var(--crm-bg-subtle);
  border: 0;
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.sub-chip.done {
  background: var(--crm-teal-soft);
  color: var(--crm-teal);
}

.mod-actions {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--crm-divider);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.mod-title-row, .mod-folder, .mod-actions { flex-wrap: wrap; }
.drawer-body { overscroll-behavior: contain; }
.arch-item { min-width: 0; }
@media (max-width: 760px) {
  .arch-banner { grid-template-columns: minmax(0, 1fr); }
  .drawer-panel { width: 100%; overflow-wrap: anywhere; }
  .drawer-panel .crm-btn { white-space: normal; height: auto; padding-block: 6px; }
}
</style>
