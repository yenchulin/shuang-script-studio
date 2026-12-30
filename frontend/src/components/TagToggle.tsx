import type { ComponentProps } from 'react'
import { cx } from '@/utils'

/** Rounded button for multi-select lists. */
export default function TagToggle({ on, ...rest }: Omit<ComponentProps<'button'>, 'className'> & { on?: boolean }) {
  return (
    <button
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-[3px] text-xs hover:border-accent',
        on ? 'border-accent bg-accent text-white' : 'border-line bg-panel',
      )}
      {...rest}
    />
  )
}
