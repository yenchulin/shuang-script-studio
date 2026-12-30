import type { ComponentProps } from 'react'
import type { ButtonProps, ButtonVariant } from '@/types'
import { cx } from '@/utils'

const BUTTON =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-1.5 enabled:hover:border-accent disabled:cursor-not-allowed disabled:opacity-50'
const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  default: 'border-line bg-panel',
  primary: 'border-accent bg-accent text-white',
  ok: 'border-ok bg-ok text-white',
  danger: 'border-line bg-panel text-err',
  dangerSolid: 'border-err bg-err text-white',
}

export function Button({ variant = 'default', className, ...rest }: ButtonProps) {
  return <button className={cx(BUTTON, BUTTON_VARIANT[variant], className)} {...rest} />
}

export function LinkButton({ className, ...rest }: ComponentProps<'button'>) {
  return (
    <button
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap text-accent disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...rest}
    />
  )
}
