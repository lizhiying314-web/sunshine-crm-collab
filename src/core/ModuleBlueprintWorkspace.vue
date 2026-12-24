<script setup lang="ts">
import { moduleOwner } from '../shared/mockSeedData'
import { computed } from 'vue'
import {
  Copy,
  FolderGit2,
  Sparkles,
  Database,
  CheckSquare,
  ExternalLink,
  AlertTriangle,
  ArrowUpRight,
  Terminal,
  Activity,
} from 'lucide-vue-next'
import type { ModuleMeta } from '../shared/types'
import { notifyToast, useCrmStore } from '../shared/crmSharedStore'

const props = defineProps<{
  meta: ModuleMeta
  folderPath: string
}>()

const store = useCrmStore()
const owner = computed(() => moduleOwner(props.meta.id))

const aiPromptText = computed(() => {
  return `我正在参与 7 人团队的 SUNSHINE CRM 平台开发。
• GitHub 协作仓库地址：https://github.com/lizhiying314-web/sunshine-crm-collab.git
• 线上实时测试网站：https://lizhiying314-web.github.io/sunshine-crm-collab/
• 我负责的模块：【${props.meta.code} ${props.meta.name}】（负责人：${owner.value.name} · ${owner.value.roleLabel}）

请按以下完整流程帮我自动拉取、开发并同步我的模块：
0. 【自动检查与拉取仓库（若当前目录为空请自动克隆）】：
   - 如果我当前打开的本地文件夹里还没有本项目（没有 \`AGENTS.md\` 和 \`package.json\`），请先直接帮我运行 \`git clone https://github.com/lizhiying314-web/sunshine-crm-collab.git\` 拉取仓库并进入该项目目录执行 \`npm install\`；如果已有仓库，请先执行 \`npm run sync:pull\` 同步最新代码。
1. 阅读根目录的 \`AGENTS.md\`、\`.agents/skills/sunshine-crm-module-builder/SKILL.md\` 和 \`docs/MODULE_LOGIC_SPECS.md\`；
2. 【零冲突红线】：只修改我专属文件夹 \`${props.folderPath}\` 内的文件（把当前占位组件替换为完整业务界面，也可在本目录下拆分子组件），不要修改其他 6 位同事的模块目录；
3. 【标准组件与跨模块数据打通】：
   - 直接复用共享标准组件：\`import { CrmPageHeader, CrmStatCard, CrmEmptyState } from '../../shared/ui'\` 及 \`src/styles/base.css\` 原子样式；
   - 通过 \`import { useCrmStore, shouldMaskCompanyForUser } from '../../shared/crmSharedStore'\` 读写全局共享任务、客群、线索、公司档案与角色权限（点击公司调用 \`store.openCompanyDrawer(companyId)\` 滑出 360 档案；跨模块写操作调用 \`store.pushBusEvent(...)\` 记录联动脉冲）；
4. 【必须落地的二级功能与业务规则】：
${props.meta.subFeatures.map((s, idx) => `   ${idx + 1}) ${s.title}（${s.subtitle}）：${s.rules.join('；')}`).join('\n')}
${props.meta.handwrittenNotes.length ? `5. 【会议手写最新拍板修订】：\n   - ${props.meta.handwrittenNotes.join('\n   - ')}` : ''}
6. 【验收与一键推送上线】：
   - 把 \`${props.folderPath}module.meta.ts\` 中的 \`status\` 改为 \`'completed'\`、\`progressPercent\` 改为 \`100\`；
   - 执行 \`npm run build\` 验证零报错后，运行 \`npm run sync:push\` 推送到 GitHub（若我本机尚未登录 GitHub 凭证，请帮我检查并引导通过 \`gh auth login\` 或系统 Git 浏览器授权登录，确保我已先点击 https://github.com/lizhiying314-web/sunshine-crm-collab/invitations 接受了协作邀请）。`
})

async function copyCloneCmd() {
  const cmd = 'git clone https://github.com/lizhiying314-web/sunshine-crm-collab.git && cd sunshine-crm-collab && npm install && npm run dev'
  await navigator.clipboard.writeText(cmd)
  notifyToast('已复制首次克隆与本地启动命令！', 'info')
}

async function copyPushCmd() {
  await navigator.clipboard.writeText('npm run sync:push')
  notifyToast('已复制一键检查并推送更新命令 (npm run sync:push)！', 'info')
}

async function handleCopyPrompt() {
  await navigator.clipboard.writeText(aiPromptText.value)
  notifyToast(`已复制【${props.meta.code} ${props.meta.name}】专属 AI 提示词！直接粘贴给 Codex / Cursor / Claude 即可开工。`)
}

