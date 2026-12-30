<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import StatusBadge from '../components/StatusBadge.vue'
import { errMsg, toast } from '../store'
import { SOURCE_LABEL, type Script } from '../types'

const route = useRoute()
const scripts = ref<Script[]>([])
const ids = computed(() =>
  String(route.query.ids || '')
    .split(',')
    .map(Number)
    .filter(Boolean),
)

onMounted(async () => {
  try {
    scripts.value = await Promise.all(ids.value.map((id) => api.script(id)))
  } catch (e) {
    toast(errMsg(e), 'err')
  }
})
</script>

<template>
  <div class="page-head">
    <div>
      <RouterLink v-if="scripts[0]" :to="`/products/${scripts[0].product_id}`" class="small">← {{ scripts[0].product_name }}</RouterLink>
      <h1>並排比較</h1>
      <p class="muted">挑出最好的，點進去核准或修改</p>
    </div>
  </div>

  <div class="compare" :style="{ gridTemplateColumns: `repeat(${scripts.length || 1}, minmax(260px, 1fr))` }">
    <div v-for="s in scripts" :key="s.id" class="panel col">
      <div class="row" style="justify-content: space-between">
        <RouterLink :to="`/scripts/${s.id}`"><strong>#{{ s.id }} {{ s.hook_variant }}</strong></RouterLink>
        <StatusBadge :status="s.status" />
      </div>
      <div class="model-tag">{{ s.model_profile_name || s.model_id }}</div>
      <p class="small muted">{{ s.title }}</p>
      <div class="row small" style="margin-bottom: 8px">
        <span v-if="s.error_count" class="pill err">{{ s.error_count }} 錯誤</span>
        <span v-if="s.warning_count" class="pill warn">{{ s.warning_count }} 提醒</span>
        <span v-if="s.latency_ms" class="muted">{{ (s.latency_ms / 1000).toFixed(1) }}s</span>
        <span v-if="s.output_tokens" class="muted">{{ s.output_tokens }} tokens</span>
      </div>
      <div v-for="sh in s.shots" :key="sh.idx" class="mini" :class="sh.source">
        <div class="small muted">#{{ sh.idx }} · {{ sh.seconds }}s · {{ SOURCE_LABEL[sh.source] }}</div>
        <div v-if="sh.on_screen_text" class="ost">{{ sh.on_screen_text }}</div>
        <div class="small">{{ sh.visual }}</div>
        <div v-if="sh.voiceover" class="small vo">🎙 {{ sh.voiceover }}</div>
      </div>
      <RouterLink :to="`/scripts/${s.id}`" class="btn" style="margin-top: 8px">打開審核 →</RouterLink>
    </div>
  </div>
</template>

<style scoped>
.compare { display: grid; gap: 12px; overflow-x: auto; }
.mini { border-left: 3px solid var(--line); padding: 4px 8px; margin-bottom: 8px; }
.mini.ai_generate { border-left-color: var(--info); }
.mini.real_footage { border-left-color: var(--warn); }
.ost { font-weight: 700; font-size: 15px; }
.model-tag { display: inline-block; margin: 6px 0 2px; padding: 2px 10px; border-radius: 6px; background: var(--ink); color: #fff; font-size: 12px; }
.vo { color: var(--accent); }
</style>
