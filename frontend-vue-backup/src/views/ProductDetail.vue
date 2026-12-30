<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import StatusBadge from '../components/StatusBadge.vue'
import { errMsg, loadConfig, store, toast } from '../store'
import type { ModelProfile, Product, ScriptSummary, VideoTemplate } from '../types'

const props = defineProps<{ id: number }>()
const router = useRouter()

const product = ref<Product>()
const templates = ref<VideoTemplate[]>([])
const scripts = ref<ScriptSummary[]>([])
const statusFilter = ref('')
const compareIds = ref<number[]>([])

const gen = ref({ template_id: 0, count: 3, hooks: [] as string[], instruction: '', models: [] as number[] })
const models = ref<ModelProfile[]>([])
const usableModels = computed(() => models.value.filter((m) => m.enabled))
const totalCalls = computed(() => gen.value.count * Math.max(gen.value.models.length, 1))
const generating = ref(false)
const uploading = ref(false)
const fileInput = ref<HTMLInputElement>()

const filtered = computed(() =>
  statusFilter.value ? scripts.value.filter((s) => s.status === statusFilter.value) : scripts.value,
)
const templateName = (id: number) => templates.value.find((t) => t.id === id)?.name ?? `#${id}`

async function loadScripts() {
  scripts.value = await api.productScripts(props.id)
}

onMounted(async () => {
  try {
    const [p, t, , m] = await Promise.all([api.product(props.id), api.templates(), loadConfig(), api.modelProfiles()])
    product.value = p
    templates.value = t
    models.value = m
    if (t.length) gen.value.template_id = t[0].id
    const def = m.find((x) => x.is_default && x.enabled)
    if (def) gen.value.models = [def.id]
    await loadScripts()
  } catch (e) {
    toast(errMsg(e), 'err')
  }
})

function toggleModel(id: number) {
  const ms = gen.value.models
  if (ms.includes(id)) gen.value.models = ms.filter((x) => x !== id)
  else if (ms.length < 4) gen.value.models = [...ms, id]
  else toast('一次最多比較 4 個模型', 'err')
}

function toggleHook(h: string) {
  const hooks = gen.value.hooks
  gen.value.hooks = hooks.includes(h) ? hooks.filter((x) => x !== h) : [...hooks, h]
}

async function generate() {
  generating.value = true
  try {
    const res = await api.generate(props.id, {
      template_id: gen.value.template_id,
      count: gen.value.count,
      hook_variants: gen.value.hooks.length ? gen.value.hooks : undefined,
      instruction: gen.value.instruction.trim(),
      model_profile_ids: gen.value.models.length ? gen.value.models : undefined,
    })
    const created = res.scripts
    if (res.errors.length) {
      toast(
        `已產生 ${created.length} 個版本；失敗：` + res.errors.map((e) => `${e.profile}（${e.message}）`).join('、'),
        'err',
      )
    } else {
      toast(`已產生 ${created.length} 個版本`)
    }
    await loadScripts()
    // Several models → compare the same hook across models; one model → its first versions
    const byModel = new Set(created.map((s) => s.model_profile_id))
    if (byModel.size > 1) {
      const hook = created[0].hook_variant
      compareIds.value = created.filter((s) => s.hook_variant === hook).map((s) => s.id).slice(0, 4)
    } else {
      compareIds.value = created.map((s) => s.id).slice(0, 3)
    }
  } catch (e) {
    toast(errMsg(e), 'err')
  } finally {
    generating.value = false
  }
}

function toggleCompare(id: number) {
  const ids = compareIds.value
  if (ids.includes(id)) compareIds.value = ids.filter((x) => x !== id)
  else if (ids.length < 4) compareIds.value = [...ids, id]
  else toast('最多比較 4 個版本', 'err')
}

