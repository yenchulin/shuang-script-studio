import type { HttpClient } from './client'

export const authApi = (http: HttpClient) => ({
  check: () => http.request<{ ok: boolean }>('GET', '/api/auth/check'),
})
