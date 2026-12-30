/** Joins class names, skipping falsy ones. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

export function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' })
}

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

// Same counting rule as the backend: CJK, letters, digits take speaking time.
const SPOKEN = /[\u3400-\u9fff\uf900-\ufaffA-Za-z0-9]/g
export function spokenLength(text: string): number {
  return (text || '').match(SPOKEN)?.length ?? 0
}
