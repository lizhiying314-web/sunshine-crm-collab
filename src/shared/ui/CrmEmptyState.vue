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
  padding: 36px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.se-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--crm-bg-subtle);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-muted);
  display: grid;
  place-items: center;
  margin-bottom: 4px;
}

.std-empty strong {
  font-size: 14px;
  color: var(--crm-ink);
}

.std-empty p {
  font-size: 12.5px;
  color: var(--crm-text-muted);
  max-width: 460px;
}

.se-actions {
  margin-top: 8px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
</style>
