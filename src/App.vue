<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import AppShell from './core/AppShell.vue'
import { useCrmStore } from './shared/crmSharedStore'
import { CRM_MODULES } from './core/moduleRegistry'
import type { ModuleId } from './shared/types'

const store = useCrmStore()

function syncStateFromUrlHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').trim()
  if (!raw) return
  const [pathPart, queryPart = ''] = raw.split('?')
  const found = CRM_MODULES.find((m) => m.meta.id === pathPart)
  if (found) {
    store.activeModuleId.value = found.meta.id as ModuleId
  }

  const params = new URLSearchParams(queryPart)
  const viewParam = params.get('view')
  if (viewParam === 'directory' || viewParam === 'segment_builder' || viewParam === 'my_segments') {
    store.customersSubView.value = viewParam
  } else if (found?.meta.id === '06-customers' && !viewParam) {
    store.customersSubView.value = 'directory'
  }

  const companyParam = params.get('company')
  if (companyParam && store.state.companies.some((c) => c.id === companyParam)) {
    store.selectedCompanyIdForDrawer.value = companyParam
  } else {
    store.selectedCompanyIdForDrawer.value = null
  }
}

onMounted(() => {
  syncStateFromUrlHash()
  window.addEventListener('hashchange', syncStateFromUrlHash)
})

onUnmounted(() => {
  window.removeEventListener('hashchange', syncStateFromUrlHash)
})
</script>

<template>
  <AppShell />
</template>
