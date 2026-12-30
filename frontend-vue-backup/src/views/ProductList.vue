<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { errMsg, loadConfig, toast } from '../store'
import type { Product } from '../types'

const router = useRouter()
const products = ref<Product[]>([])
const loading = ref(true)
const fileInput = ref<HTMLInputElement>()

async function load() {
  loading.value = true
  try {
    products.value = await api.products()
  } catch (e) {
    toast(errMsg(e), 'err')
  } finally {
    loading.value = false
  }
}

async function onImport(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const r = await api.importProducts(file)
    toast(`新增 ${r.created}、更新 ${r.updated}${r.errors.length ? `，${r.errors.length} 行有錯` : ''}`, r.errors.length ? 'err' : 'ok')
    if (r.errors.length) console.warn(r.errors)
    await load()
  } catch (err) {
    toast(errMsg(err), 'err')
  } finally {
    if (fileInput.value) fileInput.value.value = ''
  }
}

onMounted(() => {
  load()
  loadConfig().catch(() => {})
})
</script>

<template>
  <div class="page-head">
    <div>
      <h1>產品</h1>
      <p class="muted">選一個產品來產生腳本</p>
    </div>
    <div class="row">
      <input ref="fileInput" type="file" accept=".csv" hidden @change="onImport" />
      <button title="欄位：sku,name,series,price,selling_points,facts,target_scenarios,forbidden_claims,assets（清單用 | 分隔）" @click="fileInput?.click()">匯入 CSV</button>
      <button class="primary" @click="router.push('/products/new')">＋ 新增產品</button>
    </div>
  </div>

  <div class="panel" style="padding: 0">
    <table>
      <thead>
        <tr>
          <th>SKU</th>
          <th>名稱</th>
          <th>系列</th>
          <th>價格</th>
          <th>賣點</th>
          <th>腳本</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in products" :key="p.id" class="clickable" @click="router.push(`/products/${p.id}`)">
          <td class="muted">{{ p.sku }}</td>
          <td><strong>{{ p.name }}</strong></td>
          <td>{{ p.series }}</td>
          <td>{{ p.price ? `NT$${p.price}` : '—' }}</td>
          <td><div class="tags"><span v-for="s in p.selling_points" :key="s" class="pill">{{ s }}</span></div></td>
          <td>
            <div class="tags">
              <span v-if="p.status_counts.in_review" class="pill in_review">待審 {{ p.status_counts.in_review }}</span>
              <span v-if="p.status_counts.approved" class="pill approved">核准 {{ p.status_counts.approved }}</span>
              <span v-if="p.status_counts.exported" class="pill exported">匯出 {{ p.status_counts.exported }}</span>
              <span v-if="p.status_counts.rejected" class="pill rejected">退回 {{ p.status_counts.rejected }}</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-if="!loading && !products.length" class="empty">還沒有產品，先新增或匯入 CSV</div>
    <div v-if="loading" class="empty"><span class="spinner" /></div>
  </div>
</template>
