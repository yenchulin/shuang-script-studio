// Script lists: the review queue, one product's versions, and the side-by-side comparison.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { GenerateRequest, Script, ScriptSummary, ScriptsState } from '@/interface'

export const MAX_COMPARE = 4

const initialState: ScriptsState = {
  queue: [],
  productId: null,
  productScripts: [],
  compareIds: [],
  generatingFor: [],
  compared: [],
}

const scriptsSlice = createSlice({
  name: 'scripts',
  initialState,
  reducers: {
    /** Payload: status filter, '' for all. */
    fetchQueue(_state, _action: PayloadAction<string>) {},
    queueLoaded(state, action: PayloadAction<ScriptSummary[]>) {
      state.queue = action.payload
    },

    openProductScripts(state, action: PayloadAction<number>) {
      state.productId = action.payload
      state.productScripts = []
      state.compareIds = []
    },
    productScriptsLoaded(state, action: PayloadAction<{ productId: number; scripts: ScriptSummary[] }>) {
      if (state.productId === action.payload.productId) state.productScripts = action.payload.scripts
    },
    toggleCompare(state, action: PayloadAction<number>) {
      const id = action.payload
      if (state.compareIds.includes(id)) state.compareIds = state.compareIds.filter((x) => x !== id)
      else if (state.compareIds.length < MAX_COMPARE) state.compareIds.push(id)
    },
    compareSuggested(state, action: PayloadAction<{ productId: number; ids: number[] }>) {
      if (state.productId === action.payload.productId) state.compareIds = action.payload.ids
    },

    generateScripts(state, action: PayloadAction<GenerateRequest>) {
      state.generatingFor.push(action.payload.productId)
    },
    generateSettled(state, action: PayloadAction<number>) {
      state.generatingFor = state.generatingFor.filter((id) => id !== action.payload)
    },

    fetchCompared(state, _action: PayloadAction<number[]>) {
      state.compared = []
    },
    comparedLoaded(state, action: PayloadAction<Script[]>) {
      state.compared = action.payload
    },
  },
})

export const {
  fetchQueue,
  queueLoaded,
  openProductScripts,
  productScriptsLoaded,
  toggleCompare,
  compareSuggested,
  generateScripts,
  generateSettled,
  fetchCompared,
  comparedLoaded,
} = scriptsSlice.actions
export default scriptsSlice.reducer
