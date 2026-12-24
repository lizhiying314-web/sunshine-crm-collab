<script setup lang="ts">
defineProps<{
  label: string
  value: string | number
  unit?: string
  hint?: string
  tone?: 'default' | 'brand' | 'teal' | 'danger'
  clickable?: boolean
  active?: boolean
}>()
</script>

<template>
  <div
    class="std-stat-card crm-card"
    :class="[tone || 'default', { clickable, active }]"
    :role="clickable ? 'button' : undefined"
    :tabindex="clickable ? 0 : undefined"
  >
    <span class="ssc-label">{{ label }}</span>
    <div class="ssc-value-row tabular-nums">
      <strong>{{ value }}</strong>
      <span v-if="unit" class="ssc-unit">{{ unit }}</span>
    </div>
    <span v-if="hint" class="ssc-hint">{{ hint }}</span>
  </div>
</template>

<style scoped>
.std-stat-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.std-stat-card.clickable {
  cursor: pointer;
}

.std-stat-card.clickable:hover {
  border-color: var(--crm-brand-border);
  box-shadow: var(--crm-shadow-sm);
}

.std-stat-card.active {
  border-color: var(--crm-brand-border);
  background: var(--crm-brand-soft);
}

.ssc-label {
  font-size: 13px;
  color: var(--crm-text-secondary);
}

.ssc-value-row {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.ssc-value-row strong {
  font-size: 24px;
  font-weight: 650;
  color: var(--crm-ink);
  line-height: 1.2;
}

.std-stat-card.brand .ssc-value-row strong {
  color: var(--crm-brand);
}
.std-stat-card.teal .ssc-value-row strong {
  color: var(--crm-teal);
}
.std-stat-card.danger .ssc-value-row strong {
  color: var(--crm-danger);
}

.ssc-unit {
  font-size: 12px;
  color: var(--crm-text-secondary);
}

.ssc-hint {
  font-size: 12px;
  color: var(--crm-text-muted);
  line-height: 1.6;
}
</style>
