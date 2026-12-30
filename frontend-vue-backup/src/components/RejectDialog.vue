<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ tags: string[] }>()
const emit = defineEmits<{ submit: [tags: string[], note: string]; cancel: [] }>()

const selected = ref<string[]>([])
const note = ref('')

function toggle(t: string) {
  selected.value = selected.value.includes(t) ? selected.value.filter((x) => x !== t) : [...selected.value, t]
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('cancel')">
    <div class="modal">
      <h2>退回原因</h2>
      <p class="muted small">原因會回饋給 AI，下次生成時避免同樣問題。</p>
      <div class="tags" style="margin-bottom: 12px">
        <button
          v-for="t in props.tags"
          :key="t"
          class="tag-toggle"
          :class="{ on: selected.includes(t) }"
          @click="toggle(t)"
        >{{ t }}</button>
      </div>
      <label class="field">
        <span>補充說明（選填，但很有幫助）</span>
        <textarea v-model="note" placeholder="例如：開場太像廣告，希望更像朋友聊天" />
      </label>
      <div class="actions">
        <button @click="emit('cancel')">取消</button>
        <button class="danger solid" :disabled="!selected.length" @click="emit('submit', selected, note.trim())">退回</button>
      </div>
    </div>
  </div>
</template>
