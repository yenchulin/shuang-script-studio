import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type {
  ModelProfile,
  ModelProfileInput,
  ModelStats,
  ModelTestResult,
  ModelsState,
  ProviderInfo,
} from '@/interface'
import type { ModelDraft } from '@/types'

const initialState: ModelsState = {
  profiles: [],
  providers: [],
  stats: {},
  statsTemplateId: null,
  tests: {},
  draft: null,
  saving: false,
}

const BLANK: ModelDraft = {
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

/** The editable part of a saved profile. */
export function toModelInput(p: ModelProfile): ModelProfileInput {
  const { id: _id, is_default: _d, key_configured: _k, script_count: _c, ...rest } = p
  return rest
}

const modelsSlice = createSlice({
  name: 'models',
  initialState,
  reducers: {
    /** Everything the models page shows. */
    openModelsPage(state) {
      state.statsTemplateId = null
      state.tests = {}
      state.draft = null
    },
    /** Just the profiles, for the model pickers on other pages. */
    fetchProfiles() {},
    profilesLoaded(state, action: PayloadAction<ModelProfile[]>) {
      state.profiles = action.payload
    },
    providersLoaded(state, action: PayloadAction<ProviderInfo[]>) {
      state.providers = action.payload
    },
    filterStats(state, action: PayloadAction<number | null>) {
      state.statsTemplateId = action.payload
    },
    statsLoaded(state, action: PayloadAction<ModelStats[]>) {
      state.stats = Object.fromEntries(action.payload.map((r) => [r.profile_id, r]))
    },

    newModel(state) {
      state.draft = BLANK
    },
    editModel(state, action: PayloadAction<ModelProfile>) {
      state.draft = { ...toModelInput(action.payload), id: action.payload.id }
    },
    updateModelDraft(state, action: PayloadAction<Partial<ModelDraft>>) {
      if (state.draft) Object.assign(state.draft, action.payload)
    },
    closeModelDraft(state) {
      state.draft = null
    },
    saveModel(state) {
      state.saving = true
    },
    saveModelSettled(state) {
      state.saving = false
    },

    setDefaultModel(_state, _action: PayloadAction<ModelProfile>) {},
    toggleModelEnabled(_state, _action: PayloadAction<ModelProfile>) {},
    deleteModel(_state, _action: PayloadAction<number>) {},
    testModel(state, action: PayloadAction<number>) {
      state.tests[action.payload] = 'running'
    },
    testFinished(state, action: PayloadAction<{ id: number; result: ModelTestResult }>) {
      state.tests[action.payload.id] = action.payload.result
    },
  },
})

export const {
  openModelsPage,
  fetchProfiles,
  profilesLoaded,
  providersLoaded,
  filterStats,
  statsLoaded,
  newModel,
  editModel,
  updateModelDraft,
  closeModelDraft,
  saveModel,
  saveModelSettled,
  setDefaultModel,
  toggleModelEnabled,
  deleteModel,
  testModel,
  testFinished,
} = modelsSlice.actions
export default modelsSlice.reducer
