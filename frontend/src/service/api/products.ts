import type { Product } from '@/interface'
import type { ProductInput } from '@/types'
import type { HttpClient } from './client'

export const productsApi = (http: HttpClient) => ({
  list: () => http.request<Product[]>('GET', '/api/products'),
  get: (id: number) => http.request<Product>('GET', `/api/products/${id}`),
  create: (p: ProductInput) => http.request<Product>('POST', '/api/products', p),
  update: (id: number, p: ProductInput) => http.request<Product>('PUT', `/api/products/${id}`, p),
  remove: (id: number) => http.request<void>('DELETE', `/api/products/${id}`),
  importCsv: (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return http.request<{ created: number; updated: number; errors: string[] }>('POST', '/api/products/import', fd)
  },

  // assets
  presignAsset: (id: number, file: File) =>
    http.request<{ key: string; upload_url: string }>('POST', `/api/products/${id}/assets/presign`, {
      filename: file.name,
      content_type: file.type || 'application/octet-stream',
    }),
  attachAsset: (id: number, key: string) => http.request<Product>('POST', `/api/products/${id}/assets`, { key }),
  assetUrl: (id: number, key: string) =>
    http.request<{ url: string | null }>('GET', `/api/products/${id}/assets/url?key=${encodeURIComponent(key)}`),
})
