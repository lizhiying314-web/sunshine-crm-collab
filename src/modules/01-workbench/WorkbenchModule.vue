<script setup lang="ts">
import ModuleBlueprintWorkspace from '../../core/ModuleBlueprintWorkspace.vue'
import { moduleMeta } from './module.meta'
</script>

<template>
  <ModuleBlueprintWorkspace :meta="moduleMeta" folder-path="src/modules/01-workbench/" />
</template>
