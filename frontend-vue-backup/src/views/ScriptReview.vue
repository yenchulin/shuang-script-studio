<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { api, asConflict } from '../api'
import ConflictDialog from '../components/ConflictDialog.vue'
import RejectDialog from '../components/RejectDialog.vue'
import ShotCard from '../components/ShotCard.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { errMsg, loadConfig, store, toast } from '../store'
import type { ModelProfile, Script, ScriptSummary, Shot } from '../types'

const props = defineProps<{ id: number }>()
const router = useRouter()

const script = ref<Script>()
const shots = ref<Shot[]>([])
const title = ref('')
const assets = ref<string[]>([])
const lineage = ref<ScriptSummary[]>([])
const dirty = ref(false)
const busy = ref(false)
const showReject = ref(false)
const regen = ref<{ open: boolean; shotIdx: number | null; instruction: string; modelId: number | null }>({
  open: false,
  shotIdx: null,
  instruction: '',
  modelId: null,
})
const models = ref<ModelProfile[]>([])
const comment = ref('')
// Concurrent editing
const conflict = ref<{ message: string; current: Script; mine: { title: string; shots: Shot[] } | null } | null>(null)
const newerOnServer = ref<Script | null>(null) // someone saved while I have unsaved edits
const POLL_MS = 20_000

const readonly = computed(() => script.value?.status === 'approved' || script.value?.status === 'exported')
const totalSeconds = computed(() => shots.value.reduce((a, s) => a + Number(s.seconds || 0), 0))
const generalIssues = computed(() => script.value?.issues.filter((i) => i.shot_idx == null) ?? [])
const errorCount = computed(() => script.value?.error_count ?? 0)
const cps = computed(() => store.config?.vo_chars_per_second ?? 4.5)
const textMax = computed(() => store.config?.on_screen_text_max_chars ?? 16)

const ACTION_LABEL: Record<string, string> = { approve: '核准', reject: '退回', comment: '留言', export: '標記匯出' }

function apply(s: Script) {
  script.value = s
  shots.value = s.shots.map((x) => ({ ...x }))
  title.value = s.title
  dirty.value = false
  newerOnServer.value = null
}

async function load(id: number) {
  try {
    const [s] = await Promise.all([api.script(id), loadConfig()])
    apply(s)
    const [p, l] = await Promise.all([api.product(s.product_id), api.lineage(id)])
    assets.value = p.assets
    lineage.value = l
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}

onMounted(() => load(props.id))
onBeforeRouteUpdate((to) => {
  if (dirty.value && !confirm('有未儲存的修改，確定離開？')) return false
  load(Number(to.params.id))
})
onBeforeRouteLeave(() => {
  if (dirty.value && !confirm('有未儲存的修改，確定離開？')) return false
})
const beforeUnload = (e: BeforeUnloadEvent) => {
  if (dirty.value) e.preventDefault()
}
window.addEventListener('beforeunload', beforeUnload)

// Check for changes by others: every 20s while the tab is visible, and when returning to the tab.
async function checkForUpdates() {
  if (!script.value || busy.value || conflict.value || document.visibilityState !== 'visible') return
  try {
    const latest = await api.script(script.value.id)
    if (latest.version === script.value.version) return
    if (!dirty.value) {
      apply(latest)
      toast(`${latest.last_editor || '其他人'} 更新了這支腳本，已載入最新版`)
    } else {
      newerOnServer.value = latest
    }
  } catch {
    /* ignore polling errors */
  }
}
const pollTimer = window.setInterval(checkForUpdates, POLL_MS)
document.addEventListener('visibilitychange', checkForUpdates)
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  document.removeEventListener('visibilitychange', checkForUpdates)
  window.clearInterval(pollTimer)
})

function showConflict(message: string, current: Script, withMine: boolean) {
  conflict.value = {
    message,
    current,
    mine: withMine ? { title: title.value, shots: shots.value.map((x) => ({ ...x })) } : null,
  }
}

function compareWithServer() {
  if (newerOnServer.value) {
    showConflict(`${newerOnServer.value.last_editor || '其他人'} 已經修改過這支腳本`, newerOnServer.value, true)
  }
}

function loadLatest() {
  if (conflict.value) apply(conflict.value.current)
  conflict.value = null
}

async function overwrite() {
  if (!conflict.value) return
  const base = conflict.value.current.version
  conflict.value = null
  await save(base)
}

watch([shots, title], () => {
  if (script.value) dirty.value = true
}, { deep: true, flush: 'sync' })

function issuesFor(idx: number) {
  // Only show server issues when the card hasn't been edited since; live counters cover the rest.
  return script.value?.issues.filter((i) => i.shot_idx === idx) ?? []
}