async function uploadAsset(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file || !product.value) return
  uploading.value = true
  try {
    const { key, upload_url } = await api.presignAsset(product.value.id, file)
    const put = await fetch(upload_url, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
    })
    if (!put.ok) throw new Error(`S3 上傳失敗（${put.status}），請檢查 bucket CORS 設定`)
    product.value = await api.attachAsset(product.value.id, key)
    toast('已上傳')
  } catch (err) {
    toast(errMsg(err), 'err')
  } finally {
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

async function openAsset(key: string) {
  if (!product.value) return
  const { url } = await api.assetUrl(product.value.id, key)
  if (url) window.open(url, '_blank')
  else toast('未設定 S3，無法預覽', 'err')
}
</script>

<template>
  <template v-if="product">
    <div class="page-head">
      <div>
        <RouterLink to="/products" class="small">← 產品</RouterLink>
        <h1>{{ product.name }}</h1>
        <p class="muted">{{ product.sku }} · {{ product.series }} · {{ product.price ? `NT$${product.price}` : '未定價' }}</p>
      </div>
      <button @click="router.push(`/products/${product.id}/edit`)">編輯產品資料</button>
    </div>

    <div class="grid side">
      <div class="grid">
        <div class="panel">
          <h2>產生腳本</h2>
          <label class="field">
            <span>模板</span>
            <select v-model.number="gen.template_id">
              <option v-for="t in templates" :key="t.id" :value="t.id">{{ t.name }}（{{ t.total_seconds }} 秒）</option>
            </select>
          </label>
          <div class="field">
            <span class="muted small">模型（選多個會各產生一組，方便比較）</span>
            <div class="tags" style="margin-top: 4px">
              <button
                v-for="m in usableModels"
                :key="m.id"
                class="tag-toggle"
                :class="{ on: gen.models.includes(m.id) }"
                :title="m.key_configured ? m.model : `伺服器缺 ${m.api_key_env}`"
                @click="toggleModel(m.id)"
              >{{ m.name }}<template v-if="!m.key_configured"> ⚠</template></button>
            </div>
            <RouterLink to="/models" class="small">管理模型 →</RouterLink>
          </div>
          <label class="field">
            <span>每個模型產生幾版</span>
            <select v-model.number="gen.count">
              <option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <div class="field">
            <span class="muted small">開場類型（不選則自動輪流）</span>
            <div class="tags" style="margin-top: 4px">
              <button
                v-for="h in store.config?.hook_variants ?? []"
                :key="h"
                class="tag-toggle"
                :class="{ on: gen.hooks.includes(h) }"
                @click="toggleHook(h)"
              >{{ h }}</button>
            </div>
          </div>
          <label class="field">
            <span>額外指示（選填）</span>
            <textarea v-model="gen.instruction" placeholder="例如：強調夏天悶熱、針對上班族" />
          </label>
          <button class="primary" style="width: 100%; justify-content: center" :disabled="generating || !gen.template_id" @click="generate">
            <span v-if="generating" class="spinner" />{{ generating ? '生成中…' : `產生腳本（${totalCalls} 次呼叫）` }}
          </button>
        </div>

        <div class="panel">
          <h3>產品依據</h3>
          <p class="small"><span class="muted">賣點：</span>{{ product.selling_points.join('、') || '—' }}</p>
          <p class="small"><span class="muted">事實：</span>{{ product.facts.join('、') || '—' }}</p>
          <p class="small"><span class="muted">情境：</span>{{ product.target_scenarios.join('、') || '—' }}</p>
          <p class="small"><span class="muted">禁用：</span>{{ product.forbidden_claims.join('、') || '—' }}</p>
          <h3 style="margin-top: 12px">素材</h3>
          <div class="tags">
            <button v-for="a in product.assets" :key="a" class="tag-toggle" @click="openAsset(a)">{{ a.split('/').pop() }}</button>
            <span v-if="!product.assets.length" class="muted small">尚無素材</span>
          </div>
          <template v-if="store.config?.s3_enabled">
            <input ref="fileInput" type="file" accept="image/*,video/*" hidden @change="uploadAsset" />
            <button style="margin-top: 8px" :disabled="uploading" @click="fileInput?.click()">
              <span v-if="uploading" class="spinner" />上傳到 S3
            </button>
          </template>
        </div>
      </div>

      <div class="panel" style="padding: 0">
        <div class="row" style="padding: 12px 16px; justify-content: space-between">
          <div class="row">
            <h2 style="margin: 0">版本</h2>
            <select v-model="statusFilter" style="width: auto">
              <option value="">全部</option>
              <option value="in_review">待審</option>
              <option value="approved">核准</option>
              <option value="rejected">退回</option>
              <option value="exported">已匯出</option>
            </select>
          </div>
          <button :disabled="compareIds.length < 2" @click="router.push({ name: 'compare', query: { ids: compareIds.join(',') } })">
            並排比較（{{ compareIds.length }}）
          </button>
        </div>
        <table>
          <thead>
            <tr><th style="width: 32px" /><th>標題</th><th>開場</th><th>模型</th><th>模板</th><th>檢查</th><th>狀態</th><th>時間</th></tr>
          </thead>
          <tbody>
            <tr v-for="s in filtered" :key="s.id" class="clickable" @click="router.push(`/scripts/${s.id}`)">
              <td @click.stop><input type="checkbox" :checked="compareIds.includes(s.id)" @change="toggleCompare(s.id)" /></td>
              <td>
                {{ s.title }}
                <span v-if="s.parent_id" class="muted small">（改自 #{{ s.parent_id }}）</span>
                <span v-if="s.edited" class="muted small">· 已手改</span>
              </td>
              <td>{{ s.hook_variant }}</td>
              <td class="small">{{ s.model_profile_name || s.model_id || '—' }}</td>
              <td class="small">{{ templateName(s.template_id) }}</td>
              <td>
                <span v-if="s.error_count" class="pill err">{{ s.error_count }} 錯誤</span>
                <span v-if="s.warning_count" class="pill warn">{{ s.warning_count }} 提醒</span>
                <span v-if="!s.error_count && !s.warning_count" class="pill ok">通過</span>
              </td>
              <td><StatusBadge :status="s.status" /></td>
              <td class="muted small">{{ new Date(s.created_at).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' }) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!filtered.length" class="empty">還沒有腳本，從左邊產生第一批</div>
      </div>
    </div>
  </template>
</template>
