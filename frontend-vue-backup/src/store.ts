import { reactive } from 'vue'
import { api } from './api'
import type { AppConfig } from './types'

export const store = reactive<{ config: AppConfig | null; toast: string; toastKind: 'ok' | 'err' }>({
  config: null,
  toast: '',
  toastKind: 'ok',
})

let toastTimer: number | undefined
export function toast(msg: string, kind: 'ok' | 'err' = 'ok') {
  store.toast = msg
  store.toastKind = kind
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (store.toast = ''), kind === 'err' ? 6000 : 2500)
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export async function loadConfig(force = false): Promise<AppConfig> {
  if (!store.config || force) store.config = await api.config()
  return store.config
}
