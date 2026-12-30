<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../api'
import ListInput from '../components/ListInput.vue'
import { errMsg, toast } from '../store'
import type { BrandGuide, VideoTemplate } from '../types'

type TemplateDraft = Omit<VideoTemplate, 'id'> & { id?: number }

const brand = ref<BrandGuide>({ brand_name: '', slogan: '', tone: '', visual_style: '', banned_words: [], notes: '' })
const templates = ref<VideoTemplate[]>([])
const editing = ref<TemplateDraft | null>(null)

const beatSum = computed(() => editing.value?.beats.reduce((a, b) => a + (Number(b.seconds) || 0), 0) ?? 0)

onMounted(async () => {
  try {
    ;[brand.value, templates.value] = await Promise.all([api.brand(), api.templates()])
  } catch (e) {
    toast(errMsg(e), 'err')
  }
})

async function saveBrand() {
  try {
    brand.value = await api.saveBrand(brand.value)
    toast('品牌規範已儲存')
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}

function newTemplate() {
  editing.value = {
    name: '',
    total_seconds: 15,
    aspect_ratio: '9:16',
    beats: [{ name: 'hook', seconds: 3, guidance: '' }],
    notes: '',
  }
}
function editTemplate(t: VideoTemplate) {
  editing.value = JSON.parse(JSON.stringify(t))
}

async function saveTemplate() {
  if (!editing.value) return
  const { id, ...body } = editing.value
  body.beats = body.beats.filter((b) => b.name.trim()).map((b) => ({ ...b, seconds: b.seconds ? Number(b.seconds) : null }))
  try {
    if (id) await api.updateTemplate(id, body)
    else await api.createTemplate(body)
    templates.value = await api.templates()
    editing.value = null
    toast('模板已儲存')
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}

async function deleteTemplate(t: VideoTemplate) {
  if (!confirm(`刪除模板「${t.name}」？`)) return
  try {
    await api.deleteTemplate(t.id)
    templates.value = templates.value.filter((x) => x.id !== t.id)
  } catch (e) {
    toast(errMsg(e), 'err')
  }
}
</script>

<template>
  <div class="page-head"><h1>品牌與模板</h1></div>

  <div class="grid two">
    <div class="panel">
      <h2>品牌規範</h2>
      <p class="muted small">每次生成都會帶入，相當於 AI 的品牌手冊。</p>
      <label class="field"><span>品牌名稱</span><input v-model="brand.brand_name" /></label>
      <label class="field"><span>Slogan</span><input v-model="brand.slogan" /></label>
      <label class="field"><span>語氣</span><textarea v-model="brand.tone" rows="3" /></label>
      <label class="field"><span>視覺風格</span><textarea v-model="brand.visual_style" rows="2" /></label>
      <label class="field"><span>品牌禁用詞（一行一個，會自動檢查）</span><ListInput v-model="brand.banned_words" :rows="4" /></label>
      <label class="field"><span>其他備註</span><textarea v-model="brand.notes" rows="2" /></label>
      <button class="primary" @click="saveBrand">儲存品牌規範</button>
    </div>

    <div class="panel">
      <div class="row" style="justify-content: space-between">
        <h2 style="margin: 0">影片模板</h2>
        <button @click="newTemplate">＋ 新模板</button>
      </div>
      <div v-for="t in templates" :key="t.id" class="tpl">
        <div class="row" style="justify-content: space-between">
          <strong>{{ t.name }}</strong>
          <div class="row">
            <button class="link" @click="editTemplate(t)">編輯</button>
            <button class="link danger" @click="deleteTemplate(t)">刪除</button>
          </div>
        </div>
        <div class="muted small">{{ t.total_seconds }} 秒 · {{ t.aspect_ratio }} · {{ t.beats.map((b) => b.name).join(' → ') }}</div>
      </div>

      <div v-if="editing" class="tpl-edit">
        <h3>{{ editing.id ? '編輯模板' : '新模板' }}</h3>
        <div class="grid" style="grid-template-columns: 2fr 1fr 1fr; gap: 8px">
          <label class="field"><span>名稱</span><input v-model="editing.name" /></label>
          <label class="field"><span>總秒數</span><input v-model.number="editing.total_seconds" type="number" min="1" /></label>
          <label class="field">
            <span>比例</span>
            <select v-model="editing.aspect_ratio"><option>9:16</option><option>1:1</option><option>16:9</option><option>4:5</option></select>
          </label>
        </div>
        <span class="muted small">段落（秒數加總 {{ beatSum }} / {{ editing.total_seconds }}）</span>
        <div v-for="(b, i) in editing.beats" :key="i" class="beat">
          <input v-model="b.name" placeholder="段落名" style="width: 100px" />
          <input v-model.number="b.seconds" type="number" min="0" placeholder="秒" style="width: 64px" />
          <input v-model="b.guidance" placeholder="給 AI 的指引" />
          <button class="link danger" @click="editing.beats.splice(i, 1)">✕</button>
        </div>
        <button class="link" @click="editing.beats.push({ name: '', seconds: null, guidance: '' })">＋ 段落</button>
        <label class="field" style="margin-top: 8px"><span>備註</span><textarea v-model="editing.notes" rows="2" /></label>
        <div class="row">
          <button @click="editing = null">取消</button>
          <button class="primary" :disabled="!editing.name" @click="saveTemplate">儲存模板</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tpl { padding: 10px 0; border-bottom: 1px solid var(--line); }
.tpl-edit { margin-top: 16px; padding-top: 12px; border-top: 2px solid var(--accent-soft); }
.beat { display: flex; gap: 6px; align-items: center; margin: 6px 0; }
</style>
