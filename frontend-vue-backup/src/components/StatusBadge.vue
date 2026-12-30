<script setup lang="ts">
import { STATUS_LABEL, type ScriptStatus } from '../types'
defineProps<{ status: ScriptStatus }>()
</script>

<template>
  <span class="pill" :class="status">{{ STATUS_LABEL[status] }}</span>
</template>
