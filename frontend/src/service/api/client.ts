// Sends the requests: adds the token, turns error responses into ApiError.
import { session } from '@/service/session'
import { ApiError } from './error'

export class HttpClient {
  private onUnauthorized: (() => void) | null = null

  setUnauthorizedHandler(fn: () => void) {
    this.onUnauthorized = fn
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.send(method, path, body)
    if (res.status === 204) return undefined as T
    return res.json() as Promise<T>
  }

  async download(path: string, filename: string) {
    const res = await this.send('GET', path)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  private async send(method: string, path: string, body?: unknown): Promise<Response> {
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
      this.onUnauthorized?.()
      throw new ApiError(401, '需要登入')
    }
    if (!res.ok) {
      let msg = res.statusText
      let detail: unknown
      try {
        const data = await res.json()
        detail = data.detail
        if (typeof detail === 'string') msg = detail
        else if (detail && typeof detail === 'object' && 'message' in detail)
          msg = String((detail as { message: unknown }).message)
        else msg = JSON.stringify(detail)
      } catch {
        /* not json */
      }
      throw new ApiError(res.status, msg, detail)
    }
    return res
  }
}
