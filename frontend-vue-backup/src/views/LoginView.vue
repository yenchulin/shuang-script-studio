<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, session } from '../api'

const router = useRouter()
const route = useRoute()
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  error.value = ''
  session.token = password.value
  try {
    await api.authCheck()
    router.replace((route.query.next as string) || '/products')
  } catch {
    error.value = '密碼不正確'
    session.token = ''
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login panel">
    <h1>Shuāng 腳本工作室</h1>
    <p class="muted">請輸入團隊共用密碼</p>
    <form @submit.prevent="submit">
      <input v-model="password" type="password" placeholder="密碼" autofocus />
      <p v-if="error" class="issue error">{{ error }}</p>
      <button class="primary" style="width: 100%; justify-content: center; margin-top: 12px" :disabled="loading">登入</button>
    </form>
  </div>
</template>

<style scoped>
.login { max-width: 360px; margin: 12vh auto; padding: 32px; }
</style>