function tagLabel(tag?: string) {
  if (tag === 'revision_focus') return { text: '■ 本次修订重点', cls: 'crm-badge-brand' }
  if (tag === 'suggested_ext') return { text: '◆ 建议扩展', cls: 'crm-badge-info' }
  if (tag === 'meeting_note') return { text: '✎ 会议手写修订', cls: 'crm-badge-warning' }
  return { text: '● 核心需求', cls: 'crm-badge-neutral' }
}
</script>

<template>
  <div class="bp-page">
    <!-- 顶部模块领航任务头 -->
    <section class="bp-hero crm-card">
      <div class="bp-hero-main">
        <div class="bp-eyebrow-row">
          <span class="bp-code">{{ meta.code }}</span>
          <span class="crm-badge crm-badge-neutral">AI 模块任务舱 · 等待 {{ owner.name }} 提交接入</span>
          <span class="bp-pdf-ref">规划稿参考：{{ meta.pdfReferencePages }}</span>
        </div>
        <h1 class="bp-title">{{ meta.name }}</h1>
        <p class="bp-summary">{{ meta.summary }}</p>

        <div class="bp-meta-strip">
          <div class="meta-pill">
            <span>模块负责人：</span>
            <strong>{{ owner.name }}（{{ owner.roleLabel }} · {{ meta.ownerRole }}）</strong>
          </div>
          <div class="meta-pill">
            <FolderGit2 :size="14" />
            <span>独立开发目录：<code>{{ folderPath }}</code></span>
          </div>
          <div class="meta-pill">
            <span>共享标杆参考：</span>
            <button type="button" class="link-btn" @click="store.navigateToModule('06-customers')">
              查看 06 公司客户（李 · 已完成样板） <ArrowUpRight :size="13" />
            </button>
          </div>
        </div>
      </div>

      <div class="bp-hero-cta">
        <button type="button" class="crm-btn crm-btn-primary copy-big-btn" @click="handleCopyPrompt">
          <Copy :size="15" /> 一键复制 {{ owner.name }} 的专属 AI 开发指令
        </button>
        <div class="git-quick-btns">
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="copyCloneCmd">
            <Terminal :size="12" /> 复制首次克隆命令
          </button>
          <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="copyPushCmd">
            <Terminal :size="12" /> 复制一键推送 (sync:push)
          </button>
        </div>
        <span class="cta-sub">已内置防白屏容错舱、标准组件库 <code>src/shared/ui</code> 与开发 Skill</span>
      </div>
    </section>

    <!-- 会议手写最新拍板提示 -->
    <section v-if="meta.handwrittenNotes.length" class="bp-meeting-callout">
      <div class="callout-title">
        <AlertTriangle :size="16" />
        <strong>线下会议手写批注 &amp; 周二定稿重点（开发本模块时务必对齐）</strong>
      </div>
      <ul class="callout-list">
        <li v-for="(note, idx) in meta.handwrittenNotes" :key="idx">{{ note }}</li>
      </ul>
    </section>

    <div class="bp-two-col">
      <!-- 左栏：已梳理完备的二级功能与业务规则 -->
      <section class="crm-card bp-spec-card">
        <div class="sec-header">
          <div class="sec-title">
            <CheckSquare :size="16" class="icon-brand" />
            <h2>本模块已梳理业务逻辑清单（共 {{ meta.subFeatures.length }} 项二级能力）</h2>
          </div>
          <span class="sec-hint">逻辑已按 22 页功能树 + 官网前台梳理完毕</span>
        </div>

        <div class="subfeature-list">
          <div v-for="feat in meta.subFeatures" :key="feat.id" class="subfeature-item">
            <div class="sf-head">
              <div>
                <h3>{{ feat.title }}</h3>
                <span class="sf-sub">{{ feat.subtitle }}</span>
              </div>
              <span class="crm-badge" :class="tagLabel(feat.tag).cls">{{ tagLabel(feat.tag).text }}</span>
            </div>
            <ul class="sf-rules">
              <li v-for="(r, rIdx) in feat.rules" :key="rIdx">{{ r }}</li>
            </ul>
          </div>
        </div>
      </section>

      <!-- 右栏：实时跨模块共享数据总线联调预览 + AI 提示词预览 -->
      <div class="bp-right-stack">
        <section class="crm-card bp-live-bus">
          <div class="sec-header">
            <div class="sec-title">
              <Database :size="16" class="icon-teal" />
              <h2>跨模块共享数据实时联调沙盒</h2>
            </div>
            <span class="crm-badge crm-badge-success">Store 已连通</span>
          </div>
          <p class="bus-desc">
            李志颖搭建的底层 <code>useCrmStore()</code> 已为本模块备好实时联动数据。你在「06 公司客户」做的认领、建群、派回访会实时反映在下方：
          </p>

          <!-- 按模块编号展示对应的真实跨模块共享数据 -->
          <div v-if="meta.id === '01-workbench'" class="live-preview-box">
            <div class="lp-title">当前同步至「我的日程」的跨模块待办（共 {{ store.state.tasks.length }} 项）：</div>
            <div v-for="t in store.state.tasks.slice(0, 5)" :key="t.id" class="lp-row">
              <div>
                <strong>{{ t.dueDate }} {{ t.dueTime }} · {{ t.title }}</strong>
                <span class="lp-meta">
                  {{ t.targetName }} ({{ t.contactName }}) · 负责人：{{ t.ownerName }}
                  <template v-if="t.sourceSegmentName"> · 来自客群「{{ t.sourceSegmentName }}」</template>
                </span>
              </div>
              <button
                v-if="t.targetType === 'company'"
                type="button"
                class="crm-btn crm-btn-outline crm-btn-sm"
                @click="store.openCompanyDrawer(t.targetId)"
              >
                打开客户
              </button>
            </div>
          </div>

          <div v-else-if="meta.id === '02-dashboard'" class="live-preview-box">
            <div class="lp-title">实时去重核心指标口径（PDF P15 线索按人 / 客户按家不相加）：</div>
            <div class="kpi-mini-grid">
              <div class="kpi-mini">
                <span>总线索量（按人）</span>
                <strong>{{ store.dashboardMetrics.value.totalLeadsPersons }} 人</strong>
              </div>
              <div class="kpi-mini">
                <span>客户总量（按家·不含禁联）</span>
                <strong>{{ store.dashboardMetrics.value.totalCustomerCompanies }} 家</strong>
              </div>
              <div class="kpi-mini">
                <span>在跟进客户量 / 占比</span>
                <strong>{{ store.dashboardMetrics.value.followingCompanies }} 家 ({{ store.dashboardMetrics.value.followingRatio }})</strong>
              </div>
              <div class="kpi-mini">
                <span>未来 30 天待续签</span>
                <strong>{{ store.dashboardMetrics.value.expiring30dCompanies }} 家</strong>
              </div>
            </div>
          </div>

          <div v-else-if="meta.id === '03-email'" class="live-preview-box">
            <div class="lp-title">分群营销可直接调用的「公司客群」名单：</div>
            <div v-for="seg in store.state.companySegments" :key="seg.id" class="lp-row">
              <div>
                <strong>{{ seg.name }}</strong>
                <span class="lp-meta">
                  {{ seg.segmentType === 'dynamic' ? '动态客群' : '固定客群' }} · 收件规则：{{ seg.recipientRule }} · 历史批次 {{ seg.batches.length }} 次
                </span>
              </div>
              <span class="crm-badge crm-badge-brand">可调用</span>
            </div>
          </div>

          <div v-else-if="meta.id === '04-dedup'" class="live-preview-box">
            <div class="lp-title">跨库查重与整企黑名单拦截实时样本：</div>
            <div class="lp-row">
              <div>
                <strong>Cedar Metals Corp.（跨库同名命中）</strong>
                <span class="lp-meta">线索库命中 2 人（Evan Lee / Ava Kim） ↔ 公司主档 CUS-2026-0319</span>
              </div>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="store.openCompanyDrawer('comp-cedar')">
                核对主档
              </button>
            </div>
            <div class="lp-row">
              <div>
                <strong>Shadow Alloys Trading Co.（整企禁联黑名单）</strong>
                <span class="lp-meta">原因：伪造装柜单据 · 导入/营销/公海流转自动拦截</span>
              </div>
              <span class="crm-badge crm-badge-danger">禁联拦截中</span>
            </div>
          </div>

          <div v-else-if="meta.id === '05-leads'" class="live-preview-box">
            <div class="lp-title">共享线索池样本（支持「我的线索」认领跟进未转化客户）：</div>
            <div v-for="ld in store.state.leads" :key="ld.id" class="lp-row">
              <div>
                <strong>{{ ld.name }} · {{ ld.companyName }}</strong>
                <span class="lp-meta">
                  {{ ld.country }} · {{ ld.interestedMaterial }} · {{ ld.registerStatus }} · 归属：{{ ld.ownerName || '线索公海（待认领）' }}
                </span>
              </div>
              <span class="crm-badge" :class="ld.mailStatus === '可发送' ? 'crm-badge-success' : 'crm-badge-danger'">
                {{ ld.mailStatus }}
              </span>
            </div>
          </div>

          <div v-else-if="meta.id === '07-admin'" class="live-preview-box">
            <div class="lp-title">现有平台审核跳转入口 &amp; 平台数据同步异常监控：</div>
            <div class="lp-row">
              <div>
                <strong>现有平台企业/店铺审核入口（会议手写拍板）</strong>
                <span class="lp-meta">当前待补件/待审：Cedar Metals（认证驳回待补件）、Harbor Copper（店铺视频待审）</span>
              </div>
              <a
                href="https://admin.sunshinescrap.com/audit"
                target="_blank"
                rel="noopener"
                class="crm-btn crm-btn-outline crm-btn-sm"
              >
                审核后台入口 <ExternalLink :size="11" />
              </a>
            </div>
            <div class="lp-row">
              <div>
                <strong>平台行为同步异常监控（严禁误判为未活跃）</strong>
                <span class="lp-meta">Apex Global Recycling FZE · 事件流延迟，已标记 syncStatus = anomaly</span>
              </div>
              <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="store.openCompanyDrawer('comp-apex')">
                查看档案标记
              </button>
            </div>
          </div>

          <div class="dep-tags">
            <span class="dep-label">可用共享接口：</span>
            <code v-for="d in meta.sharedDependencies" :key="d" class="dep-code">{{ d }}</code>
            <code class="dep-code">src/shared/ui (CrmPageHeader / CrmStatCard / CrmEmptyState)</code>
          </div>

          <!-- 实时跨模块事件总线脉冲流 -->
          <div class="bus-feed-box">
            <div class="bus-feed-title">
              <Activity :size="13" />
              <span>跨模块事件总线实时脉冲（最新 3 条联动轨迹）</span>
            </div>
            <div v-for="ev in store.busActivityLog.value.slice(0, 3)" :key="ev.id" class="bus-feed-item">
              <span class="bf-route">{{ ev.sourceModule }} → {{ ev.targetModules }}</span>
              <span class="bf-text">{{ ev.summary }}（{{ ev.actor }} · {{ ev.time }}）</span>
            </div>
          </div>
        </section>

        <!-- AI 专属 Prompt 预览框 -->
        <section class="crm-card bp-prompt-card">
          <div class="sec-header">
            <div class="sec-title">
              <Sparkles :size="16" class="icon-brand" />
              <h2>给 {{ owner.name }} 的 AI 一键开发提示词</h2>
            </div>
            <button type="button" class="crm-btn crm-btn-soft crm-btn-sm" @click="handleCopyPrompt">
              <Copy :size="12" /> 复制指令
            </button>
          </div>
          <pre class="prompt-pre">{{ aiPromptText }}</pre>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bp-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 1440px;
  margin: 0 auto;
}

