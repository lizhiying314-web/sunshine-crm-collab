<script setup lang="ts">
import { onErrorCaptured, ref, watch } from 'vue'
import { AlertTriangle, RotateCcw, ArrowLeft } from 'lucide-vue-next'
import type { ModuleId } from '../shared/types'

const props = defineProps<{
  moduleId: ModuleId
  moduleName: string
  ownerName: string
  folderPath: string
}>()

const emit = defineEmits<{
  (e: 'fallback'): void
}>()

const capturedError = ref<string | null>(null)
const retrySeed = ref(0)

watch(
  () => props.moduleId,
  () => {
    capturedError.value = null
  }
)

onErrorCaptured((err, _instance, info) => {
  const msg = err instanceof Error ? `${err.message} (${info})` : `${String(err)} (${info})`
  capturedError.value = msg
  // 阻止子模块运行时异常向上冒泡导致全站白屏
  return false
})

function handleRetry() {
  capturedError.value = null
  retrySeed.value += 1
}
</script>

<template>
  <div v-if="capturedError" class="eb-card crm-card" role="alert">
    <div class="eb-icon">
      <AlertTriangle :size="22" />
    </div>
    <div class="eb-content">
      <h3>模块隔离保护已触发：「{{ moduleName }}」发生局部运行异常</h3>
      <p class="eb-desc">
        框架容错舱已自动拦截该异常，其他 6 位同事的模块与全局顶栏均不受影响。请负责人
        <strong>{{ ownerName }}</strong> 检查目录 <code>{{ folderPath }}</code> 下的组件代码。
      </p>
      <pre class="eb-stack">{{ capturedError }}</pre>
      <div class="eb-actions">
        <button type="button" class="crm-btn crm-btn-primary crm-btn-sm" @click="handleRetry">
          <RotateCcw :size="13" /> 重新加载本模块
        </button>
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('fallback')">
          <ArrowLeft :size="13" /> 切回 06 公司客户正常视图
        </button>
      </div>
    </div>
  </div>
  <div v-else :key="`${moduleId}-${retrySeed}`" class="module-stage">
    <slot />
  </div>
</template>

<style scoped>
.eb-card {
  max-width: 760px;
  margin: 36px auto;
  padding: 28px;
  display: flex;
  align-items: flex-start;
  gap: 18px;
  border-color: #EADCDC;
  background: var(--crm-bg-surface);
}

.eb-icon {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: var(--crm-danger-soft);
  color: var(--crm-danger);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.eb-content { min-width: 0; overflow-wrap: anywhere; }

.eb-content h3 {
  font-size: 16px;
  color: var(--crm-ink);
}

.eb-desc {
  margin-top: 8px;
  font-size: 13px;
  color: var(--crm-text-secondary);
  line-height: 1.75;
}

.eb-desc code {
  font-family: var(--crm-font-mono);
  color: var(--crm-brand-active);
}

.eb-stack {
  margin: 18px 0;
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  font-family: var(--crm-font-mono);
  font-size: 12px;
  color: #883F3C;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.7;
  max-height: 40vh;
  overflow: auto;
}

.eb-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

@media (prefers-reduced-motion: no-preference) {
  .module-stage {
    animation: mod-fade 0.15s ease-out;
  }
}

@keyframes mod-fade {
  from {
    opacity: 0.72;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