function renumber(list: Shot[]) {
  return list.map((s, i) => ({ ...s, idx: i + 1 }))
}
function removeShot(idx: number) {
  if (shots.value.length <= 1) return
  shots.value = renumber(shots.value.filter((s) => s.idx !== idx))
}
function moveUp(idx: number) {
  const list = [...shots.value]
  const i = list.findIndex((s) => s.idx === idx)
  if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]]
  shots.value = renumber(list)
}
function addShot() {
  shots.value = renumber([
    ...shots.value,
    { idx: 0, seconds: 2, source: 'ai_generate', beat: '', visual: '', camera: '', on_screen_text: '', voiceover: '', asset_refs: [] },
  ])
}

// baseVersion: the server version my edits are based on. Overwrite passes the newer one on purpose.
async function save(baseVersion?: number) {
  if (!script.value) return
  busy.value = true
  try {
    apply(
      await api.updateScript(script.value.id, {
        version: baseVersion ?? script.value.version,
        title: title.value,
        shots: shots.value,
      }),
    )
    toast('已儲存並重新檢查')
  } catch (e) {
    const c = asConflict(e)
    if (c) showConflict(c.message, c.current, true)
    else toast(errMsg(e), 'err')
  } finally {
    busy.value = false
  }
}

function discard() {
  if (script.value) apply(script.value)
}

async function act(fn: () => Promise<Script>, msg: string) {
  busy.value = true
  try {
    apply(await fn())
    toast(msg)
  } catch (e) {
    const c = asConflict(e)
    if (c) showConflict(c.message, c.current, false)
    else toast(errMsg(e), 'err')
  } finally {
    busy.value = false
  }
}

const version = () => script.value?.version
const approve = () => act(() => api.review(props.id, { action: 'approve', version: version() }), '已核准')
const reject = (tags: string[], note: string) => {
  showReject.value = false
  act(() => api.review(props.id, { action: 'reject', reason_tags: tags, note, version: version() }), '已退回')
}
const addComment = async () => {
  if (!comment.value.trim()) return
  await act(() => api.review(props.id, { action: 'comment', note: comment.value.trim() }), '已留言')
  comment.value = ''
}
const markExported = () => act(() => api.markExported(props.id), '已標記匯出')

async function openRegen(shotIdx: number | null) {
  regen.value = { open: true, shotIdx, instruction: '', modelId: null }
  if (!models.value.length) {
    try {
      models.value = (await api.modelProfiles()).filter((m) => m.enabled)
    } catch {
      /* the select just stays on "same model" */
    }
  }
}

async function runRegen() {
  if (!script.value) return
  if (dirty.value && !confirm('重新生成會以「已儲存」的版本為基礎，未儲存的修改不會帶入。繼續？')) return
  busy.value = true
  const { shotIdx, instruction, modelId } = regen.value
  regen.value.open = false
  try {
    const s = await api.regenerate(script.value.id, { instruction, shot_idx: shotIdx, model_profile_id: modelId })
    dirty.value = false
    toast('已產生新版本')
    router.push(`/scripts/${s.id}`)
  } catch (e) {
    toast(errMsg(e), 'err')
  } finally {
    busy.value = false
  }
}

async function duplicate() {
  if (!script.value) return
  const s = await api.duplicate(script.value.id)
  router.push(`/scripts/${s.id}`)
}
</script>

