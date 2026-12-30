import type { VersionConflict } from '@/interface'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: unknown,
  ) {
    super(message)
  }
}

export function asConflict(e: unknown): VersionConflict | null {
  if (e instanceof ApiError && e.status === 409) {
    const d = e.detail as Partial<VersionConflict> | undefined
    if (d && d.code === 'version_conflict' && d.current) return d as VersionConflict
  }
  return null
}
