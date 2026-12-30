import type { ReactNode } from 'react'
import { cx } from '@/utils'

/** A labelled form control. */
export default function Field({
  label,
  margin = 'mb-3',
  children,
}: {
  label: ReactNode
  margin?: string
  children: ReactNode
}) {
  return (
    <label className={cx('block', margin)}>
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {children}
    </label>
  )
}