.bp-hero {
  padding: 24px 26px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  flex-wrap: wrap;
}

.bp-hero-main {
  flex: 1;
  min-width: min(100%, 320px);
}

.bp-eyebrow-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.bp-code {
  font-family: var(--crm-font-mono);
  font-weight: 700;
  font-size: 13px;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.bp-pdf-ref {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.bp-title {
  font-size: 24px;
  color: var(--crm-ink);
  font-weight: 650;
  line-height: 1.35;
}

.bp-summary {
  margin-top: 8px;
  font-size: 14px;
  color: var(--crm-text-secondary);
  max-width: 780px;
  line-height: 1.75;
}

.bp-meta-strip {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 9px 20px;
}

.meta-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0;
  border-radius: 8px;
  background: transparent;
  border: 0;
  font-size: 13px;
  color: var(--crm-text-secondary);
  line-height: 1.65;
}

.meta-pill code {
  font-family: var(--crm-font-mono);
  color: var(--crm-text-secondary);
  font-weight: 500;
  font-size: 12px;
}

.link-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border: 0;
  background: none;
  color: var(--crm-brand-active);
  font-weight: 500;
  padding: 0;
}

.bp-hero-cta {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}

.git-quick-btns {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.bus-feed-box {
  margin-top: 18px;
  padding: 16px;
  border-radius: 10px;
  background: #F5FAF9;
  border: 1px solid #E3EFEB;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bus-feed-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-teal);
}

.bus-feed-item {
  font-size: 12.5px;
  color: var(--crm-text-secondary);
  display: flex;
  flex-direction: column;
  line-height: 1.7;
  gap: 4px;
}

.bf-route {
  font-family: var(--crm-font-mono);
  font-weight: 500;
  color: var(--crm-teal);
  font-size: 12px;
}

.copy-big-btn {
  height: 42px;
  padding: 0 18px;
  font-size: 13.5px;
}

.cta-sub {
  font-size: 12px;
  color: var(--crm-text-muted);
  text-align: center;
  line-height: 1.65;
}

.bp-meeting-callout {
  padding: 18px 24px;
  border-radius: 12px;
  background: #FFFAF2;
  border: 1px solid #F1E6D2;
  color: #65513D;
}

.callout-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  margin-bottom: 8px;
  color: #8B541E;
}

