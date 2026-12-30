<script setup lang="ts">
// Edits a string[] as one item per line.
import { computed } from 'vue'

const model = defineModel<string[]>({ required: true })
defineProps<{ placeholder?: string; rows?: number }>()

const text = computed({
  get: () => model.value.join('\n'),
  set: (v: string) => {
    model.value = v.split('\n').map((s) => s.trim()).filter(Boolean)
  },
})
</script>

<template>
  <textarea v-model.lazy="text" :rows="rows ?? 3" :placeholder="placeholder ?? '一行一項'" />
</template>
