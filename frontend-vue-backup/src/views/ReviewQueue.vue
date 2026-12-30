<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import StatusBadge from '../components/StatusBadge.vue'
import { errMsg, toast } from '../store'
import type { Product, ScriptSummary } from '../types'

const router = useRouter()
const status = ref('in_review')
const scripts = ref<ScriptSummary[]>([])
const products = ref<Record<number, Product>>({})

async function load() {
  try {
    const [s, p] = await Promise.all([api.scripts(status.value || undefined), api.products()])
    scripts.value = s
    products.value = Object.fromEntries(p.map((x) => [x.id, x]))
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}
onMounted(load)
watch(status, load)
</script>

<template>
  <div class="page-head">
    <div>
      <h1>審核佇列</h1>
      <p class="muted">所有產品的腳本</p>
    </div>
    <select v-model="status" style="width: auto">
      <option value="in_review">待審</option>
      <option value="approved">核准</option>
      <option value="rejected">退回</option>
      <option value="exported">已匯出</option>
      <option value="">全部</option>
    </select>
  </div>
  <div class="panel" style="padding: 0">
    <table>
      <thead><tr><th>#</th><th>產品</th><th>標題</th><th>開場</th><th>模型</th><th>檢查</th><th>狀態</th><th>更新</th></tr></thead>
      <tbody>
        <tr v-for="s in scripts" :key="s.id" class="clickable" @click="router.push(`/scripts/${s.id}`)">
          <td class="muted">{{ s.id }}</td>
          <td>{{ products[s.product_id]?.name ?? s.product_id }}</td>
          <td>{{ s.title }}</td>
          <td>{{ s.hook_variant }}</td>
          <td class="small">{{ s.model_profile_name || s.model_id || '—' }}</td>
          <td>
            <span v-if="s.error_count" class="pill err">{{ s.error_count }} 錯誤</span>
            <span v-if="s.warning_count" class="pill warn">{{ s.warning_count }} 提醒</span>
            <span v-if="!s.error_count && !s.warning_count" class="pill ok">通過</span>
          </td>
          <td><StatusBadge :status="s.status" /></td>
          <td class="muted small">{{ new Date(s.updated_at).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' }) }}</td>
        </tr>
      </tbody>
    </table>
    <div v-if="!scripts.length" class="empty">這裡沒有腳本</div>
  </div>
</template>
