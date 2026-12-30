import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { AppConfig } from '@/interface'

const configSlice = createSlice({
  name: 'config',
  initialState: { data: null as AppConfig | null },
  reducers: {
    /** Loads the config unless it's already there. */
    fetchConfig() {},
    configLoaded(state, action: PayloadAction<AppConfig>) {
      state.data = action.payload
    },
  },
})

export const { fetchConfig, configLoaded } = configSlice.actions
export default configSlice.reducer
