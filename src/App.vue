<script setup lang="ts">
import { onMounted } from 'vue'
import AppShell from './core/AppShell.vue'
import { useCrmStore } from './shared/crmSharedStore'
import { CRM_MODULES } from './core/moduleRegistry'
import type { ModuleId } from './shared/types'

const store = useCrmStore()

function syncModuleFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').trim()
  const found = CRM_MODULES.find((m) => m.meta.id === raw)
  if (found) {
    store.activeModuleId.value = found.meta.id as ModuleId
  }
}

onMounted(() => {
  syncModuleFromHash()
  window.addEventListener('hashchange', syncModuleFromHash)
})
</script>

<template>
  <AppShell />
</template>
