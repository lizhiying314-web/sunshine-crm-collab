<script setup lang="ts">
import { Inbox } from 'lucide-vue-next'

defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <div class="std-empty">
    <div class="se-icon">
      <slot name="icon">
        <Inbox :size="20" />
      </slot>
    </div>
    <strong>{{ title }}</strong>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.actions" class="se-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.std-empty {
  padding: 48px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.se-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-muted);
  display: grid;
  place-items: center;
  margin-bottom: 6px;
}

.std-empty strong {
  font-size: 15px;
  color: var(--crm-ink);
}

.std-empty p {
  font-size: 13px;
  color: var(--crm-text-muted);
  max-width: 460px;
  line-height: 1.7;
}

.se-actions {
  margin-top: 8px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
</style>
