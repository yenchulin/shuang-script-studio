// Brand guide and video templates.
import type { BrandGuide, VideoTemplate } from '@/interface'
import type { HttpClient } from './client'

export const settingsApi = (http: HttpClient) => ({
  brand: () => http.request<BrandGuide>('GET', '/api/brand'),
  saveBrand: (b: BrandGuide) => http.request<BrandGuide>('PUT', '/api/brand', b),

  templates: () => http.request<VideoTemplate[]>('GET', '/api/templates'),
  createTemplate: (t: Omit<VideoTemplate, 'id'>) => http.request<VideoTemplate>('POST', '/api/templates', t),
  updateTemplate: (id: number, t: Omit<VideoTemplate, 'id'>) =>
    http.request<VideoTemplate>('PUT', `/api/templates/${id}`, t),
  deleteTemplate: (id: number) => http.request<void>('DELETE', `/api/templates/${id}`),
})
