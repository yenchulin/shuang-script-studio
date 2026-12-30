<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import ListInput from '../components/ListInput.vue'
import { errMsg, toast } from '../store'
import type { ProductInput } from '../types'

const props = defineProps<{ id?: number }>()
const router = useRouter()

const form = ref<ProductInput>({
  sku: '',
  name: '',
  series: '',
  price: null,
  selling_points: [],
  facts: [],
  target_scenarios: [],
  forbidden_claims: [],
  assets: [],
})
const saving = ref(false)

onMounted(async () => {
  if (props.id) {
    const { id: _id, status_counts: _sc, ...rest } = await api.product(props.id)
    form.value = rest
  }
})

async function save() {
  saving.value = true
  try {
    // v-model.number leaves '' when the field is cleared
    const body = { ...form.value, price: typeof form.value.price === 'number' ? form.value.price : null }
    const p = props.id ? await api.updateProduct(props.id, body) : await api.createProduct(body)
    toast('已儲存')
    router.push(`/products/${p.id}`)
  } catch (e) {
    toast(errMsg(e), 'err')
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.id || !confirm('刪除產品會一併刪除它的所有腳本，確定嗎？')) return
  await api.deleteProduct(props.id)
  router.push('/products')
}
</script>

<template>
  <div class="page-head">
    <h1>{{ id ? '編輯產品' : '新增產品' }}</h1>
    <div class="row">
      <button v-if="id" class="danger" @click="remove">刪除</button>
      <button @click="router.back()">取消</button>
      <button class="primary" :disabled="saving || !form.sku || !form.name" @click="save">儲存</button>
    </div>
  </div>

  <div class="grid two">
    <div class="panel">
      <h2>基本資料</h2>
      <label class="field"><span>SKU</span><input v-model.trim="form.sku" /></label>
      <label class="field"><span>名稱</span><input v-model.trim="form.name" /></label>
      <label class="field"><span>系列</span><input v-model.trim="form.series" /></label>
      <label class="field"><span>價格（NT$）</span><input v-model.number="form.price" type="number" min="0" /></label>
      <label class="field"><span>素材檔名（一行一個；有設定 S3 時可在產品頁上傳）</span><ListInput v-model="form.assets" /></label>
    </div>
    <div class="panel">
      <h2>給 AI 的內容依據</h2>
      <p class="muted small">AI 只會用這裡的資訊，不會自己編規格。寫得越具體，腳本越好。</p>
      <label class="field"><span>賣點</span><ListInput v-model="form.selling_points" placeholder="輕薄透氣&#10;無鋼圈" /></label>
      <label class="field"><span>可宣稱的事實（材質、尺寸、數據）</span><ListInput v-model="form.facts" :rows="4" /></label>
      <label class="field"><span>使用情境</span><ListInput v-model="form.target_scenarios" placeholder="上班&#10;夏天" /></label>
      <label class="field"><span>不能說的話（禁用宣稱）</span><ListInput v-model="form.forbidden_claims" placeholder="矯正&#10;豐胸" /></label>
    </div>
  </div>
</template>
