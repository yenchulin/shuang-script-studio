import type { GenerateResult, Script, ScriptSummary, Shot } from '@/interface'
import { session } from '@/service/session'
import type { HttpClient } from './client'

export const scriptsApi = (http: HttpClient) => ({
  list: (status?: string) => http.request<ScriptSummary[]>('GET', `/api/scripts${status ? `?status=${status}` : ''}`),
  listByProduct: (productId: number) => http.request<ScriptSummary[]>('GET', `/api/products/${productId}/scripts`),
  get: (id: number) => http.request<Script>('GET', `/api/scripts/${id}`),
  lineage: (id: number) => http.request<ScriptSummary[]>('GET', `/api/scripts/${id}/lineage`),

  generate: (
    productId: number,
    body: {
      template_id: number
      count: number
      hook_variants?: string[]
      instruction: string
      model_profile_ids?: number[]
    },
  ) => http.request<GenerateResult>('POST', `/api/products/${productId}/scripts/generate`, body),
  regenerate: (id: number, body: { instruction: string; shot_idx?: number | null; model_profile_id?: number | null }) =>
    http.request<Script>('POST', `/api/scripts/${id}/regenerate`, body),
  duplicate: (id: number) => http.request<Script>('POST', `/api/scripts/${id}/duplicate`),
  update: (id: number, body: { version: number; title?: string; shots?: Shot[] }) =>
    http.request<Script>('PATCH', `/api/scripts/${id}`, { editor: session.reviewer, ...body }),

  review: (
    id: number,
    body: { action: 'approve' | 'reject' | 'comment'; reason_tags?: string[]; note?: string; version?: number },
  ) => http.request<Script>('POST', `/api/scripts/${id}/reviews`, { reviewer: session.reviewer, ...body }),
  markExported: (id: number) =>
    http.request<Script>('POST', `/api/scripts/${id}/mark-exported?reviewer=${encodeURIComponent(session.reviewer)}`),

  downloadCsv: (id: number) => http.download(`/api/scripts/${id}/export.csv`, `script-${id}.csv`),
  downloadPrompts: (id: number) => http.download(`/api/scripts/${id}/export-prompts.json`, `prompts-${id}.json`),
})
