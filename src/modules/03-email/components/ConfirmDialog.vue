<script setup lang="ts">
import { AlertTriangle, X } from 'lucide-vue-next'

defineProps<{
  open: boolean
  title: string
  description: string
  confirmText?: string
  tone?: 'danger' | 'warning'
}>()

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()
</script>

<template>
  <div v-if="open" class="confirm-backdrop" @click.self="emit('cancel')">
    <div class="confirm-modal crm-card" role="dialog" aria-modal="true">
      <header class="cm-head">
        <div class="cm-title" :class="tone || 'danger'">
          <AlertTriangle :size="18" />
          <h3>{{ title }}</h3>
        </div>
        <button type="button" class="cm-close" aria-label="关闭" @click="emit('cancel')">
          <X :size="16" />
        </button>
      </header>
      <p class="cm-desc">{{ description }}</p>
      <footer class="cm-actions">
        <button type="button" class="crm-btn crm-btn-outline crm-btn-sm" @click="emit('cancel')">
          取消
        </button>
        <button
          type="button"
          class="crm-btn crm-btn-sm"
          :class="(tone || 'danger') === 'warning' ? 'crm-btn-primary' : 'crm-btn-danger'"
          @click="emit('confirm')"
        >
          {{ confirmText || '确认删除' }}
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  background: var(--crm-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.confirm-modal {
  width: min(440px, 100%);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: var(--crm-shadow-md);
}

.cm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cm-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cm-title.danger {
  color: var(--crm-danger);
}

.cm-title.warning {
  color: var(--crm-warning);
}

.cm-title h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--crm-ink);
}

.cm-close {
  border: none;
  background: transparent;
  color: var(--crm-text-muted);
  padding: 4px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.cm-close:hover {
  background: var(--crm-bg-hover);
  color: var(--crm-ink);
}

.cm-desc {
  font-size: 13px;
  line-height: 1.65;
  color: var(--crm-text-secondary);
}

.cm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
