import type { ReactNode } from 'react'
import type { PillTone } from '@/types'
import { cx } from '@/utils'

const PILL_TONE: Record<PillTone, string> = {
  default: 'bg-accent-soft text-accent',
  info: 'bg-info-soft text-info',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  err: 'bg-err-soft text-err',
  export: 'bg-export-soft text-export',
}

export function pillClass(tone: PillTone = 'default') {
  return cx('inline-block whitespace-nowrap rounded-full px-2 py-px text-xs', PILL_TONE[tone])
}

export default function Pill({ tone, title, children }: { tone?: PillTone; title?: string; children: ReactNode }) {
  return (
    <span className={pillClass(tone)} title={title}>
      {children}
    </span>
  )
}
