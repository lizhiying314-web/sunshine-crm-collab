<script setup lang="ts">
defineProps<{
  code?: string
  title: string
  subtitle?: string
}>()
</script>

<template>
  <header class="std-page-header">
    <div class="sph-left">
      <div class="sph-title-row">
        <span v-if="code" class="sph-code">{{ code }}</span>
        <h1>{{ title }}</h1>
        <slot name="badges" />
      </div>
      <p v-if="subtitle" class="sph-sub">{{ subtitle }}</p>
    </div>
    <div class="sph-actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.std-page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.sph-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.sph-code {
  font-family: var(--crm-font-mono);
  font-size: 12px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--crm-ink);
  color: #fff;
}

.sph-title-row h1 {
  font-size: 20px;
  font-weight: 650;
  color: var(--crm-ink);
}

.sph-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--crm-text-muted);
}

.sph-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