.callout-list {
  margin: 0;
  padding-left: 24px;
  font-size: 13.5px;
  line-height: 1.8;
}

.bp-two-col {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, .88fr);
  gap: 20px;
  align-items: start;
}

@media (max-width: 1120px) {
  .bp-two-col {
    grid-template-columns: minmax(0, 1fr);
  }
}

.bp-spec-card,
.bp-live-bus,
.bp-prompt-card {
  padding: 22px 24px;
}

.bp-right-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 0;
}

.sec-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 7px 12px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--crm-divider);
  margin-bottom: 16px;
}

.sec-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sec-title h2 {
  font-size: 16px;
  color: var(--crm-ink);
  font-weight: 600;
}

.sec-hint {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.icon-brand {
  color: var(--crm-brand);
}

.icon-teal {
  color: var(--crm-teal);
}

.subfeature-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.subfeature-item { padding: 2px 0 18px; border-bottom: 1px solid var(--crm-divider); }
.subfeature-item:last-child { border: 0; padding-bottom: 0; }
.sf-rules li::marker { color: #A0ADBD; }

.sf-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.sf-head h3 {
  font-size: 15px;
  color: var(--crm-ink);
  font-weight: 600;
}

.sf-sub {
  font-size: 12px;
  color: var(--crm-text-muted);
  display: block;
  margin-top: 4px;
}

.sf-rules {
  margin: 0;
  padding-left: 20px;
  font-size: 13px;
  color: var(--crm-text-secondary);
  line-height: 1.8;
}

.bus-desc {
  font-size: 13px;
  color: var(--crm-text-muted);
  margin-bottom: 16px;
  line-height: 1.75;
}

.bus-desc code {
  font-family: var(--crm-font-mono);
  color: var(--crm-teal);
}

.live-preview-box {
  background: var(--crm-bg-subtle);
  border: 0;
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lp-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--crm-ink);
}

.lp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--crm-divider);
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.6;
}

