import type { ReactNode } from 'react'
import type { NoticeTone } from '@/types'
import { cx } from '@/utils'

const NOTICE_TONE: Record<NoticeTone, string> = {
  error: 'bg-err-soft text-err',
  warning: 'bg-warn-soft text-warn',
  ok: 'bg-ok-soft text-ok',
}

export default function Notice({
  tone,
  className,
  children,
}: {
  tone: NoticeTone
  className?: string
  children: ReactNode
}) {
  return <div className={cx('mb-1 rounded-md px-2.5 py-1.5 text-[13px]', NOTICE_TONE[tone], className)}>{children}</div>
}
