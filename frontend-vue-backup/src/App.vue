<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { session } from './api'
import { loadConfig, store } from './store'

const route = useRoute()
onMounted(() => loadConfig().catch(() => {}))
const reviewer = ref(session.reviewer)
function saveReviewer() {
  session.reviewer = reviewer.value.trim()
}
</script>

<template>
  <header v-if="route.name !== 'login'" class="topbar">
    <RouterLink to="/products" class="brand">Shuāng <span>腳本工作室</span></RouterLink>
    <nav>
      <RouterLink to="/products">產品</RouterLink>
      <RouterLink to="/queue">審核佇列</RouterLink>
      <RouterLink to="/models">模型</RouterLink>
      <RouterLink to="/settings">品牌與模板</RouterLink>
    </nav>
    <div class="spacer" />
    <RouterLink
      v-if="store.config?.default_model"
      to="/models"
      class="pill"
      :class="{ warn: store.config.default_model.provider === 'mock' }"
      :title="store.config.default_model.provider === 'mock' ? '預設模型是 Mock，產出為假資料' : '預設模型'"
    >預設：{{ store.config.default_model.name }}</RouterLink>
    <label class="reviewer">
      審核人
      <input v-model="reviewer" placeholder="你的名字" @change="saveReviewer" />
    </label>
  </header>
  <main class="container">
    <RouterView />
  </main>
  <div v-if="store.toast" class="toast" :class="store.toastKind">{{ store.toast }}</div>
</template>
