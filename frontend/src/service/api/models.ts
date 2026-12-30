import type { ModelProfile, ModelProfileInput, ModelStats, ModelTestResult, ProviderInfo } from '@/interface'
import type { HttpClient } from './client'

export const modelsApi = (http: HttpClient) => ({
  providers: () => http.request<ProviderInfo[]>('GET', '/api/llm-providers'),
  list: () => http.request<ModelProfile[]>('GET', '/api/model-profiles'),
  create: (b: ModelProfileInput) => http.request<ModelProfile>('POST', '/api/model-profiles', b),
  update: (id: number, b: ModelProfileInput) => http.request<ModelProfile>('PUT', `/api/model-profiles/${id}`, b),
  remove: (id: number) => http.request<void>('DELETE', `/api/model-profiles/${id}`),
  setDefault: (id: number) => http.request<ModelProfile>('POST', `/api/model-profiles/${id}/default`),
  test: (id: number) => http.request<ModelTestResult>('POST', `/api/model-profiles/${id}/test`),
  stats: (templateId?: number) =>
    http.request<ModelStats[]>('GET', `/api/model-profiles/stats${templateId ? `?template_id=${templateId}` : ''}`),
})
