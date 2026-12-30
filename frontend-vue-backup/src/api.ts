import type {
  AppConfig,
  BrandGuide,
  GenerateResult,
  ModelProfile,
  ModelProfileInput,
  ModelStats,
  ModelTestResult,
  ProviderInfo,
  Product,
  ProductInput,
  Script,
  ScriptSummary,
  Shot,
  VideoTemplate,
} from './types'

const TOKEN_KEY = 'shuang_token'
const REVIEWER_KEY = 'shuang_reviewer'

function safeGet(key: string): string {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

export const session = {
  get token() {
    return safeGet(TOKEN_KEY)
  },
  set token(v: string) {
    safeSet(TOKEN_KEY, v)
  },
  get reviewer() {
    return safeGet(REVIEWER_KEY)
  },
  set reviewer(v: string) {
    safeSet(REVIEWER_KEY, v)
  },
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) {
    super(message)
  }
}

export interface VersionConflict {
  code: 'version_conflict'
  message: string
  current: Script
}

export function asConflict(e: unknown): VersionConflict | null {
  if (e instanceof ApiError && e.status === 409) {
    const d = e.detail as Partial<VersionConflict> | undefined
    if (d && d.code === 'version_conflict' && d.current) return d as VersionConflict
  }
  return null
}

let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

async function request<T>(method: string, path: string, body?: unknown, raw = false): Promise<T> {
  const headers: Record<string, string> = {}
  if (session.token) headers.Authorization = `Bearer ${session.token}`
  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(path, { method, headers, body: payload })
  if (res.status === 401) {
    onUnauthorized?.()
    throw new ApiError(401, '需要登入')
  }
  if (!res.ok) {
    let msg = res.statusText
    let detail: unknown
    try {
      const data = await res.json()
      detail = data.detail
      if (typeof detail === 'string') msg = detail
      else if (detail && typeof detail === 'object' && 'message' in detail) msg = String((detail as { message: unknown }).message)
      else msg = JSON.stringify(detail)
    } catch {
      /* not json */
    }
    throw new ApiError(res.status, msg, detail)
  }
  if (raw) return res as unknown as T
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

async function download(path: string, filename: string) {
  const res = await request<Response>('GET', path, undefined, true)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const api = {
  authCheck: () => request<{ ok: boolean }>('GET', '/api/auth/check'),
  config: () => request<AppConfig>('GET', '/api/config'),

  // products
  products: () => request<Product[]>('GET', '/api/products'),
  product: (id: number) => request<Product>('GET', `/api/products/${id}`),
  createProduct: (p: ProductInput) => request<Product>('POST', '/api/products', p),
  updateProduct: (id: number, p: ProductInput) => request<Product>('PUT', `/api/products/${id}`, p),
  deleteProduct: (id: number) => request<void>('DELETE', `/api/products/${id}`),
  importProducts: (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ created: number; updated: number; errors: string[] }>('POST', '/api/products/import', fd)
  },
  presignAsset: (id: number, file: File) =>
    request<{ key: string; upload_url: string }>('POST', `/api/products/${id}/assets/presign`, {
      filename: file.name,
      content_type: file.type || 'application/octet-stream',
    }),
  attachAsset: (id: number, key: string) => request<Product>('POST', `/api/products/${id}/assets`, { key }),
  assetUrl: (id: number, key: string) =>
    request<{ url: string | null }>('GET', `/api/products/${id}/assets/url?key=${encodeURIComponent(key)}`),

  // brand & templates
  brand: () => request<BrandGuide>('GET', '/api/brand'),
  saveBrand: (b: BrandGuide) => request<BrandGuide>('PUT', '/api/brand', b),
  templates: () => request<VideoTemplate[]>('GET', '/api/templates'),
  createTemplate: (t: Omit<VideoTemplate, 'id'>) => request<VideoTemplate>('POST', '/api/templates', t),
  updateTemplate: (id: number, t: Omit<VideoTemplate, 'id'>) =>
    request<VideoTemplate>('PUT', `/api/templates/${id}`, t),
  deleteTemplate: (id: number) => request<void>('DELETE', `/api/templates/${id}`),

  // models
  providers: () => request<ProviderInfo[]>('GET', '/api/llm-providers'),
  modelProfiles: () => request<ModelProfile[]>('GET', '/api/model-profiles'),
  createModelProfile: (b: ModelProfileInput) => request<ModelProfile>('POST', '/api/model-profiles', b),
  updateModelProfile: (id: number, b: ModelProfileInput) => request<ModelProfile>('PUT', `/api/model-profiles/${id}`, b),
  deleteModelProfile: (id: number) => request<void>('DELETE', `/api/model-profiles/${id}`),
  setDefaultModel: (id: number) => request<ModelProfile>('POST', `/api/model-profiles/${id}/default`),
  testModel: (id: number) => request<ModelTestResult>('POST', `/api/model-profiles/${id}/test`),
  modelStats: (templateId?: number) =>
    request<ModelStats[]>('GET', `/api/model-profiles/stats${templateId ? `?template_id=${templateId}` : ''}`),

  // scripts
  generate: (
    productId: number,
    body: { template_id: number; count: number; hook_variants?: string[]; instruction: string; model_profile_ids?: number[] },
  ) => request<GenerateResult>('POST', `/api/products/${productId}/scripts/generate`, body),
  productScripts: (productId: number) => request<ScriptSummary[]>('GET', `/api/products/${productId}/scripts`),
  scripts: (status?: string) => request<ScriptSummary[]>('GET', `/api/scripts${status ? `?status=${status}` : ''}`),
  script: (id: number) => request<Script>('GET', `/api/scripts/${id}`),
  updateScript: (id: number, body: { version: number; title?: string; shots?: Shot[] }) =>
    request<Script>('PATCH', `/api/scripts/${id}`, { editor: session.reviewer, ...body }),
  regenerate: (id: number, body: { instruction: string; shot_idx?: number | null; model_profile_id?: number | null }) =>
    request<Script>('POST', `/api/scripts/${id}/regenerate`, body),
  duplicate: (id: number) => request<Script>('POST', `/api/scripts/${id}/duplicate`),
  review: (
    id: number,
    body: { action: 'approve' | 'reject' | 'comment'; reason_tags?: string[]; note?: string; version?: number },
  ) =>
    request<Script>('POST', `/api/scripts/${id}/reviews`, { reviewer: session.reviewer, ...body }),
  markExported: (id: number) =>
    request<Script>('POST', `/api/scripts/${id}/mark-exported?reviewer=${encodeURIComponent(session.reviewer)}`),
  lineage: (id: number) => request<ScriptSummary[]>('GET', `/api/scripts/${id}/lineage`),
  downloadCsv: (id: number) => download(`/api/scripts/${id}/export.csv`, `script-${id}.csv`),
  downloadPrompts: (id: number) => download(`/api/scripts/${id}/export-prompts.json`, `prompts-${id}.json`),
}

// Same counting rule as the backend: CJK, letters, digits take speaking time.
const SPOKEN = /[\u3400-\u9fff\uf900-\ufaffA-Za-z0-9]/g
export function spokenLength(text: string): number {
  return (text || '').match(SPOKEN)?.length ?? 0
}
