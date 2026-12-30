import type { ComponentProps } from 'react'
import type { ModelProfileInput, Product, VideoTemplate } from './interface'
import type { store } from './store'

// ---- API data ----

export type ShotSource = 'ai_generate' | 'real_footage' | 'template'
export type ScriptStatus = 'in_review' | 'approved' | 'rejected' | 'exported'
export type ProductInput = Omit<Product, 'id' | 'status_counts'>

// ---- store ----

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

// max_tokens is null while the field is empty
export type ModelDraft = Omit<ModelProfileInput, 'max_tokens'> & { id?: number; max_tokens: number | null }
// total_seconds is null while the field is empty
export type TemplateDraft = Omit<VideoTemplate, 'id' | 'total_seconds'> & { id?: number; total_seconds: number | null }

// ---- components ----

export type ButtonVariant = 'default' | 'primary' | 'ok' | 'danger' | 'dangerSolid'
export type ButtonProps = ComponentProps<'button'> & { variant?: ButtonVariant }
export type PillTone = 'default' | 'info' | 'ok' | 'warn' | 'err' | 'export'
export type NoticeTone = 'error' | 'warning' | 'ok'
export type NumberInputProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange'> & {
  value: number | null
  onChange: (value: number | null) => void
}

// ---- display names ----

export const STATUS_LABEL: Record<ScriptStatus, string> = {
  in_review: '待審',
  approved: '核准',
  rejected: '退回',
  exported: '已匯出',
}

export const SOURCE_LABEL: Record<ShotSource, string> = {
  ai_generate: 'AI 生成',
  real_footage: '實拍',
  template: '套版',
}
