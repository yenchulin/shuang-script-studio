import type { ReactNode } from 'react'
import { cx } from '@/utils'

/** `padding` replaces the default padding class. */
export default function Panel({
  padding = 'p-4',
  className,
  children,
}: {
  padding?: string
  className?: string
  children: ReactNode
}) {
  return <div className={cx('rounded-[10px] border border-line bg-panel', padding, className)}>{children}</div>
}
