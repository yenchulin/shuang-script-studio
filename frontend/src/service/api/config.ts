import type { AppConfig } from '@/interface'
import type { HttpClient } from './client'

export const configApi = (http: HttpClient) => ({
  get: () => http.request<AppConfig>('GET', '/api/config'),
})