.lp-meta {
  display: block;
  font-size: 12px;
  color: var(--crm-text-muted);
  margin-top: 4px;
}

.kpi-mini-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.kpi-mini {
  background: #fff;
  border: 1px solid var(--crm-divider);
  border-radius: 8px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.kpi-mini span {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.kpi-mini strong {
  font-size: 18px;
  color: var(--crm-ink);
}

.dep-tags {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.dep-label {
  font-size: 12px;
  color: var(--crm-text-muted);
}

.dep-code {
  font-family: var(--crm-font-mono);
  font-size: 11.5px;
  padding: 3px 6px;
  border-radius: 4px;
  background: var(--crm-bg-hover);
  color: var(--crm-text-secondary);
}

.prompt-pre {
  margin: 0;
  padding: 18px 20px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  color: #394E66;
  border: 1px solid var(--crm-border);
  overflow-wrap: anywhere;
  font-family: var(--crm-font-mono);
  font-size: 12.5px;
  line-height: 1.8;
  white-space: pre-wrap;
  max-height: 360px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.bp-page { overflow-wrap: anywhere; }
.bp-eyebrow-row, .sec-header, .sf-head { flex-wrap: wrap; }
.bp-hero-cta { max-width: 100%; }
.git-quick-btns button { flex: 1; }
.callout-list li + li, .sf-rules li + li { margin-top: 5px; }
.bus-feed-item + .bus-feed-item { border-top: 1px solid #DFEBE8; padding-top: 12px; }
.link-btn:hover { text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 760px) {
  .bp-page .crm-btn, .bp-page .crm-badge { white-space: normal; height: auto; padding-block: 6px; }
  .lp-row, .meta-pill { flex-wrap: wrap; }
}
</style>
