<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../api'
import { errMsg, loadConfig, toast } from '../store'
import type { ModelProfile, ModelProfileInput, ModelStats, ModelTestResult, ProviderInfo, VideoTemplate } from '../types'

const profiles = ref<ModelProfile[]>([])
const stats = ref<Record<number, ModelStats>>({})
const providers = ref<ProviderInfo[]>([])
const templates = ref<VideoTemplate[]>([])
const templateFilter = ref<number | ''>('')
const tests = ref<Record<number, ModelTestResult | 'running'>>({})

const editing = ref<(ModelProfileInput & { id?: number }) | null>(null)
const saving = ref(false)

const providerOf = (id: string) => providers.value.find((p) => p.id === id)
const editingProvider = computed(() => (editing.value ? providerOf(editing.value.provider) : undefined))

// Common setups, so nobody has to remember base URLs.
const PRESETS: { label: string; values: Partial<ModelProfileInput> }[] = [
  { label: 'OpenAI', values: { provider: 'openai', base_url: '', api_key_env: 'OPENAI_API_KEY' } },
  { label: 'Claude（Anthropic）', values: { provider: 'anthropic', base_url: '', api_key_env: 'ANTHROPIC_API_KEY' } },
  {
    label: 'Gemini（OpenAI 相容）',
    values: { provider: 'openai', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai/', api_key_env: 'GEMINI_API_KEY' },
  },
  { label: 'OpenRouter', values: { provider: 'openai', base_url: 'https://openrouter.ai/api/v1', api_key_env: 'OPENROUTER_API_KEY' } },
  { label: 'DeepSeek', values: { provider: 'openai', base_url: 'https://api.deepseek.com', api_key_env: 'DEEPSEEK_API_KEY' } },
  { label: 'Mock', values: { provider: 'mock', base_url: '', api_key_env: '', model: 'mock' } },
]

async function loadStats() {
  const rows = await api.modelStats(templateFilter.value || undefined)
  stats.value = Object.fromEntries(rows.map((r) => [r.profile_id, r]))
}

async function load() {
  try {
    ;[profiles.value, providers.value, templates.value] = await Promise.all([
      api.modelProfiles(),
      api.providers(),
      api.templates(),
    ])
    await loadStats()
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}
onMounted(load)
watch(templateFilter, () => loadStats().catch((e) => toast(errMsg(e), 'err')))

function blank(): ModelProfileInput {
  return {
    name: '',
    provider: 'openai',
    model: '',
    base_url: '',
    api_key_env: 'OPENAI_API_KEY',
    temperature: null,
    max_tokens: 4000,
    price_input_per_mtok: null,
    price_output_per_mtok: null,
    enabled: true,
    notes: '',
  }
}

function startNew() {
  editing.value = blank()
}
function startEdit(p: ModelProfile) {
  const { is_default: _d, key_configured: _k, script_count: _c, ...rest } = p
  editing.value = { ...rest }
}
function applyPreset(values: Partial<ModelProfileInput>) {
  if (editing.value) editing.value = { ...editing.value, ...values }
}

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && !Number.isNaN(v) ? v : null
}

async function save() {
  if (!editing.value) return
  saving.value = true
  const { id, ...body } = editing.value
  const clean: ModelProfileInput = {
    ...body,
    name: body.name.trim(),
    model: body.model.trim(),
    base_url: body.base_url.trim(),
    api_key_env: body.api_key_env.trim().toUpperCase(),
    temperature: numOrNull(body.temperature),
    price_input_per_mtok: numOrNull(body.price_input_per_mtok),
    price_output_per_mtok: numOrNull(body.price_output_per_mtok),
  }
  try {
    const p = id ? await api.updateModelProfile(id, clean) : await api.createModelProfile(clean)
    editing.value = null
    await load()
    await loadConfig(true)
    toast(p.key_configured ? '已儲存，建議按「測試」確認可以用' : `已儲存。伺服器還沒有 ${p.api_key_env}，請加到伺服器的 .env 後執行 docker compose up -d`)
  } catch (e) {
    toast(errMsg(e), 'err')
  } finally {
    saving.value = false
  }
}

async function setDefault(p: ModelProfile) {
  try {
    await api.setDefaultModel(p.id)
    await load()
    await loadConfig(true)
    toast(`預設模型改為「${p.name}」`)
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}

async function toggleEnabled(p: ModelProfile) {
  const { is_default: _d, key_configured: _k, script_count: _c, id, ...body } = p
  try {
    await api.updateModelProfile(id, { ...body, enabled: !p.enabled })
    await load()
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}

async function remove(p: ModelProfile) {
  if (!confirm(`刪除「${p.name}」？`)) return
  try {
    await api.deleteModelProfile(p.id)
    await load()
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}

async function test(p: ModelProfile) {
  tests.value = { ...tests.value, [p.id]: 'running' }
  try {
    tests.value = { ...tests.value, [p.id]: await api.testModel(p.id) }
  } catch (e) {
    tests.value = { ...tests.value, [p.id]: { ok: false, message: errMsg(e), latency_ms: null, input_tokens: null, output_tokens: null, sample: null } }
  }
}

const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`)
const secs = (ms: number | null | undefined) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)}s`)
const num = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString())
const usd = (v: number | null | undefined) => (v == null ? '—' : v < 0.01 ? `$${v.toFixed(4)}` : `$${v.toFixed(3)}`)

// Highlight the best value per column among models with enough data
const MIN_DECIDED = 3
function best(key: keyof ModelStats, higher: boolean): number | null {
  const vals = profiles.value
    .map((p) => stats.value[p.id])
    .filter((s): s is ModelStats => !!s && s.approved + s.rejected >= MIN_DECIDED && s[key] != null)
    .map((s) => s[key] as number)
  if (vals.length < 2) return null
  return higher ? Math.max(...vals) : Math.min(...vals)
}
const bestApproval = computed(() => best('approval_rate', true))
const bestClean = computed(() => best('clean_rate', true))
const bestEdited = computed(() => best('edited_rate', false))
</script>

<template>
  <div class="page-head">
    <div>
      <h1>模型</h1>
      <p class="muted">新增、測試、比較不同的 AI 模型。產生腳本時可以一次選多個來比較。</p>
    </div>
    <div class="row">
      <select v-model="templateFilter" style="width: auto" title="只看某個模板的統計">
        <option value="">所有模板</option>
        <option v-for="t in templates" :key="t.id" :value="t.id">{{ t.name }}</option>
      </select>
      <button class="primary" @click="startNew">＋ 新增模型</button>
    </div>
  </div>

  <div class="panel" style="padding: 0; overflow-x: auto">
    <table class="models">
      <thead>
        <tr>
          <th>模型</th>
          <th title="已產生的腳本數">產出</th>
          <th title="核准 ÷（核准＋退回）">核准率</th>
          <th title="產生時就沒有任何錯誤的比例">一次過關</th>
          <th title="被核准或退回前，有人手動修改過的比例（越低越好）">需要手改</th>
          <th>平均耗時</th>
          <th title="每支腳本平均 token（輸入 / 輸出）">Token</th>
          <th title="依你填的單價估算">每支成本</th>
          <th>常見退回原因</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <template v-for="p in profiles" :key="p.id">
          <tr :class="{ disabled: !p.enabled }">
            <td>
              <div class="row" style="gap: 6px">
                <strong>{{ p.name }}</strong>
                <span v-if="p.is_default" class="pill ok">預設</span>
                <span v-if="!p.enabled" class="pill">停用</span>
                <span v-if="!p.key_configured" class="pill err" :title="`伺服器 .env 沒有 ${p.api_key_env}`">缺 API key</span>
              </div>
              <div class="muted small">{{ providerOf(p.provider)?.label ?? p.provider }} · {{ p.model }}</div>
            </td>
            <td>
              {{ stats[p.id]?.total ?? 0 }}
              <div v-if="stats[p.id]?.total" class="muted small">✓{{ stats[p.id].approved }} ✕{{ stats[p.id].rejected }} ⋯{{ stats[p.id].in_review }}</div>
            </td>
            <td :class="{ best: bestApproval != null && stats[p.id]?.approval_rate === bestApproval }">{{ pct(stats[p.id]?.approval_rate) }}</td>
            <td :class="{ best: bestClean != null && stats[p.id]?.clean_rate === bestClean }">{{ pct(stats[p.id]?.clean_rate) }}</td>
            <td :class="{ best: bestEdited != null && stats[p.id]?.edited_rate === bestEdited }">{{ pct(stats[p.id]?.edited_rate) }}</td>
            <td>{{ secs(stats[p.id]?.avg_latency_ms) }}</td>
            <td class="small">{{ num(stats[p.id]?.avg_input_tokens) }} / {{ num(stats[p.id]?.avg_output_tokens) }}</td>
            <td>{{ usd(stats[p.id]?.est_cost_per_script_usd) }}</td>
            <td>
              <div class="tags">
                <span v-for="[tag, n] in stats[p.id]?.top_reject_tags ?? []" :key="tag" class="pill err">{{ tag }} {{ n }}</span>
              </div>
            </td>
            <td class="actions">
              <button :disabled="tests[p.id] === 'running'" @click="test(p)">
                <span v-if="tests[p.id] === 'running'" class="spinner" />測試
              </button>
              <button @click="startEdit(p)">編輯</button>
              <button v-if="!p.is_default && p.enabled" @click="setDefault(p)">設為預設</button>
              <button v-if="!p.is_default" class="link" @click="toggleEnabled(p)">{{ p.enabled ? '停用' : '啟用' }}</button>
              <button v-if="!p.is_default && !p.script_count" class="link danger" @click="remove(p)">刪除</button>
            </td>
          </tr>
          <tr v-if="tests[p.id] && tests[p.id] !== 'running'" class="test-row">
            <td colspan="10">
              <template v-for="t in [tests[p.id] as ModelTestResult]" :key="p.id">
                <div class="issue" :class="t.ok ? 'ok' : 'error'">
                  {{ t.ok ? '✓' : '✕' }} {{ t.message }}
                  <template v-if="t.ok">
                    · {{ secs(t.latency_ms) }} · {{ t.input_tokens ?? '?' }} / {{ t.output_tokens ?? '?' }} tokens
                    · 範例：「{{ t.sample?.title }}」／{{ t.sample?.first_shot.on_screen_text || t.sample?.first_shot.visual }}
                  </template>
                </div>
              </template>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <p class="muted small" style="padding: 8px 16px">
      綠色 = 該欄表現最好（至少 {{ MIN_DECIDED }} 支已審核才列入比較）。核准率會受審核人標準影響，樣本少時參考就好。
    </p>
  </div>

  <div v-if="editing" class="modal-backdrop" @click.self="editing = null">
    <div class="modal wide">
      <h2>{{ editing.id ? '編輯模型' : '新增模型' }}</h2>

      <div v-if="!editing.id" class="field" style="margin-bottom: 16px">
        <span class="muted small">快速套用</span>
        <div class="tags" style="margin-top: 4px">
          <button v-for="pr in PRESETS" :key="pr.label" class="tag-toggle" @click="applyPreset(pr.values)">{{ pr.label }}</button>
        </div>
      </div>

      <div class="grid two" style="gap: 0 16px">
        <label class="field"><span>顯示名稱</span><input v-model="editing.name" placeholder="例如：GPT 正式版、Claude 試用" /></label>
        <label class="field">
          <span>Provider</span>
          <select v-model="editing.provider">
            <option v-for="pr in providers" :key="pr.id" :value="pr.id">{{ pr.label }}</option>
          </select>
        </label>
        <label class="field">
          <span>模型名稱</span>
          <input v-model="editing.model" :placeholder="editingProvider?.model_hint" />
        </label>
        <label class="field">
          <span>Base URL／區域</span>
          <input v-model="editing.base_url" :placeholder="editingProvider?.base_url_hint" />
        </label>
        <label v-if="editingProvider?.needs_api_key" class="field">
          <span>API key 環境變數名稱</span>
          <input v-model="editing.api_key_env" placeholder="OPENAI_API_KEY" />
          <em class="muted small">金鑰本身寫在伺服器的 .env，不會存進資料庫，也不會出現在網頁上</em>
        </label>
        <label class="field">
          <span>Temperature（留空 = 模型預設）</span>
          <input v-model.number="editing.temperature" type="number" min="0" max="2" step="0.1" />
        </label>
        <label class="field">
          <span>最大輸出 token</span>
          <input v-model.number="editing.max_tokens" type="number" min="256" step="256" />
        </label>
        <div class="field">
          <span class="muted small">單價（USD／每百萬 token，選填，用來估成本）</span>
          <div class="row" style="flex-wrap: nowrap">
            <input v-model.number="editing.price_input_per_mtok" type="number" min="0" step="0.01" placeholder="輸入" />
            <input v-model.number="editing.price_output_per_mtok" type="number" min="0" step="0.01" placeholder="輸出" />
          </div>
        </div>
      </div>
      <label class="field"><span>備註</span><textarea v-model="editing.notes" rows="2" placeholder="例如：試用到月底、速度快但文案較硬" /></label>

      <div class="actions">
        <button @click="editing = null">取消</button>
        <button class="primary" :disabled="saving || !editing.name.trim()" @click="save">儲存</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.models th { white-space: nowrap; }
.models td { vertical-align: middle; }
.models tr.disabled td { opacity: 0.55; }
.models td.best { color: var(--ok); font-weight: 700; }
.models .actions { white-space: nowrap; text-align: right; }
.models .actions button { margin-left: 4px; }
.test-row td { padding-top: 0; border-bottom: 1px solid var(--line); }
.issue.ok { background: var(--ok-soft); color: var(--ok); }
.modal.wide { width: min(760px, 94vw); max-height: 92vh; overflow: auto; }
.field em { display: block; margin-top: 2px; font-style: normal; }
</style>
