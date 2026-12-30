<script setup lang="ts">
import { computed } from 'vue'
import { spokenLength } from '../api'
import { SOURCE_LABEL, type Issue, type Shot, type ShotSource } from '../types'

const shot = defineModel<Shot>({ required: true })
const props = defineProps<{
  issues: Issue[]
  readonly: boolean
  charsPerSecond: number
  textMax: number
  assets: string[]
  busy?: boolean
}>()
const emit = defineEmits<{ regenerate: [idx: number]; remove: [idx: number]; moveUp: [idx: number] }>()

const voLimit = computed(() => Math.floor(shot.value.seconds * props.charsPerSecond))
const voLen = computed(() => spokenLength(shot.value.voiceover))
const textLen = computed(() => spokenLength(shot.value.on_screen_text))
const sources = Object.keys(SOURCE_LABEL) as ShotSource[]

function update<K extends keyof Shot>(key: K, value: Shot[K]) {
  shot.value = { ...shot.value, [key]: value }
}
function toggleAsset(a: string) {
  const refs = shot.value.asset_refs.includes(a)
    ? shot.value.asset_refs.filter((x) => x !== a)
    : [...shot.value.asset_refs, a]
  update('asset_refs', refs)
}
</script>

<template>
  <div class="shot panel" :class="shot.source">
    <div class="shot-head">
      <strong>#{{ shot.idx }}</strong>
      <span v-if="shot.beat" class="muted small">{{ shot.beat }}</span>
      <template v-if="readonly">
        <span class="pill">{{ shot.seconds }} 秒</span>
        <span class="pill src">{{ SOURCE_LABEL[shot.source] }}</span>
      </template>
      <template v-else>
        <input
          class="sec"
          type="number"
          min="0.5"
          step="0.5"
          :value="shot.seconds"
          @change="update('seconds', Number(($event.target as HTMLInputElement).value) || 1)"
        />
        <span class="muted small">秒</span>
        <select class="src-select" :value="shot.source" @change="update('source', ($event.target as HTMLSelectElement).value as ShotSource)">
          <option v-for="s in sources" :key="s" :value="s">{{ SOURCE_LABEL[s] }}</option>
        </select>
      </template>
      <div style="flex: 1" />
      <template v-if="!readonly">
        <button class="link small" :disabled="busy" title="請 AI 只重寫這個鏡頭" @click="emit('regenerate', shot.idx)">↻ 重寫此鏡頭</button>
        <button class="link small" :disabled="shot.idx === 1" title="上移" @click="emit('moveUp', shot.idx)">↑</button>
        <button class="link small danger" title="刪除鏡頭" @click="emit('remove', shot.idx)">✕</button>
      </template>
    </div>

    <div class="fields">
      <label class="field wide">
        <span>畫面</span>
        <div v-if="readonly">{{ shot.visual }}</div>
        <textarea v-else rows="2" :value="shot.visual" @change="update('visual', ($event.target as HTMLTextAreaElement).value)" />
      </label>
      <label class="field">
        <span>鏡頭運動</span>
        <div v-if="readonly">{{ shot.camera || '—' }}</div>
        <input v-else :value="shot.camera" @change="update('camera', ($event.target as HTMLInputElement).value)" />
      </label>
      <label class="field">
        <span>
          字卡
          <em :class="{ over: textLen > textMax }">{{ textLen }}/{{ textMax }}</em>
        </span>
        <div v-if="readonly">{{ shot.on_screen_text || '—' }}</div>
        <input v-else :value="shot.on_screen_text" @input="update('on_screen_text', ($event.target as HTMLInputElement).value)" />
      </label>
      <label class="field wide">
        <span>
          配音
          <em :class="{ over: voLen > voLimit }">{{ voLen }}/{{ voLimit }} 字</em>
        </span>
        <div v-if="readonly">{{ shot.voiceover || '—' }}</div>
        <textarea v-else rows="2" :value="shot.voiceover" @input="update('voiceover', ($event.target as HTMLTextAreaElement).value)" />
      </label>
      <div v-if="assets.length || shot.asset_refs.length" class="field wide">
        <span class="muted small">素材</span>
        <div class="tags">
          <template v-if="readonly">
            <span v-for="a in shot.asset_refs" :key="a" class="pill">{{ a }}</span>
            <span v-if="!shot.asset_refs.length" class="muted small">—</span>
          </template>
          <template v-else>
            <button
              v-for="a in [...new Set([...assets, ...shot.asset_refs])]"
              :key="a"
              class="tag-toggle"
              :class="{ on: shot.asset_refs.includes(a) }"
              @click="toggleAsset(a)"
            >{{ a.split('/').pop() }}</button>
          </template>
        </div>
      </div>
    </div>

    <div v-for="(i, n) in issues" :key="n" class="issue" :class="i.level">{{ i.message }}</div>
  </div>
</template>

<style scoped>
.shot { border-left: 4px solid var(--line); margin-bottom: 12px; }
.shot.ai_generate { border-left-color: var(--info); }
.shot.real_footage { border-left-color: var(--warn); }
.shot.template { border-left-color: var(--muted); }
.shot-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.sec { width: 70px; }
.src-select { width: 110px; }
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; }
.fields .wide { grid-column: 1 / -1; }
.field em { font-style: normal; margin-left: 6px; color: var(--muted); }
.field em.over { color: var(--err); font-weight: 600; }
.field { margin-bottom: 8px; }
</style>