<template>
  <template v-if="script">
    <div class="page-head">
      <div>
        <RouterLink :to="`/products/${script.product_id}`" class="small">← {{ script.product_name }}</RouterLink>
        <div class="row" style="margin-top: 4px">
          <input v-if="!readonly" v-model="title" class="title-input" />
          <h1 v-else>{{ script.title }}</h1>
          <StatusBadge :status="script.status" />
        </div>
        <p class="muted small">
          #{{ script.id }} v{{ script.version }}<template v-if="script.last_editor">（{{ script.last_editor }} 最後修改）</template> · {{ script.hook_variant }} · {{ script.template_name }} ·
          <span :class="{ bad: totalSeconds !== script.template_seconds }">{{ totalSeconds }} / {{ script.template_seconds }} 秒</span>
          · {{ script.model_profile_name || script.model_id }}<template v-if="script.latency_ms">（{{ (script.latency_ms / 1000).toFixed(1) }}s）</template> · prompt {{ script.prompt_version }}
          <template v-if="script.instruction"> · 指示：「{{ script.instruction }}」</template>
        </p>
      </div>
      <div class="row">
        <template v-if="dirty">
          <button @click="discard">放棄修改</button>
          <button class="primary" :disabled="busy" @click="save()">儲存</button>
        </template>
        <template v-else-if="!readonly">
          <button :disabled="busy" @click="openRegen(null)">↻ 整支重寫</button>
          <button class="danger" :disabled="busy" @click="showReject = true">退回</button>
          <button class="ok" :disabled="busy || errorCount > 0" :title="errorCount ? '還有錯誤未修正' : ''" @click="approve">核准</button>
        </template>
        <template v-else>
          <button @click="duplicate">複製一版來改</button>
          <button @click="api.downloadCsv(script.id)">下載分鏡表 CSV</button>
          <button @click="api.downloadPrompts(script.id)">下載 AI 提示詞</button>
          <button v-if="script.status === 'approved'" class="primary" @click="markExported">標記已匯出</button>
        </template>
      </div>
    </div>

    <div class="grid" style="grid-template-columns: 1fr 300px; align-items: start">
      <div>
        <div v-for="(i, n) in generalIssues" :key="n" class="issue" :class="i.level">{{ i.message }}</div>
        <div v-if="newerOnServer" class="issue error row" style="justify-content: space-between">
          <span>{{ newerOnServer.last_editor || '其他人' }} 剛修改了這支腳本（v{{ newerOnServer.version }}），你的修改還沒儲存。</span>
          <button @click="compareWithServer">比對差異</button>
        </div>
        <p v-else-if="dirty" class="issue warning">有未儲存的修改，儲存後會重新檢查。</p>

        <ShotCard
          v-for="(s, n) in shots"
          :key="s.idx + '-' + n"
          v-model="shots[n]"
          :issues="dirty ? [] : issuesFor(s.idx)"
          :readonly="readonly"
          :chars-per-second="cps"
          :text-max="textMax"
          :assets="assets"
          :busy="busy"
          @regenerate="openRegen"
          @remove="removeShot"
          @move-up="moveUp"
        />
        <button v-if="!readonly" @click="addShot">＋ 新增鏡頭</button>
      </div>

      <aside class="grid">
        <div class="panel legend small">
          <div><i class="dot ai_generate" />AI 生成</div>
          <div><i class="dot real_footage" />實拍（人物穿著）</div>
          <div><i class="dot template" />程式套版</div>
        </div>

        <div class="panel">
          <h3>審核紀錄</h3>
          <div v-for="r in script.reviews" :key="r.id" class="history">
            <div class="row">
              <strong>{{ ACTION_LABEL[r.action] ?? r.action }}</strong>
              <span class="muted small">{{ r.reviewer || '匿名' }} · {{ new Date(r.created_at).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' }) }}</span>
            </div>
            <div v-if="r.reason_tags.length" class="tags"><span v-for="t in r.reason_tags" :key="t" class="pill err">{{ t }}</span></div>
            <div v-if="r.note" class="small">{{ r.note }}</div>
          </div>
          <p v-if="!script.reviews.length" class="muted small">還沒有紀錄</p>
          <textarea v-model="comment" placeholder="留言給團隊…" rows="2" style="margin-top: 8px" />
          <button style="margin-top: 6px" :disabled="!comment.trim()" @click="addComment">留言</button>
        </div>

        <div v-if="lineage.length > 1" class="panel">
          <h3>版本關係</h3>
          <RouterLink
            v-for="l in lineage"
            :key="l.id"
            :to="`/scripts/${l.id}`"
            class="lineage"
            :class="{ current: l.id === script.id }"
          >
            #{{ l.id }} {{ l.title }} <StatusBadge :status="l.status" />
          </RouterLink>
        </div>
      </aside>
    </div>

    <ConflictDialog
      v-if="conflict"
      :message="conflict.message"
      :current="conflict.current"
      :mine="conflict.mine"
      @load-latest="loadLatest"
      @overwrite="overwrite"
      @cancel="conflict = null"
    />

    <RejectDialog v-if="showReject" :tags="store.config?.reject_tags ?? []" @cancel="showReject = false" @submit="reject" />

    <div v-if="regen.open" class="modal-backdrop" @click.self="regen.open = false">
      <div class="modal">
        <h2>{{ regen.shotIdx ? `重寫第 ${regen.shotIdx} 個鏡頭` : '整支重寫' }}</h2>
        <p class="muted small">會產生一個新版本，原版本保留。</p>
        <textarea v-model="regen.instruction" rows="3" placeholder="告訴 AI 要怎麼改，例如：更口語一點、改成通勤情境" />
        <label class="field" style="margin-top: 10px">
          <span>用哪個模型</span>
          <select v-model="regen.modelId">
            <option :value="null">同一個模型（{{ script.model_profile_name || script.model_id }}）</option>
            <option v-for="m in models.filter((x) => x.id !== script?.model_profile_id)" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select>
        </label>
        <div class="actions">
          <button @click="regen.open = false">取消</button>
          <button class="primary" @click="runRegen">產生</button>
        </div>
      </div>
    </div>
  </template>
</template>

<style scoped>
.title-input { font-size: 20px; font-weight: 700; width: min(520px, 60vw); }
.bad { color: var(--err); font-weight: 600; }
.legend div { display: flex; align-items: center; gap: 8px; margin: 2px 0; }
.dot { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
.dot.ai_generate { background: var(--info); }
.dot.real_footage { background: var(--warn); }
.dot.template { background: var(--muted); }
.history { padding: 8px 0; border-bottom: 1px solid var(--line); }
.lineage { display: flex; gap: 6px; align-items: center; padding: 4px 0; font-size: 13px; }
.lineage.current { font-weight: 700; color: var(--ink); }
</style>
