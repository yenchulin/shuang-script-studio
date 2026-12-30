// The script open on the review page: my edits, the server's version, and conflicts between the two.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Script, ScriptReviewState, ScriptSummary, Shot } from '@/interface'

const initialState: ScriptReviewState = {
  id: null,
  script: null,
  title: '',
  shots: [],
  dirty: false,
  busy: false,
  comment: '',
  assets: [],
  lineage: [],
  conflict: null,
  newerOnServer: null,
}

function apply(state: ScriptReviewState, s: Script) {
  state.script = s
  state.title = s.title
  state.shots = s.shots
  state.dirty = false
  state.newerOnServer = null
}

function editShots(state: ScriptReviewState, shots: Shot[]) {
  state.shots = shots.map((s, i) => ({ ...s, idx: i + 1 }))
  state.dirty = true
}

const scriptReviewSlice = createSlice({
  name: 'scriptReview',
  initialState,
  reducers: {
    openScript(_state, action: PayloadAction<number>) {
      return { ...initialState, id: action.payload }
    },
    closeScript() {
      return initialState
    },
    // Responses can arrive after the user moved to another script, so these check the id.
    scriptLoaded(state, action: PayloadAction<Script>) {
      if (state.id === action.payload.id) apply(state, action.payload)
    },
    contextLoaded(state, action: PayloadAction<{ assets: string[]; lineage: ScriptSummary[] }>) {
      state.assets = action.payload.assets
      state.lineage = action.payload.lineage
    },
    newerFound(state, action: PayloadAction<Script>) {
      if (state.id === action.payload.id) state.newerOnServer = action.payload
    },

    // ---- editing ----
    setTitle(state, action: PayloadAction<string>) {
      state.title = action.payload
      state.dirty = true
    },
    updateShot(state, action: PayloadAction<{ index: number; patch: Partial<Shot> }>) {
      Object.assign(state.shots[action.payload.index], action.payload.patch)
      state.dirty = true
    },
    addShot(state) {
      editShots(state, [
        ...state.shots,
        {
          idx: 0,
          seconds: 2,
          source: 'ai_generate',
          beat: '',
          visual: '',
          camera: '',
          on_screen_text: '',
          voiceover: '',
          asset_refs: [],
        },
      ])
    },
    removeShot(state, action: PayloadAction<number>) {
      if (state.shots.length > 1)
        editShots(
          state,
          state.shots.filter((_, i) => i !== action.payload),
        )
    },
    moveShotUp(state, action: PayloadAction<number>) {
      const i = action.payload
      if (i < 1) return
      const next = [...state.shots]
      ;[next[i - 1], next[i]] = [next[i], next[i - 1]]
      editShots(state, next)
    },
    discardEdits(state) {
      if (state.script) apply(state, state.script)
    },
    setComment(state, action: PayloadAction<string>) {
      state.comment = action.payload
    },

    // ---- conflicts ----
    conflictFound(state, action: PayloadAction<{ message: string; current: Script; withMine: boolean }>) {
      const { message, current, withMine } = action.payload
      if (state.id !== current.id) return
      state.conflict = { message, current, mine: withMine ? { title: state.title, shots: state.shots } : null }
    },
    compareWithServer(state) {
      const current = state.newerOnServer
      if (!current) return
      state.conflict = {
        message: `${current.last_editor || '其他人'} 已經修改過這支腳本`,
        current,
        mine: { title: state.title, shots: state.shots },
      }
    },
    loadLatest(state) {
      if (state.conflict) apply(state, state.conflict.current)
      state.conflict = null
    },
    dismissConflict(state) {
      state.conflict = null
    },

    // ---- server actions, handled in sagas/scriptReview.ts ----
    /** baseVersion: the server version my edits are based on. Overwriting passes the newer one on purpose. */
    saveScript(state, _action: PayloadAction<{ baseVersion?: number }>) {
      state.conflict = null
    },
    approveScript() {},
    rejectScript(_state, _action: PayloadAction<{ tags: string[]; note: string }>) {},
    commentScript() {},
    markExported() {},
    regenerateScript(
      _state,
      _action: PayloadAction<{ shotIdx: number | null; instruction: string; modelId: number | null }>,
    ) {},
    duplicateScript() {},
    downloadScript(_state, _action: PayloadAction<'csv' | 'prompts'>) {},
    actionStarted(state, action: PayloadAction<number>) {
      if (state.id === action.payload) state.busy = true
    },
    actionSettled(state, action: PayloadAction<number>) {
      if (state.id === action.payload) state.busy = false
    },
  },
})

export const {
  openScript,
  closeScript,
  scriptLoaded,
  contextLoaded,
  newerFound,
  setTitle,
  updateShot,
  addShot,
  removeShot,
  moveShotUp,
  discardEdits,
  setComment,
  conflictFound,
  compareWithServer,
  loadLatest,
  dismissConflict,
  saveScript,
  approveScript,
  rejectScript,
  commentScript,
  markExported,
  regenerateScript,
  duplicateScript,
  downloadScript,
  actionStarted,
  actionSettled,
} = scriptReviewSlice.actions
export default scriptReviewSlice.reducer
