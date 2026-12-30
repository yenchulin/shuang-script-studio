// Brand guide and video templates.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Beat, BrandGuide, SettingsState, VideoTemplate } from '@/interface'
import type { TemplateDraft } from '@/types'

const initialState: SettingsState = {
  brand: { brand_name: '', slogan: '', tone: '', visual_style: '', banned_words: [], notes: '' },
  templates: [],
  draft: null,
}

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    openSettingsPage(state) {
      state.draft = null
    },
    fetchTemplates() {},
    templatesLoaded(state, action: PayloadAction<VideoTemplate[]>) {
      state.templates = action.payload
    },

    brandLoaded(state, action: PayloadAction<BrandGuide>) {
      state.brand = action.payload
    },
    updateBrand(state, action: PayloadAction<Partial<BrandGuide>>) {
      Object.assign(state.brand, action.payload)
    },
    saveBrand() {},

    newTemplate(state) {
      state.draft = {
        name: '',
        total_seconds: 15,
        aspect_ratio: '9:16',
        beats: [{ name: 'hook', seconds: 3, guidance: '' }],
        notes: '',
      }
    },
    editTemplate(state, action: PayloadAction<VideoTemplate>) {
      state.draft = action.payload
    },
    updateTemplateDraft(state, action: PayloadAction<Partial<TemplateDraft>>) {
      if (state.draft) Object.assign(state.draft, action.payload)
    },
    addBeat(state) {
      state.draft?.beats.push({ name: '', seconds: null, guidance: '' })
    },
    updateBeat(state, action: PayloadAction<{ index: number; patch: Partial<Beat> }>) {
      const beat = state.draft?.beats[action.payload.index]
      if (beat) Object.assign(beat, action.payload.patch)
    },
    removeBeat(state, action: PayloadAction<number>) {
      state.draft?.beats.splice(action.payload, 1)
    },
    closeTemplateDraft(state) {
      state.draft = null
    },
    saveTemplate() {},
    deleteTemplate(_state, _action: PayloadAction<number>) {},
  },
})

export const {
  openSettingsPage,
  fetchTemplates,
  templatesLoaded,
  brandLoaded,
  updateBrand,
  saveBrand,
  newTemplate,
  editTemplate,
  updateTemplateDraft,
  addBeat,
  updateBeat,
  removeBeat,
  closeTemplateDraft,
  saveTemplate,
  deleteTemplate,
} = settingsSlice.actions
export default settingsSlice.reducer
