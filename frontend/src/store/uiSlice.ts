import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Toast } from '@/interface'

const uiSlice = createSlice({
  name: 'ui',
  initialState: { toast: null as Toast | null },
  reducers: {
    showToast(state, action: PayloadAction<Toast>) {
      state.toast = action.payload
    },
    hideToast(state) {
      state.toast = null
    },
  },
})

export const { showToast, hideToast } = uiSlice.actions
export default uiSlice.reducer
