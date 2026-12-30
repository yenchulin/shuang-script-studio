<script setup lang="ts">
// Shown when someone else saved the script after you opened it.
import { computed } from 'vue'
import { SOURCE_LABEL, type Script, type Shot } from '../types'

const props = defineProps<{
  message: string
  current: Script // what's on the server now
  mine: { title: string; shots: Shot[] } | null // my unsaved edits (null for approve/reject)
}>()
const emit = defineEmits<{ loadLatest: []; overwrite: []; cancel: [] }>()

const FIELDS: [keyof Shot, string][] = [
  ['seconds', '秒數'],
  ['source', '來源'],
  ['visual', '畫面'],
  ['camera', '鏡頭'],
  ['on_screen_text', '字卡'],
  ['voiceover', '配音'],
]

interface Diff {
  idx: number
  field: string
  theirs: string
  mine: string
}

function show(shot: Shot | undefined, key: keyof Shot): string {
  if (!shot) return '（無此鏡頭）'
  const v = shot[key]
  if (key === 'source') return SOURCE_LABEL[v as Shot['source']]
  return Array.isArray(v) ? v.join('、') : String(v ?? '')
}

const diffs = computed<Diff[]>(() => {
  if (!props.mine) return []
  const out: Diff[] = []
  if (props.mine.title !== props.current.title) {
    out.push({ idx: 0, field: '標題', theirs: props.current.title, mine: props.mine.title })
  }
  const n = Math.max(props.mine.shots.length, props.current.shots.length)
  for (let i = 1; i <= n; i++) {
    const a = props.current.shots.find((s) => s.idx === i)
    const b = props.mine.shots.find((s) => s.idx === i)
    for (const [key, label] of FIELDS) {
      const t = show(a, key)
      const m = show(b, key)
      if (t !== m) out.push({ idx: i, field: label, theirs: t, mine: m })
    }
  }
  return out
})
</script>

<template>
  <div class="modal-backdrop">
    <div class="modal wide">
      <h2>⚠️ 這支腳本剛被改過</h2>
      <p>{{ message }}，你的操作沒有送出。</p>

      <template v-if="mine">
        <p class="muted small">你和對方內容不同的地方：</p>
        <div v-if="diffs.length" class="diffs">
          <table>
            <thead>
              <tr><th>位置</th><th>對方的版本</th><th>你的修改</th></tr>
            </thead>
            <tbody>
              <tr v-for="(d, n) in diffs" :key="n">
                <td class="nowrap">{{ d.idx ? `#${d.idx} ` : '' }}{{ d.field }}</td>
                <td>{{ d.theirs || '—' }}</td>
                <td class="mine">{{ d.mine || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="muted small">內容相同（對方可能只改了狀態）。</p>
      </template>
      <p v-else class="muted small">請先看過最新內容再核准或退回。</p>

      <div class="actions">
        <button @click="emit('cancel')">先不處理</button>
        <button v-if="mine && diffs.length" class="danger" @click="emit('overwrite')">用我的版本覆蓋</button>
        <button class="primary" @click="emit('loadLatest')">
          {{ mine && diffs.length ? '載入最新版（放棄我的修改）' : '載入最新版' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal.wide { width: min(760px, 94vw); }
.diffs { max-height: 50vh; overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.diffs td { font-size: 13px; }
.mine { background: var(--warn-soft); }
.nowrap { white-space: nowrap; }
</style>
